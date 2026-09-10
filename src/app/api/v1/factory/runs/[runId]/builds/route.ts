import { NextResponse } from "next/server";
import { buildCtx, bearerToken, ctxErrorResponse, asResponse, type Ctx } from "@/lib/api/ctx";
import { buildAtGateFive, readBuild } from "@/lib/factory/v1-build";

type Params = { params: Promise<{ runId: string }> };

/**
 * POST /api/v1/factory/runs/{runId}/builds — run `npm install && npm run build`
 * on the stage-4 files, in Karant's own process, and store `build.log`. Refused
 * with a reason where the process cannot build (Vercel). A FAILED BUILD IS NOT
 * A FAILED REQUEST: the log is the answer — read it back with GET.
 */
export async function POST(request: Request, { params }: Params) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { runId } = await params;
  return asResponse(await buildAtGateFive(ctx, runId));
}

/**
 * GET /api/v1/factory/runs/{runId}/builds — the build log. Three answers, never
 * two: `{ log }` something was built; `{ log: null, unavailable }` nothing can
 * be built here and this is why; `null` no build has been attempted yet.
 */
export async function GET(request: Request, { params }: Params) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { runId } = await params;
  return NextResponse.json(await readBuild(ctx, runId));
}
