import { NextResponse } from "next/server";
import { buildCtx, bearerToken, ctxErrorResponse } from "@/lib/api/ctx";
import { optionsForComponent } from "@/lib/admin/ai-models";

/**
 * GET /api/v1/admin/ai/components/{componentId}/options — the models the
 * catalogue offers for one component. Pure catalogue data; the token is still
 * required so the surface has one rule rather than two.
 */
export async function GET(request: Request, { params }: { params: Promise<{ componentId: string }> }) {
  /* CALLED FOR THE REFUSAL, not for the ctx. This route reads nothing off
     it, but `buildCtx` is what authenticates the bearer token and fails
     closed — dropping the call would drop the authentication with it, and
     binding its result to a name nothing reads is what hid that. */
  try {
    await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { componentId } = await params;
  return NextResponse.json({ ok: true, options: optionsForComponent(componentId) });
}
