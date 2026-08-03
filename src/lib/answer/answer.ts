import type { SupabaseClient } from "@supabase/supabase-js";
import { callModel, type ResponseBlock } from "../ai/client.ts";
import { classify, type CoverageRow, type DocTypeLabel, type Verdict } from "./gate.ts";
import { validateCitations, type RetrievedChunk, type DroppedCitation, type ValidCitation } from "./cite.ts";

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
      evidence: RetrievedChunk[];
      model: string;
      usd?: number;
    }
  | { state: "silent"; sentence: string; evidence: RetrievedChunk[] }
  | { state: "absent"; sentence: string; verdict: Verdict }
  | { state: "pending"; sentence: string; verdict: Verdict }
  | { state: "failed"; sentence: string; error: string };

const SYSTEM = [
  "You answer questions about Thai government software-delivery documents.",
  "",
  "Answer in ENGLISH. Quote the documents in their original Thai, verbatim,",
  "and never translate a quoted clause or a filename — the reader has to match",
  "them against what is on their own disk.",
  "",
  "Every factual sentence must rest on a cited document. If the documents",
  "provided do not answer the question, say so plainly and stop. Do not reason",
  "from general knowledge of how such contracts usually work: an answer that",
  "sounds right and is not in these documents is the worst thing you can",
  "produce here.",
  "",
  "Be brief. A clause and its consequence, not an essay.",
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
  /** Document types this question would have to rest on — see `gate.ts`. */
  requiredDocTypes?: readonly string[];
  /** Retrieval, injected so the answer path is testable without a corpus. */
  retrieve: (q: string) => Promise<{ chunks: RetrievedChunk[] }>;
  deps?: { call?: typeof callModel };
}): Promise<AnswerResult> {
  const { supabase, projectIds, question, modelId, requiredDocTypes = [], retrieve, deps } = args;
  const call = deps?.call ?? callModel;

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

  if (verdict.state === "absent") return { state: "absent", sentence: verdict.sentence, verdict };
  if (verdict.state === "pending") return { state: "pending", sentence: verdict.sentence, verdict };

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

  // --- 3. generation, with native citations ---------------------------------
  const result = await call({
    modelId,
    system: SYSTEM,
    maxTokens: 1500,
    messages: [{
      role: "user",
      content: [
        ...chunks.map((c) => ({
          type: "document" as const,
          source: { type: "text" as const, media_type: "text/plain" as const, data: c.text },
          title: c.filename,
          /*
            Native citations rather than asking for footnotes in prose. A model
            told to "cite your sources" writes something citation-shaped; this
            returns spans the API itself recorded, which is the difference
            between a claim about provenance and provenance.
          */
          citations: { enabled: true },
        })),
        { type: "text" as const, text: question },
      ],
    }] as never,
  });

  if (!result.ok) {
    return { state: "failed", sentence: "The answer could not be generated.", error: result.error };
  }

  // --- 4. validation --------------------------------------------------------
  const raw = (result.blocks as ResponseBlock[]).flatMap((b) => b.citations ?? []);
  const { valid, dropped } = validateCitations({
    citations: raw.map((r) => ({
      document_index: r.document_index ?? -1,
      cited_text: r.cited_text,
      document_title: r.document_title ?? undefined,
    })),
    sent: chunks,
  });

  /*
    Which sentences kept a citation, and which did not.

    A citation dropped for being fabricated does not merely disappear — it
    leaves a sentence asserting something with nothing behind it. That is a
    different problem from a bad citation and the caller has to be able to see
    it, so the sentences are reported rather than the count.
  */
  const cited = new Set(valid.map((v) => v.citedText));
  const uncited = sentences(result.text).filter(
    (s) => ![...cited].some((q) => s.includes(q.slice(0, 24))),
  );

  return {
    state: "answered",
    prose: result.text,
    citations: valid,
    dropped,
    uncited,
    evidence: chunks,
    model: result.model,
    ...(result.vendorCostUsd != null ? { usd: result.vendorCostUsd } : {}),
  };
}
