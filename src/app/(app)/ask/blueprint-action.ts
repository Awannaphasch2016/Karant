"use server";

// one-door: src/lib/answer/build-blueprint.ts

import { buildCtx } from "@/lib/api/ctx";
import { buildBlueprint as op, type BlueprintResult } from "@/lib/answer/build-blueprint";

/** Thin wrapper — docs/adr/0006-one-door.md. The operation lives in the module. */

export type { BlueprintResult };

export async function buildBlueprint(projectIds: string[]): Promise<BlueprintResult> {
  return op(await buildCtx({ kind: "cookie" }), projectIds);
}
