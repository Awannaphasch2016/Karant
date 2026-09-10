"use server";

/**
 * Thin cookie binding — why a stop is `abandoned` and not a delete, and what
 * it cannot interrupt, is written in `src/lib/runs/stop.ts`;
 * `app/api/v1/runs/[runId]/stop/route.ts` binds the same function to a bearer
 * token (docs/adr/0006-one-door.md).
 */

import { buildCtx } from "@/lib/api/ctx";
import * as mod from "@/lib/runs/stop";

// one-door: src/lib/runs/stop.ts

export type { StopResult } from "@/lib/runs/stop";

export async function stopRun(runId: string): Promise<mod.StopResult> {
  return mod.stopRun(await buildCtx({ kind: "cookie" }), runId);
}
