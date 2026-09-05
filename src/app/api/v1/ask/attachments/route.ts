import { buildCtx, bearerToken, ctxErrorResponse, apiT, asResponse, type Ctx } from "@/lib/api/ctx";
import { NextResponse } from "next/server";
import { readAttachment } from "@/lib/answer/attachment";

/**
 * POST /api/v1/ask/attachments — multipart, field `file`. Extracts the text of
 * a file the caller wants to attach to a question. Nothing is persisted: an
 * attachment is reference material for ONE question and never joins the
 * corpus (see the module header). The returned `text` is what the caller then
 * passes in `attachments[]` to POST /api/v1/ask.
 */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }

  let file: FormDataEntryValue | null = null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    file = null;
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, message: apiT("act.attach.noFile") }, { status: 400 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  return asResponse(await readAttachment(ctx, { name: file.name, bytes }));
}
