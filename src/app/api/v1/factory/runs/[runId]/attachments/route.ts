import { apiCtx, readJson, asResponse } from "@/lib/api/ctx";
import { attachToRun, detachFromRun, type AttachmentInput } from "@/lib/factory/v1-attach";

type Params = { params: Promise<{ runId: string }> };

/**
 * POST /api/v1/factory/runs/{runId}/attachments — attach a file to the brief.
 *
 * JSON, with the bytes base64-encoded: `{ filename, mediaType?, contentBase64 }`.
 * The browser sends a multipart `File` through the server action; both are
 * parsed into the module's ONE `AttachmentInput`, so the 4 MB ceiling, the
 * key, the presigned PUT and the extraction are the same code. A body with no
 * `contentBase64` is "no file", the same sentence the form gives.
 */
export async function POST(request: Request, { params }: Params) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { runId } = await params;

  const parsed = await readJson<{ filename?: string; mediaType?: string; contentBase64?: string }>(request);
  if (!parsed.ok) return parsed.response;

  const b = parsed.body;
  const file: AttachmentInput | null =
    typeof b.contentBase64 === "string" && typeof b.filename === "string"
      ? { filename: b.filename, mediaType: b.mediaType ?? "", bytes: Buffer.from(b.contentBase64, "base64") }
      : null;
  return asResponse(await attachToRun(auth.ctx, runId, file));
}

/** DELETE /api/v1/factory/runs/{runId}/attachments — body `{ attachmentId }`. RLS scopes the delete. */
export async function DELETE(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson<{ attachmentId?: string }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(await detachFromRun(auth.ctx, parsed.body.attachmentId ?? ""));
}
