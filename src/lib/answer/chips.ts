/**
 * Suggested questions, derived from what a project ACTUALLY holds.
 *
 * ---------------------------------------------------------------------------
 * WHY THESE ARE DERIVED AND NOT A LIST
 * ---------------------------------------------------------------------------
 *
 * `PHASE-1.md` §920 settles the shape of `/ask`: one question box, a scope
 * picker, "**No form.** Shortcut chips only" — and §166 gives the reason a form
 * was cut, in the same words it uses for the Phase 3 intake: *"A form in front
 * of a question box kills adoption."*
 *
 * A hard-coded chip list reintroduces the problem in miniature. It offers
 * penalty-term questions to a project holding only a TOR, and the reward for
 * clicking is a refusal naming a contract nobody uploaded. That refusal is
 * correct — it is the product working — but it is a poor thing to *invite*.
 *
 * So a chip appears only when the project holds a document type that could
 * answer it. The suggestions are a map from `documents.doc_type` to questions
 * that type can support, and a type with no documents contributes nothing.
 *
 * ---------------------------------------------------------------------------
 * WHY `unclassified` SUGGESTS NOTHING
 * ---------------------------------------------------------------------------
 *
 * It is the largest single type in this corpus after meeting records — 13
 * documents in `GIT Conf`. It would be easy to offer generic questions for it,
 * and wrong: the type means the classifier could not tell what the document is,
 * so any promise made on its behalf is a guess. A user can still ask anything
 * they like in the box; what this module will not do is *suggest* a question it
 * has no reason to believe is answerable.
 *
 * ---------------------------------------------------------------------------
 * A KNOWN LIMIT, STATED RATHER THAN HIDDEN
 * ---------------------------------------------------------------------------
 *
 * These questions are English and the corpus is Thai. Retrieval's dense leg
 * (bge-m3) is multilingual and carries them across; its lexical leg cannot,
 * because a Thai chunk shares no lexemes with an English question. So a chip
 * leans on half the retrieval a Thai question would get. The bilingual glossary
 * S5 asks for is what would close that, and it is not built.
 */

/**
 * A KEY, not a question.
 *
 * These are suggestions a person reads, so they follow the interface language
 * rather than the corpus. This module is pure and imported by a client
 * component, so it may not resolve them itself — `AskForm` does, with the `t`
 * it already holds.
 */
export type Chip = { docType: string; questionKey: string };

/**
 * What each document type can be asked about.
 *
 * Written against the types this corpus actually contains, checked 2026-08-03:
 * meeting_record, unclassified, uat, contract, test_case, srs, project_plan,
 * risk_register, sow, test_report, cost_sheet, traceability, delivery_doc, tor.
 * A type absent from this map simply contributes no chip, which is the right
 * failure: a missing suggestion costs nothing, a wrong one costs trust.
 */
const SUGGESTIONS: Record<string, readonly string[]> = {
  contract: ["chip.contract1", "chip.contract2"],
  cost_sheet: ["chip.cost_sheet1"],
  sow: ["chip.sow1"],
  tor: ["chip.tor1", "chip.tor2"],
  test_case: ["chip.test_case1"],
  test_report: ["chip.test_report1"],
  uat: ["chip.uat1"],
  srs: ["chip.srs1"],
  risk_register: ["chip.risk_register1"],
  project_plan: ["chip.project_plan1"],
  traceability: ["chip.traceability1"],
  meeting_record: ["chip.meeting_record1"],
  delivery_doc: ["chip.delivery_doc1"],
};

/**
 * Chips for the document types present, capped so this stays a nudge.
 *
 * The cap matters. Twenty suggestions is a form with the labels removed — the
 * thing `PHASE-1.md` cut — and a wall of options is read as work to be done
 * rather than an example to borrow.
 *
 * Ordered by the caller's own ordering of types (most documents first), so the
 * suggestions a project can best answer come first.
 */
export function chipsFor(docTypes: readonly string[], max = 6): Chip[] {
  const out: Chip[] = [];
  const seen = new Set<string>();

  for (const docType of docTypes) {
    for (const questionKey of SUGGESTIONS[docType] ?? []) {
      if (seen.has(questionKey)) continue;
      seen.add(questionKey);
      out.push({ docType, questionKey });
      if (out.length >= max) return out;
    }
  }
  return out;
}

/** The types this module can suggest for — exported so a test can assert coverage. */
export const SUGGESTABLE_TYPES = Object.keys(SUGGESTIONS);
