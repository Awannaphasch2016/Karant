import { apiCtx, asResponse } from "@/lib/api/ctx";
import { revokeConnection } from "@/lib/mcp/connections";

/**
 * DELETE /api/v1/mcp/connections/{id} — revoke, and mean it. `mcp_revoke()`
 * marks the row and hands the stored token back once so the module can end
 * the Supabase session; RLS (0039) means only the owner's rows are reachable.
 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  return asResponse(await revokeConnection(auth.ctx, id));
}
