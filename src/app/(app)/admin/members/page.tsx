import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { MemberRow } from "../MemberRow";
import { AddMemberForm } from "../AddMemberForm";
import { JoinRequests, type JoinRequestRow } from "../JoinRequests";
import { InvitePanel } from "../InvitePanel";
import { listInvites } from "@/lib/org/invites";
import { buildCtx } from "@/lib/api/ctx";
import { ROLE_LADDER, CLEARANCE, roleLabel as labelFor, type RoleOption } from "@/lib/auth/clearance";
import { getT } from "@/lib/i18n/dictionary";

export const dynamic = "force-dynamic";

/**
 * People and roles, on their own page.
 *
 * Split out of `/admin`, which was doing five jobs at once — members, the
 * capability matrix, AI model choice, held file types and the audit log. The
 * one an admin opens daily should not be the one they have to scroll past four
 * others to reach.
 *
 * Nothing here enforces anything. `org_member_list()` gates on clearance inside
 * its own body, and every role change is refused by the UPDATE policy on
 * `org_members`:
 *
 *   can_manage_permissions(org_id)
 *   AND user_id <> auth.uid()                        -- never your own role
 *   AND role_rank(role) <= karant_clearance(org_id)  -- never above your own
 *
 * That third clause is what makes OWNER able to grant admin and ADMIN unable to
 * grant owner: 40 <= 40 passes, 50 <= 40 does not. Invariants 11 and 12.
 */
export default async function MembersPage() {
  const supabase = await createClient();
  const t = await getT();

  /* Row zero until 2026-08-06 — see src/lib/org/config.ts. */
  const { current: me } = await getCurrentOrg();

  // Courtesy, not enforcement — org_member_list() returns nothing for anyone
  // else even with this removed.
  if (!me?.can_manage_people) redirect("/projects");

  const [{ data: members }, { data: projects }, { data: joinRequests }, { data: extraRoles }] = await Promise.all([
    supabase.rpc("org_member_list"),
    supabase.from("projects").select("id, name").order("name"),
    /*
      A function, not a table read: 0007 restricts `profiles` to people who
      already share an org with you, and a pending requester by definition does
      not — so the email an approver needs to recognise them by is unreachable
      through PostgREST. `org_pending_join_requests()` is gated on the same
      predicate as approving, so seeing the queue and acting on it are one
      permission rather than two.
    */
    supabase.rpc("org_pending_join_requests", { p_org_id: me.org_id }),
    /*
      #169 — the ADDITIONAL roles, 0082. One read for the whole org rather than
      one per row: the table is small, and a query per member would be a request
      per person on a page whose whole job is listing people.

      Read through the caller's own client, so 0082's `sel` policy decides —
      a person who cannot see the org sees no rows, and the page shows no extra
      roles rather than erroring.
    */
    supabase.from("member_roles").select("user_id, role_key").eq("org_id", me.org_id as string),
  ]);

  /* user_id -> the extra roles they hold. Absent means none, which is the
     common case and must render as nothing rather than as a spinner. */
  const extraByUser = new Map<string, string[]>();
  for (const r of (extraRoles ?? []) as Array<{ user_id: string; role_key: string }>) {
    extraByUser.set(r.user_id, [...(extraByUser.get(r.user_id) ?? []), r.role_key]);
  }

  const rows = members ?? [];
  const myRank: number = me.clearance;

  /*
    THE ORGANISATION'S OWN ROLES — 0076.

    Read from `org_roles` rather than from the constant, so a role an admin
    invented on the permission table actually appears in the pickers here. The
    constant remains the fallback: a read that fails leaves the nine built-ins
    on screen rather than an empty select, and an admin who cannot pick a role
    cannot fix a read that is failing.
  */
  /*
    OUTSTANDING AND SPENT INVITATIONS — 0086.

    Through the one-door module rather than a table read here, because the state
    of an invite is DERIVED from two timestamps and a clock and that derivation
    must not exist twice. 0086's `invite_read` policy gates it on
    `manage_people`, which this page already required to render at all.
  */
  const invites = await listInvites(await buildCtx({ kind: "cookie" }), me.org_id as string);

  const { data: roleRows } = await supabase
    .from("org_roles")
    .select("key, label, rank")
    .eq("org_id", me.org_id as string)
    .order("sort", { ascending: true });

  const orgRoles: RoleOption[] = roleRows?.length
    ? roleRows.map((r) => ({ value: r.key as string, label: r.label as string, rank: Number(r.rank) }))
    : ROLE_LADDER.map((r) => ({ value: r.value, rank: r.rank }));

  // What this person can actually hand out. Mirrors the policy's third clause
  // so the picker never offers something Postgres will refuse.
  const grantable = orgRoles.filter((r) => r.rank <= myRank);
  const isOwner = myRank >= CLEARANCE.OWNER;

  /* Translated where a translation exists, the admin's own words otherwise —
     `roleLabel` in clearance.ts carries the reasoning. A role somebody typed
     for their own organisation is content, and no language translates it. */
  const roleLabel = (value: string) =>
    labelFor(orgRoles.find((r) => r.value === value) ?? { value, rank: 0 }, t);

  const counts = orgRoles.map((r) => ({
    ...r,
    n: rows.filter((m: { role: string }) => m.role === r.value).length,
  }));

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 w-full">
      <header className="mb-2">
        <div
          className="k-mono text-[11px] tracking-wider uppercase"
          style={{ color: "var(--verify)" }}
        >
          {me.org_name}
        </div>
        <div className="flex items-baseline justify-between gap-4 flex-wrap mt-1">
          <h1 className="text-2xl font-bold">{t("members.title")}</h1>
          <Link href="/admin" className="k-btn-ghost text-xs px-3 py-1.5">
            {t("members.aiLink")}
          </Link>
        </div>
      </header>

      <p className="k-muted text-sm max-w-2xl mb-6">
        {t("members.youAre")} <b>{roleLabel(me.role)}</b>{" "}
        {t(isOwner ? "members.canGrantOwner" : "members.canGrant", {
          rank: myRank,
          list: grantable.map((r) => labelFor(r, t)).join(", "),
        })}{" "}
        {!isOwner && (
          <>
            {t("members.onlyOwnerLead")} <b>{t("members.onlyOwnerStrong")}</b>
            {t("members.onlyOwnerRest")}
          </>
        )}
      </p>

      <JoinRequests
        requests={(joinRequests ?? []) as unknown as JoinRequestRow[]}
        myClearance={myRank}
        orgRoles={orgRoles}
      />

      <AddMemberForm orgId={me.org_id as string} myClearance={myRank} roles={orgRoles} />

      {/*
        INVITING SOMEBODY WHO WORKS SOMEWHERE ELSE — 0086, the other half of
        0084's asymmetric doors. It sits BELOW add-by-email on purpose: adding
        somebody who already has an account here is the common case and the
        cheaper path, and an invite is what you reach for when that refuses.
      */}
      <InvitePanel roles={orgRoles} invites={invites} myClearance={myRank} />

      {/* --- who is who, at a glance -------------------------------------- */}
      <div className="flex gap-2 flex-wrap mb-4">
        {counts.map((r) => (
          <span key={r.value} className="k-chip k-chip-quiet k-tabular">
            {labelFor(r, t)} · {r.n}
          </span>
        ))}
      </div>

      {/*
        `overflow-hidden` CLIPPED the columns rather than letting them scroll.

        It was there to keep the card's rounded corners off the table's own
        square ones, which it does — and on any screen too narrow for the
        columns it also made them invisible AND unreachable. A person on a phone
        saw a members table with the last column simply missing, and nothing on
        screen said there was more. `k-scroll-x` keeps the corners and gives the
        content somewhere to go, with a shadow saying it went there.
      */}
      <div className="k-card k-scroll-x">
        <table className="w-full text-sm">
          <thead>
            <tr className="k-muted text-[11px] uppercase tracking-wide">
              <th className="text-left font-medium px-4 py-2.5">{t("members.col.email")}</th>
              <th className="text-left font-medium px-4 py-2.5">{t("members.col.role")}</th>
              <th className="text-left font-medium px-4 py-2.5">{t("members.col.projects")}</th>
              <th className="px-4 py-2.5"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 k-muted text-sm">
                  {t("members.none")}
                </td>
              </tr>
            ) : (
              rows.map((m: { user_id: string }) => (
                <MemberRow
                  roles={orgRoles}
                  key={m.user_id}
                  member={m as never}
                  extraRoles={extraByUser.get(m.user_id) ?? []}
                  projects={projects ?? []}
                  myClearance={myRank}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {/*
        One row is a complete list, not a broken one. `org_member_list()`
        filters nobody — it returns every member of your org — so a single row
        means a single member. Saying so beats a table that looks like it failed
        to load.
      */}
      {rows.length === 1 && (
        <div
          className="mt-3 px-3 py-2.5 rounded text-sm"
          style={{
            background: "var(--stale-bg)",
            color: "var(--text)",
            borderLeft: "3px solid var(--stale)",
          }}
        >
          <b>{t("members.onlyStrong")}</b> {t("members.onlyRest")}
          <div className="k-muted text-xs mt-1.5 leading-relaxed">{t("members.onlyNote")}</div>
        </div>
      )}

      <div className="k-muted text-xs mt-3 space-y-1">
        <p>
          {t("members.noteSelfLead")}{" "}
          <code className="k-mono">user_id = auth.uid()</code>
          {t("members.noteSelfRest")}
        </p>
        <p>{t("members.noteManager")}</p>
        <p>
          {t("members.noteAuditLead")} <code className="k-mono">permission_audit</code>{" "}
          {t("members.noteAuditRest")}{" "}
          <Link href="/admin" style={{ color: "var(--verify)" }}>
            {t("members.seeLog")}
          </Link>
        </p>
      </div>

      {/* --- the ladder, so the numbers are not folklore ------------------- */}
      <section className="mt-10">
        <h2 className="text-sm font-bold mb-3">{t("members.ladder.heading")}</h2>
        <div className="k-card k-scroll-x">
          <table className="w-full text-sm min-w-[520px]">
            <thead>
              <tr className="k-muted text-[11px] uppercase tracking-wide">
                <th className="text-left font-medium px-4 py-2.5">{t("members.ladder.role")}</th>
                <th className="text-right font-medium px-4 py-2.5">{t("members.ladder.rank")}</th>
                <th className="text-left font-medium px-4 py-2.5">{t("members.ladder.canGrant")}</th>
                <th className="text-left font-medium px-4 py-2.5">{t("members.ladder.notable")}</th>
              </tr>
            </thead>
            <tbody>
              {[...ROLE_LADDER].reverse().map((r) => {
                const grants = ROLE_LADDER.filter((x) => x.rank <= r.rank);
                const manages = r.rank >= CLEARANCE.ADMIN;
                return (
                  <tr key={r.value} style={{ borderTop: "1px solid var(--line)" }}>
                    <td className="px-4 py-2.5 font-medium">{t(r.labelKey)}</td>
                    <td className="px-4 py-2.5 text-right k-tabular k-mono">{r.rank}</td>
                    <td className="px-4 py-2.5 k-muted">
                      {manages ? grants.map((g) => t(g.labelKey)).join(", ") : "—"}
                    </td>
                    <td className="px-4 py-2.5 k-muted text-xs">
                      {r.rank === CLEARANCE.OWNER && t("members.ladder.owner")}
                      {r.rank === CLEARANCE.ADMIN && t("members.ladder.admin")}
                      {r.rank === CLEARANCE.MANAGER && t("members.ladder.manager")}
                      {r.rank === CLEARANCE.SENIOR && t("members.ladder.senior")}
                      {r.rank === CLEARANCE.JUNIOR && t("members.ladder.junior")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="k-muted text-xs mt-2">
          {t("members.ladder.noteLead")} <code className="k-mono">role_rank()</code> —{" "}
          <code className="k-mono">src/lib/auth/clearance.ts</code>{" "}
          {t("members.ladder.noteRest")}
        </p>
      </section>
    </div>
  );
}
