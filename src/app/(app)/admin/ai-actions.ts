"use server";

/**
 * Cookie-context bindings for the per-org AI model settings.
 *
 * The operations live in `src/lib/admin/ai-models.ts` now — this file only
 * binds them (docs/adr/0006-one-door.md); `app/api/v1/admin/ai/` binds the
 * same module to a bearer token. Nothing may be added here beyond calling
 * `buildCtx({ kind: "cookie" })`. The commentary — why there is no clearance check, why a held
 * model cannot be saved, why the acknowledgement cannot be separated from the
 * setting — moved with the code.
 */

import { buildCtx } from "@/lib/api/ctx";
import * as ai from "@/lib/admin/ai-models";
import type { ProviderId } from "@/lib/ai/catalogue";

// one-door: src/lib/admin/ai-models.ts

type Result = ai.Result;

export async function setComponentModel(
  componentId: string,
  modelId: string,
  acknowledgedNoticeVersion?: string,
): Promise<Result> {
  return ai.setComponentModel(await buildCtx({ kind: "cookie" }), componentId, modelId, acknowledgedNoticeVersion);
}

export async function clearComponentModel(componentId: string): Promise<Result> {
  return ai.clearComponentModel(await buildCtx({ kind: "cookie" }), componentId);
}

export async function providerEnvStatus(): Promise<Record<ProviderId, boolean>> {
  return ai.providerEnvStatus();
}

export async function optionsForComponent(componentId: string) {
  return ai.optionsForComponent(componentId);
}
