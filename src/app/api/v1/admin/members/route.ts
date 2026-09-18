import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { addMemberByEmail } from "@/lib/admin/members";

/**
 * POST /api/v1/admin/members — add a person by the address they registered
 * with. `org_add_member_by_email()` (0040) answers with a status code, and the
 * module turns it into a sentence; `not_available` deliberately covers three
 * cases so the route is not an account oracle.
 *
 * SENDS NO EMAIL, deliberately: `sendWelcome` is not passed. Only the
 * /admin/members form emails the person (2026-09-18) — a token alone must not
 * make Karant email an address. POST /api/v1/admin/onboard returns the same
 * email as a draft for a person to send.
 */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{ orgId?: string; email?: string; role?: string }>(request);
  if (!parsed.ok) return parsed.response;
  const { orgId, email = "", role = "" } = parsed.body;
  return asResponse(await addMemberByEmail(ctx, orgId ?? (await ctx.getOrgId()) ?? "", email, role));
}
