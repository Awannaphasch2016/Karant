import type { Ctx } from "@/lib/api/ctx";

/**
 * The permission dashboard's operations — roles, project assignment, adding a
 * person by email, deciding a join request. Lifted from
 * `app/(app)/admin/actions.ts` under docs/adr/0006-one-door.md: the thin
 * actions there and the routes under `app/api/v1/admin/` both call these, with
 * a `Ctx` built from a cookie session or a bearer token. The module cannot
 * tell which.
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

export type Result = { ok: boolean; message: string };

/** The six words 0040 answers with, plus "failed" for a transport error. */
export type AddMemberStatus =
  | "added"
  | "already_member"
  | "not_admin"
  | "refused_role"
  | "bad_role"
  | "not_available"
  | "failed";

export type AddMemberResult = Result & { status: AddMemberStatus };

export async function changeRole(ctx: Ctx, userId: string, role: string): Promise<Result> {
  const { t, supabase } = ctx;
  /*
    NO ALLOWLIST HERE ANY MORE — 0076.

    This read `["owner","manager","senior","junior"]`, a copy of 0003's CHECK
    constraint. Roles live in `org_roles` now, an organisation may add its own,
    and a hardcoded list rejects every role invented after the line was written
    — including the eight the permission table ships with.

    The database decides: `org_members_role_fk` refuses a role the organisation
    has not defined, and 23503 is that refusal. Same reasoning as the rest of
    this module — the copy in the database is the one that also protects the MCP
    server, the CLI and PostgREST.
  */
  if (!role.trim()) {
    return { ok: false, message: t("act.admin.badRole") };
  }

  const { data, error } = await supabase
    .from("org_members")
    .update({ role })
    .eq("user_id", userId)
    .select("user_id");

  if (error) {
    // 23503: the FK added by 0076 — this organisation has no such role.
    if (error.code === "23503") {
      return { ok: false, message: t("act.admin.badRole") };
    }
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

  ctx.revalidate("/admin");
  return { ok: true, message: t("act.admin.roleChanged") };
}

export async function setProjectAssignment(
  ctx: Ctx,
  userId: string,
  projectId: string,
  assigned: boolean,
): Promise<Result> {
  const { t, supabase } = ctx;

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

  ctx.revalidate("/admin");
  return { ok: true, message: assigned ? "Assigned." : "Unassigned." };
}

/**
 * Project assignments for one member, as the admin screen's picker reads them.
 *
 * No clearance check here on purpose: org_member_projects() is SECURITY DEFINER
 * and gates on can_manage_permissions() inside its own body. A manager or a
 * junior calling this gets [] — not a refusal, because a distinguishable error
 * would confirm the org's shape to someone probing it. The cookie route at
 * `app/api/admin/assignments` predates this module and keeps its own copy.
 */
export async function memberProjects(
  ctx: Ctx,
  userId: string,
): Promise<{ ok: true; projects: unknown[] } | { ok: false; message: string }> {
  const { data, error } = await ctx.supabase.rpc("org_member_projects", { p_user_id: userId });
  if (error) return { ok: false, message: error.message };
  return { ok: true, projects: (data as unknown[] | null) ?? [] };
}

/**
 * Put a person in this organisation, by the address they registered with.
 *
 * ---------------------------------------------------------------------------
 * WHY THE STATUS COMES BACK AS A CODE
 * ---------------------------------------------------------------------------
 *
 * `org_add_member_by_email()` in 0040 answers with one of six words rather than
 * raising, because three of the outcomes are not errors — "already a member" is
 * a fine thing to be — and because the wording belongs in `src/messages/`, in
 * two languages, not in a SQL string.
 *
 * `not_available` deliberately covers no-such-account, unconfirmed-invite AND
 * belongs-to-another-org. Separating them would answer "does this person have a
 * Karant account, and where do they work" to anyone who can guess an address.
 * The copy for it names all three so an admin still knows what to check.
 */
export async function addMemberByEmail(
  ctx: Ctx,
  orgId: string,
  email: string,
  role: string,
): Promise<AddMemberResult> {
  const { t } = ctx;
  const address = email.trim();

  const { data, error } = await supabaseRpcAddMember(ctx, orgId, address, role);
  if (error)
    return { ok: false, status: "failed", message: t("members.add.failed", { error: error.message }) };

  const status = (data as { status: string }[] | null)?.[0]?.status ?? "not_available";
  const roleKey = `roles.${role}`;

  switch (status) {
    case "added":
      ctx.revalidate("/admin/members");
      ctx.revalidate("/admin");
      return {
        ok: true,
        status,
        message: t("members.add.added", { email: address, role: t(roleKey) }),
      };
    case "already_member":
      return { ok: false, status, message: t("members.add.alreadyMember", { email: address }) };
    case "not_admin":
      return { ok: false, status, message: t("members.add.notAdmin") };
    case "refused_role":
      return { ok: false, status, message: t("members.add.refusedRole") };
    case "bad_role":
      return { ok: false, status, message: t("members.add.badRole") };
    default:
      return { ok: false, status: "not_available", message: t("members.add.notAvailable") };
  }
}

/* Split out so the RPC name appears exactly once. */
async function supabaseRpcAddMember(ctx: Ctx, orgId: string, email: string, role: string) {
  return ctx.supabase.rpc("org_add_member_by_email", {
    p_org_id: orgId,
    p_email: email,
    p_role: role,
  });
}

/**
 * Approve or deny a request to join this organisation.
 *
 * ---------------------------------------------------------------------------
 * ADMIN AND OWNER. NOT MANAGER.
 * ---------------------------------------------------------------------------
 *
 * Approving a join request IS adding a person, and 0004 says in writing that a
 * manager "still cannot add a person, remove a person, or change anyone's role.
 * Granting access is its own job, held by its own role." Extending approval to
 * managers was proposed on 2026-08-06 and declined, so the rule stands
 * unamended. `org_decide_join()` enforces it with the same
 * `can_manage_permissions()` predicate 0004 uses, so if that threshold ever
 * moves this moves with it — there is no copy of it here.
 */
export async function decideJoinRequest(
  ctx: Ctx,
  requestId: string,
  approve: boolean,
  role: string,
  email: string,
): Promise<Result> {
  const { t, supabase } = ctx;

  const { data, error } = await supabase.rpc("org_decide_join", {
    p_request_id: requestId,
    p_approve: approve,
    p_role: role,
  });
  if (error) return { ok: false, message: t("members.requests.failed", { error: error.message }) };

  const status = (data as { status: string }[] | null)?.[0]?.status ?? "not_found";
  ctx.revalidate("/admin/members");

  switch (status) {
    case "approved":
      return { ok: true, message: t("members.requests.approved", { email, role: t(`roles.${role}`) }) };
    case "denied":
      return { ok: true, message: t("members.requests.denied") };
    case "not_admin":
      return { ok: false, message: t("members.requests.notAdmin") };
    case "refused_role":
      return { ok: false, message: t("members.requests.refusedRole") };
    case "bad_role":
      return { ok: false, message: t("members.requests.badRole") };
    case "already_elsewhere":
      return { ok: false, message: t("members.requests.alreadyElsewhere") };
    default:
      return { ok: false, message: t("members.requests.notFound") };
  }
}
