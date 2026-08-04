"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";

/**
 * Server actions for the permission dashboard.
 *
 * Note what is NOT here: a clearance check.
 *
 * That is deliberate, not an oversight. These run with the caller's session, so
 * 0004's policies decide the outcome — a junior invoking changeRole by hand
 * updates zero rows, and the last-owner trigger rejects the transaction no
 * matter who is asking. Re-implementing the rules here would create a second
 * copy that drifts from the first, and the copy in the database is the one that
 * also protects the MCP server, the CLI, and PostgREST.
 *
 * What these DO add is a readable error. RLS refuses by returning rowCount 0,
 * which on its own tells the user nothing.
 */

type Result = { ok: boolean; message: string };

export async function changeRole(userId: string, role: string): Promise<Result> {
  const t = await getT();
  if (!["owner", "manager", "senior", "junior"].includes(role)) {
    return { ok: false, message: t("act.admin.badRole") };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("org_members")
    .update({ role })
    .eq("user_id", userId)
    .select("user_id");

  if (error) {
    // check_violation from the last-owner constraint trigger.
    if (error.code === "23514" || /no owner/i.test(error.message)) {
      return {
        ok: false,
        message: t("act.admin.lastOwner"),
      };
    }
    return { ok: false, message: t("act.admin.changeFailed", { error: error.message }) };
  }

  if (!data?.length) {
    return {
      ok: false,
      message: t("act.admin.refused"),
    };
  }

  revalidatePath("/admin");
  return { ok: true, message: t("act.admin.roleChanged") };
}

export async function setProjectAssignment(
  userId: string,
  projectId: string,
  assigned: boolean,
): Promise<Result> {
  const t = await getT();
  const supabase = await createClient();

  if (assigned) {
    const { data: proj } = await supabase
      .from("projects")
      .select("org_id")
      .eq("id", projectId)
      .single();
    if (!proj) return { ok: false, message: t("act.admin.projectGone") };

    const { error } = await supabase
      .from("project_members")
      .insert({ org_id: proj.org_id, project_id: projectId, user_id: userId });
    if (error && error.code !== "23505") {
      return { ok: false, message: t("act.admin.assignFailed", { error: error.message }) };
    }
  } else {
    const { error } = await supabase
      .from("project_members")
      .delete()
      .eq("project_id", projectId)
      .eq("user_id", userId);
    if (error) return { ok: false, message: t("act.admin.unassignFailed", { error: error.message }) };
  }

  revalidatePath("/admin");
  return { ok: true, message: assigned ? "Assigned." : "Unassigned." };
}
