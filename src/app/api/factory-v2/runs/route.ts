import { apiCtx, readJson, asResponse } from "@/lib/factory/v2-api";
import { startRun } from "@/lib/factory/v2-run";

/**
 * POST /api/factory-v2/runs — start a run.
 *
 * The same operation the Start button performs, bound to a bearer token. RLS
 * decides whether this caller may start a run on that project; the route
 * decides nothing.
 */
export async function POST(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson<{
    workflowId?: string;
    projectId?: string;
    brief?: string;
    modelId?: string | null;
    wantsClaudeMd?: boolean;
    outputName?: string;
  }>(request);
  if (!parsed.ok) return parsed.response;

  const result = await startRun(auth.ctx, {
    workflowId: parsed.body.workflowId ?? "",
    projectId: parsed.body.projectId ?? "",
    brief: parsed.body.brief ?? "",
    modelId: parsed.body.modelId ?? null,
    wantsClaudeMd: parsed.body.wantsClaudeMd,
    outputName: parsed.body.outputName,
  });
  return asResponse(result);
}
