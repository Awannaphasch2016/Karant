"use server";

/**
 * Thin cookie bindings — the operations and their design notes live in
 * `src/lib/projects/manage.ts`; `app/api/v1/projects/[id]/route.ts` binds the
 * same functions to a bearer token (docs/adr/0006-one-door.md). The one thing
 * kept here is the redirect after a delete: a redirect is a browser concern,
 * and the module returns the outcome instead.
 */

import { redirect } from "next/navigation";
import { buildCtx } from "@/lib/api/ctx";
import * as mod from "@/lib/projects/manage";

// one-door: src/lib/projects/manage.ts

export type { ProjectResult } from "@/lib/projects/manage";

export async function renameProject(projectId: string, name: string): Promise<mod.ProjectResult> {
  return mod.renameProject(await buildCtx({ kind: "cookie" }), projectId, name);
}

export async function archiveProject(projectId: string): Promise<mod.ProjectResult> {
  return mod.archiveProject(await buildCtx({ kind: "cookie" }), projectId);
}

export async function unarchiveProject(projectId: string): Promise<mod.ProjectResult> {
  return mod.unarchiveProject(await buildCtx({ kind: "cookie" }), projectId);
}

export async function deleteProject(
  projectId: string,
  expectedName: string,
): Promise<mod.ProjectResult> {
  const result = await mod.deleteProject(await buildCtx({ kind: "cookie" }), projectId, expectedName);
  if (!result.ok) return result;
  redirect("/projects");
}
