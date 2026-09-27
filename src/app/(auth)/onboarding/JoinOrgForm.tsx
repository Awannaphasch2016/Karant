"use client";

import { useState, useTransition } from "react";
import { useT } from "@/lib/i18n/provider";
import { requestJoin } from "./actions";
import { actionErrorMessage } from "@/lib/stale-deployment";

/**
 * Ask to join an organisation somebody told you the slug of.
 *
 * ---------------------------------------------------------------------------
 * SUCCESS AND A WRONG SLUG LOOK IDENTICAL, ON PURPOSE
 * ---------------------------------------------------------------------------
 *
 * `org_request_join()` answers `sent` whether or not the slug resolves, because
 * one Karant deployment serves many software houses and a form that said "no
 * such organisation" would answer "who else buys this" to anyone willing to
 * type. This renders that honestly rather than papering over it: the
 * confirmation says a request was sent AND that a wrong slug produces the same
 * screen, so somebody who mistypes has a reason to check rather than sitting
 * quietly for a week.
 *
 * That is the same trade `forgot-password` makes, and it is stated for the same
 * reason — a confirmation that cannot fail must not pretend it proved anything.
 */
export function JoinOrgForm({
  onBack,
  directory = [],
  roles = [],
}: {
  onBack: () => void;
  /*
    ORGANISATIONS THAT CHOSE TO BE FOUND — 0083. Empty is the normal case and
    is NOT an error: every organisation is private until its owner says
    otherwise, so a new deployment shows an empty list and a slug box, which is
    exactly the behaviour 0042 shipped.
  */
  directory?: Array<{ id: string; slug: string; name: string }>;
  /* The positions a person may ASK for. Owner is excluded upstream. */
  roles?: Array<{ value: string; label: string }>;
}) {
  const t = useT();
  const [slug, setSlug] = useState("");
  const [role, setRole] = useState("");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (sent) {
    return (
      <div>
        <h1 className="text-xl font-bold mb-2">{t("onboarding.pending.heading")}</h1>
        <p className="k-muted text-sm leading-relaxed">{t("onboarding.join.sent")}</p>
        <p className="k-muted text-[11px] mt-3 leading-relaxed">{t("onboarding.join.sentNote")}</p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-bold mb-1">{t("onboarding.join.heading")}</h1>
      <p className="k-muted text-sm mb-4 leading-relaxed">{t("onboarding.join.lede")}</p>

      {/*
        THE DIRECTORY, ABOVE THE SLUG BOX AND NOT INSTEAD OF IT. Being told a
        short name by a colleague is still how most people arrive, and a
        private organisation is reachable that way and no other — so the box
        stays the primary control and this is a shortcut for the organisations
        that opted in.
      */}
      {directory.length > 0 && (
        <div className="mb-4">
          <p className="text-xs k-muted mb-1.5">{t("onboarding.join.directoryHeading")}</p>
          <ul className="flex flex-col gap-1">
            {directory.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  className={`k-btn-ghost text-sm px-3 py-1.5 w-full text-left ${slug === o.slug ? "font-semibold" : ""}`}
                  disabled={pending}
                  onClick={() => setSlug(o.slug)}
                >
                  {o.name} <span className="k-muted text-xs">· {o.slug}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs k-muted">{t("onboarding.join.slug")}</span>
          <input
            type="text"
            className="k-select px-3 py-2 text-sm"
            value={slug}
            maxLength={80}
            placeholder={t("onboarding.join.slugPlaceholder")}
            onChange={(e) => setSlug(e.target.value)}
            disabled={pending}
            autoComplete="off"
            spellCheck={false}
          />
        </label>

        {/*
          A REQUEST, AND THE FORM SAYS SO. The approver chooses what is granted
          — 0083 stores this as advisory and `org_decide_join` never reads it.
          A control that looked like picking your own role would be a promise
          the database refuses to keep.
        */}
        {roles.length > 0 && (
          <label className="flex flex-col gap-1">
            <span className="text-xs k-muted">{t("onboarding.join.roleLabel")}</span>
            <select
              className="k-select px-3 py-2 text-sm"
              value={role}
              disabled={pending}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="">{t("onboarding.join.rolePlaceholder")}</option>
              {roles.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
            <span className="k-muted text-[11px]">{t("onboarding.join.roleNote")}</span>
          </label>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-xs k-muted">{t("onboarding.join.note")}</span>
          <textarea
            className="k-select px-3 py-2 text-sm"
            rows={3}
            maxLength={280}
            value={note}
            placeholder={t("onboarding.join.notePlaceholder")}
            onChange={(e) => setNote(e.target.value)}
            disabled={pending}
            lang="th"
          />
        </label>

        {error && (
          <p
            className="text-sm px-3 py-2 rounded"
            role="alert"
            style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
          >
            {error}
          </p>
        )}

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            className="k-btn px-4 py-2 text-sm"
            disabled={pending || !slug.trim()}
            onClick={() =>
              start(async () => {
                setError(null);
                let r;
                try {
                  r = await requestJoin(slug, note, role);
                } catch (err) {
                  setError(actionErrorMessage(t, err));
                  return;
                }
                if (r.ok) setSent(true);
                else setError(r.message);
              })
            }
          >
            {pending ? t("onboarding.join.submitting") : t("onboarding.join.submit")}
          </button>
          <button
            type="button"
            className="k-btn-ghost px-3 py-2 text-xs"
            onClick={onBack}
            disabled={pending}
          >
            {t("common.back")}
          </button>
        </div>
      </div>
    </div>
  );
}
