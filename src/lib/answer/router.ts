import { nfc, foldThaiDigits } from "../ingest/normalise.ts";

/**
 * Which document types a question RESTS ON.
 *
 * ---------------------------------------------------------------------------
 * THE BUG THIS EXISTS TO CLOSE
 * ---------------------------------------------------------------------------
 *
 * Measured 2026-08-03 against the ทุ่นทะเล project, which holds one TOR and no
 * contract. Asked "What are the penalty terms for late delivery?", the answer
 * path replied:
 *
 *     STATE: silent
 *     "...Nothing is missing — they are silent on it."
 *
 * `coverage_gate` had ALREADY reported `absent_doc_types = {contract,
 * cost_sheet, sow}` in the same call, and `gate.ts` already overrides a verdict
 * of `ok` when a REQUIRED type is absent. The refusal machinery was complete.
 *
 * What was missing is this module. `answerQuestion` took `requiredDocTypes` as
 * a parameter and NOTHING in the system computed one, so every caller defaulted
 * to empty and every commercial question was treated as non-commercial. The
 * result is the sentence `CLAUDE.md` names as the worst this product can
 * produce: reporting absence of a clause as absence of an obligation.
 *
 * ---------------------------------------------------------------------------
 * WHY THE VOCABULARY IS NOT IN THIS FILE
 * ---------------------------------------------------------------------------
 *
 * Half of it is Thai, and `npm run guards` fails on a Thai character anywhere
 * under `src/`. The terms live in `question_triggers` (migration 0034),
 * alongside `doc_type_labels`, for the same reason and with the same shape:
 * readable by any signed-in user, writable by no one through the API.
 *
 * So this module is pure. It is handed the vocabulary and decides.
 */

export type Trigger = {
  term: string;
  lang: "th" | "en";
  doc_type: string;
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Prepared the same way the terms were seeded: NFC, Thai digits folded, lower
 * case. NOT NFKC — `ำ` has a compatibility decomposition and every NFKC pass
 * shifts offsets, which is a rule this codebase holds everywhere else and there
 * is no reason to make the question the exception.
 */
const prepare = (s: string) => foldThaiDigits(nfc(s)).toLowerCase();

/**
 * The document types a question requires, deduplicated and ordered.
 *
 * Returns `[]` for a question that rests on no particular document — which is
 * most engineering questions, and must stay the common case. A required type is
 * a REFUSAL when it is absent, so a router that fires too readily makes the
 * product unusable on the technical corpus it is for.
 */
export function requiredDocTypesFor(
  question: string,
  triggers: readonly Trigger[],
): string[] {
  const q = prepare(question);
  const hit = new Set<string>();

  for (const t of triggers) {
    const term = prepare(t.term);
    if (!term) continue;

    /*
      TWO MATCHERS, AND THE CHOICE IS NOT COSMETIC.

      Thai is written without spaces between words, so `\b` has nothing to
      anchor against — a boundary regex over Thai matches nothing at all, and
      would fail silently by simply never triggering. Substring is correct
      there, and safe, because the seeded Thai terms are whole words.

      Latin needs the opposite. `fine` inside `define`, `cost` inside
      `costume`, `tor` inside `factor` — a substring match on English turns
      ordinary prose into a commercial question and refuses it.
    */
    const found = t.lang === "th"
      ? q.includes(term)
      : new RegExp(`\\b${escapeRe(term)}\\b`).test(q);

    if (found) hit.add(t.doc_type);
  }

  return [...hit].sort();
}
