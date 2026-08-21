import { apiCtx, asResponse } from "@/lib/api/ctx";
import { stopRun } from "@/lib/runs/stop";

/**
 * POST /api/v1/runs/{runId}/stop — mark a live run `abandoned`. It cannot
 * interrupt a vendor call already in flight; it stops the next station.
 */
export async function POST(request: Request, { params }: { params: Promise<{ runId: string }> }) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { runId } = await params;
  return asResponse(await stopRun(auth.ctx, runId));
}
