import { NextResponse } from "next/server";
import { apiCtx, asResponse } from "@/lib/api/ctx";
import { buildAtGateFive, readBuild } from "@/lib/factory/v1-build";

type Params = { params: Promise<{ runId: string }> };

/**
 * POST /api/v1/factory/runs/{runId}/builds — run `npm install && npm run build`
 * on the stage-4 files, in Karant's own process, and store `build.log`. Refused
 * with a reason where the process cannot build (Vercel). A FAILED BUILD IS NOT
 * A FAILED REQUEST: the log is the answer — read it back with GET.
 */
export async function POST(request: Request, { params }: Params) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { runId } = await params;
  return asResponse(await buildAtGateFive(auth.ctx, runId));
}

/**
 * GET /api/v1/factory/runs/{runId}/builds — the build log. Three answers, never
 * two: `{ log }` something was built; `{ log: null, unavailable }` nothing can
 * be built here and this is why; `null` no build has been attempted yet.
 */
export async function GET(request: Request, { params }: Params) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { runId } = await params;
  return NextResponse.json(await readBuild(auth.ctx, runId));
}
