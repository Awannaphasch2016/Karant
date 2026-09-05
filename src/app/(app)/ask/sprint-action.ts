"use server";

// one-door: src/lib/answer/build-sprint-plan.ts

import { buildCtx } from "@/lib/api/ctx";
import { buildSprintPlan as op, type SprintPlanResult } from "@/lib/answer/build-sprint-plan";

/** Thin wrapper — docs/adr/0006-one-door.md. The operation lives in the module. */

export type { SprintPlanResult };

export async function buildSprintPlan(projectIds: string[]): Promise<SprintPlanResult> {
  return op(await buildCtx({ kind: "cookie" }), projectIds);
}
