"use server";

/**
 * Thin cookie bindings — the work, its bounds and its design notes live in
 * `src/lib/projects/recalibrate.ts`; the `/api/v1/projects/.../recalibrate`
 * routes bind the same functions to a bearer token (docs/adr/0006-one-door.md).
 * Embedding is metered there, not here.
 */

import { buildCtx } from "@/lib/api/ctx";
import * as mod from "@/lib/projects/recalibrate";

// one-door: src/lib/projects/recalibrate.ts

export type { RecalibrateResult } from "@/lib/projects/recalibrate";

export async function recalibrate(projectId: string): Promise<mod.RecalibrateResult> {
  return mod.recalibrate(await buildCtx({ kind: "cookie" }), projectId);
}

export async function recalibrateDocument(documentId: string): Promise<mod.RecalibrateResult> {
  return mod.recalibrateDocument(await buildCtx({ kind: "cookie" }), documentId);
}
