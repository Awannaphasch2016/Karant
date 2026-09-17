import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { correctStation } from "@/lib/factory/v2-run";

/** POST /api/factory-v2/runs/{runId}/correct — replace a station's output with a person's words. */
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

  const parsed = await readJson<{ station?: number; text?: string; rebuild?: boolean }>(request);
  if (!parsed.ok) return parsed.response;

  /* ADR-0006: a bearer caller reaches the SAME operation the browser does, so
     the choice is offered here too. Absent means false — the free path — which
     is what every existing client of this route already gets. */
  return asResponse(
    await correctStation(
      ctx,
      runId,
      Number(parsed.body.station ?? 0),
      parsed.body.text ?? "",
      parsed.body.rebuild === true,
    ),
  );
}
