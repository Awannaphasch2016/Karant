"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { signIn, signUp } from "./actions";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { useT } from "@/lib/i18n/provider";
import { actionErrorMessage } from "@/lib/stale-deployment";
import type { PasswordProblem } from "@/lib/auth/password-policy";
import {
  checkPassword,
  passwordStrength,
  PASSWORD_MIN_LENGTH,
  TURNSTILE_FIELD_NAME,
} from "./form-constants";

/**
 * Sign-in and sign-up share a form because they differ by one call. Splitting
 * them duplicates the error handling, and the error handling is the part that
 * matters — a wrong password and an unconfirmed email are different problems
 * and must not both read "something went wrong".
 *
 * Submission goes to a SERVER ACTION, not to Supabase directly. Turnstile needs
 * the secret to verify, the secret cannot reach the browser, so the order is
 * browser → our action → siteverify → Supabase. See `actions.ts`.
 */
export function AuthForm({
  mode,
  next,
  initialError,
  turnstileSiteKey,
  footer,
}: {
  mode: "signin" | "signup";
  next: string;
  initialError?: string;
  /** Absent when TURNSTILE_SITE_KEY is unset — the form then refuses to submit. */
  turnstileSiteKey: string | null;
  footer: ReactNode;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [problems, setProblems] = useState<PasswordProblem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const isSignup = mode === "signup";

  /*
    TURNSTILE TEMPORARILY DISABLED ON /login ONLY — 2026-08-28.

    Signup, /forgot-password and the MCP panel are untouched and still require
    a token. Everything below that this flag guards is commented in place
    rather than deleted.

    TO RESTORE: delete this constant and the four `TURNSTILE_OFF` references
    (two guards in onSubmit, the widget render, the submit button's disabled).

    ⚠ THIS ALONE DOES NOT DISABLE THE CAPTCHA. Supabase performs siteverify,
    not us — see the block comment in `actions.ts`. While "Enable Captcha
    protection" is on in the Supabase dashboard (Authentication > Settings),
    sign-in without a token is refused with `captcha protection: request
    disallowed`. Turn it off there too, or /login cannot sign anyone in.
  */
  const TURNSTILE_OFF = !isSignup;

  const t = useT();
  const strength = isSignup ? passwordStrength(password) : 0;
  const localCheck = isSignup && password ? checkPassword(password, email) : { ok: true as const };

  /** Every failure path lands here, because every one of them burns the token. */
  function fail(message: string, details: PasswordProblem[] = []) {
    setError(message);
    setProblems(details);
    setBusy(false);
    // Tokens are single-use: Cloudflare already redeemed this one at siteverify,
    // and a retry with it returns `timeout-or-duplicate`. Force a fresh one.
    setToken(null);
    setResetSignal((n) => n + 1);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setProblems([]);
    setNotice(null);

    if (!TURNSTILE_OFF) {
      if (!turnstileSiteKey) {
        setError(t("auth.turnstileMissingRedeploy"));
        return;
      }
      if (!token) {
        setError(t("auth.turnstileRequiredBelow"));
        return;
      }
    }
    if (isSignup && !localCheck.ok) {
      setError(t("auth.passwordPolicyFailed"));
      setProblems(localCheck.problems);
      return;
    }

    setBusy(true);

    const formData = new FormData();
    formData.set("email", email);
    formData.set("password", password);
    // Guarded rather than unconditional: with TURNSTILE_OFF no widget renders,
    // so there is no token to send. On signup the check above guarantees one.
    if (token) formData.set(TURNSTILE_FIELD_NAME, token);

    let result;
    try {
      result = isSignup ? await signUp(formData) : await signIn(formData);
    } catch (err) {
      // Version skew, network, anything escaping the action.
      fail(actionErrorMessage(t, err));
      return;
    }

    if (!result.ok) {
      fail(result.message, result.problems ?? []);
      return;
    }

    if (result.needsEmailConfirmation) {
      setNotice(
        t("auth.accountCreated"),
      );
      setBusy(false);
      setToken(null);
      setResetSignal((n) => n + 1);
      return;
    }

    // refresh() so server components re-run with the new cookie before the
    // navigation lands; push() alone can render the old session.
    router.push(next);
    router.refresh();
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="k-card p-7 w-full max-w-sm">
        <div
          className="k-mono text-[11px] tracking-wider uppercase mb-1"
          style={{ color: "var(--verify)" }}
        >
          Karant
        </div>
        <h1 className="text-xl font-bold mb-1">
          {t(isSignup ? "auth.signUp.title" : "auth.signIn.title")}
        </h1>
        <p className="k-muted text-sm mb-5">
          {isSignup
            ? t("auth.signUp.lede")
            : t("auth.signIn.lede")}
        </p>

        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs k-muted">{t("auth.fields.email")}</span>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              className="k-select px-3 py-2 text-sm"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs k-muted">{t("auth.fields.password")}</span>
            <input
              type="password"
              name="password"
              required
              minLength={isSignup ? PASSWORD_MIN_LENGTH : undefined}
              autoComplete={isSignup ? "new-password" : "current-password"}
              className="k-select px-3 py-2 text-sm"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
            />
            {isSignup && <StrengthMeter score={strength} shown={password.length > 0} />}
            {isSignup && (
              <span className="k-muted text-[11px]">
                {t("auth.passwordHint", { min: PASSWORD_MIN_LENGTH })}
              </span>
            )}
          </label>

          {/* Live, non-blocking while typing — the real gate is server-side. */}
          {isSignup && password.length > 0 && !localCheck.ok && (
            <ul className="text-[11px] k-muted list-disc pl-4 space-y-0.5">
              {localCheck.problems.map((p) => (
                <li key={p.key}>{t(p.key, p.vars)}</li>
              ))}
            </ul>
          )}

          {/* TURNSTILE_OFF renders nothing here — neither the widget nor the
              "TURNSTILE_SITE_KEY is missing" warning, which would be wrong to
              show when the omission is deliberate. */}
          {TURNSTILE_OFF ? null : turnstileSiteKey ? (
            <div className="mt-1">
              <TurnstileWidget
                siteKey={turnstileSiteKey}
                resetSignal={resetSignal}
                onToken={setToken}
              />
            </div>
          ) : (
            <p
              className="text-sm px-3 py-2 rounded"
              style={{
                background: "var(--crit-bg)",
                color: "var(--crit)",
                borderLeft: "2px solid var(--crit)",
              }}
              role="alert"
            >
              {t("auth.turnstileMissingLead")}{" "}
              <span className="k-mono">TURNSTILE_SITE_KEY</span>{" "}
              {t("auth.turnstileMissingRest")}
            </p>
          )}

          {error && (
            <div
              className="text-sm px-3 py-2 rounded"
              style={{
                background: "var(--crit-bg)",
                color: "var(--crit)",
                borderLeft: "2px solid var(--crit)",
              }}
              role="alert"
            >
              {error}
              {problems.length > 0 && (
                <ul className="list-disc pl-4 mt-1 space-y-0.5 text-[12px]">
                  {problems.map((p) => (
                    <li key={p.key}>{t(p.key, p.vars)}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {notice && (
            <p
              className="text-sm px-3 py-2 rounded"
              style={{
                background: "var(--verify-bg)",
                color: "var(--verify)",
                borderLeft: "2px solid var(--verify)",
              }}
              role="status"
            >
              {notice}
            </p>
          )}

          <button
            type="submit"
            className="k-btn px-4 py-2 text-sm mt-1"
            disabled={busy || (!TURNSTILE_OFF && !turnstileSiteKey)}
          >
            {busy ? t("auth.working") : t(isSignup ? "auth.signUp.submit" : "auth.signIn.submit")}
          </button>
        </form>

        <p className="k-muted text-xs mt-5 text-center">{footer}</p>
      </div>
    </main>
  );
}

/** Presentation only. `checkPassword` decides; this just shows the direction. */
function StrengthMeter({ score, shown }: { score: number; shown: boolean }) {
  const t = useT();
  /*
    `t()` returns strings, so the five labels are addressed individually rather
    than as an array. A `t.array()` helper would be one more thing to keep in
    step between the server and client copies of the lookup, for five values that
    never change shape.
  */
  const labels = [0, 1, 2, 3, 4].map((i) => t(`auth.strengthLabels.${i}`));
  if (!shown) return null;
  const colour =
    score <= 1 ? "var(--crit)" : score === 2 ? "var(--stale)" : "var(--verify)";
  return (
    <div className="flex items-center gap-2 mt-1">
      <div className="flex gap-1 flex-1" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className="h-1 flex-1 rounded-full"
            style={{ background: i < score ? colour : "var(--line)" }}
          />
        ))}
      </div>
      <span className="k-mono text-[10px]" style={{ color: colour }}>
        {labels[score]}
      </span>
    </div>
  );
}
