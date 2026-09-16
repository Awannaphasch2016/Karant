"use client";

import { useState, useTransition } from "react";
import { changeRole, setProjectAssignment, addMemberRole, removeMemberRole } from "./actions";
// The ladder lives in one place. It used to be restated here as five literal
// ranks, which is precisely what 0003_roles.sql warns against — it exists so
// "you change ONE number in role_rank() and not a single policy breaks", and a
// second copy in a component is how that stops being true.
import { ROLE_LADDER, CLEARANCE, roleLabel, type RoleOption } from "@/lib/auth/clearance";
import { useT } from "@/lib/i18n/provider";

const CHIP: Record<string, string> = {
  owner: "k-chip-crit",     // rarest and most powerful — should stand out
  admin: "k-chip-verify",
  manager: "k-chip-ink",
  senior: "k-chip-ink",
  junior: "k-chip-quiet",
};

export function MemberRow({
  member,
  projects,
  myClearance,
  roles,
  extraRoles = [],
}: {
  member: { user_id: string; email: string; role: string; rank: number; is_self: boolean; project_count: number };
  projects: Array<{ id: string; name: string }>;
  myClearance: number;
  /*
    #169 — ADDITIONAL roles from `member_roles` (0082), beside the primary role
    above. They grant capabilities and clearance, never project visibility, so
    they are shown apart from the primary select rather than mixed into it: one
    control that sets a single value, one list that holds several.
  */
  extraRoles?: string[];
  /* THE ORGANISATION'S OWN ROLES — 0076. Optional, falling back to the
     built-in ladder, so a call site that has not been updated renders the nine
     built-ins rather than an empty select. */
  roles?: RoleOption[];
}) {
  const t = useT();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [assigned, setAssigned] = useState<Set<string> | null>(null);
  /* Held locally so a grant shows immediately. The server revalidates
     /admin/members, so a refresh agrees with what is on screen either way. */
  const [extra, setExtra] = useState<string[]>(extraRoles);
  const [adding, setAdding] = useState("");

  // Mirrors the RLS predicate exactly. Disabling the control is a courtesy so
  // the user is not invited to attempt something that will fail; the refusal
  // itself happens in the database.
  const locked = member.is_self || member.rank > myClearance;

  // Manager and above see every project regardless of assignment, so the
  // picker would be misleading for them. Mirrors the `role_rank(m.role) >= 30`
  // branch of visible_project_ids().
  const showProjects = member.rank < CLEARANCE.MANAGER;

  /*
    THE SAME PREDICATE THE PRIMARY SELECT USES, for the same reason: the picker
    offers nothing above your own rank, and `owner` is never a secondary role —
    0082's trigger refuses it, and offering what the database will refuse is an
    invitation to a failure.
  */
  const grantable = (roles ?? []).filter(
    (r) => r.value !== "owner" && r.value !== member.role && !extra.includes(r.value),
  );

  function onAddRole(role: string) {
    if (!role) return;
    start(async () => {
      const r = await addMemberRole(member.user_id, role);
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok) { setExtra((c) => [...c, role]); setAdding(""); }
    });
  }

  function onRemoveRole(role: string) {
    start(async () => {
      const r = await removeMemberRole(member.user_id, role);
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok) setExtra((c) => c.filter((x) => x !== role));
    });
  }

  function onRole(role: string) {
    start(async () => {
      const r = await changeRole(member.user_id, role);
      setMsg({ ok: r.ok, text: r.message });
    });
  }

  async function toggleProjects() {
    if (!open && assigned === null) {
      const res = await fetch(`/api/admin/assignments?user=${member.user_id}`);
      const rows = await res.json();
      setAssigned(new Set(rows.filter((r: any) => r.assigned).map((r: any) => r.project_id)));
    }
    setOpen((o) => !o);
  }

  function onToggleProject(projectId: string, next: boolean) {
    start(async () => {
      const r = await setProjectAssignment(member.user_id, projectId, next);
      if (r.ok) {
        setAssigned((prev) => {
          const s = new Set(prev ?? []);
          if (next) s.add(projectId);
          else s.delete(projectId);
          return s;
        });
      }
      setMsg({ ok: r.ok, text: r.message });
    });
  }

  return (
    <>
      <tr style={{ borderTop: "1px solid var(--line)" }}>
        <td className="px-4 py-2.5">
          {member.email}
          {member.is_self && <span className="k-chip k-chip-quiet ml-2">{t("members.row.you")}</span>}
        </td>
        <td className="px-4 py-2.5">
          {locked ? (
            <span className={`k-chip ${CHIP[member.role]}`}>
              {roleLabel(
                (roles ?? ROLE_LADDER).find((r) => r.value === member.role)
                  ?? { value: member.role, rank: 0 },
                t,
              )}
            </span>
          ) : (
            <select
              className="k-select text-sm px-2 py-1"
              defaultValue={member.role}
              disabled={pending}
              onChange={(e) => onRole(e.target.value)}
            >
              {(roles ?? ROLE_LADDER).filter((r) => r.rank <= myClearance).map((r) => (
                <option key={r.value} value={r.value}>
                  {roleLabel(r, t)}
                </option>
              ))}
            </select>
          )}

          {/*
            ADDITIONAL ROLES — #169. Below the primary control, not inside it:
            the select sets ONE value and this holds several, and a reader who
            cannot tell which is which cannot tell what a person actually is.

            The extras are shown even when `locked`, because seeing what someone
            holds is not the thing being restricted — only changing it is. Same
            distinction 0003 draws for a junior reading an ask they may not
            answer.
          */}
          {(extra.length > 0 || (!locked && grantable.length > 0)) && (
            <div className="mt-1.5 flex items-center gap-1 flex-wrap">
              {extra.map((r) => (
                <span key={r} className="k-chip k-chip-quiet inline-flex items-center gap-1">
                  {roleLabel(
                    (roles ?? ROLE_LADDER).find((x) => x.value === r) ?? { value: r, rank: 0 },
                    t,
                  )}
                  {!locked && (
                    <button
                      type="button"
                      className="leading-none opacity-60 hover:opacity-100"
                      disabled={pending}
                      aria-label={t("members.row.removeRole")}
                      title={t("members.row.removeRole")}
                      onClick={() => onRemoveRole(r)}
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
              {!locked && grantable.length > 0 && (
                <select
                  className="k-select text-xs px-1.5 py-0.5"
                  value={adding}
                  disabled={pending}
                  aria-label={t("members.row.addRole")}
                  onChange={(e) => onAddRole(e.target.value)}
                >
                  <option value="">{t("members.row.addRole")}</option>
                  {grantable.filter((r) => r.rank <= myClearance).map((r) => (
                    <option key={r.value} value={r.value}>
                      {roleLabel(r, t)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </td>
        <td className="px-4 py-2.5 k-muted">
          {showProjects
            ? member.project_count === 1
              ? t("members.row.projectsOne")
              : t("members.row.projectsMany", { count: member.project_count })
            : t("members.row.all")}
        </td>
        <td className="px-4 py-2.5 text-right">
          {showProjects && (
            <button className="k-btn-ghost text-xs px-2.5 py-1" onClick={toggleProjects}>
              {open ? t("members.row.close") : t("members.row.assign")}
            </button>
          )}
        </td>
      </tr>

      {msg && (
        <tr>
          <td colSpan={4} className="px-4 pb-2">
            {/* A sentence in a `k-chip` never wraps — `.k-chip` is nowrap — so the
                last-owner refusal ran one line across the whole members table.
                Same defect, same fix, as the AI table above it on /admin. */}
            <p
              className="text-xs px-2 py-1.5 rounded leading-relaxed"
              role={msg.ok ? "status" : "alert"}
              style={msg.ok
                ? { background: "var(--verify-bg)", color: "var(--verify)" }
                : { background: "var(--crit-bg)", color: "var(--crit)" }}
            >
              {msg.text}
            </p>
          </td>
        </tr>
      )}

      {open && (
        <tr>
          <td colSpan={4} className="px-4 pb-4">
            <div className="flex flex-wrap gap-2">
              {projects.map((p) => {
                const on = assigned?.has(p.id) ?? false;
                return (
                  <button
                    key={p.id}
                    disabled={pending}
                    onClick={() => onToggleProject(p.id, !on)}
                    className={`k-chip k-chip-toggle ${on ? "k-chip-verify" : "k-chip-quiet"}`}
                    style={{ cursor: pending ? "default" : "pointer" }}
                  >
                    {on ? "✓ " : "+ "}
                    {p.name}
                  </button>
                );
              })}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
