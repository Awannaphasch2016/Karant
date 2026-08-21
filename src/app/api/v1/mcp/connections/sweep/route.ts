import { NextResponse } from "next/server";
import { apiCtx } from "@/lib/api/ctx";
import { sweepExpiredConnections } from "@/lib/mcp/connections";

/**
 * POST /api/v1/mcp/connections/sweep — retire the caller's own expired
 * connections through the ordinary revoke path. Never throws; answers how many
 * it swept. Over the caller's rows only — there is no way to ask for anyone
 * else's.
 */
export async function POST(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ ok: true, ...(await sweepExpiredConnections(auth.ctx)) });
}
