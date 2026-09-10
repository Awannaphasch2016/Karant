import { buildCtx, bearerToken, ctxErrorResponse, asResponse, type Ctx } from "@/lib/api/ctx";
import { recalibrate } from "@/lib/projects/recalibrate";

/**
 * POST /api/v1/projects/{id}/recalibrate — embed what is unembedded (bounded
 * per call; the result says what is left) and re-scan every document.
 * Embedding is metered to usage_ledger; this costs money.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { id } = await params;
  return asResponse(await recalibrate(ctx, id));
}
