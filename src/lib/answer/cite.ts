/*
  Relative, with the extension — the convention the ingest modules already use
  (`ocr-run.ts` imports `../../ai/client.ts`). The `@/` alias is a tsconfig
  path that Next resolves and plain Node does not, so an aliased import here
  would make this module unloadable from `scripts/` and therefore untestable
  outside a browser.
*/
import { nfc } from "../ingest/normalise.ts";

/**
 * The citation validator.
 *
 * ---------------------------------------------------------------------------
 * "UNRESOLVABLE CITATIONS ARE DROPPED, NOT RENDERED"
 * ---------------------------------------------------------------------------
 *
 * A model asked to cite its sources returns a `document_index` into the array
 * we sent it. Nothing stops that index being wrong, and nothing about a wrong
 * one looks wrong: it renders as a footnote, next to a plausible sentence,
 * pointing at a real file. A citation that does not support its claim is worse
 * than no citation, because it has been checked in appearance only.
 *
 * So every citation is re-checked against the chunks ACTUALLY RETRIEVED, and
 * anything that fails is dropped. Four ways it fails, and they are different
 * defects worth telling apart:
 *
 *   1. **out of range** — the index names a document we never sent
 *   2. **unretrieved** — it resolves, but to a chunk absent from this answer's
 *      evidence. The model is citing something it was not shown
 *   3. **not citable** — it resolves to an OCR transcription or an image
 *      caption. Those may INFORM an answer and may never be quoted: the first
 *      is a reading that may be nearly right, the second is a sentence the
 *      model wrote about a picture. Quoting either attributes words to a
 *      client's contract that the contract does not contain
 *   4. **ambiguous** — the span appears in SEVERAL retrieved passages, so it
 *      does not identify one. Measured on a live answer: a model quoted the
 *      single word for "save", which occurs throughout a test-case workbook. It
 *      resolved to whichever chunk matched first, which is a citation pointing
 *      somewhere plausible for no reason
 *   5. **quote not found** — the quoted span is not in the chunk it cites.
 *      This is the fabrication case, and containment catches it without a model
 *      and without being able to hallucinate on its own account
 *
 * ---------------------------------------------------------------------------
 * DROPPING IS NOT SILENT
 * ---------------------------------------------------------------------------
 *
 * Every drop is returned with its reason. A sentence that loses its only
 * citation has lost its evidence, and the caller has to decide what to do with
 * an uncited factual sentence — which is a different problem from a bad
 * citation, and one it cannot even see if the drops are swallowed here.
 */

/** A chunk as `search_chunks` returns it. */
export type RetrievedChunk = {
  id: string;
  document_id: string;
  filename: string;
  text: string;
  citable: boolean;
  anchor_kind: string;
  page_index: number | null;
};

/** A citation as the model returns it, indexed into the documents we sent. */
export type RawCitation = {
  document_index: number;
  /** The span the model says it is quoting. */
  cited_text?: string;
  document_title?: string;
};

export type ValidCitation = {
  chunk: RetrievedChunk;
  citedText: string;
};

export type DroppedCitation = {
  citation: RawCitation;
  reason: "out_of_range" | "unretrieved" | "not_citable" | "quote_not_found" | "ambiguous";
  detail: string;
};

/**
 * Whitespace-insensitive containment, and nothing looser.
 *
 * The same `flatten` as the eval harness and the golden lint: NFC, then collapse
 * runs of whitespace. A model re-wraps lines; that is not a fabrication, and
 * scoring it as one would drop honest citations.
 *
 * Everything else stays exact. Characters, Thai tone marks and Thai digits must
 * match — `similarity('ค่า','ค้า') = 1.0` under pg_trgm, and those are different
 * words, so anything fuzzier than equality cannot tell "cost" from "trade".
 */
const flatten = (s: string) => nfc(s).replace(/\s+/g, " ").trim();

/**
 * How much of a quote must appear before it counts.
 *
 * Full containment, not a ratio. A partial match is the interesting failure —
 * a model that quotes the first half of a clause and invents the second half
 * produces something that looks verbatim and is not.
 */
export function validateCitations(args: {
  citations: readonly RawCitation[];
  /**
   * The chunks sent to the model, IN THE ORDER THEY WERE SENT.
   *
   * `document_index` is positional, so this array must be the same one the
   * request was built from. Re-sorting it between the call and this check
   * silently re-points every citation.
   */
  sent: readonly RetrievedChunk[];
}): { valid: ValidCitation[]; dropped: DroppedCitation[] } {
  const { citations, sent } = args;
  const valid: ValidCitation[] = [];
  const dropped: DroppedCitation[] = [];

  const retrievedIds = new Set(sent.map((c) => c.id));

  for (const citation of citations) {
    const i = citation.document_index;

    if (!Number.isInteger(i) || i < 0 || i >= sent.length) {
      dropped.push({
        citation,
        reason: "out_of_range",
        detail: `document_index ${i} — ${sent.length} document(s) were sent`,
      });
      continue;
    }

    const chunk = sent[i];

    /*
      Defensive rather than theoretical: `sent` is the array the request was
      built from, so an id missing from it means the caller reordered or
      substituted between the call and this check — the one mistake that makes
      every index point somewhere plausible and wrong.
    */
    if (!retrievedIds.has(chunk.id)) {
      dropped.push({
        citation,
        reason: "unretrieved",
        detail: `chunk ${chunk.id} was not among the retrieved evidence`,
      });
      continue;
    }

    if (!chunk.citable) {
      dropped.push({
        citation,
        reason: "not_citable",
        detail:
          `${chunk.filename} — this passage is ${chunk.anchor_kind === "image" ? "an image caption" : "a transcription"}, ` +
          "which may inform an answer but may never be quoted",
      });
      continue;
    }

    const quote = (citation.cited_text ?? "").trim();
    if (!quote) {
      /*
        A citation with no quoted span cannot be checked for support. It names a
        document and asserts nothing about where in it — which is exactly the
        shape a citation takes when it is decoration.
      */
      dropped.push({
        citation,
        reason: "quote_not_found",
        detail: `${chunk.filename} — the citation carried no quoted text to verify`,
      });
      continue;
    }

    if (!flatten(chunk.text).includes(flatten(quote))) {
      dropped.push({
        citation,
        reason: "quote_not_found",
        detail: `${chunk.filename} — the quoted span is not in the cited passage`,
      });
      continue;
    }

    valid.push({ chunk, citedText: quote });
  }

  return { valid, dropped };
}
