import { apiCtx, readJson, asResponse } from "@/lib/api/ctx";
import { changeRole } from "@/lib/admin/members";

/**
 * POST /api/v1/admin/members/{userId}/role — change a member's role.
 *
 * The same operation the dashboard's role picker performs, bound to a bearer
 * token. 0003/0004 decide the outcome (clearance ladder, last-owner guard);
 * the route decides nothing.
 */
export async function POST(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const parsed = await readJson<{ role?: string }>(request);
  if (!parsed.ok) return parsed.response;
  const { userId } = await params;
  return asResponse(await changeRole(auth.ctx, userId, parsed.body.role ?? ""));
}
