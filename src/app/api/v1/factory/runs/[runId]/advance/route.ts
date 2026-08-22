import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { advanceGate } from "@/lib/factory/v1-run";

type Params = { params: Promise<{ runId: string }> };

/**
 * POST /api/v1/factory/runs/{runId}/advance — open the next gate (or `target`)
 * and do that gate's work. Gates 2 and 4 call a model and cost money; a second
 * press on a gate that already produced its artifact is free. The gate row is
 * written BEFORE any model is called, so the policy refuses before any spend.
 */
export async function POST(request: Request, { params }: Params) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { runId } = await params;

  const parsed = await readJson<{ target?: number }>(request);
  if (!parsed.ok) return parsed.response;

  const target = typeof parsed.body.target === "number" ? parsed.body.target : undefined;
  return asResponse(await advanceGate(ctx, runId, target));
}
