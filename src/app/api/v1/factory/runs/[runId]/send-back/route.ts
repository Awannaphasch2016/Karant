import { apiCtx, asResponse } from "@/lib/api/ctx";
import { sendBack } from "@/lib/factory/v1-run";

type Params = { params: Promise<{ runId: string }> };

/** POST /api/v1/factory/runs/{runId}/send-back — a failed Validate goes back to Prebuild. */
export async function POST(request: Request, { params }: Params) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { runId } = await params;
  return asResponse(await sendBack(auth.ctx, runId));
}
