"use client";

import { useState, useTransition } from "react";
import { useT } from "@/lib/i18n/provider";
import { ROLE_LADDER, roleLabel, type RoleValue, type RoleOption } from "@/lib/auth/clearance";
import { addMemberByEmail } from "./actions";

/**
 * Add a person by the address they registered with.
 *
 * ---------------------------------------------------------------------------
 * A TEXT FIELD, NOT A PICKER, AND THAT IS THE FEATURE
 * ---------------------------------------------------------------------------
 *
 * The natural control here is a dropdown of everyone not yet in the org. It
 * cannot exist: one Supabase project holds every client of this product, and
 * 0007 restricts `profiles` to people who already share an org with you
 * precisely because a profile carries an email address. A picker would be a
 * directory of other software houses' staff.
 *
 * So the address is typed, and the page says why rather than looking unfinished.
 *
 * The role list is filtered to what the CALLER may grant — the same predicate as
 * 0004's INSERT policy and 0040's check. Offering `owner` to an admin who cannot
 * grant it would produce a refusal the database is right to give and the form is
 * wrong to have invited.
 */
export function AddMemberForm({
  orgId, myClearance, roles,
}: {
  orgId: string;
  myClearance: number;
  /*
    THE ORGANISATION'S OWN ROLES — 0076. Falls back to the built-in ladder so a
    caller that has not been updated still renders something sensible rather
    than an empty select, which is the failure mode of a required prop added to
    a component with several call sites.
  */
  roles?: RoleOption[];
}) {
  const t = useT();
  const grantable = (roles ?? ROLE_LADDER).filter((r) => r.rank <= myClearance);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<RoleValue>(
    /* A system analyst is the useful default: it can answer an agent's
       questions and sees no cost sheet, which is the safe half of that pair. */
    grantable.find((r) => r.value === "system_analysis")?.value ?? grantable[0]?.value ?? "",
  );
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  return (
    <section className="mb-8">
      <h2 className="text-sm font-bold mb-1">{t("members.add.heading")}</h2>
      <p className="k-muted text-sm max-w-2xl mb-3 leading-relaxed">{t("members.add.lede")}</p>

      <div className="k-card p-4 space-y-3 max-w-lg">
        <label className="flex flex-col gap-1">
          <span className="text-xs k-muted">{t("members.add.email")}</span>
          <input
            type="email"
            className="k-select px-3 py-2 text-sm"
            value={email}
            placeholder={t("members.add.emailPlaceholder")}
            onChange={(e) => setEmail(e.target.value)}
            disabled={pending}
            autoComplete="off"
            spellCheck={false}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs k-muted">{t("members.add.role")}</span>
          <select
            className="k-select px-3 py-2 text-sm"
            value={role}
            onChange={(e) => setRole(e.target.value as RoleValue)}
            disabled={pending}
          >
            {grantable.map((r) => (
              <option key={r.value} value={r.value}>
                {roleLabel(r, t)}
              </option>
            ))}
          </select>
        </label>

        {msg && (
          <p
            className="text-sm px-3 py-2 rounded"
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

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            className="k-btn px-4 py-2 text-sm"
            disabled={pending || !email.trim()}
            onClick={() =>
              start(async () => {
                setMsg(null);
                const r = await addMemberByEmail(orgId, email, role);
                setMsg({ ok: r.ok, text: r.message });
                if (r.ok) setEmail("");
              })
            }
          >
            {pending ? t("members.add.submitting") : t("members.add.submit")}
          </button>
        </div>

        <p className="k-muted text-[11px] leading-relaxed">{t("members.add.inviteFirst")}</p>
      </div>
    </section>
  );
}
