import { NextResponse } from "next/server";
import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { setProjectAssignment, memberProjects } from "@/lib/admin/members";

/**
 * /api/v1/admin/assignments — project assignment for one member.
 *
 * PUT {userId, projectId, assigned} sets or clears it; GET ?user= lists what
 * the picker shows. The cookie-authenticated `app/api/admin/assignments` route
 * predates this one and stays for the admin screen; both read through
 * `org_member_projects()`, which gates on `can_manage_permissions()` in its own
 * body and answers [] rather than a 403 to anyone below it.
 */
export async function PUT(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{ userId?: string; projectId?: string; assigned?: boolean }>(request);
  if (!parsed.ok) return parsed.response;
  const { userId = "", projectId = "", assigned = true } = parsed.body;
  return asResponse(await setProjectAssignment(ctx, userId, projectId, assigned));
}

export async function GET(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const userId = new URL(request.url).searchParams.get("user") ?? "";
  const result = await memberProjects(ctx, userId);
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
