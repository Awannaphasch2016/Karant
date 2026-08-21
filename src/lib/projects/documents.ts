import "server-only";
import type { Ctx } from "@/lib/api/ctx";

/**
 * Remove a document from a project — the ONE DOOR module
 * (docs/adr/0006-one-door.md). Lifted from
 * `app/(app)/projects/[id]/document-actions.ts` on 2026-08-21; the thin action
 * there and `app/api/v1/projects/[id]/documents/[documentId]/route.ts` both
 * call this.
 *
 * ---------------------------------------------------------------------------
 * A REFUSED DELETE RETURNS NOTHING. IT DOES NOT ERROR.
 * ---------------------------------------------------------------------------
 *
 * `documents` carries a per-command DELETE policy —
 * `project_id = any(visible_project_ids()) and karant_clearance(org_id) >= 30`.
 * A user below that clearance does not get a permission error: the statement
 * succeeds and removes zero rows, because RLS filters the rows the DELETE can
 * see rather than rejecting the statement.
 *
 * So the count is checked. Reporting "deleted" on a refusal would be worse than
 * a crash — the document stays on screen after a success message, and the user
 * concludes the product is broken rather than that they lack the clearance.
 *
 * No threshold is restated here. The database owns `>= 30` and this asks it,
 * which is also why `npm run guards`' `no-bare-clearance` rule stays quiet.
 *
 * ---------------------------------------------------------------------------
 * WHAT GOES, AND WHAT DELIBERATELY STAYS
 * ---------------------------------------------------------------------------
 *
 * Nine tables reference `document_id` with `ON DELETE CASCADE` — chunks,
 * risks, defects, test_cases, corrections, traceability, cost_lines,
 * payment_milestones, sla_terms — so one statement removes the document and
 * everything derived from it.
 *
 * Two things survive on purpose:
 *
 *   - **`usage_ledger`.** It has no cascading FK on `document_id`, and it must
 *     not: it is the record that money was spent. Deleting a document is not
 *     evidence the vendor refunded the call, and a ledger that shrinks when you
 *     tidy up is a ledger that no longer reconciles against an invoice.
 *   - **the stored bytes in R2, and the extraction artifacts keyed by their
 *     sha256.** Removing a row from a project is reversible; deleting object
 *     storage is not. Re-uploading the same file afterwards works — the
 *     `(org_id, sha256)` uniqueness only bites while a row exists — and the
 *     artifact cache means re-reading it costs nothing.
 */

export type DeleteResult =
  | { ok: true; filename: string }
  | { ok: false; message: string };

export async function deleteDocument(
  ctx: Ctx,
  documentId: string,
  projectId: string,
): Promise<DeleteResult> {
  const { supabase, t } = ctx;

  /*
    Read the name first, through the same RLS the delete will face. If this
    comes back empty the document is already gone or invisible, and there is
    nothing to report a filename for afterwards.
  */
  const { data: before } = await supabase
    .from("documents")
    .select("filename")
    .eq("id", documentId)
    .maybeSingle();

  const { data, error } = await supabase
    .from("documents")
    .delete()
    .eq("id", documentId)
    .select("id");

  if (error) return { ok: false, message: error.message };

  if (!data || data.length === 0) {
    return {
      ok: false,
      message: before ? t("act.doc.noDeleteClearance") : t("act.doc.gone"),
    };
  }

  ctx.revalidate(`/projects/${projectId}`);
  ctx.revalidate("/projects");
  return { ok: true, filename: before?.filename ?? t("act.doc.theDocument") };
}
