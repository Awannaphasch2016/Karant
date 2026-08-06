import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { objectKey, presign } from "@/lib/r2/sign";
import { extractDocument, UnsupportedFile } from "@/lib/ingest/extract";
import { scanDocument } from "@/lib/ingest/scan";
import { embedBatch, packByTokens, estimateTokens } from "@/lib/embed/workers-ai";
import { shouldResumeAtEmbedding } from "@/lib/ingest/resume";
import { classifyDocument } from "@/lib/ingest/classify";
import { captionDocumentImages } from "@/lib/ingest/images/caption-run";
import type { CandidateImage } from "@/lib/ingest/images/cascade";

/**
 * POST /api/ingest/drain — the extraction worker.
 *
 * PHASE-1 §4.2 is explicit about why this is a DRAIN and not a tick:
 *
 *   "Advancing each row one step per tick makes the scheduler the clock: 9
 *    steps is 9 minutes for a single file, and 540 transitions ÷ 10 rows per
 *    tick is 54 ticks = 54 minutes of pure scheduler floor for a 60-file
 *    project — against §7's claim of ~90 seconds."
 *
 * So one invocation claims a row, works it to completion, and takes the next,
 * until there is nothing left or the time budget runs out. The first drain is
 * fired synchronously from the upload handler, so a single clean file is
 * queryable in one invocation rather than after nine cron ticks.
 *
 * ------------------------------------------------------------------------
 * CLAIM AND COMMIT — NEVER A TRANSACTION ACROSS A NETWORK CALL
 * ------------------------------------------------------------------------
 *
 * `claim_next_document()` marks the row taken and returns; that statement
 * commits before this route fetches anything. Holding a transaction open across
 * an R2 fetch would pin a pooled connection for the duration of someone else's
 * network, and one slow object would queue every other request behind it.
 *
 * `for update skip locked` inside the claim makes concurrent drains take
 * DIFFERENT rows. That is the normal case, not an edge one: Vercel documents
 * cron delivery as best-effort in both directions, so a run can be skipped
 * silently or fired twice.
 *
 * ------------------------------------------------------------------------
 * IDENTITY
 * ------------------------------------------------------------------------
 *
 * This runs as the SIGNED-IN USER, and every function it calls is keyed on
 * `auth.uid()` and scoped to `visible_project_ids()`. There is no worker
 * principal and no service-role key — a drain cannot touch a project its
 * caller cannot see, which is also why the reaper runs here rather than in a
 * standalone cron job with no user to be.
 */

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * §4.2: "until it blocks or hits a ~240 s budget (well inside Pro/Fluid's
 * 800 s)". Checked BEFORE claiming the next document, never mid-file — a
 * half-extracted document is worse than a slow one.
 */
const BUDGET_MS = 240_000;

/** A single object we refuse to pull into a function's memory. */
const MAX_EXTRACT_BYTES = 80 * 1024 * 1024;

type Outcome = {
  documentId: string;
  filename: string;
  /*
    `resumed` is its own outcome, not "chunked" reused.

    A caller needs to tell "this document was extracted just now" from "this
    document was already chunked and only needed vectors" — the second does no
    extraction, spends nothing, and is the path a scan-only document takes.
    Reporting both as "chunked" would hide the fix that made resuming work.
  */
  status: "chunked" | "failed" | "skipped" | "resumed";
  chunks?: number;
  error?: string;
  /** How many chunks got a vector. Fewer than `chunks` is not a failure. */
  embedded?: number;
  /** Why embedding stopped short, when it did. */
  embedError?: string;
  /** Typed rows written alongside the chunks — S4's typed tables. */
  typedRows?: number;
  /** Typed extraction failing is reported, never a document failure. */
  typedError?: string;
  /** Images described. Absent until Azure supplies figures — see the drain body. */
  captioned?: number;
  /** Survivors the project's spend cap refused. */
  captionSpendRefused?: number;
  /** The doc_type that survived — a human label is never overwritten. */
  docType?: string;
  /** The first signal that fired, so a wrong label is explicable. */
  classifiedBy?: string;
};

/**
 * Embed every chunk of one document, in batches.
 *
 * Returns rather than throws: the caller has already stored good text, and a
 * document that is `chunked` but not `embedded` is a useful document, not a
 * broken one.
 */
async function embedDocument(
  supabase: Awaited<ReturnType<typeof createClient>>,
  documentId: string,
  orgId: string,
  projectId: string | null,
): Promise<{ embedded: number; error?: string }> {
  const { data: pending, error } = await supabase.rpc("chunks_awaiting_embedding", {
    p_document_id: documentId,
  });
  if (error) return { embedded: 0, error: error.message };

  const rows = (pending ?? []) as { ordinal: number; text_for_embedding: string }[];
  if (!rows.length) return { embedded: 0 };

  let embedded = 0;

  /*
    Packed by TOKENS, not by count. Workers AI sums the tokens of every text in
    a request against one 60k ceiling, so slicing `rows` into fixed 128s
    strands whichever documents happen to be text-dense — measured, at 60,416
    tokens for a 157-chunk configuration sheet. See EMBED_TOKEN_BUDGET.

    `packByTokens` works on the strings, so the ordinals are recovered by
    walking `rows` in step with it — the batches are in order and partition the
    input exactly.
  */
  const packed = packByTokens(rows.map((r) => r.text_for_embedding));
  let cursor = 0;

  for (const texts of packed) {
    const batch = rows.slice(cursor, cursor + texts.length);
    cursor += texts.length;
    const result = await embedBatch(texts);

    if (!result.ok) {
      // Stop, keep what landed. A 429 is the daily Neuron budget, not a defect
      // in this document, and the next drain will pick up where this left off.
      return { embedded, error: result.error };
    }

    const { error: writeError } = await supabase.rpc("write_chunk_embeddings", {
      p_document_id: documentId,
      p_embeddings: batch.map((r, n) => ({ ordinal: r.ordinal, embedding: result.vectors[n] })),
      p_model: result.model,
    });
    if (writeError) return { embedded, error: writeError.message };

    embedded += batch.length;

    /*
      Metered even though it is free.

      Workers AI covers this volume at zero cost — 9.3M tokens/day free against
      ~570k for a whole project — but "free" is a BUDGET, not an absence of one.
      Recording units makes the daily headroom visible before a 429 arrives
      mid-ingest, and it is the same ledger that will carry the paid S4 lines.

      The idempotency key is `{document_id}:embed.{batch}` — derived from
      persisted state, never a timestamp. A re-drain writes nothing new.
    */
    await supabase.rpc("record_usage", {
      p_org_id: orgId,
      p_kind: "embedding",
      p_vendor: "cloudflare-workers-ai",
      p_model: "bge-m3",
      p_units: estimateTokens(batch.map((r) => r.text_for_embedding)),
      p_usd: 0,
      /*
        Keyed on the batch's FIRST ORDINAL, not on a batch counter.

        A counter is only stable while the batch boundaries are — and they are
        not: packing is by token estimate now, so tuning EMBED_TOKEN_BUDGET or
        TOKEN_SAFETY would renumber every batch and re-bill a re-drain that
        should have been free. An ordinal is a property of the chunk itself.
      */
      p_idempotency_key: `${documentId}:embed.${batch[0].ordinal}`,
      p_project_id: projectId ?? undefined,
      p_document_id: documentId,
    });
  }

  return { embedded };
}

/*
  A top-level catch, because an unhandled throw here returns Next's HTML error
  page — a 500 whose body is a document, to a caller expecting JSON. Measured
  while draining the real 55-document corpus: the client saw
  `SyntaxError: Unexpected token '<'` and the actual reason never left the
  server.

  Whatever went wrong, the caller needs it as a string it can print.
*/
export async function POST(request: NextRequest) {
  try {
    return await drain(request);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : String(err),
        where: "drain",
        // The stack is the difference between "it failed" and "here is the
        // line". This route is authenticated and org-scoped, so it is not
        // leaking anything a caller cannot already reach.
        stack: err instanceof Error ? err.stack?.split("\n").slice(0, 6) : undefined,
      },
      { status: 500 },
    );
  }
}

async function drain(request: NextRequest) {
  const startedAt = Date.now();
  const supabase = await createClient();

  const { data: whoami, error: whoamiError } = await supabase.rpc("karant_whoami");
  if (whoamiError) return NextResponse.json({ error: whoamiError.message }, { status: 401 });
  const me = whoami?.[0];
  if (!me) return NextResponse.json({ error: "No organisation." }, { status: 403 });

  let projectId: string | null = null;
  /*
    A document ceiling as well as a time budget, because the two bound different
    failures. BUDGET_MS bounds the platform's function timeout; `limit` bounds
    PEAK MEMORY. pdf.js holds a whole rendered page tree per document, and a
    56-file corpus with a 141-page manual in it will exhaust a dev server's heap
    long before 240 s elapse — measured. A caller that wants the corpus drained
    calls this repeatedly; the claim/skip-locked queue makes that safe.
  */
  let limit = Number.POSITIVE_INFINITY;
  try {
    const body = await request.json();
    if (typeof body?.projectId === "string" && body.projectId.trim()) projectId = body.projectId.trim();
    if (Number.isFinite(body?.limit) && body.limit > 0) limit = Math.floor(body.limit);
  } catch {
    /* an empty body means "drain everything I can see" */
  }

  /*
    The reaper first, and in this route rather than a cron job of its own.
    §4.2 puts it "in the same route"; the reason it must be here is identity —
    every writer in the schema is keyed on auth.uid() and service_role is
    banned, so a standalone reaper would have no principal to act as.
  */
  const { data: reaped, error: reapError } = await supabase.rpc("reap_stale_claims");
  if (reapError) {
    return NextResponse.json({ error: `Could not reap stale claims: ${reapError.message}` }, { status: 500 });
  }

  const outcomes: Outcome[] = [];
  let budgetExhausted = false;

  for (;;) {
    if (Date.now() - startedAt > BUDGET_MS || outcomes.length >= limit) {
      budgetExhausted = true;
      break;
    }

    const { data: claimedId, error: claimError } = await supabase.rpc("claim_next_document", {
      p_project_id: projectId ?? undefined,
    });
    if (claimError) {
      return NextResponse.json({ error: `Could not claim work: ${claimError.message}` }, { status: 500 });
    }
    if (!claimedId) break;                       // nothing left to do

    const documentId = claimedId as unknown as string;

    // Read the row AFTER claiming: the claim is the lock, and re-reading is how
    // this gets the filename and key without holding anything open.
    const { data: doc } = await supabase
      .from("documents")
      .select("filename, sha256, storage_key, size_bytes, status, project_id, org_id")
      .eq("id", documentId)
      .maybeSingle();

    const filename = doc?.filename ?? "(unknown)";

    /*
      THE ORG COMES FROM THE DOCUMENT, not from `karant_whoami()`.

      It was `whoami?.[0].org_id` until 2026-08-06. With an empty body this
      route drains EVERYTHING the caller can see, and `visible_project_ids()`
      spans every org they belong to — so a two-org drain would have signed
      every R2 GET with one org's prefix and looked for the other org's objects
      under it. `objectKey()` would have built a well-formed key to nothing, the
      fetch would have 404'd, and the document would have been recorded as a
      storage failure rather than as the bug it was.

      Falls back to the membership row only when the document row itself could
      not be read, which is a state the extraction branch below already refuses.
    */
    const docOrgId = doc?.org_id ?? me.org_id;

    /*
      RESUME AT EMBEDDING. DO NOT RE-EXTRACT A DOCUMENT THAT IS ALREADY CHUNKED.

      `0019` taught `claim_next_document` to claim `chunked` documents whose
      chunks are not yet embedded, so a run interrupted after chunking could be
      finished. This loop never honoured the other half: it read the row without
      `status` and sent everything through extraction.

      For a text-layer file that is wasteful. For a SCAN-ONLY file it destroys
      data, and this is the sequence:

        1. the document is claimed — it is `chunked`, with OCR chunks bought
           from a vision model
        2. it is re-extracted. There is no text layer, so extraction returns
           ZERO chunks — correctly, that is what "scan-only" means
        3. the zero-chunk branch calls `write_document_chunks(p_chunks => [])`
        4. that function opens with an unconditional
           `delete from chunks where document_id = ...`

      So pressing "process pending" on a project holding a scan-only document
      deletes the transcription it was paid to produce, reports `skipped`, and
      leaves the document exactly as claimable as before — ready to do it again.
      Measured on this corpus: 83 OCR chunks across three documents, $0.2176.

      The fix is to branch before extraction, not to defend inside
      `write_document_chunks`: an empty result is LEGITIMATE for a blank
      template on its first pass, and a guard there would break that case while
      leaving the pointless re-extraction in place.
    */
    /*
      Count the chunks the document ALREADY has. `status` cannot answer this:
      `claim_next_document` sets it to 'extracting' as the lock, so it reads
      'extracting' here every time and a status-based guard is inert.
    */
    const { count: existingChunks } = await supabase
      .from("chunks")
      .select("id", { count: "exact", head: true })
      .eq("document_id", documentId);

    if (shouldResumeAtEmbedding(existingChunks ?? 0)) {
      const { embedded, error: embedError } = await embedDocument(
        supabase, documentId, docOrgId, projectId,
      );
      outcomes.push({
        documentId, filename,
        status: embedError ? "failed" : "resumed",
        chunks: existingChunks ?? 0, embedded, embedError,
      });
      continue;
    }

    try {
      if (!doc?.sha256 || !doc.storage_key) {
        throw new UnsupportedFile("This document has no stored object to extract.");
      }
      if ((doc.size_bytes ?? 0) > MAX_EXTRACT_BYTES) {
        throw new UnsupportedFile(
          `This file is ${Math.round((doc.size_bytes ?? 0) / 1048576)} MB, above the ${MAX_EXTRACT_BYTES / 1048576} MB ` +
            "in-process limit. Large files need the streaming path, which S4 adds.",
        );
      }

      /*
        Fetched with a presigned GET rather than a public URL. The bucket has no
        public access and must not gain any — these are Thai government contract
        documents scoped per client, and a public object URL is readable by
        anyone who ever sees it.
      */
      const url = presign({ method: "GET", key: objectKey(docOrgId, doc.sha256) });
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`Storage returned ${res.status} for this object.`);

      const blob = await res.blob();
      const extracted = await extractDocument(blob, filename);

      /*
        THE PRE-UPLOAD GATES, RUN AS SOON AS THERE IS TEXT TO RUN THEM ON.

        S6 asks for cross-client contamination and infrastructure secrets to be
        caught before a document joins the corpus. This is the earliest point
        where that is possible for the file that matters: the leak this sprint
        names lives inside an .xlsx, whose text is zipped XML — a browser can
        hash it before upload, and cannot read it.

        So the bytes are already stored and nothing is searchable yet, which is
        the guarantee actually on offer. Findings are recorded BEFORE the chunks
        are written, so a document can never become searchable while its
        findings are still in flight.

        A failure here does NOT stop ingestion. A scanner that can take a
        document down is a scanner someone will disable; this one flags, and the
        flag is the product.
      */
      try {
        const { data: siblings } = await supabase
          .from("documents")
          .select("filename")
          .eq("project_id", doc.project_id);

        const findings = scanDocument({
          text: extracted.chunks.map((c) => c.text).join(String.fromCharCode(10)),
          filenames: (siblings ?? []).map((r) => (r as { filename: string }).filename),
        });

        const { error: findingError } = await supabase.rpc("record_document_findings", {
          p_document_id: documentId,
          p_findings: findings,
        });
        if (findingError) {
          console.warn(`[drain] findings not recorded for ${documentId}: ${findingError.message}`);
        }
      } catch (e) {
        console.warn(`[drain] pre-upload scan failed for ${documentId}: ${(e as Error).message}`);
      }

      /*
        CLASSIFY BEFORE WRITING CHUNKS.

        `doc_type` feeds sensitivity_for_doc_type(), and a trigger cascades that
        onto every chunk as it is inserted. Classifying afterwards would insert
        every chunk at the OLD sensitivity — 0, because the document is still
        `unclassified` — and a contract's chunks would be readable by everyone
        in the org until something happened to re-run the cascade.

        Order is the whole safety property here.
      */
      const verdict = classifyDocument({
        filename,
        kind: extracted.kind,
        text: extracted.chunks.map((c) => c.text).join("\n").slice(0, 4000),
        pageCount: extracted.pageCount ?? null,
        hasTextLayer: extracted.hasTextLayer ?? null,
      });

      const { data: appliedType } = await supabase.rpc("apply_classification", {
        p_document_id: documentId,
        p_doc_type: verdict.docType,
        p_is_fragment: verdict.isFragment,
        p_fragment_note: verdict.fragmentNote ?? undefined,
        p_blank_template: verdict.isBlankTemplate,
        p_signals: verdict.signals,
      });

      if (!extracted.chunks.length) {
        // Not a failure. A blank template genuinely has nothing to index, and
        // recording it as an error would put a red row in front of a user who
        // did nothing wrong.
        const { error } = await supabase.rpc("write_document_chunks", {
          p_document_id: documentId,
          p_chunks: [],
          p_extractor: extracted.kind,
          p_extractor_version: "v1",
          p_status: "chunked",
          p_has_text_layer: extracted.hasTextLayer ?? undefined,
        });
        if (error) throw new Error(error.message);
        outcomes.push({ documentId, filename, status: "skipped", chunks: 0, error: extracted.note });
        continue;
      }

      const { data: written, error: writeError } = await supabase.rpc("write_document_chunks", {
        p_document_id: documentId,
        p_chunks: extracted.chunks,
        p_extractor: extracted.kind,
        p_extractor_version: "v1",
        p_status: "chunked",
        p_page_count: extracted.pageCount ?? undefined,
        p_has_text_layer: extracted.hasTextLayer ?? undefined,
      });
      if (writeError) throw new Error(writeError.message);

      /*
        TYPED ROWS, AFTER THE CHUNKS AND BEFORE THE EMBEDDING.

        After the chunks, because `write_document_chunks` is what moves the
        document to `chunked` and a typed row pointing at a document still
        marked `pending` would be visible before its own source was.

        Before the embedding, because embedding is the step that can fail for
        reasons outside this document — a rate limit, a provider outage — and
        typed extraction is pure CPU over a grid already in memory. Putting the
        free, deterministic work behind the paid, flaky work would strand it for
        no reason.

        A failure here is NOT a document failure. The text is stored and
        searchable; typed rows are an additional index over it, and losing them
        must not turn a good extraction red. It is reported instead.
      */
      let typedWritten = 0;
      let typedError: string | undefined;
      const testCases = extracted.typed?.testCases ?? [];
      if (testCases.length) {
        const { data: n, error: typedErr } = await supabase.rpc("write_test_cases", {
          p_document_id: documentId,
          p_rows: testCases.map((t) => ({
            anchor: t.anchor,
            source_confidence: t.sourceConfidence,
            ref: t.ref,
            title: t.title,
            steps: t.steps,
            expected: t.expected,
            actual: t.actual,
            result: t.result,
            run_kind: t.runKind,
            run_on: t.runOn,
          })),
        });
        if (typedErr) typedError = typedErr.message;
        else typedWritten = Number(n ?? 0);
      }

      const risks = extracted.typed?.risks ?? [];
      if (risks.length) {
        const { data: n, error: riskErr } = await supabase.rpc("write_risks", {
          p_document_id: documentId,
          p_rows: risks.map((r) => ({
            anchor: r.anchor,
            source_confidence: r.sourceConfidence,
            ref: r.ref,
            category: r.category,
            description: r.description,
            likelihood: r.likelihood,
            impact: r.impact,
            mitigation: r.mitigation,
            owner: r.owner,
          })),
        });
        // Reported, never fatal: the text is stored and searchable either way.
        if (riskErr) typedError = [typedError, riskErr.message].filter(Boolean).join("; ");
        else typedWritten += Number(n ?? 0);
      }

      const corrections = extracted.typed?.corrections ?? [];
      if (corrections.length) {
        const { data: n, error: corrErr } = await supabase.rpc("write_corrections", {
          p_document_id: documentId,
          p_rows: corrections.map((r) => ({
            anchor: r.anchor,
            source_confidence: r.sourceConfidence,
            ref: r.ref,
            summary: r.summary,
            module: r.module,
            discipline: r.discipline,
            severity: r.severity,
            raised_by: r.raisedBy,
            raised_on: r.raisedOn,
            closed_on: r.closedOn,
            fix_method: r.fixMethod,
            // Always 'unknown' from extraction — no column states cause. See 0026.
            caused_by: r.causedBy,
          })),
        });
        if (corrErr) typedError = [typedError, corrErr.message].filter(Boolean).join("; ");
        else typedWritten += Number(n ?? 0);
      }

      const defects = extracted.typed?.defects ?? [];
      if (defects.length) {
        const { data: n, error: defErr } = await supabase.rpc("write_defects", {
          p_document_id: documentId,
          p_rows: defects.map((r) => ({
            anchor: r.anchor,
            source_confidence: r.sourceConfidence,
            ref: r.ref,
            summary: r.summary,
            module: r.module,
            surface: r.surface,
            priority: r.priority,
            status: r.status,
          })),
        });
        if (defErr) typedError = [typedError, defErr.message].filter(Boolean).join("; ");
        else typedWritten += Number(n ?? 0);
      }

      /*
        CAPTIONING — WIRED, AND FED NOTHING UNTIL AZURE IS CONFIGURED.

        `captionDocumentImages` runs the free cascade, gates each survivor
        against the project's spend cap BEFORE calling the model, and meters
        what it spent afterwards. All of that is exercised by
        `npm run caption-run-checks` against the real gate and the real ledger.

        What it has no source for is the IMAGES. PHASE-1 §7 step 9 is explicit
        that figures come from Azure DI's `output=figures` on the Analyze call,
        and that lifting the one-image-per-page XObject instead is forbidden —
        on the ทุ่นทะเล TOR that image sits at y-offset 502.4 under a clip path,
        so an XObject-derived bbox is wrong by more than half a page.

        So this passes an empty list and no-ops. It is wired anyway rather than
        left for later, because then the only thing missing is the figure
        source, and it is missing in ONE named place instead of being
        rediscovered by whoever picks S4 up.
      */
      const figures: CandidateImage[] = [];
      let captionResult: Awaited<ReturnType<typeof captionDocumentImages>> | null = null;
      if (figures.length) {
        captionResult = await captionDocumentImages({
          supabase,
          documentId,
          orgId: docOrgId,
          projectId,
          images: figures,
          modelId: "claude-haiku-4-5",
        });
      }

      /*
        EMBEDDING IS A SEPARATE STEP AND A SEPARATE FAILURE.

        The text is already stored and already useful — the lexical leg of
        search_chunks() works on `text_seg` with no vector at all. So a Workers
        AI outage, or the daily Neuron budget running out, must NOT undo a good
        extraction. On failure the document stays `chunked`, which is honest:
        searchable lexically, not yet dense, and picked up by the next drain.
      */
      const embedded = await embedDocument(supabase, documentId, docOrgId, projectId);

      outcomes.push({
        documentId,
        filename,
        status: "chunked",
        chunks: Number(written ?? 0),
        embedded: embedded.embedded,
        embedError: embedded.error,
        typedRows: typedWritten || undefined,
        captioned: captionResult?.captioned,
        captionSpendRefused: captionResult?.spendRefused || undefined,
        typedError,
        docType: (appliedType as string | null) ?? undefined,
        classifiedBy: verdict.signals[0],
      });
    } catch (err) {
      /*
        The claim is released and the reason recorded, so the next drain can
        retry — up to the attempt ceiling, after which the document stops being
        reclaimed. A file that reliably kills its worker would otherwise consume
        every drain forever while real work waits behind it.
      */
      const message = err instanceof Error ? err.message : String(err);
      await supabase.rpc("fail_document_extraction", { p_document_id: documentId, p_error: message });
      outcomes.push({ documentId, filename, status: "failed", error: message });
    }
  }

  const { data: backlog } = await supabase.rpc("extraction_backlog", {
    p_project_id: projectId ?? undefined,
  });

  return NextResponse.json({
    ok: true,
    elapsedMs: Date.now() - startedAt,
    reaped: Number(reaped ?? 0),
    processed: outcomes.length,
    chunked: outcomes.filter((o) => o.status === "chunked").length,
    failed: outcomes.filter((o) => o.status === "failed").length,
    skipped: outcomes.filter((o) => o.status === "skipped").length,
    // True when work remains — the caller should drain again rather than
    // assuming one invocation finished the project.
    budgetExhausted,
    backlog: backlog?.[0] ?? null,
    outcomes,
  });
}
