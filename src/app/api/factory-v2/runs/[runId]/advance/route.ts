import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { advance } from "@/lib/factory/v2-run";

/** POST /api/factory-v2/runs/{runId}/advance — move the run's station label. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { runId } = await params;

  const parsed = await readJson<{ station?: number }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(await advance(ctx, runId, Number(parsed.body.station ?? 0)));
}
