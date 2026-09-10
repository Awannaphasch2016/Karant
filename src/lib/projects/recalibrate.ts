import "server-only";
import type { Ctx } from "@/lib/api/ctx";
import { embedBatch, packByTokens } from "@/lib/embed/workers-ai";
import { scanDocument } from "@/lib/ingest/scan";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Translate } from "@/lib/i18n/dictionary";

/**
 * Bring a project — or one document in it — back into a known-good state, on
 * demand. The ONE DOOR module (docs/adr/0006-one-door.md), lifted from
 * `app/(app)/projects/[id]/recalibrate-action.ts` on 2026-08-21; the thin
 * actions there and the `/api/v1/projects/.../recalibrate` routes both call
 * it. Embedding is METERED — `embedBatch` writes `usage_ledger` exactly as it
 * did from the action; nothing about that moved.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS ALONGSIDE THE DRAIN
 * ---------------------------------------------------------------------------
 *
 * Two things go stale without anything failing loudly:
 *
 *   - a document re-uploaded after its chunks were written
 *   - an admin changing the model, which changes nothing already stored
 *
 * And a third, found on 2026-08-03 and the reason this is a separate action
 * rather than another drain button: **the drain can report success it did not
 * earn.** Five documents sat at `chunked` with every chunk unembedded,
 * `attempts 0`, no error — while `claim_next_document` happily returned all
 * three when asked directly and the embedder answered HTTP 200. The work never
 * ran and nothing said so. Four presses of this button embedded 1,825 chunks
 * that the drain had reported as done.
 *
 * So this does the work IN THE ACTION and returns what it actually did. Every
 * number below is counted after the write, not predicted before it. An error is
 * returned, never swallowed — a re-scan that silently does nothing is the bug it
 * exists to fix.
 *
 * ---------------------------------------------------------------------------
 * TWO SCOPES, ONE BODY
 * ---------------------------------------------------------------------------
 *
 * `recalibrate(projectId)` for the whole project, `recalibrateDocument(id)` for
 * a single row. The per-row form exists because the project-wide one is bounded:
 * on a large corpus the one file someone actually re-uploaded can sit behind
 * several hundred chunks of unrelated backlog, and pressing a button four times
 * hoping to reach it is not a workflow. Both call the same two helpers, so the
 * two cannot drift into reporting different things.
 */

type Db = SupabaseClient<Database>;

export type RecalibrateResult = {
  ok: boolean;
  /** Chunks that had no vector before this ran, within the bound below. */
  needed: number;
  embedded: number;
  /** Counted after the writes, across the whole scope — never `needed - embedded`. */
  remaining: number | null;
  documentsScanned: number;
  findings: number;
  message: string;
};

/**
 * Bounded per call, deliberately.
 *
 * A whole project can be tens of thousands of chunks, and one request that tries
 * all of them is the failure this replaces. The result reports what is left so a
 * second press is an informed choice rather than a guess.
 */
const MAX_CHUNKS = 600;

/* ------------------------------------------------------------------ helpers */

type EmbedOutcome =
  | { ok: true; needed: number; embedded: number }
  | { ok: false; needed: number; embedded: number; message: string };

async function embedPending(
  t: Translate,
  supabase: Db,
  scope: { projectId: string; documentId?: string },
): Promise<EmbedOutcome> {
  let q = supabase
    .from("chunks")
    .select("id, document_id, ordinal, text")
    .eq("project_id", scope.projectId)
    .is("embedding", null);
  if (scope.documentId) q = q.eq("document_id", scope.documentId);

  const { data: pending, error } = await q.order("id", { ascending: true }).limit(MAX_CHUNKS);
  if (error)
    return {
      ok: false,
      needed: 0,
      embedded: 0,
      message: t("act.recal.chunksUnreadable", { error: error.message }),
    };

  const needed = pending?.length ?? 0;
  let embedded = 0;
  if (needed === 0) return { ok: true, needed, embedded };

  const byDoc = new Map<string, { ordinal: number; text: string }[]>();
  for (const c of pending!) {
    const k = c.document_id as string;
    byDoc.set(k, [...(byDoc.get(k) ?? []), { ordinal: c.ordinal as number, text: (c.text as string) ?? "" }]);
  }

  for (const [documentId, rows] of byDoc) {
    const packed = packByTokens(rows.map((r) => r.text));
    let cursor = 0;
    for (const texts of packed) {
      const batch = rows.slice(cursor, cursor + texts.length);
      cursor += texts.length;

      const result = await embedBatch(texts);
      if (!result.ok) {
        /*
          Stop and SAY SO, keeping what landed. The alternative — carrying on and
          reporting a total — is how a partially embedded project comes to look
          finished.
        */
        return {
          ok: false,
          needed,
          embedded,
          message: t("act.recal.embedStopped", { count: embedded, error: result.error }),
        };
      }

      const { error: writeErr } = await supabase.rpc("write_chunk_embeddings", {
        p_document_id: documentId,
        p_embeddings: batch.map((r, n) => ({ ordinal: r.ordinal, embedding: result.vectors[n] })),
        p_model: result.model,
      });
      if (writeErr) {
        return {
          ok: false,
          needed,
          embedded,
          message: t("act.recal.writeFailed", { count: embedded, error: writeErr.message }),
        };
      }
      embedded += batch.length;
    }
  }

  return { ok: true, needed, embedded };
}

/*
  Re-scanned because a re-uploaded file can carry another client's material or a
  live share link that the previous version did not. The findings for a document
  are REPLACED, so a problem that has been fixed stops being reported — a stale
  warning is how people learn to ignore warnings.

  `filenames` is always the WHOLE project's, even when scanning one document: the
  contamination gate discriminates by comparing identifiers in the text against
  the names of the files this project is made of. Pass one filename and every
  project code in the corpus reads as foreign.
*/
async function rescan(
  t: Translate,
  supabase: Db,
  docs: { id: string; filename: string }[],
  filenames: string[],
): Promise<{ ok: boolean; scanned: number; findings: number; message?: string }> {
  let scanned = 0;
  let findings = 0;
  for (const d of docs) {
    const { data: chunkRows } = await supabase
      .from("chunks")
      .select("text")
      .eq("document_id", d.id)
      .limit(2000);
    const text = (chunkRows ?? []).map((c) => (c.text as string) ?? "").join("\n");
    if (!text.trim()) continue;

    const found = scanDocument({ text, filenames });
    const { error } = await supabase.rpc("record_document_findings", {
      p_document_id: d.id,
      p_findings: found,
    });
    if (error)
      return {
        ok: false,
        scanned,
        findings,
        message: t("act.recal.rescanStopped", { filename: d.filename, error: error.message }),
      };
    scanned++;
    findings += found.length;
  }
  return { ok: true, scanned, findings };
}

/**
 * COUNT THE BACKLOG, DO NOT SUBTRACT IT.
 *
 * This used to report `needed - embedded`, and `needed` is capped at MAX_CHUNKS.
 * So a press that embedded a full batch always reported nothing left — measured
 * on 2026-08-03: "600 chunk(s) embedded", no press-again, 1,225 chunks still
 * without a vector. A bounded read reported as a total is the same
 * silent-truncation bug this action was written to replace.
 */
async function countUnembedded(
  supabase: Db,
  scope: { projectId: string; documentId?: string },
): Promise<number | null> {
  let q = supabase
    .from("chunks")
    .select("id", { count: "exact", head: true })
    .eq("project_id", scope.projectId)
    .is("embedding", null);
  if (scope.documentId) q = q.eq("document_id", scope.documentId);
  const { count, error } = await q;
  return error ? null : (count ?? 0);
}

function describe(
  t: Translate,
  r: Omit<RecalibrateResult, "message" | "ok">,
  oneDocument: boolean,
): string {
  const left =
    r.remaining === null
      ? t("act.recal.remainingUnknown")
      : r.remaining > 0
        ? t("act.recal.remaining", { count: r.remaining })
        : "";
  /*
    `rescan` skips a document with no extracted text, so a single-document run
    can legitimately scan nothing. Saying "re-scanned" there would claim a check
    that never ran on a file that is very likely the one worth looking at.
  */
  const scanned = oneDocument
    ? r.documentsScanned > 0
      ? t("act.recal.rescanned")
      : t("act.recal.notRescanned")
    : t("act.recal.documentsRescanned", { count: r.documentsScanned });
  return (
    t("act.recal.summary", {
      embedded: r.embedded,
      left,
      scanned,
      findings: r.findings,
    }) + (r.needed === 0 && r.remaining === 0 ? t("act.recal.alreadyEmbedded") : "")
  );
}

/* ------------------------------------------------------------- whole project */

export async function recalibrate(ctx: Ctx, projectId: string): Promise<RecalibrateResult> {
  const { supabase, t } = ctx;

  const fail = (message: string): RecalibrateResult => ({
    ok: false, needed: 0, embedded: 0, remaining: null, documentsScanned: 0, findings: 0, message,
  });

  /*
    RLS decides. A project the caller cannot see returns no rows and this reports
    nothing to do — the same answer a project with nothing to do gives, which is
    correct: neither tells the caller whether it exists.
  */
  const { data: docs, error: docErr } = await supabase
    .from("documents")
    .select("id, filename")
    .eq("project_id", projectId);
  if (docErr) return fail(t("act.recal.projectUnreadable", { error: docErr.message }));
  if (!docs?.length) {
    return {
      ok: true,
      needed: 0,
      embedded: 0,
      remaining: 0,
      documentsScanned: 0,
      findings: 0,
      message: t("act.recal.nothing"),
    };
  }

  const rows = docs.map((d) => ({ id: d.id as string, filename: d.filename as string }));
  const filenames = rows.map((d) => d.filename);

  const emb = await embedPending(t, supabase, { projectId });
  if (!emb.ok) {
    return { ok: false, needed: emb.needed, embedded: emb.embedded, remaining: null, documentsScanned: 0, findings: 0, message: emb.message };
  }

  const scan = await rescan(t, supabase, rows, filenames);
  if (!scan.ok) {
    return { ok: false, needed: emb.needed, embedded: emb.embedded, remaining: null, documentsScanned: scan.scanned, findings: scan.findings, message: scan.message! };
  }

  ctx.revalidate(`/projects/${projectId}`);

  const remaining = await countUnembedded(supabase, { projectId });
  const body = { needed: emb.needed, embedded: emb.embedded, remaining, documentsScanned: scan.scanned, findings: scan.findings };
  return { ok: true, ...body, message: describe(t, body, false) };
}

/* ------------------------------------------------------------- one document */

export async function recalibrateDocument(ctx: Ctx, documentId: string): Promise<RecalibrateResult> {
  const { supabase, t } = ctx;

  const fail = (message: string): RecalibrateResult => ({
    ok: false, needed: 0, embedded: 0, remaining: null, documentsScanned: 0, findings: 0, message,
  });

  const { data: doc, error: docErr } = await supabase
    .from("documents")
    .select("id, filename, project_id")
    .eq("id", documentId)
    .maybeSingle();
  if (docErr) return fail(t("act.recal.documentUnreadable", { error: docErr.message }));
  /*
    Not "not found" — RLS refuses by returning zero rows, so this sentence has to
    be true whether the document is absent or merely invisible to the caller.
  */
  if (!doc) return fail(t("act.recal.documentUnavailable"));

  const projectId = doc.project_id as string;

  // The discriminator is the project's filenames, not this one's. See `rescan`.
  const { data: siblings, error: sibErr } = await supabase
    .from("documents")
    .select("filename")
    .eq("project_id", projectId);
  if (sibErr) return fail(t("act.recal.siblingsUnreadable", { error: sibErr.message }));
  const filenames = (siblings ?? []).map((d) => d.filename as string);

  const emb = await embedPending(t, supabase, { projectId, documentId });
  if (!emb.ok) {
    return { ok: false, needed: emb.needed, embedded: emb.embedded, remaining: null, documentsScanned: 0, findings: 0, message: emb.message };
  }

  const scan = await rescan(t, supabase, [{ id: documentId, filename: doc.filename as string }], filenames);
  if (!scan.ok) {
    return { ok: false, needed: emb.needed, embedded: emb.embedded, remaining: null, documentsScanned: scan.scanned, findings: scan.findings, message: scan.message! };
  }

  ctx.revalidate(`/projects/${projectId}`);

  const remaining = await countUnembedded(supabase, { projectId, documentId });
  const body = { needed: emb.needed, embedded: emb.embedded, remaining, documentsScanned: scan.scanned, findings: scan.findings };
  return { ok: true, ...body, message: describe(t, body, true) };
}
