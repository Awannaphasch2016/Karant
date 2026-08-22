import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { changeRole } from "@/lib/admin/members";

/**
 * POST /api/v1/admin/members/{userId}/role — change a member's role.
 *
 * The same operation the dashboard's role picker performs, bound to a bearer
 * token. 0003/0004 decide the outcome (clearance ladder, last-owner guard);
 * the route decides nothing.
 */
export async function POST(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{ role?: string }>(request);
  if (!parsed.ok) return parsed.response;
  const { userId } = await params;
  return asResponse(await changeRole(ctx, userId, parsed.body.role ?? ""));
}
