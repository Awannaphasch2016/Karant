/**
 * Station 0's arithmetic, exercised without a model call or a database.
 *
 * ---------------------------------------------------------------------------
 * WHY THE CALCULATE BUTTON'S TWO NUMBERS ARE TESTED APART
 * ---------------------------------------------------------------------------
 *
 * CHAINS.md §13.3: stops are EXACT and cost is a BOUND, and rendering them
 * alike implies both are known. So they are asserted apart here too — the stop
 * count is checked against v2-model.ts to the number, and the cost is checked
 * only for the properties a bound must have (floor <= ceiling, both scale with
 * the plan, neither claims to be measured).
 *
 * Run: npm run chain-plan-checks
 */
import { summary } from "./lib/summary.mjs";
import { WORKFLOW_TYPES, modelStations, functionNumber } from "../src/lib/factory/v2-model.ts";
import { stopsFor, decisionCount, type LineShape } from "../src/lib/factory/chain-walk.ts";
import {
  validatePlan, planStops, planCostBound, planNotes, addsNothingUnread, MAX_PLAN_LINES, type PlannedLine,
} from "../src/lib/factory/chain-plan.ts";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const shapeOf = (w: (typeof WORKFLOW_TYPES)[number]): LineShape => ({
  stations: modelStations(w),
  decisions: w.decisions.map((d) => ({ station: functionNumber(d.at), id: d.id })),
});

const EXECUTE = functionNumber("execute");
const plannedOf = (id: string): PlannedLine => {
  const w = WORKFLOW_TYPES.find((x) => x.id === id)!;
  const shape = shapeOf(w);
  return {
    id,
    stops: stopsFor(shape).length,
    decisions: decisionCount(shape),
    modelCalls: shape.stations.length,
    loops: shape.stations.includes(EXECUTE),
  };
};

const KNOWN = WORKFLOW_TYPES.map((w) => w.id);

console.log("\nstation 0 — the plan, priced before anything is spent\n");

/* --------------------------------------------------------------- validation */
console.log("  a plan that cannot justify itself is refused\n");

check("an empty plan is refused", validatePlan([], KNOWN).some((p) => p.kind === "empty-plan"));

check("a line with no quote is refused",
  validatePlan([{ line: "code_review", quote: "" }], KNOWN)
    .some((p) => p.kind === "no-justification"),
  "§4.3 — a line that cannot quote anything does not go in the plan");

check("a line that is not one of the ten is refused",
  validatePlan([{ line: "made_up_line", quote: "because" }], KNOWN)
    .some((p) => p.kind === "unknown-line"));

check("the same line twice is refused",
  validatePlan(
    [{ line: "code_review", quote: "a" }, { line: "code_review", quote: "b" }], KNOWN)
    .some((p) => p.kind === "duplicate-line"));

check(`a plan longer than ${MAX_PLAN_LINES} lines is refused`,
  validatePlan(
    Array.from({ length: MAX_PLAN_LINES + 1 }, () => ({ line: "code_review", quote: "q" })), KNOWN)
    .some((p) => p.kind === "too-long"));

check("CANARY: a well-formed plan has NO problems",
  validatePlan(
    [{ line: "requirement_discovery", quote: "everything that Business need to use" },
     { line: "feature_development", quote: "Build me an accountant application" }], KNOWN).length === 0,
  "or every refusal above is satisfied by a validator that rejects everything");

check("ALL problems are reported, not just the first",
  validatePlan([{ line: "nope", quote: "" }], KNOWN).length === 2,
  "a planner that learns one fault per paid call pays three times to learn three");

/* ---------------------------------------------- a person picked it themselves */
console.log("\n  a hand-picked line is justified by the picking\n");

check("a line chosen BY HAND needs no quote",
  validatePlan([{ line: "feature_development", chosenByHand: true }], KNOWN).length === 0,
  "the start form takes a brief and a dropdown; there is often no request to quote from");

check("...and that is the ONLY thing it excuses",
  validatePlan([{ line: "not_a_line", chosenByHand: true }], KNOWN)
    .every((p) => p.kind === "unknown-line"),
  "an unknown line is still unknown, however deliberately somebody picked it");

check("CANARY: without the flag, the same entry is still refused",
  validatePlan([{ line: "feature_development" }], KNOWN)
    .some((p) => p.kind === "no-justification"),
  "or the quote rule has been switched off for everybody rather than widened");

check("a hand-picked line still cannot appear twice",
  validatePlan(
    [{ line: "code_review", chosenByHand: true }, { line: "code_review", chosenByHand: true }], KNOWN)
    .some((p) => p.kind === "duplicate-line"));

check("an EMPTY quote plus the flag is accepted; empty quote alone is not",
  validatePlan([{ line: "documentation", quote: "", chosenByHand: true }], KNOWN).length === 0
  && validatePlan([{ line: "documentation", quote: "" }], KNOWN)
       .some((p) => p.kind === "no-justification"),
  "the flag is the justification, not a defaulted quote");

/* --------------------------------------------------- a trim needs no re-read */
console.log("\n  a pure trim cannot hide an obligation nobody has read\n");

const READ = "Build a simple calculator app — add, subtract, multiply, divide, in the browser";

check("identical text is unchanged", addsNothingUnread(READ, READ));

check("deleting a contiguous chunk is a pure trim",
  addsNothingUnread(READ, "Build a simple calculator app — in the browser"));

check("deleting scattered words is still a pure trim",
  addsNothingUnread(READ, "Build calculator app multiply, in the browser"),
  "noise removed from more than one place at once, not only from the end");

check("emptying the request entirely is a pure trim",
  addsNothingUnread(READ, ""),
  "blocked elsewhere -- every quote breaks against an empty request -- not by this");

check("CANARY: appending new words is NOT a pure trim",
  !addsNothingUnread(READ, READ + " and show a running total"),
  "an insertion can hide an obligation nobody has extracted; only a deletion cannot");

check("CANARY: inserting one word in the middle is NOT a pure trim",
  !addsNothingUnread(READ, "Build a simple calculator app — add, subtract, multiply, divide, quickly, in the browser"),
  "the tail is unchanged; a length-only or suffix-only check would miss this");

check("a same-length case change is NOT a pure trim",
  !addsNothingUnread(READ, READ.toLowerCase()),
  "compared on raw strings, not comparable()'s normalised form -- station 0 has not read THIS casing");

check("text longer than what was read is NOT a pure trim",
  !addsNothingUnread("short", "short and longer"));

/* -------------------------------------------------------------------- stops */
console.log("\n  the stop count is EXACT, and it is not the decision count\n");

const all = KNOWN.map(plannedOf);
const totals = planStops(all);
/* 27 and 29 across ten lines until 2026-09-14, when iso_documents added one
   line of three stops and three decisions (0081). A pin, not a derivation, on
   purpose: this is the arithmetic of stopsFor checked against a number a person
   counted, and it should have to be moved by hand when a line is added. */
check("all eleven lines: 30 stops carrying 32 decisions",
  totals.stops === 30 && totals.decisions === 32,
  `${totals.stops} stops, ${totals.decisions} decisions`);

const worked = ["requirement_discovery", "feature_development", "documentation", "sales_deal_closing"]
  .map(plannedOf);
const w = planStops(worked);
check("the accountant-app plan: 11 stops carrying 12 decisions",
  w.stops === 11 && w.decisions === 12,
  `${w.stops} stops, ${w.decisions} decisions — the interruption count is the smaller one`);

check("a chain of one is just that line's stops",
  planStops([plannedOf("feature_development")]).stops === 3,
  "CHAINS.md §7 — a chain of ONE is today's product");

/* --------------------------------------------------------------------- cost */
console.log("\n  the cost is a BOUND, and says so\n");

const PER_CALL = 0.0813;          // one Execute at the estimator ceiling, Haiku
const bound = planCostBound(worked, PER_CALL, 5, 2);

check("the floor is never above the ceiling", bound.floorUsd <= bound.ceilingUsd,
  `$${bound.floorUsd} .. $${bound.ceilingUsd}`);

check("it does not claim to be measured", bound.measured === false,
  "§10 row one — what a station actually emits has never been observed");

/*
  `project_coordination`, NOT `code_review`. This check needs a line with no
  Execute, and it named `code_review` until 2026-09-13, when that line gained
  one — so the check kept passing its own assertion against a line that had
  stopped being an example of it. It went red on the change, which is the whole
  point of naming the property in the title rather than the line.
*/
const oneLine = planCostBound([plannedOf("project_coordination")], PER_CALL, 5, 2);
check("a line with no Execute has floor === ceiling",
  oneLine.floorUsd === oneLine.ceilingUsd,
  `$${oneLine.floorUsd} — nothing loops, so there is no range to give`);

const looping = planCostBound([plannedOf("feature_development")], PER_CALL, 5, 2);
check("a line WITH an Execute has a real range",
  looping.ceilingUsd > looping.floorUsd,
  `$${looping.floorUsd} .. $${looping.ceilingUsd} — Execute loops to 5 and Verify reworks twice`);

check("more lines cost more", planCostBound(all, PER_CALL, 5, 2).ceilingUsd > bound.ceilingUsd,
  "ten lines bound higher than four");

check("raising the rework ceiling raises the bound",
  planCostBound(worked, PER_CALL, 5, 4).ceilingUsd > bound.ceilingUsd,
  "§6.4 makes the lap ceiling a per-org setting; the estimate has to follow it");


/* ------------------------------------------------------------------ ordering */
console.log("\n  ordering notes — advisory, never a refusal\n");

check("§4's OWN worked plan raises no note",
  planNotes(["requirement_discovery","feature_development","documentation","sales_deal_closing"]).length === 0,
  "engineering to commercial is forward, not backwards — a matrix tight enough to catch the typo would have rejected this");

const typo = planNotes(["accounting_finance","incident_response"]);
check("the typo §4.3 named IS flagged",
  typo.some((n) => n.kind === "goes-backwards"),
  "accounting_finance → incident_response — account for it, then put out a fire");

check("...as a NOTE, so nothing is blocked",
  validatePlan([{ line: "accounting_finance", quote: "q" }, { line: "incident_response", quote: "q" }],
    KNOWN).length === 0,
  "problems block, notes inform — a person who meant it may still proceed");

check("lines in the same phase raise nothing",
  planNotes(["bug_fixing","feature_development"]).length === 0,
  "fixing then building is ordinary work, not a mistake");

check("a single-line plan raises nothing",
  planNotes(["feature_development"]).length === 0, "there is no step to judge");

check("the legitimate backwards case IS flagged, and that is accepted",
  planNotes(["code_review","requirement_discovery"]).some((n) => n.kind === "goes-backwards"),
  "a review finding the requirement was wrong is exactly this shape — the note says look, not stop");

check("a line the ladder does not know is reported, not silently skipped",
  planNotes(["feature_development","not_a_line"]).some((n) => n.kind === "unknown-order"),
  "a new line added to v2-model and not to PHASE would otherwise pass unremarked");

/* Every line the product knows must sit somewhere on the ladder, or the note
   above fires for a real line and reads as a defect in the plan rather than a
   gap in this file. */
const unplaced = KNOWN.filter((id) => planNotes([id]).some((n) => n.kind === "unknown-order"));
check("CANARY: all ten known lines are placed on the ladder", unplaced.length === 0,
  unplaced.length ? `missing: ${unplaced.join(", ")}` : "no line falls through");

/* ------------------------------------------------------ the whole-plan shape */
console.log("\n  what station 0 would put in front of a person\n");
const lines = worked.map((l) => `${l.id}: ${l.stops} stop(s)`);
console.log(`      ${lines.join("  ·  ")}`);
console.log(`      ${w.stops} stops · ${w.decisions} decisions · $${bound.floorUsd} .. $${bound.ceilingUsd} (a bound, not a price)`);

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
console.log();
summary({ name: "chain-plan-checks", passed, failed });
