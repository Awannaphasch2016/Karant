/*
  ADR-0005's bar, live: compile() of the DSL-authored lines must deep-equal
  the literal WORKFLOW_TYPES — all ten lines, in order, and the station
  vocabulary itself. Promoted from proto/dsl-core's parity.proto.mts when the
  DSL seed landed in src/lib/dsl/.

  Also asserts what the new surface field must NOT do: widen the v2-model
  projection. deepStrictEqual would catch a leaked `surface` key on any
  decision, and one check makes that explicit.

  Run:  npm run dsl-parity-checks
*/

import assert from "node:assert/strict";
import { FUNCTION_IDS, WORKFLOW_TYPES } from "../src/lib/factory/v2-model.ts";
import { STATIONS, compile, surfaces, decisionPointId } from "../src/lib/dsl/core.ts";
import { DSL_LINES } from "../src/lib/dsl/lines.ts";
import { summary } from "./lib/summary.mjs";

let pass = 0;

/* The vocabulary itself — if these drift, every number below lies. */
assert.deepStrictEqual([...STATIONS], [...FUNCTION_IDS]);
pass++;
console.log("  ok  STATIONS deep-equals FUNCTION_IDS (11 stations)");

const compiled = compile(DSL_LINES);

assert.strictEqual(compiled.length, WORKFLOW_TYPES.length);
pass++;
console.log(`  ok  ${compiled.length} lines compiled, ${WORKFLOW_TYPES.length} in the literal`);

for (let i = 0; i < WORKFLOW_TYPES.length; i++) {
  assert.deepStrictEqual(
    compiled[i],
    WORKFLOW_TYPES[i],
    `line ${i} (${WORKFLOW_TYPES[i]?.id}) differs`,
  );
  pass++;
  console.log(`  ok  ${compiled[i]!.id} — uses, decisions and inFactory identical`);
}

/* The whole array at once, so ordering itself is asserted. */
assert.deepStrictEqual(compiled, WORKFLOW_TYPES as unknown as typeof compiled);
pass++;
console.log("  ok  full-array deep equality, order included");

/* The surface field lives in the authored model and must NOT leak into the
   v2-model projection — it comes out through its own named projection. */
assert.ok(
  compiled.every((l) => l.decisions.every((d) => !("surface" in d))),
  "a compiled decision carries a surface key — the v2-model projection widened",
);
const shapes = surfaces(DSL_LINES);
assert.strictEqual(shapes.get(decisionPointId("feature_development", "design_tradeoffs")), "comparison");
assert.strictEqual(shapes.get(decisionPointId("bug_fixing", "root_cause_unclear")), undefined);
pass++;
console.log("  ok  surface stays out of compile(); surfaces() carries it, absent stays absent");

/* Canary: a perturbed line must FAIL, or this file tests nothing. */
const perturbed = structuredClone(compiled);
perturbed[0]!.uses[0] = 2;
let refused = false;
try {
  assert.deepStrictEqual(perturbed, WORKFLOW_TYPES as unknown as typeof compiled);
} catch {
  refused = true;
}
assert.ok(refused, "the parity assertion accepted a perturbed line — it cannot fail");
pass++;
console.log("  ok  CANARY: a perturbed line is refused, so the check can fail");

console.log("");
summary({ name: "dsl-parity-checks", passed: pass, failed: 0 });
