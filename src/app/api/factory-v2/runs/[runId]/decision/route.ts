import { apiCtx, readJson, asResponse } from "@/lib/factory/v2-api";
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
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { runId } = await params;

  const parsed = await readJson<{ decisionId?: string; station?: number }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(
    await recordDecision(auth.ctx, runId, parsed.body.decisionId ?? "", Number(parsed.body.station ?? 0)),
  );
}
