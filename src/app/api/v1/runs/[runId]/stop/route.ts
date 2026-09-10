import { buildCtx, bearerToken, ctxErrorResponse, asResponse, type Ctx } from "@/lib/api/ctx";
import { stopRun } from "@/lib/runs/stop";

/**
 * POST /api/v1/runs/{runId}/stop — mark a live run `abandoned`. It cannot
 * interrupt a vendor call already in flight; it stops the next station.
 */
export async function POST(request: Request, { params }: { params: Promise<{ runId: string }> }) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { runId } = await params;
  return asResponse(await stopRun(ctx, runId));
}
