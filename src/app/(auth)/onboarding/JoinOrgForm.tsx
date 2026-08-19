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
export function JoinOrgForm({ onBack }: { onBack: () => void }) {
  const t = useT();
  const [slug, setSlug] = useState("");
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
                  r = await requestJoin(slug, note);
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
