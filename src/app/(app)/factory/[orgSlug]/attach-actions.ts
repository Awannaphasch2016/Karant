"use server";

/**
 * Cookie-context bindings for run attachments. The work — and why an
 * attachment is never a document — is in `src/lib/factory/v1-attach.ts`;
 * `app/api/v1/factory/runs/{runId}/attachments` binds the same module to a
 * bearer token (docs/adr/0006-one-door.md). The `FormData` is parsed here
 * into the module's typed input; a route parses JSON into the same shape.
 */

import { buildCtx } from "@/lib/api/ctx";
import * as attach from "@/lib/factory/v1-attach";

// one-door: src/lib/factory/v1-attach.ts

export type { AttachResult } from "@/lib/factory/v1-attach";

export async function attachToRun(runId: string, form: FormData): Promise<attach.AttachResult> {
  return attach.attachToRun(await buildCtx({ kind: "cookie" }), runId, await attach.attachmentFromForm(form));
}

export async function detachFromRun(attachmentId: string): Promise<attach.DetachResult> {
  return attach.detachFromRun(await buildCtx({ kind: "cookie" }), attachmentId);
}
