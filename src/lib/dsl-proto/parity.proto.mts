/*
  PROTOTYPE — THROWAWAY. The parity check of ADR-0005, prototyped: compile()
  of the DSL-authored lines must deep-equal the literal WORKFLOW_TYPES —
  all ten lines, in order, and the station vocabulary itself.

  Run:  node --no-warnings src/lib/dsl-proto/parity.proto.mts
*/

import assert from "node:assert/strict";
import { FUNCTION_IDS, WORKFLOW_TYPES } from "../factory/v2-model.ts";
import { STATIONS, compile } from "./proto.ts";
import { PROTO_LINES } from "./lines.proto.ts";

let pass = 0;

/* The vocabulary itself — if these drift, every number below lies. */
assert.deepStrictEqual([...STATIONS], [...FUNCTION_IDS]);
pass++;
console.log("  ok  STATIONS deep-equals FUNCTION_IDS (11 stations)");

const compiled = compile(PROTO_LINES);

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

/* And the whole array at once, so ordering itself is asserted. */
assert.deepStrictEqual(compiled, WORKFLOW_TYPES as unknown as typeof compiled);
pass++;
console.log("  ok  full-array deep equality, order included");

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

console.log(`\n${pass} passed - 0 failed`);
