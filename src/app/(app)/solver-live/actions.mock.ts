/*
  PROTOTYPE — mock of ../factory-v2/actions for the live driver's harness.

  The REAL actions cost money and need a signed-in session; this mock lets the
  DRIVER's logic be walked end to end for nothing: the station loop, the
  Execute iteration, the Verify→incident→repair path, decision recording, and
  packaging. It deliberately scripts one Execute pass that is NOT done and one
  Verify with a blocking finding, so the two loops in LiveClient actually run.

  Never imported by product code — only substituted for the real module by the
  harness's esbuild alias (see run-live-harness.mjs).
*/

let executeCalls = 0;
let verifyCalls = 0;

export const mockLog: string[] = [];

export async function startRun(input: { workflowId: string; projectId: string; brief: string }) {
  mockLog.push(`startRun ${input.workflowId} project=${input.projectId}`);
  return { ok: true as const, runId: "mock-run-0000000000000000" };
}

export async function advance(_runId: string, station: number) {
  mockLog.push(`advance ${station}`);
  return { ok: true as const };
}

export async function runStation(input: { station: number; brief: string }) {
  mockLog.push(`runStation ${input.station} brief=${input.brief.length}ch`);
  if (input.station === 8) {
    executeCalls += 1;
    return {
      ok: true as const,
      text: `execute pass ${executeCalls}`,
      usd: 0.5,
      charged: true,
      files: ["app/page.tsx", "package.json"],
      done: executeCalls >= 2,
      iteration: executeCalls,
      openItems: executeCalls >= 2 ? [] : ["wire the refund threshold"],
    };
  }
  if (input.station === 9) {
    verifyCalls += 1;
    return {
      ok: true as const,
      text:
        verifyCalls === 1
          ? "verify: app/page.tsx imports through @/ but tsconfig declares no paths"
          : "verify: clean pass",
      usd: 0.1,
      charged: true,
      blocking: verifyCalls === 1 ? 1 : 0,
      checked: true,
    };
  }
  return { ok: true as const, text: `station ${input.station} note`, usd: 0.2, charged: true };
}

export async function recordDecision(_runId: string, decisionId: string, station: number) {
  mockLog.push(`recordDecision ${decisionId}@${station}`);
  return { ok: true as const };
}

export async function finishRun() {
  mockLog.push("finishRun");
  return { ok: true as const };
}

export async function packageRun(input: { brief: string }) {
  mockLog.push(`packageRun brief=${input.brief.length}ch`);
  return { ok: true as const, filename: "solver-live-demo.zip", url: "/mock.zip", bytes: 123456 };
}
