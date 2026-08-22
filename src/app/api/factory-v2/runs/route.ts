import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { startRun } from "@/lib/factory/v2-run";

/**
 * POST /api/factory-v2/runs — start a run.
 *
 * The same operation the Start button performs, bound to a bearer token. RLS
 * decides whether this caller may start a run on that project; the route
 * decides nothing.
 */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }

  const parsed = await readJson<{
    workflowId?: string;
    projectId?: string;
    brief?: string;
    modelId?: string | null;
    wantsClaudeMd?: boolean;
    outputName?: string;
  }>(request);
  if (!parsed.ok) return parsed.response;

  const result = await startRun(ctx, {
    workflowId: parsed.body.workflowId ?? "",
    projectId: parsed.body.projectId ?? "",
    brief: parsed.body.brief ?? "",
    modelId: parsed.body.modelId ?? null,
    wantsClaudeMd: parsed.body.wantsClaudeMd,
    outputName: parsed.body.outputName,
  });
  return asResponse(result);
}
