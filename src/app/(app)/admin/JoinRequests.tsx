"use client";

import { useState, useTransition } from "react";
import { useT } from "@/lib/i18n/provider";
import { ROLE_LADDER, roleLabel, type RoleValue, type RoleOption } from "@/lib/auth/clearance";
import { decideJoinRequest } from "./actions";

export type JoinRequestRow = {
  id: string;
  user_id: string;
  email: string;
  note: string | null;
  created_at: string;
  /* 0083 — the position they ASKED for. Advisory: the select below is what is
     actually granted, and `org_decide_join` never reads this. */
  requested_role: string | null;
};

/**
 * The approval queue.
 *
 * ---------------------------------------------------------------------------
 * THE COPY SAYS "APPROVE ONLY SOMEONE YOU RECOGNISE", AND MEANS IT
 * ---------------------------------------------------------------------------
 *
 * 0042 answers `sent` for a slug that does not exist, so that probing cannot
 * enumerate this product's customers. The cost of that choice lands here: a
 * lucky guess also produces a pending row. The queue is the control that makes
 * the trade safe, so the page states the reason rather than presenting the list
 * as though everyone in it belongs.
 *
 * The role picker is filtered to what the approver may actually grant — the
 * same ceiling `org_decide_join()` enforces. Offering `owner` to an admin who
 * cannot grant it invites a refusal the database is right to give.
 */
export function JoinRequests({
  requests,
  myClearance,
  orgRoles,
}: {
  requests: JoinRequestRow[];
  myClearance: number;
  /* Named `orgRoles`, not `roles`: the state below already owns that word for
     "which role has been picked for each request", and two meanings of one
     name in one component is how the wrong one gets read. */
  orgRoles?: RoleOption[];
}) {
  const t = useT();
  const grantable = (orgRoles ?? ROLE_LADDER).filter((r) => r.rank <= myClearance);

  const [roles, setRoles] = useState<Record<string, RoleValue>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const roleFor = (id: string): RoleValue =>
    roles[id]
    ?? (grantable.find((r) => r.value === "system_analysis")?.value ?? grantable[0]?.value ?? "");

  function decide(row: JoinRequestRow, approve: boolean) {
    start(async () => {
      setMsg(null);
      setBusy(`${row.id}:${approve ? "a" : "d"}`);
      const r = await decideJoinRequest(row.id, approve, roleFor(row.id), row.email);
      setMsg({ ok: r.ok, text: r.message });
      setBusy(null);
    });
  }

  return (
    <section className="mb-8">
      <h2 className="text-sm font-bold mb-1">
        {t("members.requests.heading")}
        {requests.length > 0 && (
          <span className="k-chip k-chip-stale ml-2 k-tabular">{requests.length}</span>
        )}
      </h2>
      <p className="k-muted text-sm max-w-2xl mb-3 leading-relaxed">{t("members.requests.lede")}</p>

      {msg && (
        <p
          className="text-sm px-3 py-2 rounded mb-3 max-w-2xl"
          role={msg.ok ? "status" : "alert"}
          style={
            msg.ok
              ? { background: "var(--stale-bg)", color: "var(--text)", borderLeft: "2px solid var(--verify)" }
              : { background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }
          }
        >
          {msg.text}
        </p>
      )}

      {requests.length === 0 ? (
        <p className="k-card p-4 text-sm k-muted">{t("members.requests.none")}</p>
      ) : (
        <ul className="space-y-2">
          {requests.map((r) => (
            <li key={r.id} className="k-card p-3">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <div className="font-semibold text-sm break-all">{r.email}</div>
                  <div className="k-muted text-[11px] mt-0.5 k-tabular">
                    {t("members.requests.requested", {
                      when: new Date(r.created_at).toLocaleString("en-GB", {
                        dateStyle: "short",
                        timeStyle: "short",
                      }),
                    })}
                  </div>
                  {/*
                    Shown verbatim and never interpreted. It is a stranger's text
                    on an approval screen — the one place a persuasive sentence
                    would most like to be.
                  */}
                  {/* 0083 — what they ASKED for, beside what you are about to
                      grant. Shown as a chip rather than preselected in the
                      role picker: preselecting would make their request look
                      like a decision somebody had already taken. */}
                  {r.requested_role && (
                    <p className="k-muted text-xs mt-1">
                      <span className="k-chip k-chip-quiet">
                        {t("admin.requestedRole", { role: r.requested_role })}
                      </span>
                    </p>
                  )}
                  {r.note && <p className="text-sm mt-1.5 break-words" lang="th">{r.note}</p>}
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <label className="flex items-center gap-1.5">
                    <span className="k-muted text-[11px]">{t("members.requests.role")}</span>
                    <select
                      className="k-select text-xs px-2 py-1"
                      value={roleFor(r.id)}
                      disabled={pending}
                      onChange={(e) =>
                        setRoles((m) => ({ ...m, [r.id]: e.target.value as RoleValue }))
                      }
                    >
                      {grantable.map((g) => (
                        <option key={g.value} value={g.value}>
                          {roleLabel(g, t)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="k-btn text-xs px-3 py-1.5"
                    disabled={pending}
                    onClick={() => decide(r, true)}
                  >
                    {busy === `${r.id}:a` ? t("members.requests.approving") : t("members.requests.approve")}
                  </button>
                  <button
                    type="button"
                    className="k-btn-ghost text-xs px-3 py-1.5"
                    style={{ color: "var(--crit)" }}
                    disabled={pending}
                    onClick={() => decide(r, false)}
                  >
                    {busy === `${r.id}:d` ? t("members.requests.denying") : t("members.requests.deny")}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
