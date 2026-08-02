import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { MemberRow } from "../MemberRow";
import { ROLE_LADDER, CLEARANCE } from "@/lib/auth/clearance";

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

  const { data: whoami } = await supabase.rpc("karant_whoami");
  const me = whoami?.[0];

  // Courtesy, not enforcement — org_member_list() returns nothing for anyone
  // else even with this removed.
  if (!me?.can_manage_people) redirect("/projects");

  const [{ data: members }, { data: projects }] = await Promise.all([
    supabase.rpc("org_member_list"),
    supabase.from("projects").select("id, name").order("name"),
  ]);

  const rows = members ?? [];
  const myRank: number = me.clearance;

  // What this person can actually hand out. Mirrors the policy's third clause
  // so the picker never offers something Postgres will refuse.
  const grantable = ROLE_LADDER.filter((r) => r.rank <= myRank);
  const isOwner = myRank >= CLEARANCE.OWNER;

  const counts = ROLE_LADDER.map((r) => ({
    ...r,
    n: rows.filter((m: { role: string }) => m.role === r.value).length,
  }));

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-5xl mx-auto w-full">
      <header className="mb-2">
        <div
          className="k-mono text-[11px] tracking-wider uppercase"
          style={{ color: "var(--verify)" }}
        >
          {me.org_name}
        </div>
        <div className="flex items-baseline justify-between gap-4 flex-wrap mt-1">
          <h1 className="text-2xl font-bold">Members &amp; roles</h1>
          <Link href="/admin" className="k-btn-ghost text-xs px-3 py-1.5">
            AI settings &amp; audit →
          </Link>
        </div>
      </header>

      <p className="k-muted text-sm max-w-2xl mb-6">
        You are <b>{me.role}</b> (clearance {myRank}), so you can grant{" "}
        {grantable.map((r) => r.label).join(", ")}
        {isOwner ? " — including owner." : "."}{" "}
        {!isOwner && (
          <>
            Only an owner can grant <b>owner</b>; the database refuses it, not
            this page.
          </>
        )}
      </p>

      {/* --- who is who, at a glance -------------------------------------- */}
      <div className="flex gap-2 flex-wrap mb-4">
        {counts.map((r) => (
          <span key={r.value} className="k-chip k-chip-quiet k-tabular">
            {r.label} · {r.n}
          </span>
        ))}
      </div>

      <div className="k-card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="k-muted text-[11px] uppercase tracking-wide">
              <th className="text-left font-medium px-4 py-2.5">Email</th>
              <th className="text-left font-medium px-4 py-2.5">Role</th>
              <th className="text-left font-medium px-4 py-2.5">Projects</th>
              <th className="px-4 py-2.5"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 k-muted text-sm">
                  No members yet. You are the only person in this organisation.
                </td>
              </tr>
            ) : (
              rows.map((m: { user_id: string }) => (
                <MemberRow
                  key={m.user_id}
                  member={m as never}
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
          <b>You are the only member.</b> This list is complete — nobody is
          hidden from it.
          <div className="k-muted text-xs mt-1.5 leading-relaxed">
            There is no invite flow yet; it lands with the rest of the
            multi-user surface. To add someone today: invite them from the
            Supabase dashboard (Authentication &rarr; Users &rarr; Invite), have
            them confirm the email, then add them to this org and set their role
            here.
          </div>
        </div>
      )}

      <div className="k-muted text-xs mt-3 space-y-1">
        <p>
          You cannot change your own role — the policy excludes{" "}
          <code className="k-mono">user_id = auth.uid()</code>. If yours needs
          changing, another owner has to do it.
        </p>
        <p>
          Manager and above see every project in the organisation regardless of
          assignment, so the project picker only appears for senior and junior.
        </p>
        <p>
          Every change here is written to <code className="k-mono">permission_audit</code>{" "}
          by a database trigger, not by this page, and cannot be edited or
          deleted. <Link href="/admin" style={{ color: "var(--verify)" }}>See the log</Link>.
        </p>
      </div>

      {/* --- the ladder, so the numbers are not folklore ------------------- */}
      <section className="mt-10">
        <h2 className="text-sm font-bold mb-3">The ladder</h2>
        <div className="k-card overflow-x-auto">
          <table className="w-full text-sm min-w-[520px]">
            <thead>
              <tr className="k-muted text-[11px] uppercase tracking-wide">
                <th className="text-left font-medium px-4 py-2.5">Role</th>
                <th className="text-right font-medium px-4 py-2.5">Rank</th>
                <th className="text-left font-medium px-4 py-2.5">Can grant</th>
                <th className="text-left font-medium px-4 py-2.5">Notable</th>
              </tr>
            </thead>
            <tbody>
              {[...ROLE_LADDER].reverse().map((r) => {
                const grants = ROLE_LADDER.filter((x) => x.rank <= r.rank);
                const manages = r.rank >= CLEARANCE.ADMIN;
                return (
                  <tr key={r.value} style={{ borderTop: "1px solid var(--line)" }}>
                    <td className="px-4 py-2.5 font-medium">{r.label}</td>
                    <td className="px-4 py-2.5 text-right k-tabular k-mono">{r.rank}</td>
                    <td className="px-4 py-2.5 k-muted">
                      {manages ? grants.map((g) => g.label).join(", ") : "—"}
                    </td>
                    <td className="px-4 py-2.5 k-muted text-xs">
                      {r.rank === CLEARANCE.OWNER && "Only role that can grant owner. The last one cannot be removed."}
                      {r.rank === CLEARANCE.ADMIN && "Grants permissions. Cannot reach owner."}
                      {r.rank === CLEARANCE.MANAGER && "Sees every project, contracts and costs. Grants nothing."}
                      {r.rank === CLEARANCE.SENIOR && "Assigned projects only. Answers agent questions."}
                      {r.rank === CLEARANCE.JUNIOR && "Assigned projects only. No commercial documents."}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="k-muted text-xs mt-2">
          Ranks are spaced by 10 so a role can be inserted between two existing
          ones without renumbering. They are defined once, in{" "}
          <code className="k-mono">role_rank()</code> —{" "}
          <code className="k-mono">src/lib/auth/clearance.ts</code> mirrors them
          for rendering and the database decides.
        </p>
      </section>
    </div>
  );
}
