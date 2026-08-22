import pg from "pg";
import { requiredDocTypesFor, type Trigger } from "../src/lib/answer/router.ts";
import { summary } from "./lib/summary.mjs";

/**
 * The question router: which document types a question rests on.
 *
 * This module decides when the product REFUSES, so it has two opposite failure
 * modes and both are tested here:
 *
 *   - too quiet -> a penalty question answers "nothing is missing" on a project
 *     with no contract. Measured on 2026-08-03; the bug 0034 exists to close
 *   - too loud  -> ordinary engineering questions refuse, and the product
 *     becomes unusable on the technical corpus it is for
 */

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { pass++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { fail++; console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
}

console.log("\nKarant — the question router\n");

/*
  A FIXED vocabulary for the pure tests, so they describe the LOGIC and cannot
  turn red because someone seeded a new term. The live section below checks the
  real table separately.
*/
// guard-allow:no-thai-in-ui — corpus vocabulary in a test fixture
const V: Trigger[] = [
  { term: "penalty", lang: "en", doc_type: "contract" },
  { term: "late delivery", lang: "en", doc_type: "contract" },
  { term: "contract", lang: "en", doc_type: "contract" },
  { term: "budget", lang: "en", doc_type: "cost_sheet" },
  { term: "scope of work", lang: "en", doc_type: "sow" },
  { term: "ค่าปรับ", lang: "th", doc_type: "contract" },
  { term: "ราคา", lang: "th", doc_type: "cost_sheet" },
];

// --- 1. the question that started this -------------------------------------
{
  const r = requiredDocTypesFor("What are the penalty terms for late delivery?", V);
  check("a penalty question requires the contract", r.includes("contract"), r.join(", "));
}

// --- 2. the opposite failure, which is just as real ------------------------
{
  const cases = [
    "What are the requirements for the search module?",
    "Which test cases cover adding data, and what is the expected result?",
    "How is the login screen supposed to behave when the password is wrong?",
    "What is the deployment schedule for the API?",
  ];
  const noisy = cases.filter((q) => requiredDocTypesFor(q, V).length > 0);
  check("ordinary engineering questions require nothing",
    noisy.length === 0, noisy.length ? `over-fired on: ${noisy[0]}` : `${cases.length} questions, none refused`);
}

// --- 3. word boundaries on Latin -------------------------------------------
{
  const a = requiredDocTypesFor("What must the contractor install on site?", V);
  const b = requiredDocTypesFor("Is this budgetary or actual?", V);
  check("a term inside a longer word does not fire",
    a.length === 0 && b.length === 0, `contractor -> [${a}] · budgetary -> [${b}]`);
}

// --- 4. substring on Thai, because there are no boundaries to anchor to ----
{
  // guard-allow:no-thai-in-ui — a probe question in the corpus's language
  const r = requiredDocTypesFor("ผู้รับจ้างส่งงานช้าจะมีค่าปรับเท่าไหร่", V);
  check("a Thai term inside an unspaced sentence fires",
    r.includes("contract"), r.join(", "));
}

/*
  --- 5. THE CANARY ---------------------------------------------------------

  Thai is written without spaces, so `\b` has nothing to anchor against and a
  boundary matcher over Thai matches NOTHING — silently, by simply never firing.
  That is the failure this asymmetry exists to prevent, so break it on purpose.

  The vacuity guard matters more than the canary: if the fixtures below did not
  match under the real matcher either, the canary would "pass" while proving
  nothing at all.
*/
{
  // guard-allow:no-thai-in-ui — corpus vocabulary in a test fixture
  const thai = ["ผู้รับจ้างส่งงานช้าจะมีค่าปรับเท่าไหร่", "ราคาค่าจ้างเท่าไหร่"];
  const live = thai.filter((q) => requiredDocTypesFor(q, V).length > 0).length;
  check("VACUITY GUARD: the Thai fixtures do fire under the real matcher",
    live === thai.length, `${live} of ${thai.length}`);

  const asIfBoundary = thai.filter((q) => {
    const prepared = q.normalize("NFC").toLowerCase();
    return V.filter((t) => t.lang === "th")
      .some((t) => new RegExp(`\\b${t.term}\\b`).test(prepared));
  }).length;
  check("CANARY: matching Thai with word boundaries would find nothing",
    asIfBoundary === 0, `${asIfBoundary} of ${thai.length} would still match`);
}

// --- 6. several types, deduplicated and ordered ----------------------------
{
  const r = requiredDocTypesFor("What is the scope of work, the budget, and the penalty?", V);
  check("a question can rest on several documents",
    r.join(",") === "contract,cost_sheet,sow", r.join(", "));
}

/*
  --- 7. THE LIVE VOCABULARY ------------------------------------------------

  The pure tests use a fixture. These read the real table, so the suite cannot
  stay green while the seeded vocabulary drifts underneath it.
*/
{
  const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
  await c.connect();
  try {
    const { rows: triggers } = await c.query<Trigger>(
      "select term, lang, doc_type from question_triggers");
    check("the vocabulary is seeded", triggers.length > 20, `${triggers.length} terms`);

    const langs = new Set(triggers.map((t) => t.lang));
    check("it is bilingual", langs.has("th") && langs.has("en"),
      [...langs].join(", "));

    const r = requiredDocTypesFor("What are the penalty terms for late delivery?", triggers);
    check("LIVE: the S5 acceptance question requires the contract",
      r.includes("contract"), r.join(", "));

    /*
      A trigger for a type the gate cannot report absent can never refuse — the
      router would mark the question commercial and the classifier would find
      nothing missing. 0034 asserts this at migration time; asserting it here
      too means a later hand-edit cannot quietly reintroduce it.
    */
    const { rows: [{ orphans }] } = await c.query<{ orphans: string[] }>(
      `select coalesce(array_agg(distinct t.doc_type), '{}') as orphans
         from question_triggers t
        where t.doc_type <> all (karant_commercial_doc_types())`);
    check("every trigger points at a type the gate can report absent",
      orphans.length === 0, orphans.length ? orphans.join(", ") : "no orphans");

    /*
      0031 claimed `doc_type_labels.commercial` agreed with the gate and that
      `db-checks` check 7 would catch it drifting. Neither was true: `sla` was
      flagged in one and not the other, and check 7 tests grants. 0035 corrected
      the data; this is the check that was missing.
    */
    const { rows: [drift] } = await c.query<{ only_labels: string[]; only_gate: string[] }>(
      `with l as (select doc_type from doc_type_labels where commercial),
            g as (select unnest(karant_commercial_doc_types()) as doc_type)
       select coalesce(array_agg(distinct l.doc_type) filter (where g.doc_type is null), '{}') as only_labels,
              coalesce(array_agg(distinct g.doc_type) filter (where l.doc_type is null), '{}') as only_gate
         from l full join g on g.doc_type = l.doc_type`);
    check("doc_type_labels.commercial agrees with karant_commercial_doc_types()",
      drift.only_labels.length === 0 && drift.only_gate.length === 0,
      `labels only: [${drift.only_labels}] · gate only: [${drift.only_gate}]`);
    /*
      A SUGGESTION KEYED ON A DOC TYPE THAT DOES NOT EXIST CAN NEVER FIRE.

      `chips.ts` maps `documents.doc_type` to questions. A typo there is silent:
      the chip simply never appears, and nobody notices a suggestion that was
      never made. Checked against the real vocabulary rather than against a
      second copy of it.
    */
    const { SUGGESTABLE_TYPES } = await import("../src/lib/answer/chips.ts");
    const { rows: known } = await c.query<{ doc_type: string }>("select doc_type from doc_type_labels");
    const vocabulary = new Set(known.map((k) => k.doc_type));
    const unknown = SUGGESTABLE_TYPES.filter((t) => !vocabulary.has(t));
    check("every suggested question is keyed on a real document type",
      unknown.length === 0,
      unknown.length ? `not in doc_type_labels: ${unknown.join(", ")}` : `${SUGGESTABLE_TYPES.length} types`);

  } finally {
    await c.end();
  }
}

summary({ name: "router-checks", passed: pass, failed: fail });
