import type { Ctx } from "@/lib/api/ctx";

/**
 * The permission table — roles against capabilities, read and written.
 *
 * -----------------------------------------------------------------------------
 * WHAT THIS MODULE DOES NOT DO
 * -----------------------------------------------------------------------------
 *
 * It does not check whether the caller may edit anything. `members.ts` says why
 * in full and it applies here word for word: these run with the caller's
 * session, so `0076`'s policies decide the outcome. A person without
 * `manage_permissions` calling `savePermissions` by hand updates zero rows, and
 * the constraint trigger rejects the transaction whoever is asking.
 *
 * Re-implementing the rules here would make a second copy that drifts from the
 * first, and the copy in the database is the one that also protects the MCP
 * server, the CLI and PostgREST.
 *
 * What it adds is a readable error, because RLS refuses by returning rowCount 0
 * and that on its own tells nobody anything.
 *
 * -----------------------------------------------------------------------------
 * THE SAVE IS A DIFF, NOT A REWRITE
 * -----------------------------------------------------------------------------
 *
 * The screen sends only the boxes that CHANGED. Writing all 21 × 9 cells on
 * every save would work and would be wrong twice: two admins with the screen
 * open would silently overwrite each other's untouched cells, and the audit of
 * what was actually altered would be every cell, every time.
 */

export type Result = { ok: boolean; message: string };

export type Capability = {
  key: string;
  area: string;
  sort: number;
  /** The clearance `0003`'s ladder required. A role's rank is the max of these. */
  rankFloor: number;
};

export type Role = {
  key: string;
  label: string;
  /** DERIVED from the granted capabilities by trigger. Read-only here. */
  rank: number;
  builtin: boolean;
  sort: number;
};

export type Matrix = {
  capabilities: Capability[];
  roles: Role[];
  /** `granted[roleKey][capabilityKey]`. Every cell is present — see below. */
  granted: Record<string, Record<string, boolean>>;
};

export type MatrixResult =
  | { ok: true; matrix: Matrix }
  | { ok: false; message: string };

/** One box, moved. */
export type Change = { role: string; capability: string; granted: boolean };

export async function permissionMatrix(ctx: Ctx, orgId: string): Promise<MatrixResult> {
  /* No `t` here on purpose: every failure this can have is a PostgREST error
     whose message is already a sentence, and re-wrapping it would replace a
     specific cause with a generic one. `noUnusedLocals` catches the unused
     binding, which is how this was noticed rather than shipped. */
  const { supabase } = ctx;

  const caps = await supabase
    .from("permission_capabilities")
    .select("key, area, sort, rank_floor")
    .order("sort", { ascending: true });
  if (caps.error) return { ok: false, message: caps.error.message };

  const roles = await supabase
    .from("org_roles")
    .select("key, label, rank, builtin, sort")
    .eq("org_id", orgId)
    .order("sort", { ascending: true });
  if (roles.error) return { ok: false, message: roles.error.message };

  const grants = await supabase
    .from("role_permissions")
    .select("role_key, capability, granted")
    .eq("org_id", orgId);
  if (grants.error) return { ok: false, message: grants.error.message };

  /*
    EVERY CELL IS FILLED IN, false where no row came back.

    `0076`'s seed writes a row per role per capability precisely so "denied" and
    "never considered" are different facts in the data. Defaulting here as well
    is belt and braces for a role added before a capability existed — the screen
    must never render a cell as indeterminate, because a checkbox with three
    states and two of them meaning "no" is a checkbox nobody can read.
  */
  const granted: Record<string, Record<string, boolean>> = {};
  for (const r of roles.data ?? []) {
    granted[r.key as string] = {};
    for (const c of caps.data ?? []) {
      granted[r.key as string][c.key as string] = false;
    }
  }
  for (const g of grants.data ?? []) {
    const row = granted[g.role_key as string];
    if (row && g.capability != null) row[g.capability as string] = Boolean(g.granted);
  }

  return {
    ok: true,
    matrix: {
      capabilities: (caps.data ?? []).map((c) => ({
        key: c.key as string,
        area: c.area as string,
        sort: Number(c.sort),
        rankFloor: Number(c.rank_floor),
      })),
      roles: (roles.data ?? []).map((r) => ({
        key: r.key as string,
        label: r.label as string,
        rank: Number(r.rank),
        builtin: Boolean(r.builtin),
        sort: Number(r.sort),
      })),
      granted,
    },
  };
}

export async function savePermissions(
  ctx: Ctx,
  orgId: string,
  changes: readonly Change[],
): Promise<Result> {
  const { t, supabase } = ctx;
  if (changes.length === 0) return { ok: false, message: t("act.perm.noChanges") };
  /* A bound, so a malformed or hostile caller cannot ask for an unbounded
     write. Nine roles by twenty-one capabilities is 189 cells; 500 is generous
     for a screen and small enough to stay one statement. */
  if (changes.length > 500) return { ok: false, message: t("act.perm.tooMany") };

  const rows = changes.map((c) => ({
    org_id: orgId,
    role_key: c.role,
    capability: c.capability,
    granted: c.granted,
  }));

  const { data, error } = await supabase
    .from("role_permissions")
    .upsert(rows, { onConflict: "org_id,role_key,capability" })
    .select("role_key");

  if (error) {
    /*
      THE LAST HOLDER. `0076`'s deferred constraint trigger raises
      `check_violation` when a save would leave nobody in the organisation able
      to manage permissions. Its message is written for a person and is carried
      through rather than replaced — "you may not" and "that would lock everyone
      out" are different problems with different fixes.
    */
    if (error.code === "23514" || /manage permissions/i.test(error.message)) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: t("act.perm.saveFailed", { error: error.message }) };
  }

  /*
    ROW COUNT, NOT ABSENCE OF ERROR. PostgREST reports an RLS-refused write as a
    SUCCESS AFFECTING ZERO ROWS — so without this, an editor who is not allowed
    to save would be told the save worked and would watch the boxes snap back on
    the next reload with nothing explaining why.
  */
  if (!data?.length) return { ok: false, message: t("act.perm.refused") };

  ctx.revalidate("/admin");
  return { ok: true, message: t("act.perm.saved", { n: data.length }) };
}

/**
 * A role the organisation invented — "can add more role", from the request.
 *
 * It starts with NOTHING granted. A new role that inherited a template would be
 * a set of permissions nobody chose, and the first thing an admin would have to
 * do is work out what they had just handed out.
 */
export async function addRole(ctx: Ctx, orgId: string, label: string): Promise<Result> {
  const { t, supabase } = ctx;

  const clean = label.trim();
  if (!clean) return { ok: false, message: t("act.perm.roleNameEmpty") };
  if (clean.length > 60) return { ok: false, message: t("act.perm.roleNameLong") };

  /* Derived from what the person typed, and SANITISED rather than validated —
     CLAUDE.md's rule: sanitise what the product derives, validate what a person
     typed. The label is theirs; the key is ours and must satisfy 0076's CHECK. */
  const key = clean.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 39);
  if (!/^[a-z][a-z0-9_]{1,38}$/.test(key)) return { ok: false, message: t("act.perm.roleNameShape") };

  const { data, error } = await supabase
    .from("org_roles")
    .insert({ org_id: orgId, key, label: clean, builtin: false, sort: 500 })
    .select("key");

  if (error) {
    if (error.code === "23505") return { ok: false, message: t("act.perm.roleExists", { key }) };
    return { ok: false, message: t("act.perm.roleFailed", { error: error.message }) };
  }
  if (!data?.length) return { ok: false, message: t("act.perm.refused") };

  /* Every capability gets a row, all false — so the matrix has no empty cells
     and the new column reads as "nothing granted yet" rather than as unknown. */
  const caps = await supabase.from("permission_capabilities").select("key");
  if (caps.data?.length) {
    await supabase.from("role_permissions").upsert(
      caps.data.map((c) => ({
        org_id: orgId, role_key: key, capability: c.key as string, granted: false,
      })),
      { onConflict: "org_id,role_key,capability" },
    );
  }

  ctx.revalidate("/admin");
  return { ok: true, message: t("act.perm.roleAdded", { label: clean }) };
}
