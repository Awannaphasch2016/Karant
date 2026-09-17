/**
 * The chain walk's decision, exercised across every line and every station.
 *
 * ---------------------------------------------------------------------------
 * NO DATABASE, NO NETWORK, NO MONEY
 * ---------------------------------------------------------------------------
 *
 * `api/chains/walk` calls a model in the middle of its loop, so the loop cannot
 * be exercised without paying a vendor — and `v2-loop.ts` records what that
 * means: "a test that costs money is a test nobody runs twice."
 *
 * So the part that must not be wrong lives in `chain-walk.ts`, decidable from a
 * workflow and a number. This drives it through every station of all ten lines,
 * for nothing, in milliseconds.
 *
 * Run: npm run chain-walk-checks
 */
import { summary } from "./lib/summary.mjs";
import { WORKFLOW_TYPES, modelStations, functionNumber } from "../src/lib/factory/v2-model.ts";
import {
  nextStep, stopsFor, decisionCount, longestUnattended, endsOnAStop, type LineShape,
} from "../src/lib/factory/chain-walk.ts";

/** v2-model speaks workflows; chain-walk speaks shapes. This is the seam. */
const shapeOf = (w: (typeof WORKFLOW_TYPES)[number]): LineShape => ({
  stations: modelStations(w),
  decisions: w.decisions.map((d) => ({ station: functionNumber(d.at), id: d.id })),
});

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

console.log("\nthe chain walk — pure logic, all ten lines\n");

/* --------------------------------------------------------- it terminates */
for (const w of WORKFLOW_TYPES) {
  let done = 0;
  let guard = 0;
  const visited: number[] = [];
  for (;;) {
    if (++guard > 100) break;                       // an infinite walk is the failure
    const step = nextStep(shapeOf(w), done);
    if (step.kind === "line-complete") break;
    visited.push(step.station);
    done = step.station;
  }
  const expected = modelStations(w);
  check(`${w.id}: visits exactly its model stations, in order`,
    guard <= 100 && JSON.stringify(visited) === JSON.stringify(expected),
    guard > 100 ? "DID NOT TERMINATE" : `[${visited.join(", ")}]`);
}

/* ------------------------------------------------- it stops where it must */
console.log("\n  a stop after every decision, and nowhere else\n");
for (const w of WORKFLOW_TYPES) {
  const decisionStations = new Set(w.decisions.map((d) => functionNumber(d.at)));
  const stopped: number[] = [];
  let done = 0;
  for (;;) {
    const step = nextStep(shapeOf(w), done);
    if (step.kind === "line-complete") break;
    if (step.stopAfter) stopped.push(step.station);
    done = step.station;
  }
  const want = [...decisionStations].sort((a, b) => a - b);
  check(`${w.id}: stops at ${want.length}, exactly its decision points`,
    JSON.stringify(stopped) === JSON.stringify(want),
    `stopped at [${stopped.join(", ")}]`);
}

/* ------------------------------------------------------------ the count */
console.log("\n  the numbers CHAINS.md and 0060 both carry\n");
const decisions = WORKFLOW_TYPES.reduce((n, w) => n + decisionCount(shapeOf(w)), 0);
const stops = WORKFLOW_TYPES.reduce((n, w) => n + stopsFor(shapeOf(w)).length, 0);
/* Twenty-nine across ten lines until 0081 added iso_documents' three. */
check("thirty-two DECISION POINTS across the eleven lines", decisions === 32,
  `${decisions} — 0081's vocabulary`);
/*
  AND THEY ARE NOT THE SAME NUMBER. requirement_discovery puts two decisions at
  `decide` (station 6), so a person answers both at ONE stop. CHAINS.md §5.1 said
  twenty-nine of both until this check counted them.
*/
const doubled = WORKFLOW_TYPES
  .map((w) => ({ id: w.id, d: decisionCount(shapeOf(w)), s: stopsFor(shapeOf(w)).length }))
  .filter((x) => x.d !== x.s);
check("...but FEWER stops, because some lines put two decisions on one station",
  stops < decisions,
  `${stops} stops for ${decisions} decisions — doubled on ${doubled.map((x) => `${x.id} (${x.d}->${x.s})`).join(", ")}`);

/* -----------------------------------------------------------------------
   THE STRUCTURAL FACT PHASE 3 RESTS ON.

   "Every line's final segment is EMPTY" — the last model station on every line
   IS a decision, so nothing runs after the last stop. That is what makes a line
   boundary always crossable by a person, and therefore what makes a background
   driver unnecessary. If it is ever false for even one line, that line can
   finish itself unattended and the no-driver design is wrong for it.
   ----------------------------------------------------------------------- */
console.log("\n  every line's FINAL segment is empty — the fact the design rests on\n");
for (const w of WORKFLOW_TYPES) {
  const stations = modelStations(w);
  const last = stations[stations.length - 1];
  check(`${w.id}: its last model station is a decision`,
    endsOnAStop(shapeOf(w)),
    `last station ${last} — nothing runs after the final stop, so a person always crosses the line boundary`);
}

/* --------------------------------------------------- the longest stretch */
console.log("\n  how far a chain ever runs unattended\n");
let worst = { line: "", n: 0 };
for (const w of WORKFLOW_TYPES) {
  const n = longestUnattended(shapeOf(w));
  if (n > worst.n) worst = { line: w.id, n };
}
check("no line runs more than four model stations unattended", worst.n <= 4,
  `longest is ${worst.n}, on ${worst.line} — the unit a request must afford`);

/* ------------------------------------------------------- the worked plan */
console.log("\n  the plan from CHAINS.md §4, counted\n");
const worked = ["requirement_discovery", "feature_development", "documentation", "sales_deal_closing"];
const plan = worked.map((id) => {
  const w = WORKFLOW_TYPES.find((x) => x.id === id)!;
  return { line: id, stops: stopsFor(shapeOf(w)) };
});
const planStops = plan.reduce((n, p) => n + p.stops.length, 0);
check("the accountant-app plan stops eleven times", planStops === 11,
  plan.map((p) => `${p.line} ${p.stops.length}`).join(" · ") +
  ` — twelve DECISIONS, eleven stops`);

/* --------------------------------------------------------------- resume */
console.log("\n  resuming from any point lands where it should\n");
const fd = WORKFLOW_TYPES.find((w) => w.id === "feature_development")!;
const fdShape = shapeOf(fd);
const fdStations = fdShape.stations;
let resumeOk = true;
for (const s of fdStations) {
  const step = nextStep(fdShape, s);
  const expect = fdStations.find((x) => x > s);
  if (expect === undefined) { if (step.kind !== "line-complete") resumeOk = false; }
  else if (step.kind !== "run" || step.station !== expect) resumeOk = false;
}
check("resuming after any station picks the next one", resumeOk,
  "current_function is read off the row, so a resumed walk cannot skip or repeat");

const fromZero = nextStep(fdShape, 0);
check("a run that has not started begins at its first model station",
  fromZero.kind === "run" && fromZero.station === fdStations[0],
  `station ${fromZero.kind === "run" ? fromZero.station : "-"}`);

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
console.log();
summary({ name: "chain-walk-checks", passed, failed });
