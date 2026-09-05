import { NextResponse } from "next/server";
import { buildCtx, bearerToken, ctxErrorResponse, type Ctx } from "@/lib/api/ctx";
import { providerEnvStatus } from "@/lib/admin/ai-models";

/**
 * GET /api/v1/admin/ai/providers — which providers have credentials on this
 * deployment. Presence only: never the value, a prefix, or a length.
 */
export async function GET(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  return NextResponse.json({ ok: true, providers: providerEnvStatus() });
}
