import { apiCtx, asResponse } from "@/lib/api/ctx";
import { recalibrate } from "@/lib/projects/recalibrate";

/**
 * POST /api/v1/projects/{id}/recalibrate — embed what is unembedded (bounded
 * per call; the result says what is left) and re-scan every document.
 * Embedding is metered to usage_ledger; this costs money.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  return asResponse(await recalibrate(auth.ctx, id));
}
