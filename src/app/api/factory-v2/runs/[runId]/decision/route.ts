import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { recordDecision } from "@/lib/factory/v2-run";

/**
 * POST /api/factory-v2/runs/{runId}/decision — record a decision point.
 *
 * A run EVENT (`gate.opened`), exactly what the page records. Never
 * `run_gates`: that table's cage has no escape clause, and this API does not
 * change who may open a Factory gate any more than the page did.
 */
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

  const parsed = await readJson<{ decisionId?: string; station?: number }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(
    await recordDecision(ctx, runId, parsed.body.decisionId ?? "", Number(parsed.body.station ?? 0)),
  );
}
