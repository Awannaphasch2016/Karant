import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { createProject } from "@/lib/projects/create";

/**
 * POST /api/v1/projects — create a project (and a new client, if named).
 * The same function the New Project form calls; RLS decides the rest.
 */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }

  const parsed = await readJson<{ clientId?: string; newClientName?: string; projectName?: string }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(
    await createProject(ctx, {
      clientId: parsed.body.clientId,
      newClientName: parsed.body.newClientName,
      projectName: parsed.body.projectName ?? "",
    }),
  );
}
