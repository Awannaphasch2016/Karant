import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { removeMember } from "@/lib/admin/members";

/**
 * POST /api/v1/admin/members/remove — take a person out of the organisation. 0087.
 *
 * POST rather than DELETE on the members collection: the id is a user, not an
 * org_members row id, and the operation revokes invites and withdraws a pending
 * request as well as deleting the membership. It is not a resource delete.
 *
 * An owner may remove another owner; an admin may not (0004's ladder). Nobody may
 * remove themselves — `POST /api/v1/org/leave` is that door.
 */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{ userId?: string }>(request);
  if (!parsed.ok) return parsed.response;
  return asResponse(await removeMember(ctx, parsed.body.userId ?? ""));
}
