import { NextResponse } from "next/server";
import { buildCtx, bearerToken, ctxErrorResponse } from "@/lib/api/ctx";
import { providerEnvStatus } from "@/lib/admin/ai-models";

/**
 * GET /api/v1/admin/ai/providers — which providers have credentials on this
 * deployment. Presence only: never the value, a prefix, or a length.
 */
export async function GET(request: Request) {
  /* CALLED FOR THE REFUSAL, not for the ctx. This route reads nothing off
     it, but `buildCtx` is what authenticates the bearer token and fails
     closed — dropping the call would drop the authentication with it, and
     binding its result to a name nothing reads is what hid that. */
  try {
    await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  return NextResponse.json({ ok: true, providers: providerEnvStatus() });
}
