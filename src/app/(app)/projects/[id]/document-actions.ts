"use server";

/**
 * Thin cookie binding — the operation and its design notes live in
 * `src/lib/projects/documents.ts`; the `/api/v1/projects/{id}/documents/{documentId}`
 * route binds the same function to a bearer token (docs/adr/0006-one-door.md).
 */

import { buildCtx } from "@/lib/api/ctx";
import * as mod from "@/lib/projects/documents";

// one-door: src/lib/projects/documents.ts

export type { DeleteResult } from "@/lib/projects/documents";

export async function deleteDocument(
  documentId: string,
  projectId: string,
): Promise<mod.DeleteResult> {
  return mod.deleteDocument(await buildCtx({ kind: "cookie" }), documentId, projectId);
}
