import { apiCtx, readJson, asResponse } from "@/lib/api/ctx";
import { addMemberByEmail } from "@/lib/admin/members";

/**
 * POST /api/v1/admin/members — add a person by the address they registered
 * with. `org_add_member_by_email()` (0040) answers with a status code, and the
 * module turns it into a sentence; `not_available` deliberately covers three
 * cases so the route is not an account oracle.
 */
export async function POST(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const parsed = await readJson<{ orgId?: string; email?: string; role?: string }>(request);
  if (!parsed.ok) return parsed.response;
  const { orgId, email = "", role = "" } = parsed.body;
  return asResponse(await addMemberByEmail(auth.ctx, orgId ?? (await auth.ctx.getOrgId()) ?? "", email, role));
}
