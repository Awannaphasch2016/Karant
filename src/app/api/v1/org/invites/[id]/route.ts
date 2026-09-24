import { buildCtx, bearerToken, ctxErrorResponse, asResponse, type Ctx } from "@/lib/api/ctx";
import { revokeInvite } from "@/lib/org/invites";

/**
 * DELETE /api/v1/org/invites/:id — revoke an outstanding invitation. 0086.
 *
 * Idempotent: revoking a revoked invite answers ok. Revoking an ACCEPTED one
 * refuses, because it would read as removing the member and does not — that is
 * `DELETE /api/v1/admin/members/remove`.
 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { id } = await params;
  return asResponse(await revokeInvite(ctx, id));
}
