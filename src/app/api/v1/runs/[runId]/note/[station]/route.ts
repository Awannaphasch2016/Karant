import { buildCtx, bearerToken, ctxErrorResponse, asResponse, type Ctx } from "@/lib/api/ctx";
import { stationNoteUrl } from "@/lib/runs/note-url";

/**
 * GET /api/v1/runs/{runId}/note/{station} — a FRESH presigned link to one
 * station's note, minted now rather than when a page rendered.
 *
 * Presigned URLs live fifteen minutes. Signing them at render time meant the
 * clock started before the reader had clicked anything, so a chain page left
 * open — which is how a chain is watched — reported every note as unreadable.
 * See src/lib/runs/note-url.ts for why the caller may not name the object.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string; station: string }> },
) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { runId, station } = await params;
  return asResponse(await stationNoteUrl(ctx, runId, Number(station)));
}
