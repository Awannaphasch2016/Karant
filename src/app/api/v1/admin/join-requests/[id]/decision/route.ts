import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { decideJoinRequest } from "@/lib/admin/members";

/**
 * POST /api/v1/admin/join-requests/{id}/decision — approve or deny a request
 * to join. `org_decide_join()` enforces admin-and-owner-not-manager with the
 * same predicate 0004 uses; nothing here copies it. `email` is only echoed
 * into the confirmation sentence.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{ approve?: boolean; role?: string; email?: string }>(request);
  if (!parsed.ok) return parsed.response;
  const { id } = await params;
  const { approve = false, role = "", email = "" } = parsed.body;
  return asResponse(await decideJoinRequest(ctx, id, approve, role, email));
}
