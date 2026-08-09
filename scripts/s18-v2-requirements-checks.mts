/**
 * Turning a typed request into traced obligations.
 *
 * ---------------------------------------------------------------------------
 * THE CONTAINMENT RULE IS THE WHOLE THING
 * ---------------------------------------------------------------------------
 *
 * The Factory validates a requirement's quote against the corpus passages the
 * model was shown, and drops any that is not there. Factory V2 has no corpus —
 * its obligation comes from a sentence somebody typed — so the same check runs
 * against the request itself.
 *
 * It is not ceremony. A model asked for obligations will produce "the system
 * must be secure" from a request that says nothing of the kind, and a test
 * derived from an invented obligation is worse than having no test: it passes,
 * and it certifies something nobody asked for. Every check below is about that
 * one failure.
 *
 * Run: npm run v2-requirements-checks
 */
import {
  validateBriefRequirements,
  briefRequirementBlock,
  V2_REQUIREMENTS_SYSTEM,
} from "../src/lib/factory/v2-requirements.ts";
import { attachTests } from "../src/lib/factory/requirements.ts";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const BRIEF =
  "a todo list page built with Next.js (TypeScript) and Tailwind CSS: an AddTodo " +
  "input component and a TodoItem component, items can be ticked off and deleted.";

console.log("\nA quote that is not in the request is not an obligation\n");

const good = validateBriefRequirements([
  { quote: "items can be ticked off and deleted", title: "Items can be completed and removed", area: "behaviour" },
  { quote: "an AddTodo input component", title: "There is an AddTodo component", area: "interface" },
], BRIEF);

check("an obligation quoted verbatim survives", good.requirements.length === 2,
  good.requirements.map((r) => r.ref).join(", "));
check("refs number the SURVIVORS, in order",
  good.requirements[0].ref === "REQ-01" && good.requirements[1].ref === "REQ-02",
  "a model-supplied ref would leave holes where drops happened");

/*
  THE ONE THAT MATTERS. Nothing in that request mentions security, and a test
  written from this would pass while certifying an obligation nobody stated.
*/
const invented = validateBriefRequirements([
  { quote: "the system must be secure and performant", title: "Security", area: "quality" },
], BRIEF);
check("an INVENTED obligation is refused", invented.requirements.length === 0);
check("...and the refusal is reported, not swallowed",
  invented.dropped.length === 1 && invented.dropped[0].why === "not in the request",
  "the count is what tells somebody the model is inventing rather than reading");

/* A near-miss is the dangerous case: it reads as though it came from the text. */
const nearMiss = validateBriefRequirements([
  { quote: "items can be ticked off, deleted and archived", title: "Archiving", area: "behaviour" },
], BRIEF);
check("a quote with words ADDED to it is refused", nearMiss.requirements.length === 0,
  "'and archived' is not in the request, and the rest reading correctly is the trap");

const negated = validateBriefRequirements([
  { quote: "items can not be ticked off and deleted", title: "Read only", area: "behaviour" },
], BRIEF);
check("a quote with a negation inserted is refused", negated.requirements.length === 0,
  "the failure that would invert the obligation");

console.log("\nWhat is tolerated, and nothing else\n");

const rewrapped = validateBriefRequirements([
  { quote: "an AddTodo input component\n   and a TodoItem component", title: "Both components", area: "interface" },
], BRIEF);
check("a re-wrapped quote survives", rewrapped.requirements.length === 1,
  "a model re-flowing a long line is not a different quote");
const cased = validateBriefRequirements([
  { quote: "An AddTodo Input Component", title: "Component", area: "interface" },
], BRIEF);
check("a case difference survives", cased.requirements.length === 1);

check("an empty quote is refused",
  validateBriefRequirements([{ quote: "   ", title: "x" }], BRIEF).requirements.length === 0);
check("an empty title is refused",
  validateBriefRequirements([{ quote: "an AddTodo input component", title: "" }], BRIEF).requirements.length === 0);
check("a duplicate obligation is refused once",
  validateBriefRequirements([
    { quote: "an AddTodo input component", title: "A" },
    { quote: "an AddTodo input component", title: "B" },
  ], BRIEF).requirements.length === 1);

/* Rule 5 says twelve. Enforced here so a model ignoring it cannot. */
const many = validateBriefRequirements(
  Array.from({ length: 20 }, (_, i) => ({ quote: BRIEF.slice(0, 20 + i), title: `t${i}` })),
  BRIEF,
);
check("no more than twelve obligations are kept", many.requirements.length === 12,
  `${many.requirements.length} kept, ${many.dropped.length} refused`);

console.log("\nThe chain holds, or the test is dropped\n");

const generated = attachTests({
  proposed: [
    { forRef: "REQ-01", title: "Tick and delete", steps: "click", expected: "the item disappears" },
    { forRef: "REQ-99", title: "Ghost", steps: "x", expected: "y" },
  ],
  requirements: good.requirements,
});
check("a test naming a real obligation attaches",
  generated.tests.length === 1 && generated.tests[0].requirementRef === "REQ-01");
check("a test naming an obligation that does not exist is dropped",
  generated.dropped === 1,
  "run_tests.requirement_id is NOT NULL in 0048 — nothing may float free");
check("an obligation with NO test is reported, not hidden",
  generated.uncovered.includes("REQ-02"),
  "the most important row on the matrix is the one with nothing under it");

console.log("\nWhat the model is told\n");

check("the prompt demands the quote come from the REQUEST, not the plan",
  /copied WORD FOR WORD from the request/.test(V2_REQUIREMENTS_SYSTEM)
    && /Not from the plan/.test(V2_REQUIREMENTS_SYSTEM));
/* Whitespace-tolerant: the prompt is a wrapped array of lines, and a check that
   breaks on a re-wrap would be a check about formatting rather than about what
   the model is told. */
check("...and forbids inventing quality obligations nobody wrote",
  /secure,\s+fast, accessible or tested unless it says so/.test(V2_REQUIREMENTS_SYSTEM));
check("...and allows an empty answer as a real one",
  /return an empty\s+array\. That is a real answer/.test(V2_REQUIREMENTS_SYSTEM),
  "a model with no honest answer must have somewhere to go that is not invention");

const block = briefRequirementBlock(good.requirements);
check("the block shows the ref first, so rule 1 is checkable",
  block.startsWith("REQ-01") && block.includes("quoted from the request:"));

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
console.log();
process.exit(failed ? 1 : 0);
