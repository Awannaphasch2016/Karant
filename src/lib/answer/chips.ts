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

export type Chip = { docType: string; question: string };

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
  contract: [
    "What are the penalty terms for late delivery?",
    "What is the warranty period, and what does it cover?",
  ],
  cost_sheet: [
    "What is the total contract value, and what makes it up?",
  ],
  sow: [
    "What is the scope of work, and what are the deliverables?",
  ],
  tor: [
    "What must the contractor deliver, and to what standard?",
    "What qualifications must a bidder meet?",
  ],
  test_case: [
    "Which test cases cover adding data, and what is the expected result?",
  ],
  test_report: [
    "Which tests failed, and what was the reason given?",
  ],
  uat: [
    "What did the users accept, and what did they reject?",
  ],
  srs: [
    "What are the functional requirements for logging in?",
  ],
  risk_register: [
    "Which risks are recorded, and how is each one to be handled?",
  ],
  project_plan: [
    "What is the delivery timeline, and which milestones are named?",
  ],
  traceability: [
    "Which requirements are traced to which test cases?",
  ],
  meeting_record: [
    "What was agreed at the most recent meeting?",
  ],
  delivery_doc: [
    "What was handed over in each delivery phase?",
  ],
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

  for (const t of docTypes) {
    for (const question of SUGGESTIONS[t] ?? []) {
      if (seen.has(question)) continue;
      seen.add(question);
      out.push({ docType: t, question });
      if (out.length >= max) return out;
    }
  }
  return out;
}

/** The types this module can suggest for — exported so a test can assert coverage. */
export const SUGGESTABLE_TYPES = Object.keys(SUGGESTIONS);
