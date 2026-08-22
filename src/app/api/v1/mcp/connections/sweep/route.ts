import { NextResponse } from "next/server";
import { buildCtx, bearerToken, ctxErrorResponse, type Ctx } from "@/lib/api/ctx";
import { sweepExpiredConnections } from "@/lib/mcp/connections";

/**
 * POST /api/v1/mcp/connections/sweep — retire the caller's own expired
 * connections through the ordinary revoke path. Never throws; answers how many
 * it swept. Over the caller's rows only — there is no way to ask for anyone
 * else's.
 */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  return NextResponse.json({ ok: true, ...(await sweepExpiredConnections(ctx)) });
}
