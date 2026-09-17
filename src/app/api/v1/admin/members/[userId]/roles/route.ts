import { buildCtx, bearerToken, ctxErrorResponse, asResponse, readJson, type Ctx } from "@/lib/api/ctx";
import { addMemberRole, removeMemberRole, listMemberRoles } from "@/lib/admin/members";

/**
 * The ADDITIONAL roles a member holds — #169, 0082.
 *
 * Separate from `.../role` (singular), which sets the ONE primary role in
 * `org_members`. These are the extra roles in `member_roles`: they grant
 * capabilities and clearance, never project visibility.
 *
 * Who may write is decided by 0082's policies, which gate on
 * `can_manage_permissions(org_id)` — a capability, so owner, admin and
 * project_manager all pass and the answer lives in one place.
 */
async function ctxOf(request: Request): Promise<Ctx | Response> {
  try {
    return await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const ctx = await ctxOf(request);
  if (ctx instanceof Response) return ctx;
  const { userId } = await params;
  return asResponse(await listMemberRoles(ctx, userId));
}

export async function POST(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const ctx = await ctxOf(request);
  if (ctx instanceof Response) return ctx;
  const { userId } = await params;
  const parsed = await readJson<{ role?: string }>(request);
  if (!parsed.ok) return parsed.response;
  return asResponse(await addMemberRole(ctx, userId, parsed.body.role ?? ""));
}

export async function DELETE(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const ctx = await ctxOf(request);
  if (ctx instanceof Response) return ctx;
  const { userId } = await params;
  const parsed = await readJson<{ role?: string }>(request);
  if (!parsed.ok) return parsed.response;
  return asResponse(await removeMemberRole(ctx, userId, parsed.body.role ?? ""));
}
