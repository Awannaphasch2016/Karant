"use server";

/**
 * Cookie-context bindings for the Software Factory gate loop.
 *
 * The operations live in `src/lib/factory/v1-run.ts` — every gate's work, the
 * append-only gate log, the second-press rule, the reasons behind each — and
 * `app/api/v1/factory/` binds the same functions to a bearer token. This file
 * assembles `buildCtx({ kind: "cookie" })` and calls through; nothing else may be added here
 * (docs/adr/0006-one-door.md). Signatures are unchanged so no caller moves.
 */

import { buildCtx } from "@/lib/api/ctx";
import * as run from "@/lib/factory/v1-run";

// one-door: src/lib/factory/v1-run.ts

export type { FactoryResult } from "@/lib/factory/v1-run";

export async function startRun(input: run.StartRunInput): Promise<run.FactoryResult> {
  return run.startRun(await buildCtx({ kind: "cookie" }), input);
}

export async function advanceGate(runId: string, target?: number): Promise<run.FactoryResult> {
  return run.advanceGate(await buildCtx({ kind: "cookie" }), runId, target);
}

export async function sendBack(runId: string): Promise<run.FactoryResult> {
  return run.sendBack(await buildCtx({ kind: "cookie" }), runId);
}

export async function goBack(runId: string, target: number): Promise<run.FactoryResult> {
  return run.goBack(await buildCtx({ kind: "cookie" }), runId, target);
}

export async function editBrief(runId: string, input: run.BriefInput): Promise<run.FactoryResult> {
  return run.editBrief(await buildCtx({ kind: "cookie" }), runId, input);
}
