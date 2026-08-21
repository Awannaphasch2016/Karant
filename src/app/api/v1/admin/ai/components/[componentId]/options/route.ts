import { NextResponse } from "next/server";
import { apiCtx } from "@/lib/api/ctx";
import { optionsForComponent } from "@/lib/admin/ai-models";

/**
 * GET /api/v1/admin/ai/components/{componentId}/options — the models the
 * catalogue offers for one component. Pure catalogue data; the token is still
 * required so the surface has one rule rather than two.
 */
export async function GET(request: Request, { params }: { params: Promise<{ componentId: string }> }) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { componentId } = await params;
  return NextResponse.json({ ok: true, options: optionsForComponent(componentId) });
}
