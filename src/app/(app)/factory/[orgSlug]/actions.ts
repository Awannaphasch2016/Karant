"use server";

/**
 * Cookie-context bindings for the Software Factory gate loop.
 *
 * The operations live in `src/lib/factory/v1-run.ts` — every gate's work, the
 * append-only gate log, the second-press rule, the reasons behind each — and
 * `app/api/v1/factory/` binds the same functions to a bearer token. This file
 * assembles `actionCtx()` and calls through; nothing else may be added here
 * (docs/adr/0006-one-door.md). Signatures are unchanged so no caller moves.
 */

import { actionCtx } from "@/lib/api/ctx";
import * as run from "@/lib/factory/v1-run";

// one-door: src/lib/factory/v1-run.ts

export type { FactoryResult } from "@/lib/factory/v1-run";

export async function startRun(input: run.StartRunInput): Promise<run.FactoryResult> {
  return run.startRun(await actionCtx(), input);
}

export async function advanceGate(runId: string, target?: number): Promise<run.FactoryResult> {
  return run.advanceGate(await actionCtx(), runId, target);
}

export async function sendBack(runId: string): Promise<run.FactoryResult> {
  return run.sendBack(await actionCtx(), runId);
}

export async function goBack(runId: string, target: number): Promise<run.FactoryResult> {
  return run.goBack(await actionCtx(), runId, target);
}

export async function editBrief(runId: string, input: run.BriefInput): Promise<run.FactoryResult> {
  return run.editBrief(await actionCtx(), runId, input);
}
