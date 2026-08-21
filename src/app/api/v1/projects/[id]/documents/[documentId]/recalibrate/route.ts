import { apiCtx, asResponse } from "@/lib/api/ctx";
import { recalibrateDocument } from "@/lib/projects/recalibrate";

/**
 * POST /api/v1/projects/{id}/documents/{documentId}/recalibrate — the
 * single-document form. The project id in the path is context for the caller;
 * the document's own row says which project it belongs to, and RLS decides.
 * Embedding is metered to usage_ledger; this costs money.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; documentId: string }> },
) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { documentId } = await params;
  return asResponse(await recalibrateDocument(auth.ctx, documentId));
}
