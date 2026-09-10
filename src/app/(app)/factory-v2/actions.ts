"use server";

/**
 * Cookie-context bindings for the Factory V2 run loop.
 *
 * -----------------------------------------------------------------------------
 * THE LOOP LIVES IN `src/lib/factory/v2-run.ts` NOW — THIS FILE ONLY BINDS IT
 * -----------------------------------------------------------------------------
 *
 * These wrappers exist so the components keep calling server actions with the
 * same names and shapes they always did, while the orchestration itself is a
 * lib module that `app/api/factory-v2/` binds to a bearer-token context for
 * headless callers. One copy of the loop, two transports.
 *
 * Context assembly itself is `buildCtx({ kind: "cookie" })` in `src/lib/api/ctx.ts`, shared
 * by every thin action. Nothing may be added here beyond calling it. Logic
 * added to a wrapper exists for the browser and silently not for the API,
 * which is exactly the drift the extraction removed. The design commentary — why a V2 run is a real
 * `runs` row, why every write is checked, why a browser may not write an ask —
 * moved with the code; read it there.
 *
 * `"use server"` constraint (see CLAUDE.md): every runtime export below is an
 * async function. Type re-exports are erased at build time and are safe.
 */

import { buildCtx } from "@/lib/api/ctx";
import * as run from "@/lib/factory/v2-run";

// one-door: src/lib/factory/v2-run.ts

export type {
  StartResult,
  StepResult,
  StationResult,
  SendBackResult,
  CorrectResult,
  PackageResult,
} from "@/lib/factory/v2-run";

export async function startRun(
  input: Parameters<typeof run.startRun>[1],
): Promise<run.StartResult> {
  return run.startRun(await buildCtx({ kind: "cookie" }), input);
}

export async function advance(runId: string, station: number): Promise<run.StepResult> {
  return run.advance(await buildCtx({ kind: "cookie" }), runId, station);
}

export async function recordDecision(
  runId: string,
  decisionId: string,
  station: number,
): Promise<run.StepResult> {
  return run.recordDecision(await buildCtx({ kind: "cookie" }), runId, decisionId, station);
}

export async function sendBack(
  runId: string,
  station: number,
  reason: string,
): Promise<run.SendBackResult> {
  return run.sendBack(await buildCtx({ kind: "cookie" }), runId, station, reason);
}

export async function correctStation(
  runId: string,
  station: number,
  text: string,
): Promise<run.CorrectResult> {
  return run.correctStation(await buildCtx({ kind: "cookie" }), runId, station, text);
}

export async function finishRun(runId: string): Promise<run.StepResult> {
  return run.finishRun(await buildCtx({ kind: "cookie" }), runId);
}

export async function runStation(
  input: Parameters<typeof run.runStation>[1],
): Promise<run.StationResult> {
  return run.runStation(await buildCtx({ kind: "cookie" }), input);
}

export async function packageRun(
  input: Parameters<typeof run.packageRun>[1],
): Promise<run.PackageResult> {
  return run.packageRun(await buildCtx({ kind: "cookie" }), input);
}
