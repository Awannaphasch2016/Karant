import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { createInvite, listInvites, INVITE_DEFAULT_DAYS } from "@/lib/org/invites";

/**
 * GET  /api/v1/org/invites — who has been invited, and what became of each.
 * POST /api/v1/org/invites — invite somebody. 0086.
 *
 * THE TOKEN COMES BACK EXACTLY ONCE, in the POST response, and there is no read
 * path that returns it again — the database holds only sha256(token). A caller
 * that loses it revokes the invite and issues another.
 */
export async function GET(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const orgId = (await ctx.getOrgId()) ?? "";
  return Response.json({ invites: await listInvites(ctx, orgId) });
}

export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{ orgId?: string; email?: string; role?: string; days?: number; note?: string }>(request);
  if (!parsed.ok) return parsed.response;
  const { orgId, email = "", role = "", days = INVITE_DEFAULT_DAYS, note = "" } = parsed.body;
  return asResponse(
    await createInvite(ctx, orgId ?? (await ctx.getOrgId()) ?? "", email, role, days, note),
  );
}
