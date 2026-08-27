"use server";

/**
 * Cookie-context binding for the gate-5 build. Why it runs in Karant's own
 * process, and what that gives up, is written in `src/lib/factory/v1-build.ts`;
 * `app/api/v1/factory/runs/{runId}/builds` binds the same function to a bearer
 * token (docs/adr/0006-one-door.md).
 */

import { buildCtx } from "@/lib/api/ctx";
import * as build from "@/lib/factory/v1-build";

// one-door: src/lib/factory/v1-build.ts

export type { DispatchResult } from "@/lib/factory/v1-build";

export async function buildAtGateFive(runId: string): Promise<build.DispatchResult> {
  return build.buildAtGateFive(await buildCtx({ kind: "cookie" }), runId);
}
