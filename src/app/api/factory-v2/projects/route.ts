import { NextResponse } from "next/server";
import { buildCtx, bearerToken, ctxErrorResponse, type Ctx } from "@/lib/api/ctx";

/**
 * GET /api/factory-v2/projects — the projects this caller may start a run on.
 *
 * The same select the /factory-v2 picker makes. RLS filters it to the caller's
 * visible projects; an empty list means the token's user is assigned to none.
 */
export async function GET(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }

  const { data, error } = await ctx.supabase
    .from("projects")
    .select("id, name, status")
    .order("name");

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, projects: data ?? [] });
}
