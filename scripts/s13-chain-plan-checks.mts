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
import { WORKFLOW_TYPES, modelStations, functionNumber } from "../src/lib/factory/v2-model.ts";
import { stopsFor, decisionCount, type LineShape } from "../src/lib/factory/chain-walk.ts";
import {
  validatePlan, planStops, planCostBound, MAX_PLAN_LINES, type PlannedLine,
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

/* -------------------------------------------------------------------- stops */
console.log("\n  the stop count is EXACT, and it is not the decision count\n");

const all = KNOWN.map(plannedOf);
const totals = planStops(all);
check("all ten lines: 27 stops carrying 29 decisions",
  totals.stops === 27 && totals.decisions === 29,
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

const oneLine = planCostBound([plannedOf("code_review")], PER_CALL, 5, 2);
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

/* ------------------------------------------------------ the whole-plan shape */
console.log("\n  what station 0 would put in front of a person\n");
const lines = worked.map((l) => `${l.id}: ${l.stops} stop(s)`);
console.log(`      ${lines.join("  ·  ")}`);
console.log(`      ${w.stops} stops · ${w.decisions} decisions · $${bound.floorUsd} .. $${bound.ceilingUsd} (a bound, not a price)`);

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
console.log();
process.exit(failed ? 1 : 0);
