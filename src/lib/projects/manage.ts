import "server-only";
import type { Ctx } from "@/lib/api/ctx";

/**
 * Rename, archive, unarchive or delete a whole project — the ONE DOOR module
 * (docs/adr/0006-one-door.md). Lifted from `app/(app)/projects/project-actions.ts`
 * on 2026-08-21; the thin actions there and `app/api/v1/projects/[id]/route.ts`
 * both call these. The redirect after a delete stayed in the action: a
 * redirect is a browser concern, and this module returns the outcome.
 *
 * ---------------------------------------------------------------------------
 * THESE ARE NOT THE SAME ACTION AT DIFFERENT STRENGTHS
 * ---------------------------------------------------------------------------
 *
 * Archiving sets `status = 'archived'`, a value `projects`' own CHECK
 * constraint already allows. Nothing is destroyed, every document and chunk
 * stays searchable, and the change is reversible by anyone who can edit the
 * project.
 *
 * Deleting removes the project and CASCADES through fifteen tables — documents,
 * chunks, runs, decisions, asks, every typed table, project_members, spend_caps.
 * A 52-document project is 2,000 chunks and an OCR bill, gone in one statement.
 *
 * `usage_ledger` is deliberately NOT among them: it has no cascading FK on
 * `project_id`. Deleting a project is not evidence the vendor refunded the
 * calls, and a ledger that shrinks when a project is tidied away stops
 * reconciling against an invoice.
 *
 * ---------------------------------------------------------------------------
 * DIFFERENT CLEARANCES, ASKED OF THE DATABASE
 * ---------------------------------------------------------------------------
 *
 * `upd on projects` requires clearance >= 30; `del on projects` requires >= 40.
 * Neither number is restated here — both actions attempt the operation and
 * report what the database allowed. A refusal is invisible otherwise: RLS
 * filters the rows a statement can see rather than rejecting it, so a forbidden
 * delete succeeds while removing nothing.
 */

export type ProjectResult = { ok: true } | { ok: false; message: string };

/**
 * Rename a project.
 *
 * ---------------------------------------------------------------------------
 * THE NAME CHANGES. THE SLUG DOES NOT.
 * ---------------------------------------------------------------------------
 *
 * `slug` is unique per `(org_id, client_id)` and was derived from the name at
 * creation — but `slugify()` produces nothing usable from Thai, so it falls back
 * to a prefix plus a random suffix. Regenerating on every rename would turn a
 * meaningful slug into `project-x7f2k` the first time someone renames a project
 * into Thai, which is the direction most renames here will go.
 *
 * It is also the stable identifier: the name is a label people change, the slug
 * is what other things refer to. Routes use the id, so nothing breaks either
 * way — but a slug that moves is a slug that cannot be relied on, and the point
 * of having both is that one of them holds still.
 */
export async function renameProject(
  ctx: Ctx,
  projectId: string,
  name: string,
): Promise<ProjectResult> {
  const { supabase, t } = ctx;
  const trimmed = name.trim();

  /*
    Validated here as well as in the input, because a server action is a public
    endpoint. `name` is NOT NULL, and an empty one would pass the constraint as
    a single space while making the project unnameable in every list.
  */
  if (trimmed.length < 2) {
    return { ok: false, message: t("act.project.renameTooShort") };
  }
  if (trimmed.length > 200) {
    return { ok: false, message: t("act.project.renameTooLong") };
  }

  const { data, error } = await supabase
    .from("projects")
    .update({ name: trimmed })
    .eq("id", projectId)
    .select("id");

  if (error) return { ok: false, message: error.message };
  if (!data?.length) {
    return { ok: false, message: t("act.project.noRename") };
  }

  ctx.revalidate(`/projects/${projectId}`);
  ctx.revalidate("/projects");
  return { ok: true };
}

export async function archiveProject(ctx: Ctx, projectId: string): Promise<ProjectResult> {
  const { supabase, t } = ctx;

  const { data, error } = await supabase
    .from("projects")
    .update({ status: "archived" })
    .eq("id", projectId)
    .select("id");

  if (error) return { ok: false, message: error.message };
  if (!data?.length) {
    return { ok: false, message: t("act.project.noArchive") };
  }

  ctx.revalidate(`/projects/${projectId}`);
  ctx.revalidate("/projects");
  return { ok: true };
}

export async function unarchiveProject(ctx: Ctx, projectId: string): Promise<ProjectResult> {
  const { supabase, t } = ctx;

  const { data, error } = await supabase
    .from("projects")
    .update({ status: "active" })
    .eq("id", projectId)
    .select("id");

  if (error) return { ok: false, message: error.message };
  if (!data?.length) {
    return { ok: false, message: t("act.project.noChange") };
  }

  ctx.revalidate(`/projects/${projectId}`);
  ctx.revalidate("/projects");
  return { ok: true };
}

/**
 * Delete a project outright.
 *
 * `expectedName` must match the project's name. Not decoration: this is the
 * single most destructive action in the product, it is reached from a page
 * dense with other buttons, and a confirmation you can dismiss by pressing
 * Enter is not a confirmation. Typing the name is the only step here that
 * requires having read what is about to happen.
 *
 * Returns `{ ok: true }` on success; the browser action redirects to
 * `/projects` on that, the API answers it as JSON.
 */
export async function deleteProject(
  ctx: Ctx,
  projectId: string,
  expectedName: string,
): Promise<ProjectResult> {
  const { supabase, t } = ctx;

  const { data: project } = await supabase
    .from("projects")
    .select("name")
    .eq("id", projectId)
    .maybeSingle();

  if (!project) return { ok: false, message: t("act.project.gone") };
  if (project.name !== expectedName) {
    return { ok: false, message: t("act.project.nameMismatch") };
  }

  const { data, error } = await supabase
    .from("projects")
    .delete()
    .eq("id", projectId)
    .select("id");

  if (error) return { ok: false, message: error.message };
  if (!data?.length) {
    return {
      ok: false,
      message: t("act.project.noDelete"),
    };
  }

  ctx.revalidate("/projects");
  return { ok: true };
}
