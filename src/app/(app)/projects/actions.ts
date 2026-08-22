"use server";

/**
 * Thin cookie binding — the operation lives in `src/lib/projects/create.ts`
 * and `app/api/v1/projects/route.ts` binds the same function to a bearer
 * token (docs/adr/0006-one-door.md). Nothing may be added here beyond
 * building the context and calling the module.
 */

import { buildCtx } from "@/lib/api/ctx";
import * as mod from "@/lib/projects/create";

// one-door: src/lib/projects/create.ts

export type { CreateProjectResult } from "@/lib/projects/create";

export async function createProject(
  input: Parameters<typeof mod.createProject>[1],
): Promise<mod.CreateProjectResult> {
  return mod.createProject(await buildCtx({ kind: "cookie" }), input);
}
