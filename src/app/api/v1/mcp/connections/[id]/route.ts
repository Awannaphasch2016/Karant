import { buildCtx, bearerToken, ctxErrorResponse, asResponse, type Ctx } from "@/lib/api/ctx";
import { revokeConnection } from "@/lib/mcp/connections";

/**
 * DELETE /api/v1/mcp/connections/{id} — revoke, and mean it. `mcp_revoke()`
 * marks the row and hands the stored token back once so the module can end
 * the Supabase session; RLS (0039) means only the owner's rows are reachable.
 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { id } = await params;
  return asResponse(await revokeConnection(ctx, id));
}
