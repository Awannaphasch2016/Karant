import { buildCtx, bearerToken, ctxErrorResponse, asResponse, type Ctx } from "@/lib/api/ctx";
import { artifactUrl } from "@/lib/runs/note-url";

/**
 * GET /api/v1/runs/{runId}/artifact/{artifactId} — a FRESH presigned link to one
 * file a run produced, minted now rather than when a page rendered.
 *
 * The conversation page embedded links signed at render time; a finished run
 * never re-renders, so every Download on it failed fifteen minutes later. See
 * src/lib/runs/note-url.ts for why the caller names an id and never a key.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string; artifactId: string }> },
) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { runId, artifactId } = await params;
  return asResponse(await artifactUrl(ctx, runId, artifactId));
}
