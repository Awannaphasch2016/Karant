"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { bootstrapOrg } from "./actions";
import { actionErrorMessage } from "@/lib/stale-deployment";
import { useT } from "@/lib/i18n/provider";

export function OnboardingForm({ email }: { email: string }) {
  const t = useT();
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);

    /*
      The call itself can throw, separately from the action returning ok:false.
      The commonest cause in production is version skew — a tab loaded before a
      deploy posting a Server Action id the new deployment does not have. That
      arrives here as an exception, and without this it escaped as a raw Next.js
      error page.
    */
    let result;
    try {
      result = await bootstrapOrg(name);
    } catch (err) {
      setError(actionErrorMessage(t, err));
      setBusy(false);
      return;
    }

    if (!result.ok) {
      setError(result.message);
      setBusy(false);
      return;
    }

    // Stay busy through the navigation. Re-enabling the button here lets an
    // impatient second click call bootstrap_org again — it is idempotent, so
    // nothing breaks, but the user sees a form that looks like it failed.
    router.push("/projects");
    router.refresh();
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="k-card p-7 w-full max-w-md">
        <div
          className="k-mono text-[11px] tracking-wider uppercase mb-1"
          style={{ color: "var(--verify)" }}
        >
          {t("onboarding.kicker")}
        </div>
        <h1 className="text-xl font-bold mb-1">{t("onboarding.heading")}</h1>
        <p className="k-muted text-sm mb-5">
          <span className="k-mono">{email}</span> {t("onboarding.ledeRest")}
        </p>

        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs k-muted">{t("onboarding.orgName")}</span>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              className="k-select px-3 py-2 text-sm"
              placeholder={t("onboarding.orgPlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={busy}
            />
          </label>

          {error && (
            <p
              className="text-sm px-3 py-2 rounded"
              style={{
                background: "var(--crit-bg)",
                color: "var(--crit)",
                borderLeft: "2px solid var(--crit)",
              }}
              role="alert"
            >
              {error}
            </p>
          )}

          <button type="submit" className="k-btn px-4 py-2 text-sm mt-1" disabled={busy}>
            {busy ? t("onboarding.creating") : t("onboarding.submit")}
          </button>
        </form>

        <p className="k-muted text-[11px] mt-5 leading-relaxed">{t("onboarding.footer")}</p>
      </div>
    </main>
  );
}
