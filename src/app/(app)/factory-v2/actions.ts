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
import * as noteUrl from "@/lib/runs/note-url";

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

// one-door: src/lib/runs/note-url.ts
/**
 * A fresh presigned link to one station's note, minted NOW.
 *
 * Thin by the rule and thin in fact: build the ctx, call the module, return.
 * The browser asks for this at the moment it opens a station, because a link
 * signed when the page rendered has usually expired by then — fifteen minutes
 * is shorter than a person watches a chain run.
 */
export async function stationNoteUrl(
  runId: string,
  station: number,
): Promise<noteUrl.NoteUrlResult> {
  return noteUrl.stationNoteUrl(await buildCtx({ kind: "cookie" }), runId, station);
}

/**
 * A fresh link to one file the run produced.
 *
 * // one-door: src/lib/runs/note-url.ts
 *
 * Thin by the rule and thin in fact. Asked for at the moment somebody presses
 * Download, because a link signed when the page rendered has usually expired by
 * then — and a finished run never re-renders the page that holds it.
 */
export async function artifactUrl(
  runId: string,
  artifactId: string,
): Promise<noteUrl.NoteUrlResult> {
  return noteUrl.artifactUrl(await buildCtx({ kind: "cookie" }), runId, artifactId);
}

export async function correctStation(
  runId: string,
  station: number,
  text: string,
  /* Defaults to the free path, so every caller that predates the choice keeps
     the behaviour it had. See `v2-run.ts` for why that default and not the
     documented one. */
  rebuild = false,
): Promise<run.CorrectResult> {
  return run.correctStation(await buildCtx({ kind: "cookie" }), runId, station, text, rebuild);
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
