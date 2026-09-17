import { buildCtx, bearerToken, ctxErrorResponse } from "@/lib/api/ctx";
import { NextResponse } from "next/server";
import { demoModeAvailable } from "@/lib/answer/ask";

/**
 * GET /api/v1/ask/demo-mode — whether this deployment will grant demo mode.
 * Decided from the server's own environment; a caller's request for demo mode
 * is a request, never a grant.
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
  return NextResponse.json({ ok: true, allowed: demoModeAvailable() });
}
