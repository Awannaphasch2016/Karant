"use server";

/**
 * Cookie-context binding for reading a run's build log. The three-answer
 * contract (a log · a reason · nothing) lives in `src/lib/factory/v1-build.ts`;
 * GET `app/api/v1/factory/runs/{runId}/builds` serves the same function to a
 * bearer token (docs/adr/0006-one-door.md).
 */

import { buildCtx } from "@/lib/api/ctx";
import * as build from "@/lib/factory/v1-build";

// one-door: src/lib/factory/v1-build.ts

export type { BuildLog } from "@/lib/factory/v1-build";

export async function readBuild(runId: string): Promise<build.BuildLog | null> {
  return build.readBuild(await buildCtx({ kind: "cookie" }), runId);
}
