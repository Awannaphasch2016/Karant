"use server";

// one-door: src/lib/answer/attachment.ts

import { buildCtx } from "@/lib/api/ctx";
import {
  readAttachment as op,
  type Attachment,
  type AttachResult,
} from "@/lib/answer/attachment";

/**
 * Thin wrapper — docs/adr/0006-one-door.md. An attachment is reference
 * material, not corpus; the whole argument is in the module's header. This
 * file only reduces the browser's FormData to bytes + a filename.
 */

export type { Attachment, AttachResult };

export async function readAttachment(form: FormData): Promise<AttachResult> {
  const ctx = await buildCtx({ kind: "cookie" });
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, message: ctx.t("act.attach.noFile") };
  return op(ctx, { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
}
