import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { sendBack } from "@/lib/factory/v2-run";

/** POST /api/factory-v2/runs/{runId}/send-back — refuse at Confirm, with the mandatory reason. */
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

  const parsed = await readJson<{ station?: number; reason?: string }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(
    await sendBack(ctx, runId, Number(parsed.body.station ?? 0), parsed.body.reason ?? ""),
  );
}
