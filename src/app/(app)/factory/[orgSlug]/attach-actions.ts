"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { presign } from "@/lib/r2/sign";
import { workflowOutputKey, isSafeArtifactName } from "@/lib/factory/key";
import { extractDocument } from "@/lib/ingest/extract";

export type AttachResult = { ok: true; id: string } | { ok: false; message: string };

/** What a brief can usefully carry. Bigger than this belongs in the corpus. */
const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;
/** Enough to describe a schema or a layout; short enough not to be a bill. */
const MAX_EXTRACTED = 20_000;

/**
 * Attach a file to a run's brief.
 *
 * ---------------------------------------------------------------------------
 * AN ATTACHMENT IS NOT A DOCUMENT
 * ---------------------------------------------------------------------------
 *
 * It is never chunked, never embedded, never retrieved, and never quotable as
 * evidence. `documents` is the corpus — a thing a client wrote, that `cite.ts`
 * can quote back with a resolvable anchor. This is context a person handed to
 * one run, and letting the two meet would put a sketch somebody drew this
 * morning into an answer about contractual obligation.
 *
 * ---------------------------------------------------------------------------
 * THE TEXT IS EXTRACTED WITH THE SAME CODE THAT READS THE CORPUS
 * ---------------------------------------------------------------------------
 *
 * `extractDocument` handles the DOCX and PDF traps this repo has already paid
 * for — `<w:br/>` joining without a space, the `<w:t>` regex that also matches
 * `<w:tab/>`, per-run glyph corruption. Writing a second, simpler extractor
 * here would rediscover all of them.
 *
 * A file that yields nothing is RECORDED as yielding nothing. "This attachment
 * contributed no text" is a fact the person who attached it needs, and silently
 * storing an empty string would hide it behind a filename that looks attached.
 */
export async function attachToRun(runId: string, form: FormData): Promise<AttachResult> {
  const t = await getT();
  const supabase = await createClient();

  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, message: t("factory.error.noFile") };

  const filename = file.name.trim();
  if (!isSafeArtifactName(filename)) return { ok: false, message: t("factory.error.badFilename") };
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return { ok: false, message: t("factory.error.attachmentTooBig") };
  }

  const { data: run } = await supabase
    .from("runs").select("id, org_id").eq("id", runId).maybeSingle();
  if (!run) return { ok: false, message: t("factory.error.runUnavailable") };

  const bytes = Buffer.from(await file.arrayBuffer());
  const sha256 = createHash("sha256").update(bytes).digest("hex");

  /*
    Under the run's own prefix, alongside its artifacts. `workflowOutputKey`
    refuses anything that could climb out of it — R2 has no row-level security,
    so the prefix is the only thing keeping one tenant out of another's.
  */
  const r2Key = workflowOutputKey(run.org_id as string, runId, `attach-${sha256.slice(0, 12)}-${filename}`);
  /*
    A PRESIGNED PUT, not `signedRequest`.

    `signedRequest` hashes the STRING it is handed, and an attachment is bytes.
    Passing `bytes.toString("binary")` signs a latin1 reading of a UTF-8 buffer,
    which is a different byte sequence from the buffer actually sent — so the
    payload hash disagreed and R2 answered 400. Measured 2026-08-07 on the first
    real upload.

    A presigned URL signs `UNSIGNED-PAYLOAD` instead, which is the route the
    browser upload path and gate 7's archive already use for exactly this reason.
  */
  const put = await fetch(presign({ method: "PUT", key: r2Key }), {
    method: "PUT",
    body: bytes as BodyInit,
  });
  if (!put.ok) {
    return { ok: false, message: t("factory.error.attachFailed", { error: String(put.status) }) };
  }

  let extracted: string | null = null;
  let note: string | null = null;
  try {
    const result = await extractDocument(new Blob([bytes as BlobPart]), filename);
    const text = (result.chunks ?? []).map((c) => c.text).join("\n").trim();
    if (text) {
      extracted = text.slice(0, MAX_EXTRACTED).normalize("NFC");
      if (text.length > MAX_EXTRACTED) {
        note = `Only the first ${MAX_EXTRACTED} characters of ${text.length} are used.`;
      }
    } else {
      note = "No text could be read from this file, so it adds nothing to the brief.";
    }
  } catch (e) {
    /* Not a failure of the attachment — the file is stored and downloadable.
       It simply contributes no text, and the run says so. */
    note = `This file could not be read: ${(e as Error).message.slice(0, 160)}`;
  }

  const { data: { user } } = await supabase.auth.getUser();
  const { data: row, error } = await supabase
    .from("run_attachments")
    .insert({
      org_id: run.org_id,
      run_id: runId,
      filename,
      media_type: file.type || "application/octet-stream",
      byte_size: bytes.byteLength,
      sha256,
      r2_key: r2Key,
      extracted_text: extracted,
      extract_note: note,
      created_by: user?.id ?? null,
    })
    .select("id")
    .single();

  if (error || !row) {
    return { ok: false, message: t("factory.error.attachFailed", { error: error?.message ?? "" }) };
  }

  revalidatePath("/factory");
  return { ok: true, id: row.id as string };
}

export async function detachFromRun(attachmentId: string): Promise<{ ok: boolean; message?: string }> {
  const t = await getT();
  const supabase = await createClient();
  const { error } = await supabase.from("run_attachments").delete().eq("id", attachmentId);
  if (error) return { ok: false, message: t("factory.error.attachFailed", { error: error.message }) };
  revalidatePath("/factory");
  return { ok: true };
}
