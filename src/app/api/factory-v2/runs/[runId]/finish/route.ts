import { apiCtx, asResponse } from "@/lib/factory/v2-api";
import { finishRun } from "@/lib/factory/v2-run";

/** POST /api/factory-v2/runs/{runId}/finish — close the run. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { runId } = await params;
  return asResponse(await finishRun(auth.ctx, runId));
}
