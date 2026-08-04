import { nfc } from "../ingest/normalise.ts";
import type { RawCitation, RetrievedChunk } from "./cite.ts";

/**
 * Citations recovered from the prose, for transports that do not return them.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS
 * ---------------------------------------------------------------------------
 *
 * Measured 2026-08-03: OpenRouter's Anthropic-shaped `/v1/messages` forwards a
 * `document` block with `citations: { enabled: true }` — the model reads it and
 * answers from it — and returns NO `citations` array. Probed in isolation from
 * retrieval, with a one-line document and a question it plainly answers: the
 * model replied "According to Clause 7.3…" and cited nothing.
 *
 * So on that route the citation validator has no input at all, and every answer
 * would render with zero citations while looking complete.
 *
 * ---------------------------------------------------------------------------
 * WHAT IT RECOVERS, AND WHAT IT CANNOT
 * ---------------------------------------------------------------------------
 *
 * The model is asked to wrap every quoted span in guillemets. Each span is then
 * resolved to the chunk that CONTAINS it, and the result is handed to the same
 * `validateCitations` that judges native ones — so a quote matching nothing is
 * dropped, and a quote landing in a `citable = false` passage is refused,
 * identically to the native path. One validator, two sources.
 *
 * What is lost is CHARACTER OFFSETS. A native citation carries
 * `start_char_index`, which is what lets a viewer highlight the exact span on a
 * rendered page. Containment gives the chunk, not the position within it, so
 * S5's span-highlighting box is harder on this route and should be measured
 * there rather than assumed.
 *
 * What is NOT lost is the safety property. A quote that is not in the evidence
 * is still dropped, which is the thing that stops a fabricated citation being
 * rendered.
 */

/**
 * Guillemets, chosen by measurement rather than taste.
 *
 * Checked against the corpus: `«` and `»` appear in ZERO chunks, while `"`
 * appears in 514 and `“` in 136. Either of those would split a real Thai
 * passage down the middle and produce quotes that were never quoted.
 */
/**
 * How many characters a span needs before it can identify a document.
 *
 * Below this, a span matching several documents is refused rather than
 * attributed. Twelve is chosen against the corpus: the failing case was a
 * five-character Thai word, and the shortest span worth citing here is a test
 * identifier like `TC_Data Center_1`, which is sixteen.
 */
const MIN_DISTINCTIVE = 12;

const OPEN = "«";
const CLOSE = "»";

/** The instruction the model needs for any of this to work. */
export const QUOTE_INSTRUCTION = [
  `Wrap every span you quote from a document in ${OPEN} ${CLOSE} guillemets,`,
  "exactly as it appears in the document, character for character. Do not",
  "translate, re-spell or tidy a quoted span — it is checked against the source",
  "and a span that does not match is discarded along with the sentence relying",
  "on it.",
].join("\n");

const flatten = (s: string) => nfc(s).replace(/\s+/g, " ").trim();

/**
 * Pull quoted spans out of the prose and resolve each to its chunk.
 *
 * Returns citations in the SAME shape the API would have returned, so the
 * caller can hand them to `validateCitations` without knowing which transport
 * produced them.
 */
export function citationsFromQuotes(
  prose: string,
  sent: readonly RetrievedChunk[],
): { citations: RawCitation[]; ambiguous: RawCitation[] } {
  const out: RawCitation[] = [];
  const ambiguous: RawCitation[] = [];
  const re = new RegExp(`${OPEN}([^${OPEN}${CLOSE}]{4,400})${CLOSE}`, "g");

  const flatChunks = sent.map((c) => flatten(c.text));
  const seen = new Set<string>();

  for (const m of prose.matchAll(re)) {
    const quote = m[1].trim();
    if (!quote) continue;

    /*
      The same quote used twice is one citation. A model that repeats a clause
      in its summary would otherwise produce two identical footnotes, and the
      count of citations would stop meaning "how much of this is supported".
    */
    const key = flatten(quote);
    if (seen.has(key)) continue;
    seen.add(key);

    const hits = flatChunks.reduce<number[]>((acc, t, i) => (t.includes(key) ? [...acc, i] : acc), []);

    /*
      A SPAN IN SEVERAL DOCUMENTS IS EVIDENCE TWICE, NOT EVIDENCE NOWHERE.

      Two attempts got this wrong before the corpus explained itself.

      First: refuse anything matching more than one PASSAGE. That dropped four
      citations out of six, because a test-case workbook repeats the same
      expected-result text down many rows — repetition in the source, not in the
      citation.

      Second: refuse anything matching more than one DOCUMENT. That dropped all
      of them, because this corpus files the same test suite TWICE, as a test
      report and again as a UAT report. The clause really is in both files.
      Refusing lost real evidence and told the reader nothing.

      What is actually unusable is a span too SHORT to identify anything — the
      model quoted the bare word for "save", which occurs across unrelated
      files, and naming one of them would have been a coin-flip.

      So the rule is distinctiveness, not multiplicity:
        - a distinctive span -> cite EVERY document containing it. A clause in
          two files is a stronger answer, and the reader should see both
        - a short span in more than one document -> refuse; it identifies none
    */
    const docs = new Map<string, number>();
    for (const i of hits) if (!docs.has(sent[i].document_id)) docs.set(sent[i].document_id, i);

    if (key.length < MIN_DISTINCTIVE && docs.size > 1) {
      ambiguous.push({ document_index: hits[0], cited_text: quote });
      continue;
    }

    if (docs.size > 1) {
      for (const i of docs.values()) out.push({ document_index: i, cited_text: quote });
      continue;
    }

    const index = hits.length ? hits[0] : -1;

    /*
      A quote matching nothing is emitted pointing at index 0, NOT dropped here.

      It has to reach `validateCitations` to be refused with a reason, because
      that is the module that owns what "unresolvable" means and the caller
      reads its `dropped` list to find sentences left unsupported. Silently
      discarding it here would make a fabricated quote indistinguishable from
      one the model never wrote.
    */
    out.push({ document_index: index >= 0 ? index : 0, cited_text: quote });
  }

  return { citations: out, ambiguous };
}

/** Strip the guillemets for display, once the citations have been taken out. */
export function stripQuoteMarkers(prose: string): string {
  return prose.split(OPEN).join("").split(CLOSE).join("");
}
