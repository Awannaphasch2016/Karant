import { apiCtx, readJson, asResponse } from "@/lib/factory/v2-api";
import { sendBack } from "@/lib/factory/v2-run";

/** POST /api/factory-v2/runs/{runId}/send-back — refuse at Confirm, with the mandatory reason. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { runId } = await params;

  const parsed = await readJson<{ station?: number; reason?: string }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(
    await sendBack(auth.ctx, runId, Number(parsed.body.station ?? 0), parsed.body.reason ?? ""),
  );
}
