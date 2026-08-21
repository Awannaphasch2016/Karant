import { apiCtx, readJson, asResponse } from "@/lib/api/ctx";
import { editBrief, type BriefInput } from "@/lib/factory/v1-run";

type Params = { params: Promise<{ runId: string }> };

/**
 * POST /api/v1/factory/runs/{runId}/brief — change the brief and start again
 * from Draft. A NEW gate-1 row, never an edit: what was asked for is a fact.
 */
export async function POST(request: Request, { params }: Params) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { runId } = await params;

  const parsed = await readJson<Partial<BriefInput>>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(await editBrief(auth.ctx, runId, {
    prompt: parsed.body.prompt ?? "",
    filename: parsed.body.filename ?? "",
    inputs: parsed.body.inputs ?? "",
  }));
}
