import { buildCtx, bearerToken, ctxErrorResponse, asResponse, type Ctx } from "@/lib/api/ctx";
import { sendBack } from "@/lib/factory/v1-run";

type Params = { params: Promise<{ runId: string }> };

/** POST /api/v1/factory/runs/{runId}/send-back — a failed Validate goes back to Prebuild. */
export async function POST(request: Request, { params }: Params) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { runId } = await params;
  return asResponse(await sendBack(ctx, runId));
}
