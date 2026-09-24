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

  /*
    SCOPED TO ONE ORGANISATION — 2026-09-16.

    This filtered on `user_id` ALONE. RLS bounded the damage to organisations
    the caller may write, but a person who administers two orgs and changes a
    member's role in one changed it in BOTH, silently, whenever that member
    belonged to both. In a product whose promise is per-client scoping, a
    missing WHERE clause is the whole failure.

    A caller with no current org is refused rather than allowed to write
    unscoped: `getOrgId()` returning null means "belongs to none", and an
    unscoped UPDATE is exactly what must not happen next.
  */
  const orgId = await ctx.getOrgId();
  if (!orgId) {
    return { ok: false, message: t("act.admin.noOrg") };
  }

  const { data, error } = await supabase
    .from("org_members")
    .update({ role })
    .eq("org_id", orgId)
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

/**
 * ADDITIONAL ROLES — #169. A person keeps one primary role in `org_members`
 * and may hold any number of extra roles in `member_roles` (0082).
 *
 * The same rule as the rest of this module: no clearance check here. 0082's
 * `ins`/`del` policies gate on `can_manage_permissions(org_id)`, which is a
 * CAPABILITY — so owner, admin and project_manager all pass, and the answer
 * lives in one place that PostgREST and the MCP server are bound by too.
 *
 * What these add is a readable error, because a refused write comes back as
 * rowCount 0 and that tells a person nothing.
 */
export async function listMemberRoles(
  ctx: Ctx,
  userId: string,
): Promise<{ ok: boolean; message: string; roles: string[] }> {
  const { t, supabase } = ctx;
  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("act.admin.noOrg"), roles: [] };

  const { data, error } = await supabase
    .from("member_roles")
    .select("role_key")
    .eq("org_id", orgId)
    .eq("user_id", userId);

  if (error) return { ok: false, message: error.message, roles: [] };
  return { ok: true, message: "", roles: (data ?? []).map((r) => r.role_key as string) };
}

export async function addMemberRole(ctx: Ctx, userId: string, role: string): Promise<Result> {
  const { t, supabase } = ctx;
  if (!role.trim()) return { ok: false, message: t("act.admin.badRole") };

  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("act.admin.noOrg") };

  /*
    A SECOND ROLE THAT DUPLICATES THE FIRST IS NOISE, not a grant. Caught here
    rather than in the database because it is not a violation of anything — the
    row would be legal and would change nothing, and a screen that accepted it
    would show the same role twice with no way to tell which did what.
  */
  const { data: primary } = await supabase
    .from("org_members")
    .select("role")
    .eq("org_id", orgId)
    .eq("user_id", userId)
    .limit(1);
  if (primary?.[0]?.role === role) {
    return { ok: false, message: t("act.admin.rolePrimary") };
  }

  const { data, error } = await supabase
    .from("member_roles")
    .insert({ org_id: orgId, user_id: userId, role_key: role })
    .select("role_key");

  if (error) {
    /* 23505: already held. The row is the grant, so a duplicate is not a
       failure worth alarming about — it is the state the caller wanted. */
    if (error.code === "23505") return { ok: false, message: t("act.admin.roleAlreadyHeld") };
    /* 23503: this organisation has no such role, or the person is not a member
       of it — the two foreign keys 0082 carries. */
    if (error.code === "23503") return { ok: false, message: t("act.admin.badRole") };
    /* The trigger in 0082 §2 — owner is never a secondary role. */
    if (error.code === "23514" || /owner cannot be a secondary role/i.test(error.message)) {
      return { ok: false, message: t("act.admin.roleOwnerNotSecondary") };
    }
    return { ok: false, message: error.message };
  }

  /* A refused INSERT raises; this is the belt for a policy that filters instead. */
  if (!data || data.length === 0) return { ok: false, message: t("act.admin.roleRefused") };

  ctx.revalidate("/admin/members");
  return { ok: true, message: t("act.admin.roleAdded") };
}

export async function removeMemberRole(ctx: Ctx, userId: string, role: string): Promise<Result> {
  const { t, supabase } = ctx;
  if (!role.trim()) return { ok: false, message: t("act.admin.badRole") };

  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("act.admin.noOrg") };

  const { data, error } = await supabase
    .from("member_roles")
    .delete()
    .eq("org_id", orgId)
    .eq("user_id", userId)
    .eq("role_key", role)
    .select("role_key");

  if (error) return { ok: false, message: error.message };

  /*
    A REFUSED DELETE RETURNS ZERO ROWS AND NO ERROR — the failure mode CLAUDE.md
    names explicitly. Zero rows here is either "they did not hold it" or "you
    may not do this", and the two are indistinguishable from the client by
    design: 0042's reasoning, applied to permissions.
  */
  if (!data || data.length === 0) return { ok: false, message: t("act.admin.roleRefused") };

  ctx.revalidate("/admin/members");
  return { ok: true, message: t("act.admin.roleRemoved") };
}

/**
 * REMOVE A PERSON FROM THE ORGANISATION — 0087.
 *
 * -----------------------------------------------------------------------------
 * THE PERMISSION IS OLDER THAN THE BUTTON BY EIGHTY-THREE MIGRATIONS
 * -----------------------------------------------------------------------------
 *
 * 0004 gave `org_members` a DELETE policy in August and nothing in the product
 * ever offered it. Read against the ladder 0082 settled:
 *
 *   an OWNER removing another owner    50 <= 50   allowed
 *   an ADMIN removing an owner         50 <= 40   refused
 *   anybody removing THEMSELVES        refused outright
 *
 * So "can an owner be removed by somebody else" was already yes, for another
 * owner, and no surface said so. That is the `shipped-unshipped` class.
 *
 * It calls `org_remove_member` rather than issuing the DELETE, for three reasons
 * 0087's header sets out: a refused DELETE returns success affecting zero rows so
 * the caller cannot tell refused from already-gone; a pending join request does
 * NOT cascade and would put the removed person straight back in the approver's
 * queue; and a live invite would silently re-admit them tomorrow.
 *
 * No check here. The function returns a word and this turns it into a sentence —
 * the rule for every operation in this module.
 */
export async function removeMember(ctx: Ctx, userId: string): Promise<Result> {
  const { t, supabase } = ctx;

  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("act.admin.noOrg") };

  const { data, error } = await supabase.rpc("org_remove_member", {
    p_org: orgId,
    p_user: userId,
  });
  if (error) return { ok: false, message: error.message };

  const status = (data as { status: string }[] | null)?.[0]?.status ?? "failed";
  switch (status) {
    case "ok":
      ctx.revalidate("/admin/members");
      return { ok: true, message: t("act.admin.memberRemoved") };
    case "not_yourself":
      /* Nordize, 2026-09-21: "Owner is still and cannot be able to remove
         himself out of the ORG, only able to delete ORG." 0004's second clause
         applies that to everybody, and `org_leave` is the door for the rest. */
      return { ok: false, message: t("act.admin.removeNotYourself") };
    case "outranks_you":
      return { ok: false, message: t("act.admin.removeOutranksYou") };
    case "not_allowed":
      return { ok: false, message: t("act.admin.removeNotAllowed") };
    case "not_a_member":
      return { ok: false, message: t("act.admin.removeNotMember") };
    case "vanished":
      /* The row went between the read and the delete — somebody else removed
         them, or they left. Not claimed as success: "done" would tell a person
         their press did something it did not do. */
      return { ok: false, message: t("act.admin.removeVanished") };
    default:
      return { ok: false, message: t("act.admin.removeFailed", { error: status }) };
  }
}

/**
 * CAN THIS ORGANISATION BE FOUND? — 0083.
 *
 * Owner only, and the database says so: `org_set_visibility` checks the ROLE
 * rather than a clearance number, because publishing the client's NAME to
 * every other client of this product is not a personnel act and 0082 showed a
 * rank can move under a capability edit.
 *
 * As everywhere else in this module: no check here. The function returns a
 * word and this turns it into a sentence.
 */
export async function setOrgVisibility(ctx: Ctx, visibility: string): Promise<Result> {
  const { t, supabase } = ctx;
  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("act.admin.noOrg") };

  const { data, error } = await supabase.rpc("org_set_visibility", {
    p_org_id: orgId,
    p_visibility: visibility,
  });
  if (error) return { ok: false, message: t("admin.visibilityFailed", { error: error.message }) };

  switch (data as string) {
    case "ok":
      ctx.revalidate("/admin");
      return { ok: true, message: t("admin.visibilitySaved") };
    case "not_owner":
      return { ok: false, message: t("admin.visibilityOwnerOnly") };
    default:
      return { ok: false, message: t("admin.visibilityFailed", { error: String(data) }) };
  }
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
    /*
      BOTH WORDS, and the second one is a scar.

      0083 renamed this refusal `not_allowed` and nothing here had a case for it,
      so every permission refusal fell to `default` and told the person "that
      request no longer exists" — sending them to look for a deleted row while it
      sat in the queue. 0088 restored `not_admin` as the contract word (it is also
      what `org_add_member_by_email` returns for the same condition).

      `not_allowed` is kept anyway. It reached stage, and a client built against
      that version must not meet the wrong sentence. Two cases pointing at one
      message costs nothing; a `default` branch that invents a plausible reason
      costs somebody an afternoon.
    */
    case "not_admin":
    case "not_allowed":
      return { ok: false, message: t("members.requests.notAdmin") };
    case "refused_role":
      return { ok: false, message: t("members.requests.refusedRole") };
    case "bad_role":
      return { ok: false, message: t("members.requests.badRole") };
    /* 0083 — approving without naming a role. It used to default to `junior`,
       which stopped existing when 0076 replaced the ladder, so this arrived as a
       foreign-key violation rather than as a word. */
    case "no_role":
      return { ok: false, message: t("members.requests.noRole") };
    case "already_elsewhere":
      return { ok: false, message: t("members.requests.alreadyElsewhere") };
    /*
      NAMED, so `default` means "a word this code has never heard of" and nothing
      else. The version of this switch that lacked `not_admin` produced a wrong
      sentence rather than an unknown-status one, because `default` was carrying
      two jobs.
    */
    case "not_found":
      return { ok: false, message: t("members.requests.notFound") };
    case "not_signed_in":
      return { ok: false, message: t("members.requests.notSignedIn") };
    default:
      return { ok: false, message: t("members.requests.unknown", { status }) };
  }
}
