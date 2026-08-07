"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { registerRunner, revokeRunner } from "./runner-actions";
import { TurnstileWidget } from "@/components/TurnstileWidget";

export type RunnerRow = {
  id: string;
  label: string;
  transport: string;
  last_seen_at: string | null;
  revoked_at: string | null;
};

/**
 * Register and revoke the machines that execute generated code.
 *
 * ---------------------------------------------------------------------------
 * THE SETUP IS THREE STEPS AND THE PAGE SAYS SO
 * ---------------------------------------------------------------------------
 *
 * Karant cannot create the runner's account: that needs the service-role key,
 * which carries BYPASSRLS and is banned from `src/`. So an admin creates an
 * ordinary account, adds it to the org as a junior with no projects, and names
 * it here.
 *
 * Explaining the narrowness rather than only enforcing it is deliberate. An
 * admin who does not know WHY the account must be a junior will eventually
 * "fix" a registration failure by promoting it — and a runner inherits
 * everything its account can reach, so that one change would hand the corpus to
 * a machine running model-written code.
 *
 * ---------------------------------------------------------------------------
 * THE TOKEN IS SHOWN ONCE
 * ---------------------------------------------------------------------------
 *
 * Karant stores a refresh token, not the packed credential, and cannot
 * reconstruct it later. Same as `/mcp`: shown once, and the page says so before
 * it is dismissed rather than after.
 */
export function RunnerPanel({
  runners,
  turnstileSiteKey,
}: {
  runners: RunnerRow[];
  /** Captcha applies to signInWithPassword here too — see runner-actions.ts. */
  turnstileSiteKey: string | null;
}) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const live = runners.filter((r) => !r.revoked_at);

  return (
    <section className="mt-8">
      <h2 className="text-sm font-bold mb-1">{t("runner.heading")}</h2>
      <p className="k-muted text-xs mb-3 leading-relaxed max-w-2xl">{t("runner.lede")}</p>

      {live.length === 0 && (
        <p className="text-xs mb-3 px-3 py-2 rounded" style={{ background: "var(--stale-bg)", color: "var(--stale)" }}>
          {t("runner.none")}
        </p>
      )}

      {runners.length > 0 && (
        <div className="k-card overflow-hidden mb-3">
          {runners.map((r, i) => (
            <div
              key={r.id}
              className="flex items-center gap-3 px-3.5 py-2.5 flex-wrap text-[13px]"
              style={{ borderTop: i ? "1px solid var(--line)" : undefined, opacity: r.revoked_at ? 0.5 : 1 }}
            >
              <span className="font-semibold">{r.label}</span>
              <span className="k-chip k-chip-quiet">{r.transport.replace(/_/g, " ")}</span>
              <span className="k-muted text-[11px]">
                {r.last_seen_at
                  ? t("runner.lastSeen", {
                      when: new Date(r.last_seen_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" }),
                    })
                  : t("runner.never")}
              </span>
              {r.revoked_at ? (
                <span className="k-chip k-chip-crit ml-auto">{t("runner.revoked")}</span>
              ) : (
                <button
                  type="button"
                  className="k-btn-ghost text-[11px] px-2 py-1 ml-auto"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const res = await revokeRunner(r.id);
                      if (!res.ok) { setError(res.message ?? ""); return; }
                      router.refresh();
                    })
                  }
                >
                  {t("runner.revoke")}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {token && (
        <div className="k-card p-3 mb-3">
          <p className="text-xs mb-2" style={{ color: "var(--crit)" }}>{t("runner.tokenOnce")}</p>
          <pre
            className="k-mono text-[11px] overflow-x-auto p-2 rounded"
            style={{ background: "var(--paper)", border: "1px solid var(--line)" }}
          >{`KARANT_RUNNER_TOKEN=${token}`}</pre>
          <button
            type="button"
            className="k-btn-ghost text-[11px] px-2 py-1 mt-2"
            onClick={() => { setToken(null); router.refresh(); }}
          >
            {t("common.save")}
          </button>
        </div>
      )}

      {open ? (
        <form
          className="k-card p-4 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const r = await registerRunner({
                label, email, password,
                captchaToken: captcha ?? undefined,
              });
              /* A fresh token per attempt: Turnstile tokens are single-use, so
                 a second submit with the same one is refused as a captcha
                 failure and reads like the first error repeating. */
              if (!r.ok) { setError(r.message); setCaptchaReset((n) => n + 1); return; }
              setToken(r.token);
              setOpen(false);
              setLabel(""); setEmail(""); setPassword("");
            });
          }}
        >
          <p className="k-muted text-[11px] leading-relaxed">{t("runner.setup")}</p>

          <label className="flex flex-col gap-1">
            <span className="text-xs k-muted">{t("runner.label")}</span>
            <input className="k-select px-2.5 py-2 text-sm" value={label} onChange={(e) => setLabel(e.target.value)} />
            <span className="k-muted text-[11px]">{t("runner.labelHint")}</span>
          </label>

          <div className="grid sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs k-muted">{t("runner.email")}</span>
              <input
                type="email"
                autoComplete="off"
                className="k-select px-2.5 py-2 text-sm"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs k-muted">{t("runner.password")}</span>
              <input
                type="password"
                autoComplete="new-password"
                className="k-select px-2.5 py-2 text-sm"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          </div>

          {turnstileSiteKey ? (
            <TurnstileWidget
              siteKey={turnstileSiteKey}
              resetSignal={captchaReset}
              onToken={setCaptcha}
            />
          ) : (
            <p className="text-xs" style={{ color: "var(--crit)" }}>
              {t("auth.turnstileMissingRedeploy")}
            </p>
          )}

          {error && (
            <p
              className="text-sm px-3 py-2 rounded"
              role="alert"
              style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
            >
              {error}
            </p>
          )}

          <div className="flex items-center gap-2.5">
            <button type="submit" className="k-btn px-3.5 py-2 text-sm" disabled={pending}>
              {pending ? t("runner.registering") : t("runner.register")}
            </button>
            <button type="button" className="k-btn-ghost px-3 py-2 text-sm" disabled={pending} onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="k-btn-ghost px-3 py-2 text-sm" onClick={() => setOpen(true)}>
          {t("runner.register")}
        </button>
      )}

      {error && !open && (
        <p className="text-sm mt-2" role="alert" style={{ color: "var(--crit)" }}>{error}</p>
      )}
    </section>
  );
}
