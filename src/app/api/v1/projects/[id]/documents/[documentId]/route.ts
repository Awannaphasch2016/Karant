import { apiCtx, asResponse } from "@/lib/api/ctx";
import { deleteDocument } from "@/lib/projects/documents";

/**
 * DELETE /api/v1/projects/{id}/documents/{documentId} — remove a document and
 * everything derived from it. The ledger and the stored bytes stay; the module
 * header says why. A refused delete reports as such, not as success.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; documentId: string }> },
) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { id, documentId } = await params;
  return asResponse(await deleteDocument(auth.ctx, documentId, id));
}
