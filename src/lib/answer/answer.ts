import type { SupabaseClient } from "@supabase/supabase-js";
import { callModel, type ResponseBlock } from "../ai/client.ts";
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
const SYSTEM = [
  "You answer questions about a software house's delivery documents for Thai",
  "government projects. That includes contracts and statements of work, and",
  "equally: test cases and test reports, risk registers, defect and correction",
  "logs, meeting records, project plans, manuals, backup and configuration",
  "records. All of it is legitimate evidence. Do not ask for a contract when",
  "the question can be answered from what you were given.",
  "",
  "ANSWER IN ENGLISH — even when the question is asked in Thai. Quote the",
  "documents in their original Thai, verbatim, and never translate a quoted",
  "clause or a filename: the reader has to match them against what is on their",
  "own disk. English prose, Thai quotations.",
  "",
  "Every factual sentence must rest on a cited document. If the documents",
  "provided do not answer the question, say so plainly, in English, and stop.",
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
  const { chunks } = await retrieve(question);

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
          title: c.filename,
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
          ...chunks.map((c, i) => [
            `--- [${i + 1}] ${c.filename}` +
              (c.page_index != null ? `, page ${c.page_index + 1}` : "") + " ---",
            c.text,
            "",
          ].join("\n")),
          "--- END OF SOURCE DOCUMENTS ---",
          "",
          "QUESTION:",
          question,
        ].join("\n"),
      }];

  const result = await call({
    modelId,
    system: SYSTEM,
    maxTokens: 1500,
    messages: [{ role: "user", content }] as never,
  });

  if (!result.ok) {
    return { state: "failed", sentence: "The answer could not be generated.", error: result.error };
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
      evidence: chunks,
      dropped,
    };
  }

  return {
    state: "answered",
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
