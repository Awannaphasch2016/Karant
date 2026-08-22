import { NextResponse } from "next/server";
import { buildCtx, bearerToken, ctxErrorResponse, type Ctx } from "@/lib/api/ctx";
import { optionsForComponent } from "@/lib/admin/ai-models";

/**
 * GET /api/v1/admin/ai/components/{componentId}/options — the models the
 * catalogue offers for one component. Pure catalogue data; the token is still
 * required so the surface has one rule rather than two.
 */
export async function GET(request: Request, { params }: { params: Promise<{ componentId: string }> }) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { componentId } = await params;
  return NextResponse.json({ ok: true, options: optionsForComponent(componentId) });
}
