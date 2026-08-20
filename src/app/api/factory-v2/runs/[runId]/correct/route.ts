import { apiCtx, readJson, asResponse } from "@/lib/factory/v2-api";
import { correctStation } from "@/lib/factory/v2-run";

/** POST /api/factory-v2/runs/{runId}/correct — replace a station's output with a person's words. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { runId } = await params;

  const parsed = await readJson<{ station?: number; text?: string }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(
    await correctStation(auth.ctx, runId, Number(parsed.body.station ?? 0), parsed.body.text ?? ""),
  );
}
