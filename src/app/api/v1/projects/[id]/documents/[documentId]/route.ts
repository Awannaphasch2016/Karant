import { buildCtx, bearerToken, ctxErrorResponse, asResponse, type Ctx } from "@/lib/api/ctx";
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
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { id, documentId } = await params;
  return asResponse(await deleteDocument(ctx, documentId, id));
}
