"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import type { RoleOption } from "@/lib/auth/clearance";
import { roleLabel as labelFor } from "@/lib/auth/clearance";
import {
  INVITE_DEFAULT_DAYS,
  INVITE_MAX_DAYS,
  INVITE_STATE_LABEL_KEY,
  type InviteRow,
} from "@/lib/org/invite-shape";
import { createInvite, revokeInvite } from "./invite-actions";

/**
 * INVITE SOMEBODY WHO ALREADY WORKS SOMEWHERE ELSE — 0086.
 *
 * -----------------------------------------------------------------------------
 * THE LINK IS SHOWN ONCE, AND THE PANEL SAYS SO BEFORE IT IS GENERATED
 * -----------------------------------------------------------------------------
 *
 * The database holds only `sha256(token)`, so there is no second read path — a
 * lost link is re-issued by revoking and inviting again, never by looking it up.
 * That sentence appears ABOVE the button rather than under the result, because a
 * warning after the fact is a warning nobody needed until it was too late. It is
 * the same rule as `clonePath` in `McpPanel.tsx`: tell people what the control
 * will do while they can still decide.
 *
 * KARANT DOES NOT MAIL IT. There is no sending domain configured (#172), and a
 * panel that said "invitation sent" would be claiming delivery of something that
 * went nowhere. The link is handed to the person who created it, to send by
 * whatever they already use. When #172 lands this becomes a choice, not a
 * rewrite.
 *
 * OWNER IS ABSENT FROM THE PICKER, not disabled. 0086 refuses it outright and
 * `grantable` already excludes anything above the inviter — offering a control
 * that the database will refuse is how a person learns to distrust the screen.
 */
export function InvitePanel({
  roles,
  invites,
  myClearance,
}: {
  roles: RoleOption[];
  invites: InviteRow[];
  myClearance: number;
}) {
  const t = useT();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [days, setDays] = useState(INVITE_DEFAULT_DAYS);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ token: string; email: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  /* Mirrors 0086's ladder check so the picker cannot offer a refusal. `owner` is
     filtered whatever its rank, because the migration refuses it by name. */
  const grantable = roles.filter((r) => r.rank <= myClearance && r.value !== "owner");

  const live = invites.filter((i) => i.state === "live");
  const past = invites.filter((i) => i.state !== "live");

  /*
    THE ORIGIN COMES FROM THE BROWSER, not from an environment variable.

    `window.location.origin` is the deployment the person is looking at, which is
    right on localhost, on a preview URL and in production — the same reasoning
    `requestPasswordReset` arrived at the hard way when NEXT_PUBLIC_APP_URL was
    unset on Vercel and the emailed link pointed at nothing.
  */
  const linkFor = (token: string) =>
    typeof window === "undefined" ? token : `${window.location.origin}/invite/${token}`;

  return (
    <section className="k-card p-4 mb-6">
      <h2 className="text-sm font-semibold mb-1">{t("invites.heading")}</h2>
      <p className="k-muted text-xs leading-relaxed mb-3 max-w-2xl">
        {t("invites.lede")}
      </p>

      <form
        className="flex gap-2 flex-wrap items-end"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            setError(null);
            setIssued(null);
            setCopied(false);
            const r = await createInvite(email, role, days, note);
            if (!r.ok) { setError(r.message); return; }
            setIssued({ token: r.token, email: email.trim().toLowerCase() });
            setEmail("");
            setNote("");
            router.refresh();
          });
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="k-muted text-[11px] uppercase tracking-wide">{t("invites.field.email")}</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="k-input text-sm"
            placeholder={t("invites.field.emailPlaceholder")}
            aria-label={t("invites.field.email")}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="k-muted text-[11px] uppercase tracking-wide">{t("invites.field.role")}</span>
          <select
            required
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="k-input text-sm"
            aria-label={t("invites.field.role")}
          >
            <option value="">{t("invites.field.rolePlaceholder")}</option>
            {grantable.map((r) => (
              <option key={r.value} value={r.value}>{labelFor(r, t)}</option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="k-muted text-[11px] uppercase tracking-wide">{t("invites.field.days")}</span>
          <input
            type="number"
            min={1}
            max={INVITE_MAX_DAYS}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="k-input text-sm w-20 k-tabular"
            aria-label={t("invites.field.days")}
          />
        </label>

        <label className="flex flex-col gap-1 flex-1 min-w-[12rem]">
          <span className="k-muted text-[11px] uppercase tracking-wide">{t("invites.field.note")}</span>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="k-input text-sm"
            placeholder={t("invites.field.notePlaceholder")}
            aria-label={t("invites.field.note")}
          />
        </label>

        <button type="submit" className="k-btn text-sm px-3 py-1.5" disabled={pending || !role}>
          {pending ? t("invites.creating") : t("invites.create")}
        </button>
      </form>

      <p className="k-muted text-[11px] mt-2 leading-relaxed">{t("invites.onceWarning")}</p>

      {error && (
        <p
          className="text-sm px-3 py-2 rounded mt-3"
          role="alert"
          style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
        >
          {error}
        </p>
      )}

      {/*
        THE LINK, ONCE. Rendered as a readonly input rather than as text so it
        can be selected on a phone, where a long unbroken token is otherwise
        impossible to highlight by hand.
      */}
      {issued && (
        <div
          className="mt-3 px-3 py-2.5 rounded"
          style={{ background: "var(--verify-bg)", borderLeft: "3px solid var(--verify)" }}
        >
          <div className="text-sm font-medium">{t("invites.issued", { email: issued.email })}</div>
          <div className="flex gap-2 mt-2 items-center flex-wrap">
            <input
              readOnly
              value={linkFor(issued.token)}
              onFocus={(e) => e.currentTarget.select()}
              className="k-input k-mono text-xs flex-1 min-w-[16rem]"
              aria-label={t("invites.linkLabel")}
            />
            <button
              type="button"
              className="k-btn-ghost text-xs px-3 py-1.5"
              onClick={() => {
                navigator.clipboard?.writeText(linkFor(issued.token));
                setCopied(true);
              }}
            >
              {copied ? t("invites.copied") : t("invites.copy")}
            </button>
          </div>
          <p className="k-muted text-[11px] mt-2 leading-relaxed">{t("invites.sendItYourself")}</p>
        </div>
      )}

      {/* --- outstanding, then spent ------------------------------------- */}
      {live.length > 0 && (
        <ul className="mt-4 divide-y" style={{ borderColor: "var(--line)" }}>
          {live.map((i) => (
            <li key={i.id} className="py-2 flex items-center gap-3 flex-wrap">
              <div className="flex-1 min-w-0">
                <div className="text-sm truncate">{i.email}</div>
                <div className="k-muted text-[11px] mt-0.5">
                  {labelFor(roles.find((r) => r.value === i.role) ?? { value: i.role, rank: 0 }, t)}
                  {" · "}
                  {t("invites.expires", {
                    when: new Date(i.expires_at).toLocaleDateString("en-GB", { dateStyle: "medium" }),
                  })}
                  {i.note ? ` · ${i.note}` : ""}
                </div>
              </div>
              <button
                type="button"
                className="k-btn-ghost text-xs px-3 py-1.5"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    setError(null);
                    const r = await revokeInvite(i.id);
                    if (!r.ok) { setError(r.message); return; }
                    router.refresh();
                  })
                }
              >
                {t("invites.revoke")}
              </button>
            </li>
          ))}
        </ul>
      )}

      {/*
        SPENT INVITES STAY VISIBLE, and that is deliberate rather than
        housekeeping left undone. "Did anybody ever invite this person, and what
        happened" is the question an admin actually asks, and a list that shows
        only live invites answers it with silence — which reads as "no" for both
        "never invited" and "invited, and they declined by never clicking".
      */}
      {past.length > 0 && (
        <details className="mt-3">
          <summary className="k-muted text-xs cursor-pointer">
            {t("invites.pastCount", { count: past.length })}
          </summary>
          <ul className="mt-2 divide-y" style={{ borderColor: "var(--line)" }}>
            {past.map((i) => (
              <li key={i.id} className="py-2 flex items-center gap-2 flex-wrap">
                <span className="text-sm flex-1 min-w-0 truncate">{i.email}</span>
                <span className="k-chip k-chip-quiet">{t(INVITE_STATE_LABEL_KEY[i.state])}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
