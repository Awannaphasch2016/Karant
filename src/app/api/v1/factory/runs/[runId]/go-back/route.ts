import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { goBack } from "@/lib/factory/v1-run";

type Params = { params: Promise<{ runId: string }> };

/**
 * POST /api/v1/factory/runs/{runId}/go-back — reopen a gate already opened.
 * Everything produced at or after `target` is DELETED and a `gate.reopened`
 * event records that it was; the gate log keeps every press.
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

  return asResponse(await goBack(ctx, runId, Number(parsed.body.target ?? 0)));
}
