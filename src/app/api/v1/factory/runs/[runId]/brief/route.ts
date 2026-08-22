import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { editBrief, type BriefInput } from "@/lib/factory/v1-run";

type Params = { params: Promise<{ runId: string }> };

/**
 * POST /api/v1/factory/runs/{runId}/brief — change the brief and start again
 * from Draft. A NEW gate-1 row, never an edit: what was asked for is a fact.
 */
export async function POST(request: Request, { params }: Params) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { runId } = await params;

  const parsed = await readJson<Partial<BriefInput>>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(await editBrief(ctx, runId, {
    prompt: parsed.body.prompt ?? "",
    filename: parsed.body.filename ?? "",
    inputs: parsed.body.inputs ?? "",
  }));
}
