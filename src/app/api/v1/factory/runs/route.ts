import { apiCtx, readJson, asResponse } from "@/lib/api/ctx";
import { startRun, type StartRunInput } from "@/lib/factory/v1-run";

/**
 * POST /api/v1/factory/runs — start a Software Factory run and open gate 1.
 *
 * The same operation the Start button performs, bound to a bearer token. The
 * project decides the org and `run_gates`' INSERT policy decides whether this
 * caller may open a gate; the route decides nothing.
 */
export async function POST(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson<Partial<StartRunInput>>(request);
  if (!parsed.ok) return parsed.response;

  const result = await startRun(auth.ctx, {
    projectId: parsed.body.projectId ?? "",
    workflowRow: parsed.body.workflowRow ?? "",
    prompt: parsed.body.prompt ?? "",
    filename: parsed.body.filename ?? "",
    inputs: parsed.body.inputs ?? "",
  });
  return asResponse(result);
}
