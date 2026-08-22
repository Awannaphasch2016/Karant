import {
  renderSprintPlanHtml,
  sprintPlanPayload,
  type SprintPlanInput,
} from "../src/lib/answer/sprint-plan.ts";
import { renderBlueprintHtml, type BlueprintInput } from "../src/lib/answer/blueprint.ts";
import { extractJsonObject, validateRequirements } from "../src/lib/answer/plan-validate.ts";
import { AI_DRAFT_BANNER } from "../src/lib/ai/draft-banner.ts";
import { summary } from "./lib/summary.mjs";

/**
 * The generated planning documents — build plan and sprint plan.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS
 * ---------------------------------------------------------------------------
 *
 * Both documents were verified by generating one and reading it in a browser.
 * That proves a happy path and nothing else: it cannot show that an UNCOVERED
 * requirement turns red, that an unverifiable quote is dropped rather than
 * shown, or that the provenance footer cannot be switched off — because a good
 * run never produces any of those.
 *
 * Every claim here is one the documents make to a client, so each is asserted
 * against a fixture built to violate it. Several checks come in pairs: one that
 * the honest case renders, and a CANARY that the dishonest case is caught. A
 * check that cannot fail is not a check.
 *
 * No model, no database, no network. The renderers are pure and the validation
 * is pure; the parts that reach a vendor are exercised by the live probes.
 */

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { pass++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { fail++; console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
}

console.log("\nKarant — generated planning documents\n");

/* guard-allow:no-thai-in-ui — corpus fixtures, not UI strings */
const THAI_A = "ระบบต้องมีการระบุชื่อบัญชีผู้ใช้งานแยกเป็นรายบุคคล";
/*
  THE SAME CLAUSE AS THE STORED PASSAGE WRAPS IT, and as a model copies it back.

  This pair is the whole point of flattening. Extraction preserves the line break
  and indent a PDF or DOCX put in the middle of a clause; a model quoting it back
  writes one space. Both flatten to the same string, so the quote survives.

  It does NOT mean whitespace is free. See the check below: a space inserted into
  a Thai clause that has none is a different clause, because Thai does not
  separate words with spaces — and that one is correctly refused.
*/
const THAI_A_WRAPPED = "ระบบต้องมีการระบุชื่อบัญชี\n      ผู้ใช้งานแยกเป็นรายบุคคล";
/* guard-allow:no-thai-in-ui — the same clause, re-joined with a single space */
const THAI_A_REJOINED = "ระบบต้องมีการระบุชื่อบัญชี ผู้ใช้งานแยกเป็นรายบุคคล";
/* guard-allow:no-thai-in-ui — a space INSERTED where the source has none */
const THAI_A_SPLIT = "ระบบต้องมีการระบุชื่อบัญชีผู้ใช้งาน แยกเป็นรายบุคคล";
/* guard-allow:no-thai-in-ui — a clause that appears in NO passage */
const THAI_INVENTED = "ผู้รับจ้างต้องส่งมอบภายในสามสิบวัน";

type Chunk = Parameters<typeof validateRequirements>[0]["sent"][number];
const chunk = (over: Partial<Chunk> = {}): Chunk => ({
  id: "c1",
  document_id: "d1",
  filename: "SRS.docx",
  text: `หัวข้อ ๓.๑ ${THAI_A} และอื่น ๆ`,
  citable: true,
  anchor_kind: "paragraph",
  page_index: 4,
  ...over,
} as Chunk);

/* =========================================================================
   1. extractJsonObject — truncation must be distinguishable from bad JSON
   ========================================================================= */

console.log("  \x1b[2m--- JSON extraction ---\x1b[0m");

check("a clean object is returned whole",
  extractJsonObject('prose {"a":1} trailing') === '{"a":1}');

check("nested objects close at the OUTER brace",
  extractJsonObject('{"a":{"b":2}}') === '{"a":{"b":2}}');

check("a brace inside a string does not close the object",
  extractJsonObject('{"a":"}{"}') === '{"a":"}{"}',
  "string scanning, not brace counting alone");

check("an escaped quote does not end the string early",
  extractJsonObject('{"a":"x\\"}","b":1}') === '{"a":"x\\"}","b":1}');

/*
  THE CANARY THIS FUNCTION EXISTS FOR.

  A greedy /\{[\s\S]*\}/ matches from the first brace to the LAST one anywhere
  in the reply. On a truncated response that last brace belongs to some inner
  object, so the match is invalid JSON — and the caller reports "the model did
  not return usable JSON" when the truth is "we asked for more than one reply
  can hold". Those need opposite fixes.
*/
const TRUNCATED = '{"requirements":[{"title":"a","quote":"x"},{"title":"b","quote":';
check("CANARY: a truncated reply returns null rather than invalid JSON",
  extractJsonObject(TRUNCATED) === null,
  "so the caller can say 'cut off', not 'malformed'");

const greedy = TRUNCATED.match(/\{[\s\S]*\}/);
let greedyParses = true;
try { JSON.parse(greedy?.[0] ?? ""); } catch { greedyParses = false; }
check("CANARY: the greedy regex this replaced DOES mis-handle the same input",
  greedy !== null && !greedyParses,
  "it matches, and the match does not parse — the bug, reproduced");

check("no object at all returns null", extractJsonObject("no braces here") === null);

/* =========================================================================
   2. validateRequirements — an invented clause never reaches a document
   ========================================================================= */

console.log("\n  \x1b[2m--- requirement validation ---\x1b[0m");

{
  const sent = [chunk()];
  const { requirements, dropped, keptIndex } = validateRequirements({
    proposed: [
      { title: "Individual accounts", quote: THAI_A, area: "Security" },
      { title: "Invented delivery term", quote: THAI_INVENTED, area: "Delivery" },
      { title: "No quote at all", quote: "", area: "General" },
    ],
    sent,
  });

  check("a quote present in a passage survives", requirements.length === 1,
    `kept ${requirements.length}`);
  check("CANARY: a quote in NO passage is dropped, not rendered", dropped === 2,
    "the invented clause and the empty one");
  check("the surviving requirement carries the file it came from",
    requirements[0]?.filename === "SRS.docx" && requirements[0]?.page === 4);
  check("refs are assigned by the validator, never by the model",
    requirements[0]?.ref === "R-01");
  check("keptIndex maps the MODEL's index to the assigned ref",
    keptIndex.get(0) === "R-01" && !keptIndex.has(1),
    "so a phase covering a dropped requirement drops the reference too");
}

{
  /*
    The stored passage keeps the line break and indent the source file wrapped
    the clause with; the model quotes it back on one line. That is the case
    flattening exists for.
  */
  const { requirements, dropped } = validateRequirements({
    proposed: [{ title: "Re-joined", quote: THAI_A_REJOINED, area: "Security" }],
    sent: [chunk({ text: `หัวข้อ ๓.๑ ${THAI_A_WRAPPED} และอื่น ๆ` })],
  });
  check("a quote the model re-joined onto one line still matches its wrapped source",
    requirements.length === 1 && dropped === 0,
    "flattened before comparison, like the citation fallback");
}

{
  /*
    FOUND BY THIS SUITE, 2026-08-04, and it corrects an assumption I wrote into
    the fixture first.

    Flattening rescues whitespace that the SOURCE contains. It does not make
    whitespace free, and in Thai that distinction is sharper than in English:
    Thai does not separate words with spaces, so a space inserted into the middle
    of a clause produces a string the document does not contain. Refusing it is
    correct — a quotation the reader cannot find in their own file is exactly
    what these documents must never print.
  */
  const { requirements, dropped } = validateRequirements({
    proposed: [{ title: "Space inserted", quote: THAI_A_SPLIT, area: "Security" }],
    sent: [chunk()],
  });
  check("CANARY: a space INSERTED into a Thai clause is a different clause, and is dropped",
    requirements.length === 0 && dropped === 1,
    "Thai has no word spaces — flattening rescues source whitespace, not invented whitespace");
}

{
  const { requirements } = validateRequirements({
    proposed: [{ title: "From a scan", quote: THAI_A, area: "Security" }],
    sent: [chunk({ citable: false })],
  });
  check("a passage that may not be quoted is carried through as non-citable",
    requirements[0]?.citable === false,
    "the renderer marks it; it is never silently promoted");
}

/* =========================================================================
   3. the sprint plan renders what it promises
   ========================================================================= */

console.log("\n  \x1b[2m--- sprint plan ---\x1b[0m");

const req = (ref: string, over: Partial<BlueprintInput["requirements"][number]> = {}) => ({
  ref,
  title: `Requirement ${ref}`,
  quote: THAI_A,
  area: "Security",
  filename: "SRS.docx",
  documentId: "d1",
  chunkId: "c1",
  page: 4,
  citable: true,
  ...over,
});

const baseSprintPlan: SprintPlanInput = {
  projects: [{ id: "p1", name: "GIT Conf" }],
  requirements: [req("R-01"), req("R-02", { filename: "SOW.pdf" })],
  sprints: [
    {
      id: "S1",
      name: "Foundations",
      estimateDays: 10,
      ships: "A database and a deployable skeleton",
      why: "Everything else depends on it",
      do: ["Create the schema"],
      doneWhen: [
        { text: "Schema exists", quote: THAI_A, filename: "SRS.docx", page: 4 },
        { text: "A person can log in" },
      ],
      covers: ["R-01"],
      cutFirst: "The seed data",
    },
    {
      id: "S2",
      name: "Security",
      estimateDays: 12,
      ships: "Authentication",
      why: "Security is not retrofitted",
      do: ["Build login"],
      doneWhen: [{ text: "Login is audited" }],
      covers: ["R-02"],
    },
  ],
  openDecisions: [
    { question: "Which auth mechanism?", whyItMatters: "Nothing states it", blocks: "S2" },
    { question: "What retention period?", whyItMatters: "Nothing states it" },
  ],
  standingRules: ["Cut stretch items, never acceptance criteria"],
  droppedQuotes: 3,
  model: "Claude Haiku 4.5",
  modelApiName: "anthropic/claude-haiku-4-5",
  evidenceCount: 45,
  generatedAt: "2026-08-04T00:00:00.000Z",
  digest: "abc123",
  startDate: "2026-08-04T00:00:00.000Z",
};

const html = renderSprintPlanHtml(baseSprintPlan);

check("the AI-draft banner is present, verbatim from CLAUDE.md's constant",
  html.includes(AI_DRAFT_BANNER));
check("the provenance footer names the model's exact API name",
  html.includes("anthropic/claude-haiku-4-5"));
check("the digest is rendered", html.includes("provenance-digest: abc123"));
check("discarded quotations are counted on the face of the document",
  html.includes("3 quote(s) discarded") || html.includes("3 quotation(s) checked and discarded"));

check("estimates are labelled as estimates, not dates",
  html.includes("These are estimates, not commitments") &&
  html.includes("no date in this document was found in your files"));

check("a criterion WITH a verified quote shows the quote and its file",
  html.includes(THAI_A) && html.includes("SRS.docx"));
check("CANARY: a criterion WITHOUT a quote is marked proposed",
  html.includes("proposed — no clause states this"),
  "so a proposal cannot be read as a finding");

check("the gantt has one row per sprint and is generated, not model-written",
  (html.match(/:s\d, /g) ?? []).length === 2);
check("the gantt's first row starts on the supplied date",
  html.includes("2026-08-04, 10d"),
  "no clock is read inside the renderer");

check("a blocked sprint says so on its own card",
  html.includes("Cannot start cleanly") && html.includes("Which auth mechanism?"));
/*
  FOUND 2026-08-04: the renderer emitted `class="sp bad"` and the stylesheet
  defined `.sp` and `.sp.gate` and nothing else, so a blocked card kept the
  ordinary accent edge. The chip and the note still showed — it read as ready at
  a glance, which is the reading that matters when someone is scanning six cards.
*/
check("CANARY: the blocked card has a style to be blocked WITH",
  html.includes('class="sp bad"') && html.includes(".sp.bad{border-left-color:var(--red)}"),
  "a class the stylesheet does not define is a marker nobody sees");
check("a decision that blocks names the sprint", html.includes("blocks S2"));
check("CANARY: a decision nothing waits on is shown, not hidden",
  html.includes("no sprint waits on this"),
  "an open question is a finding even when it blocks nothing");

check("every requirement appears in the coverage matrix",
  html.includes("R-01") && html.includes("R-02"));
check("each sprint lists the files it must read",
  html.includes("SOW.pdf"),
  "derived from its covered requirements, so it cannot drift");

/* ---- the failure cases the happy path can never show -------------------- */

{
  const uncovered = renderSprintPlanHtml({
    ...baseSprintPlan,
    sprints: baseSprintPlan.sprints.map((s) => ({ ...s, covers: [] })),
  });
  check("CANARY: a requirement no sprint covers is rendered red, not omitted",
    uncovered.includes("no sprint covers this") &&
    uncovered.includes("2 requirement(s) are not covered by any"),
    "a plan that silently drops a requirement is worse than one that admits it");
  check("CANARY: a sprint covering nothing is marked",
    uncovered.includes("covers no requirement in the build plan"));
}

{
  const clean = renderSprintPlanHtml({ ...baseSprintPlan, openDecisions: [] });
  check("with nothing open, the document says so rather than staying silent",
    clean.includes("Nothing was found that the documents leave open") &&
    clean.includes("none surfaced in the passages searched"),
    "absence of a finding is not evidence of absence");
}

{
  const none = renderSprintPlanHtml({ ...baseSprintPlan, requirements: [], sprints: [] });
  check("CANARY: with no traced requirement the document says the corpus failed it",
    none.includes("No requirement could be traced to a clause") &&
    none.includes("was ever uploaded"),
    "it names the fix rather than rendering an empty table");
}

{
  const colon = renderSprintPlanHtml({
    ...baseSprintPlan,
    sprints: [{ ...baseSprintPlan.sprints[0], name: "Auth: SSO #1" }],
  });
  check("CANARY: a colon in a sprint name is stripped from the gantt label",
    !/  Auth: SSO/.test(colon) && colon.includes("Auth  SSO  1"),
    "mermaid delimits a task on `:` and would truncate the row");
}

/* ---- the digest covers what it claims to ------------------------------- */

{
  const { digest: _d, mermaidJs: _m, ...rest } = baseSprintPlan;
  void _d; void _m;
  const a = sprintPlanPayload(rest);

  const b = sprintPlanPayload({
    ...rest,
    openDecisions: [{ question: "Something else entirely", whyItMatters: "x" }],
  });
  check("CANARY: changing an open decision changes the digest payload", a !== b,
    "decisions are part of the plan, not decoration");

  const c = sprintPlanPayload({
    ...rest,
    sprints: rest.sprints.map((s) => ({ ...s, estimateDays: s.estimateDays + 1 })),
  });
  check("CANARY: changing an estimate changes the digest payload", a !== c);

  const same = sprintPlanPayload({ ...rest });
  check("an unchanged plan produces an identical payload", a === same,
    "no clock or random value leaks into it");
}

/* =========================================================================
   4. the build plan keeps its own promises
   ========================================================================= */

console.log("\n  \x1b[2m--- build plan ---\x1b[0m");

const baseBlueprint: BlueprintInput = {
  projects: [{ id: "p1", name: "GIT Conf" }],
  requirements: [req("R-01")],
  openDecisions: [{ question: "Which stack?", whyItMatters: "Nothing states it", suggestion: "Node" }],
  phases: [{ name: "Phase one", goal: "Start", covers: ["R-01"], exit: "It runs" }],
  diagrams: [{ title: "Flow", basedOn: "clause 3.1", mermaid: "flowchart TD\n A --> B" }],
  brief: "A content management system for a Thai government institution.",
  model: "Claude Haiku 4.5",
  modelApiName: "anthropic/claude-haiku-4-5",
  evidenceCount: 45,
  droppedQuotes: 7,
  generatedAt: "2026-08-04T00:00:00.000Z",
  digest: "def456",
};

const bp = renderBlueprintHtml(baseBlueprint);

check("the AI-draft banner is present, verbatim", bp.includes(AI_DRAFT_BANNER));
check("the provenance footer and digest are present",
  bp.includes("anthropic/claude-haiku-4-5") && bp.includes("provenance-digest: def456"));
check("Part A quotes the clause and names its file",
  bp.includes(THAI_A) && bp.includes("SRS.docx"));
check("CANARY: model-written prose is marked as model-written",
  bp.includes("Orientation, written by the model"),
  "so a summary cannot be mistaken for a sourced requirement");
check("CANARY: a suggestion in Part B is labelled a suggestion",
  bp.includes("A possible default, not a finding"));
check("the number of discarded quotations is on the face of the document",
  bp.includes("7 quote(s) discarded"));

{
  const noDiagram = renderBlueprintHtml({ ...baseBlueprint, mermaidJs: undefined });
  check("CANARY: without the renderer the document SAYS the diagrams are source",
    noDiagram.includes("Shown as source"),
    "rather than appearing to have drawn nothing");

  const withDiagram = renderBlueprintHtml({ ...baseBlueprint, mermaidJs: "/* renderer */" });
  check("with the renderer inlined, that warning is absent",
    !withDiagram.includes("Shown as source") && withDiagram.includes("/* renderer */"));
}

{
  const empty = renderBlueprintHtml({ ...baseBlueprint, requirements: [] });
  check("CANARY: no traced requirement is reported as a finding, not an empty section",
    empty.includes("Nothing could be traced to a quoted clause") &&
    empty.includes("was ever uploaded"));
}

{
  const uncitable = renderBlueprintHtml({
    ...baseBlueprint,
    requirements: [req("R-01", { citable: false })],
  });
  check("CANARY: a requirement from a scanned page is marked never-quotable",
    uncitable.includes("Not quotable"),
    "it may inform the plan and may never be quoted back to the client");
}

/* =========================================================================
   5. both documents share ONE stylesheet
   ========================================================================= */

console.log("\n  \x1b[2m--- shared chrome ---\x1b[0m");

{
  /*
    Two stylesheets that start identical drift within a month, and the drift is
    invisible until a client has both files open. Asserted by comparing a
    fingerprint that only the shared module could produce in both.
  */
  const marker = ".sp-id{font-family:var(--mono)";
  const both = html.includes(marker) && bp.includes("--accent:#0C6B6D");
  check("the sprint plan and the build plan render from one stylesheet",
    both && html.includes("--accent:#0C6B6D"),
    "doc-style.ts, not a copy in each renderer");

  check("both declare a dark mode and an explicit theme override",
    [html, bp].every((d) =>
      d.includes("prefers-color-scheme:dark") && d.includes('[data-theme="dark"]')),
    "the toggle must win in both directions");
}

summary({ name: "plan-checks", passed: pass, failed: fail });
