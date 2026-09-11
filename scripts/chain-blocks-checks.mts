/**
 * THE TWO BLOCKS THAT GET APPENDED TO A CHAIN REQUEST — PURE.
 *
 * A chain request accumulates two machine-managed sections: what the project
 * search FOUND, and the CLARIFICATIONS a person answered at the planning stop.
 * Both are idempotent by design — re-running either rewrites its own block
 * rather than stacking copies.
 *
 * -----------------------------------------------------------------------------
 * THE BUG THESE CHECKS EXIST FOR — reported 2026-09-11 from the chain form
 * -----------------------------------------------------------------------------
 *
 * "This step is blocking me again and again." Pressing "Read the request"
 * DELETED the person's answers every time, because `stripRetrieved` cut from
 * its marker to the end of the text — and in the real order the clarifications
 * sit AFTER the retrieved block. Their answers vanished, the request changed,
 * the read went stale, and the page told them to read it again. A loop with no
 * exit, and it cost a paid call on every lap.
 *
 * The CANARY at the end reproduces the old cut and asserts it loses the
 * answers, so the fix cannot be undone quietly.
 *
 * Run: npm run chain-blocks-checks
 */
import {
  appendClarifications, stripClarifications,
  appendRetrieved, stripRetrieved, hasRetrievedBlock, baseRequest,
} from "../src/lib/factory/chain-blocks.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const REQUEST = "Build a simple calculator app — add, subtract, multiply, divide, in the browser";
const FOUND = "The project's indexed documents are ready, and nothing in them matched this request.";
const ANSWERS = [
  "- Should the calculator handle decimal numbers, or only integers? only integers",
  "- documentation: Produce the nine ISO delivery documents, one per phase: 1. Project Planning…",
];

console.log("\nthe two appended blocks\n");

check("a fresh request has no retrieved block", !hasRetrievedBlock(REQUEST));
check("appendRetrieved adds one", hasRetrievedBlock(appendRetrieved(REQUEST, FOUND)));
check("appendRetrieved is idempotent — twice does not stack",
  (appendRetrieved(appendRetrieved(REQUEST, FOUND), FOUND).match(/Found in the project/g) ?? []).length === 1);
check("appendClarifications is idempotent — answering twice REWRITES",
  (appendClarifications(appendClarifications(REQUEST, ANSWERS), ANSWERS).match(/Clarifications/g) ?? []).length === 1);
check("stripClarifications leaves the person's words",
  stripClarifications(appendClarifications(REQUEST, ANSWERS)) === REQUEST);

console.log("\nthe order a person actually produces\n");

/* 1. read -> retrieved appended. 2. answer -> clarifications appended AFTER it. */
const afterRead = appendRetrieved(REQUEST, FOUND);
const afterAnswering = appendClarifications(afterRead, ANSWERS);

check("the real order is retrieved FIRST, clarifications SECOND",
  afterAnswering.indexOf("Found in the project") < afterAnswering.indexOf("Clarifications"),
  "the first read happens before the questions can be answered");
check("answering keeps the retrieved block", hasRetrievedBlock(afterAnswering));
check("answering keeps the person's original request", afterAnswering.startsWith(REQUEST));

console.log("\nreading a SECOND time — the reported bug\n");

const afterSecondRead = appendRetrieved(afterAnswering, FOUND);

check("a second read KEEPS the answers",
  afterSecondRead.includes("only integers"),
  "this is the line that was being deleted on every read");
check("a second read keeps every answer, not just the first",
  ANSWERS.every((a) => afterSecondRead.includes(a.slice(2, 40))));
check("a second read keeps the line justification inside the answers",
  afterSecondRead.includes("documentation: Produce the nine ISO delivery documents"),
  "a lost justification also unticks a workflow's quote");
check("a second read still refreshes the retrieved block, exactly one copy",
  (afterSecondRead.match(/Found in the project/g) ?? []).length === 1);
check("a second read keeps the original request first", afterSecondRead.startsWith(REQUEST));
check("THE LOOP IS BROKEN: reading twice in a row changes nothing further",
  appendRetrieved(afterSecondRead, FOUND) === afterSecondRead,
  "a stable request is what lets the staleness warning clear");

console.log("\nthe old behaviour, still correct where it was correct\n");

check("with NO clarifications after it, stripRetrieved removes to the end",
  stripRetrieved(appendRetrieved(REQUEST, FOUND)) === REQUEST);
check("stripRetrieved on text that has no block returns it untouched",
  stripRetrieved(REQUEST) === REQUEST);
check("clarifications alone, no retrieved block, survive stripRetrieved",
  stripRetrieved(appendClarifications(REQUEST, ANSWERS)) === appendClarifications(REQUEST, ANSWERS));

console.log("\nA READ REGENERATES — it does not accumulate\n");

check("baseRequest recovers the person's own words from a fully-built request",
  baseRequest(afterSecondRead) === REQUEST,
  "both machine blocks removed, nothing of theirs lost");
check("baseRequest is a no-op on words that carry no blocks",
  baseRequest(REQUEST) === REQUEST);
check("baseRequest strips clarifications that come FIRST too",
  baseRequest(appendRetrieved(appendClarifications(REQUEST, ANSWERS), FOUND)) === REQUEST,
  "order-independent, so a legacy request in either order rebuilds the same");

/* What readIt now does: strip to the words, rebuild the answers, let the
   server append a fresh retrieved block. Run it TWICE and compare. */
const regenerate = (text: string) =>
  appendRetrieved(appendClarifications(baseRequest(text), ANSWERS), FOUND);

const once = regenerate(afterSecondRead);
const twice = regenerate(once);
check("regenerating twice yields the IDENTICAL request — it converges",
  once === twice,
  "a request that stops moving is what lets the staleness warning clear");
check("the rebuilt request holds exactly one of each block",
  (once.match(/Found in the project/g) ?? []).length === 1
  && (once.match(/Clarifications/g) ?? []).length === 1);
check("the rebuilt request puts the person's words FIRST", once.startsWith(REQUEST));
check("the rebuilt request keeps every answer", ANSWERS.every((a) => once.includes(a)));
check("REGENERATED, not appended: ten reads do not grow the request",
  [1,2,3,4,5,6,7,8,9,10].reduce((acc) => regenerate(acc), once) === once);

console.log("\nthe canary\n");

/*
  The OLD cut: from the marker to the end of the text. Reproduce it and assert
  it destroys the answers — so if anyone restores that one-liner, the check
  above stops being a formality.
*/
const RETRIEVED_MARKER = "\n\n--- Found in the project's documents (search, not written by you) ---\n";
const oldStrip = (text: string) => {
  const at = text.indexOf(RETRIEVED_MARKER);
  return at === -1 ? text : text.slice(0, at);
};
const oldResult = oldStrip(afterAnswering) + RETRIEVED_MARKER + FOUND;
check("CANARY the old cut LOSES the answers",
  !oldResult.includes("only integers") && afterSecondRead.includes("only integers"),
  "reproduced: every read deleted what the person typed");

if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "chain-blocks-checks", passed, failed });
