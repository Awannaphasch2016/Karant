import { apiCtx, readJson, asResponse } from "@/lib/api/ctx";
import { createProject } from "@/lib/projects/create";

/**
 * POST /api/v1/projects — create a project (and a new client, if named).
 * The same function the New Project form calls; RLS decides the rest.
 */
export async function POST(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson<{ clientId?: string; newClientName?: string; projectName?: string }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(
    await createProject(auth.ctx, {
      clientId: parsed.body.clientId,
      newClientName: parsed.body.newClientName,
      projectName: parsed.body.projectName ?? "",
    }),
  );
}
