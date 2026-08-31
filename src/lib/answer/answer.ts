import type { SupabaseClient } from "@supabase/supabase-js";
import { callModel, type ResponseBlock } from "../ai/client.ts";
import { estimateStationUsd } from "../factory/spend-estimate.ts";
import { spendAuthorize, requestScopedUsageKey } from "../usage/authorize.ts";

import { classify, type CoverageRow, type DocTypeLabel, type Verdict } from "./gate.ts";
import { validateCitations, type RetrievedChunk, type DroppedCitation, type ValidCitation, type RawCitation } from "./cite.ts";
import { citationsFromQuotes, stripQuoteMarkers, QUOTE_INSTRUCTION } from "./quote-fallback.ts";
import { requiredDocTypesFor, type Trigger } from "./router.ts";
import { findModel } from "../ai/client.ts";

/**
 * The answer contract, end to end.
 *
 * ---------------------------------------------------------------------------
 * THREE STATES, NEVER TWO
 * ---------------------------------------------------------------------------
 *
 *   - **answered** — the documents state it. Prose plus citations that resolve
 *   - **silent**   — relevant documents ARE indexed and do not address it
 *   - **absent**   — what would answer was never uploaded. Names the document
 *
 * A system with only "answered" and "not answered" collapses the last two, and
 * that collapse is the failure this product exists to prevent: reporting the
 * absence of a clause as the absence of an obligation. "The contract does not
 * mention penalties" and "we do not have the contract" are opposite advice.
 *
 * ---------------------------------------------------------------------------
 * THE ORDER IS THE CONTRACT
 * ---------------------------------------------------------------------------
 *
 *   gate -> retrieve -> generate -> validate
 *
 * Each step can only refuse while it is still cheap and still honest. The gate
 * runs BEFORE retrieval because a system that searches first always finds
 * something plausible to answer from. Validation runs AFTER generation because
 * a citation cannot be checked before it exists.
 */

export type AnswerResult =
  | {
      state: "answered";
      prose: string;
      /**
       * How many reader-attached files joined the evidence.
       *
       * Provenance, not diagnostics. An answer partly resting on a file only the
       * asker can see is a different object from one resting entirely on the
       * project — their colleagues cannot reproduce it — and the reader has to be
       * able to tell which they are holding.
       */
      attachmentsUsed: number;
      citations: ValidCitation[];
      dropped: DroppedCitation[];
      /** Sentences with no surviving citation. S5: every factual sentence carries one. */
      uncited: string[];
      /**
       * Where the citations came from.
       *
       * `native` carries character offsets and can highlight an exact span.
       * `quoted-spans` resolves to the chunk only — the safety property is the
       * same, the precision is not, and a viewer must not claim an offset it
       * does not have.
       */
      citationSource: "native" | "quoted-spans";
      /**
       * Refusals that were overridden because this was a demo. Empty in normal
       * operation; the UI must shout when it is not.
       */
      demoRelaxed?: string[];
      evidence: RetrievedChunk[];
      model: string;
      usd?: number;
    }
  | {
      state: "silent";
      sentence: string;
      attachmentsUsed: number;
      evidence: RetrievedChunk[];
      /** Present when the model DID quote and every span failed validation. */
      dropped?: DroppedCitation[];
    }
  | { state: "absent"; sentence: string; verdict: Verdict }
  | { state: "pending"; sentence: string; verdict: Verdict }
  | { state: "failed"; sentence: string; error: string };

/*
  THE FRAMING IS DELIBERATELY BROAD, AND THE FIRST VERSION WAS NOT.

  It opened "You answer questions about Thai government software-delivery
  documents", and a live run refused a perfectly good question because the
  retrieved evidence was TEST CASES — the model decided those were not
  "government software-delivery documents" and asked for a contract instead.

  Test cases, risk registers, meeting records and manuals are exactly what a
  software house delivers. A prompt that names only contracts teaches the model
  to refuse most of the corpus, and an over-refusing answer path is as useless
  as an over-answering one while looking much more responsible.

  The language instruction is also stated twice, because the same run answered
  entirely in Thai when the question was Thai. The interface is English; the
  quotes are Thai. That distinction has to survive a Thai question.
*/
/**
 * The prose language of an answer, chosen by the reader.
 *
 * `auto` answers in the language the question was asked in. It is NOT the
 * default: English is, because the whole interface is English and a Thai answer
 * in an English screen surprised a live run. `auto` exists because a Thai
 * project manager reading a Thai contract should be able to get a Thai answer
 * without leaving the product.
 *
 * WHAT NEVER CHANGES, WHICHEVER IS PICKED: a quotation is reproduced verbatim in
 * the document's own language, and so is a filename. Translating a quoted clause
 * would destroy the one thing this product sells — the reader's ability to match
 * what is on screen against what is on their disk — and `cite.ts` would drop the
 * citation anyway, because a translated span is not present in the passage it
 * claims to come from. Every branch below repeats that instruction rather than
 * relying on the shared paragraph, because the failure is silent.
 */
export type OutputLanguage = "en" | "th" | "auto";

const LANGUAGE_RULE: Record<OutputLanguage, string[]> = {
  en: [
    "ANSWER IN ENGLISH — even when the question is asked in Thai. Quote the",
    "documents in their original Thai, verbatim, and never translate a quoted",
    "clause or a filename: the reader has to match them against what is on their",
    "own disk. English prose, Thai quotations.",
  ],
  th: [
    "ANSWER IN THAI. The reader has asked for Thai prose. Quote the documents",
    "verbatim in their original language and never translate, re-spell or tidy a",
    "quoted clause or a filename — a quotation is evidence, not prose, and it must",
    "match the file on the reader's disk character for character.",
  ],
  auto: [
    "ANSWER IN THE LANGUAGE THE QUESTION WAS ASKED IN — Thai question, Thai prose;",
    "English question, English prose. Whichever you choose, quote the documents",
    "verbatim in their original language and never translate, re-spell or tidy a",
    "quoted clause or a filename: a quotation is evidence and must match the file",
    "on the reader's disk character for character.",
  ],
};

const systemFor = (language: OutputLanguage) => [
  "You answer questions about a software house's delivery documents for Thai",
  "government projects. That includes contracts and statements of work, and",
  "equally: test cases and test reports, risk registers, defect and correction",
  "logs, meeting records, project plans, manuals, backup and configuration",
  "records. All of it is legitimate evidence. Do not ask for a contract when",
  "the question can be answered from what you were given.",
  "",
  ...LANGUAGE_RULE[language],
  "",
  "Every factual sentence must rest on a cited document. If the documents",
  "provided do not answer the question, say so plainly and stop.",
  "Do not reason from general knowledge of how such projects usually work: an",
  "answer that sounds right and is not in these documents is the worst thing",
  "you can produce here.",
  "",
  "Be brief. A clause and its consequence, not an essay.",
  "",
  /*
    Asked for on EVERY transport, not only the one that needs it.

    Native citations are the better signal where they exist, and the guillemets
    cost a few characters where they do not. Making the prompt conditional would
    mean the answer's shape changed with the route — so a bug reproducible on
    OpenRouter would vanish on Anthropic for reasons unrelated to the bug.
  */
  QUOTE_INSTRUCTION,
].join("\n");

/**
 * Split prose into sentences well enough to spot an uncited claim.
 *
 * Deliberately crude. This is not linguistics — it exists so the caller can see
 * that three sentences carry citations and a fourth does not, which is a
 * question worth raising even when the boundaries are imperfect.
 */
function sentences(prose: string): string[] {
  return prose
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12);
}

export async function answerQuestion(args: {
  supabase: SupabaseClient;
  projectIds: readonly string[];
  question: string;
  modelId: string;
  /**
   * Document types this question would have to rest on — see `gate.ts`.
   *
   * OMIT IT AND THEY ARE DERIVED, which is the point. This used to default to
   * `[]`, and because nothing in the system computed a value, every caller got
   * the default and every commercial question was treated as non-commercial. A
   * project holding no contract answered "nothing is missing" about penalties.
   *
   * Passing `[]` explicitly still means "decided: none". Omitting it now means
   * "decide for me" rather than "assume nothing".
   */
  requiredDocTypes?: readonly string[];
  /** Retrieval, injected so the answer path is testable without a corpus. */
  retrieve: (q: string) => Promise<{ chunks: RetrievedChunk[] }>;
  /**
   * DEMO MODE — answer even when the contract says refuse.
   *
   * Relaxes exactly two refusals: the coverage gate, and the rule that an
   * answer with no surviving citation is not an answer. Nothing else changes —
   * retrieval still runs, citations are still validated, and a fabricated quote
   * is still dropped. What you lose is the REFUSAL, not the checking.
   *
   * This exists because a demo of a product whose best output is "that document
   * was never uploaded" is a hard demo to give. It is not a feature of the
   * product; it is a way of showing the product.
   *
   * The caller is responsible for refusing to set it in production, and
   * `ask-action.ts` does that from the SERVER's own environment rather than
   * from anything the browser sends. A flag named `NEXT_PUBLIC_*` is visible to
   * the client and trivially forged, so it may decide what a button LOOKS like
   * and must never decide what the server DOES.
   */
  demoMode?: boolean;
  /**
   * Prose language for the answer. Defaults to English — the interface is
   * English, and a live run answering entirely in Thai to a Thai question is
   * what put the instruction in the prompt twice. Quotations are never
   * translated whichever is chosen; see `LANGUAGE_RULE`.
   */
  language?: OutputLanguage;
  /**
   * Files the reader attached to THIS question. Reference material, not corpus.
   *
   * They join the evidence and may be quoted — someone who supplies a document
   * is entitled to have it read — but they are labelled as attached everywhere
   * they appear, carry no document to open, and do NOT satisfy the coverage
   * gate. Attaching a contract to one question does not upload it: the next
   * person to ask still cannot see it, so the gate's refusal, which names the
   * file and says to upload it, remains the outcome that helps everyone.
   * See `attach-action.ts`.
   */
  attachments?: { name: string; text: string }[];
  /**
   * WHO PAYS FOR THIS ANSWER, AND WHERE THE DOLLAR IS RECORDED. 0074, #93.
   *
   * Required. Until 2026-08-31 this path called a paid model at the bottom of
   * this function, asked no ceiling and wrote NO LEDGER ROW AT ALL — and
   * because `spend_gate` computes headroom by SUMMING `usage_ledger`, the
   * missing rows did not merely under-count: they made every org's
   * `generation` cap read HIGH for every OTHER caller, permanently, erring in
   * the permissive direction with nothing surfacing it.
   *
   * It is an argument rather than something derived here because this module
   * is deliberately ignorant of who is calling — `ask.ts` holds the Ctx and
   * the org.
   */
  spend: { orgId: string; projectId: string | null };
  deps?: { call?: typeof callModel; loadTriggers?: () => Promise<Trigger[]> };
}): Promise<AnswerResult> {
  const { supabase, projectIds, question, modelId, retrieve, deps } = args;
  const call = deps?.call ?? callModel;

  // --- 0. what does this question rest on? ----------------------------------
  let requiredDocTypes: readonly string[];
  if (args.requiredDocTypes) {
    requiredDocTypes = args.requiredDocTypes;
  } else {
    const load = deps?.loadTriggers ?? (async () => {
      const { data, error } = await supabase
        .from("question_triggers")
        .select("term, lang, doc_type");
      if (error) throw new Error(error.message);
      return (data ?? []) as Trigger[];
    });
    try {
      requiredDocTypes = requiredDocTypesFor(question, await load());
    } catch (e) {
      /*
        NO VOCABULARY MEANS NO IDEA WHETHER THIS IS A COMMERCIAL QUESTION, and
        the honest response to that is the same as an unreachable gate. Falling
        back to `[]` would look like it worked while quietly restoring the exact
        bug this step exists to close.
      */
      const sentence =
        "I cannot answer this: the question vocabulary could not be loaded, so I do not know " +
        `whether this question depends on a document you may not have uploaded (${(e as Error).message}). ` +
        "Refusing rather than guessing.";
      return {
        state: "pending",
        sentence,
        verdict: { state: "pending", reason: "gate_unavailable", sentence, missingFiles: [] },
      };
    }
  }

  // --- 1. the gate, before anything is searched -----------------------------
  const rows: CoverageRow[] = [];
  for (const projectId of projectIds) {
    const { data, error } = await supabase.rpc("coverage_gate", {
      p_project_id: projectId,
      p_needs_commercial: requiredDocTypes.length > 0,
    });
    if (error) {
      /*
        A gate that cannot be reached REFUSES. Failing open here means answering
        a commercial question with no idea whether the contract is in the corpus.
        The database's message goes into the sentence rather than a stray field —
        `pending` has one shape, and widening it for an error path would make
        every consumer handle a variant that exists for one branch.
      */
      const sentence =
        "I cannot answer this: the coverage check could not be reached, so I do not know " +
        `whether these documents would answer it (${error.message}). Refusing rather than guessing.`;
      return {
        state: "pending",
        sentence,
        verdict: { state: "pending", reason: "gate_unavailable", sentence, missingFiles: [] },
      };
    }
    if (data?.[0]) rows.push(data[0] as CoverageRow);
  }

  if (!rows.length) {
    return {
      state: "pending",
      sentence: "I cannot answer this: no project was resolved for the question.",
      verdict: { state: "pending", reason: "gate_empty", sentence: "", missingFiles: [] },
    };
  }

  /*
    ACROSS PROJECTS, A TYPE IS ABSENT ONLY IF IT IS ABSENT EVERYWHERE.

    S5 asks that "what does DMCR always require of us?" draw on both DMCR
    projects. If one holds the contract and the other does not, the question is
    answerable — refusing because SOME project lacks it would make every
    cross-project question fail as soon as the corpus was uneven, which is the
    normal condition of a real corpus.
  */
  const absentEverywhere = requiredDocTypes.filter((t) =>
    rows.every((r) => (r.absent_doc_types ?? []).includes(t)));

  let labels: DocTypeLabel[] = [];
  if (absentEverywhere.length) {
    const { data } = await supabase
      .from("doc_type_labels")
      .select("doc_type, label_en, label_th")
      .in("doc_type", absentEverywhere as string[]);
    labels = (data ?? []) as DocTypeLabel[];
  }

  /*
    Classified against the WORST row, so one unready project cannot be hidden by
    a ready one. `absent_doc_types` is replaced with the intersection computed
    above — the per-project value would refuse a question another project can
    answer.
  */
  const worst = rows.find((r) => r.reason !== "ok") ?? rows[0];
  const verdict = classify(
    { ...worst, absent_doc_types: absentEverywhere },
    { requiredDocTypes, labels },
  );

  /*
    The gate refuses here — unless this is a demo, in which case the refusal is
    recorded on the result and the answer proceeds. `demoRelaxed` travels all
    the way to the screen, so an answer that would have been a refusal can never
    be mistaken for one that passed.
  */
  const demoRelaxed: string[] = [];
  if (verdict.state === "absent" || verdict.state === "pending") {
    if (!args.demoMode) {
      return verdict.state === "absent"
        ? { state: "absent", sentence: verdict.sentence, verdict }
        : { state: "pending", sentence: verdict.sentence, verdict };
    }
    demoRelaxed.push(verdict.sentence);
  }

  // --- 2. retrieval ---------------------------------------------------------
  const retrieved = await retrieve(question);

  /*
    ATTACHMENTS JOIN THE EVIDENCE, MARKED.

    `anchor_kind: "attachment"` is what the rest of the system reads to tell them
    apart — the citation list renders them without a link to the viewer, because
    there is no indexed document to open. `document_id` is empty for the same
    reason: a link built from it would 404, and an unresolvable citation is
    dropped rather than rendered.

    Appended, not prepended: a per-document cap and an RRF ranking decided the
    order of the corpus passages, and inserting an unranked block at the front
    would quietly outrank all of them.
  */
  const attached = (args.attachments ?? [])
    .filter((a) => a.text.trim())
    .map((a, i) => ({
      id: `attached:${i}`,
      document_id: "",
      filename: a.name,
      text: a.text,
      citable: true,
      anchor_kind: "attachment",
      page_index: null,
    }));

  const chunks = [...retrieved.chunks, ...attached];

  /*
    SILENT, NOT ABSENT. The corpus is here and searchable; it simply does not
    address this. Saying "no document was uploaded" would send someone hunting
    for a file that is already on the shelf.
  */
  if (!chunks.length) {
    return {
      state: "silent",
      sentence:
        "The documents in scope are indexed and do not address this. Nothing is missing — they are silent on it.",
      attachmentsUsed: attached.length,
      evidence: [],
    };
  }

  /*
    --- 3. generation ------------------------------------------------------

    HOW THE EVIDENCE IS ATTACHED DEPENDS ON THE ROUTE, AND THAT IS MEASURED.

    On the Anthropic API, `document` content blocks with `citations: { enabled:
    true }` are the right answer: the API returns the spans it used, which is
    provenance rather than a claim about provenance.

    Through OpenRouter's Anthropic-shaped endpoint they are FLATTENED INTO THE
    USER MESSAGE. Measured 2026-08-03, and the model said so itself: asked about
    test cases with eight documents attached, it replied "you have not provided
    any delivery documents… what you have pasted is part of your question, not
    part of my source material." It read the text and refused, correctly, because
    as far as it could tell nobody had given it any sources.

    So on that route the evidence is sent as EXPLICITLY LABELLED TEXT instead.
    The model is told what it is looking at, which is the thing the flattening
    destroyed. Provenance then comes from the quoted spans — see
    `quote-fallback.ts`.

    Chosen by provider rather than by trying both: sending documents twice would
    double the input tokens on every answer to hedge a question that has already
    been measured.
  */
  const supportsDocuments = findModel(modelId)?.provider === "anthropic";

  const content = supportsDocuments
    ? [
        ...chunks.map((c) => ({
          type: "document" as const,
          source: { type: "text" as const, media_type: "text/plain" as const, data: c.text },
          /*
            The title is what the model echoes back as `document_title`, so the
            attached marker has to live in it — no other field on a citation
            carries anything the reader will see.
          */
          title:
            c.anchor_kind === "attachment"
              ? `${c.filename} (attached by the reader — not a project document)`
              : c.filename,
          citations: { enabled: true },
        })),
        { type: "text" as const, text: question },
      ]
    : [{
        type: "text" as const,
        text: [
          "SOURCE DOCUMENTS. These are extracts from the project's own files,",
          "retrieved for this question. They are your source material — not part",
          "of the question, and not pasted by the user.",
          "",
          ...(attached.length
            ? [
                "Some entries below are marked ATTACHED BY THE READER. Those are files",
                "supplied with this question and are NOT part of the indexed project.",
                "Use them, and quote them if they answer the question — but say plainly",
                "when a point rests on an attached file rather than on the project's own",
                "documents. The reader's colleagues cannot see an attachment.",
                "",
              ]
            : []),
          ...chunks.map((c, i) => [
            `--- [${i + 1}] ${c.filename}` +
              (c.page_index != null ? `, page ${c.page_index + 1}` : "") +
              (c.anchor_kind === "attachment"
                ? " (ATTACHED BY THE READER — not a project document)"
                : "") + " ---",
            c.text,
            "",
          ].join("\n")),
          "--- END OF SOURCE DOCUMENTS ---",
          "",
          "QUESTION:",
          question,
        ].join("\n"),
      }];

  /*
    ---------------------------------------------------------------------------
    THE GATE, BEFORE THE VENDOR. 0074, closing #93.
    ---------------------------------------------------------------------------

    The coverage gate above decides whether the DOCUMENTS can answer. This one
    decides whether the ORG can afford to ask. They are two gates because they
    are two questions, and the second one did not exist here at all.

    An unpriceable model REFUSES rather than proceeding ungated: a zero
    estimate passes every cap, which is a gate that never fires.
  */
  const system = systemFor(args.language ?? "en");
  const priced = findModel(modelId);
  let estimate: number;
  try {
    estimate = estimateStationUsd(system.length + JSON.stringify(content).length, 1500, priced?.pricing);
  } catch (e) {
    const sentence =
      "I cannot answer this: the cost of the call could not be estimated, so the spend ceiling " +
      `cannot be applied (${e instanceof Error ? e.message : String(e)}). Refusing rather than spending ungated.`;
    return { state: "failed", sentence, error: sentence };
  }

  /*
    THE KEY IS REQUEST-SCOPED, and `requestScopedUsageKey` explains why at
    length: /ask persists nothing before it calls, so there is no resumption to
    protect, and a CONTENT hash would be worse than random — two readers asking
    the same question would collide and the second purchase would be recorded
    as `charged: false`, UNDER-counting spend in exactly the direction #93 was
    filed about.
  */
  const spendKey = requestScopedUsageKey("ask");
  const auth = await spendAuthorize({
    client: supabase,
    orgId: args.spend.orgId,
    kind: "generation",
    estimatedUsd: estimate,
    idempotencyKey: spendKey,
    projectId: args.spend.projectId,
  });
  if (!auth.ok) {
    /*
      FAIL CLOSED, and say which. `pending` is the state for "I could not
      establish whether I may answer" — the same state an unreachable coverage
      gate produces, and for the same reason.
    */
    const sentence = auth.kind === "unavailable"
      ? "I cannot answer this: the spend ceiling could not be read, so I do not know whether this " +
        `question may be paid for (${auth.message}). Refusing rather than spending blind.`
      : `I cannot answer this: it would exceed the spend ceiling for this project (${auth.reason}). ` +
        "An administrator can raise the cap.";
    return {
      state: "pending",
      sentence,
      verdict: { state: "pending", reason: "spend_refused", sentence, missingFiles: [] },
    };
  }

  const result = await call({
    modelId,
    system,
    maxTokens: 1500,
    messages: [{ role: "user", content }] as never,
    authorizationId: auth.authorizationId,
  });

  /*
    METERED HERE, NOT AT THE BOTTOM. The money is gone the moment `call`
    returns, and the states below include two — `silent` and `failed` — that do
    not carry a cost field at all. Recording after the branching would leave a
    refused-but-paid-for answer invisible to every future gate call.

    A failed call is NOT metered: no vendor response means no reported cost,
    and `record_usage` would write a $0 row that consumed the reservation while
    saying nothing. The reservation is simply left to expire, which is the
    conservative direction — the org is refused work it could afford for at
    most thirty minutes.
  */
  if (!result.ok) {
    return { state: "failed", sentence: "The answer could not be generated.", error: result.error };
  }

  /*
    The RPC directly, not `recordUsage` from `ledger.ts` — that module carries
    `import "server-only"`, and this one is loaded by `s5-answer-checks.mts`
    under plain node, which has no such shim. `ocr-run.ts`, `caption-run.ts`
    and the drain route call `record_usage` the same way for the same reason.
    The function is still the ONLY writer of `usage_ledger`; what varies is
    which wrapper reaches it.
  */
  const { error: meterError } = await supabase.rpc("record_usage", {
    p_org_id: args.spend.orgId,
    p_kind: "generation",
    p_vendor: result.provider,
    p_model: result.model,
    p_units: result.inputTokens + result.outputTokens,
    p_usd: result.vendorCostUsd ?? 0,
    p_idempotency_key: spendKey,
    p_authorization_id: auth.authorizationId,
    p_project_id: args.spend.projectId ?? undefined,
  });
  /*
    REPORTED, NEVER FATAL. 0020: the alternative to recording a spend is a
    ledger that drifts below the invoice, and refusing the answer the reader
    has already paid for does not unspend it. The reader gets the answer; the
    console gets the discrepancy.
  */
  if (meterError) {
    console.error("[karant] /ask ledger write failed — spend is UNDER-recorded: " + meterError.message);
  }

  // --- 4. validation --------------------------------------------------------
  /*
    NATIVE FIRST, QUOTES AS A FALLBACK.

    Measured 2026-08-03: OpenRouter's Anthropic-shaped endpoint forwards a
    `document` block with citations enabled and returns no `citations` array. On
    that route the native list is empty for every answer, so the quoted spans in
    the prose are the only remaining evidence of provenance.

    Both paths produce the SAME shape and are judged by the SAME validator — a
    quote matching nothing is dropped, a quote landing in a `citable = false`
    passage is refused. What differs is only where the candidates came from, and
    that is recorded on the result so an answer's provenance is not silently
    weaker on one route than another.
  */
  const native = (result.blocks as ResponseBlock[]).flatMap((b) => b.citations ?? []);
  const usedFallback = native.length === 0;

  const recovered = usedFallback
    ? citationsFromQuotes(result.text, chunks)
    : { citations: native.map((r) => ({
          document_index: r.document_index ?? -1,
          cited_text: r.cited_text,
          document_title: r.document_title ?? undefined,
        })), ambiguous: [] as RawCitation[] };

  const { valid, dropped } = validateCitations({ citations: recovered.citations, sent: chunks });

  /*
    Spans that matched several passages join the same `dropped` list, so a
    caller counting unsupported sentences does not have to know which mechanism
    rejected a citation — only that it was rejected and why.
  */
  for (const amb of recovered.ambiguous) {
    dropped.push({
      citation: amb,
      reason: "ambiguous",
      detail: `"${(amb.cited_text ?? "").slice(0, 30)}" appears in more than one retrieved passage, so it identifies none of them`,
    });
  }

  /*
    Which sentences kept a citation, and which did not.

    A citation dropped for being fabricated does not merely disappear — it
    leaves a sentence asserting something with nothing behind it. That is a
    different problem from a bad citation and the caller has to be able to see
    it, so the sentences are reported rather than the count.
  */
  /*
    A sentence carries a citation when it contains the QUOTED SPAN — all of it.

    This matched a 24-character prefix until 2026-08-03, which fails in the
    direction that matters. Two clauses in a Thai contract commonly differ only
    in the number at the end: `ทุ่นต้องไม่เคลื่อนที่เกิน ๕๐๐ เมตร` and the same
    sentence ending `๙๐๐`. A prefix match treats a sentence quoting the second
    as supported by a citation for the first — the sentence with the WRONG
    number is the one that most needs flagging, and it was the one being
    cleared.

    Under-reporting uncited sentences is the unsafe direction: it says more of
    the answer is grounded than is. Over-reporting merely raises a question.
  */
  const cited = valid.map((v) => v.citedText.trim()).filter(Boolean);
  const uncited = sentences(result.text).filter((s) => !cited.some((q) => s.includes(q)));

  /*
    AN ANSWER WITH NO SURVIVING CITATION IS NOT AN ANSWER.

    Measured 2026-08-03. Asked what the data centre's monthly electricity cost
    was — a topic this corpus does not cover — retrieval matched eight chunks on
    the shared word for "data", so `silent` was never reached, and the model
    wrote a perfectly sensible "the documents provided do not contain
    information about electricity costs". That came back as:

        state = "answered"   citations = 0

    Two different things were wrong with it. The state said a question had been
    answered from the documents when nothing in them supported a word of it; and
    the product's promise is that every answer resolves to a page, clause or cell
    in a real file, which a zero-citation answer cannot do by construction.

    `silent` only fired on an EMPTY retrieval, which is the easy case. The hard
    case is retrieval finding loosely related passages that do not address the
    question — the normal outcome of a lexical leg on a large corpus.

    So the check moved to where the evidence actually is: AFTER validation. Both
    routes to zero survivors refuse, and the sentence says which, because they
    mean opposite things to whoever reads it:

      - the model quoted nothing -> the passages really do not address it
      - the model quoted, and every span failed validation -> it asserted things
        the retrieved passages do not contain, which is the fabrication signal
        this whole path exists to catch

    `dropped` is carried onto the result either way, so the caller can still see
    what was refused and why. Nothing is hidden by refusing to call it an answer.
  */
  if (valid.length === 0 && !args.demoMode) {
    const fabricated = dropped.length > 0;
    return {
      state: "silent",
      sentence: fabricated
        ? "I will not answer this from these documents. The passages searched do not contain the text " +
          "the answer relied on, so none of it can be traced to a source. Nothing is missing — what is " +
          "here does not support an answer."
        : "The documents in scope are indexed and do not address this. Nothing is missing — they are " +
          "silent on it.",
      attachmentsUsed: attached.length,
      evidence: chunks,
      dropped,
    };
  }

  return {
    state: "answered",
    attachmentsUsed: attached.length,
    /*
      The guillemets are an instruction to the model, not something a reader
      should see. Stripped only after the citations have been taken out of the
      text, because they are what makes the spans findable.
    */
    prose: stripQuoteMarkers(result.text),
    citationSource: usedFallback ? "quoted-spans" : "native",
    /* Non-empty only in demo mode: what the contract would have refused. */
    demoRelaxed,
    citations: valid,
    dropped,
    uncited,
    evidence: chunks,
    model: result.model,
    ...(result.vendorCostUsd != null ? { usd: result.vendorCostUsd } : {}),
  };
}
