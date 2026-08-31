"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { resendConfirmation, signIn, signUp } from "./actions";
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
  /*
    ISSUE #15 PART B — three pieces of state, because there were three gaps.

    `sent` is the address a confirmation went to. While it is set the FORM IS
    GONE: the old version left an inline `<p>` under an unchanged card whose
    "Create account" button was still there and still enabled, which is not how
    a screen says "you are now blocked on an action in a different application".
    It also names the address, so a typo is visible instead of producing exactly
    the screen a correct address produces.

    `unconfirmed` is the address a SIGN-IN was refused for, on the reason tag
    rather than on the rendered sentence. That is where a stranded user actually
    ends up, and until now it offered no way out either.

    `resend` is the outcome of asking for the mail again — the recovery that did
    not exist anywhere: `grep -rn "resend" src/` returned nothing.
  */
  const [sent, setSent] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const [resendBusy, setResendBusy] = useState(false);
  const [resend, setResend] = useState<{ ok: boolean; text: string } | null>(null);

  const isSignup = mode === "signup";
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

  /**
   * Ask for the confirmation mail again. Shared by the post-signup state and by
   * the "not confirmed yet" error on the sign-in page, because they are the same
   * dead end reached from two directions — and a recovery that exists in only
   * one of them is a recovery half the stranded users never see.
   *
   * The action answers identically for a confirmed account, an unconfirmed one
   * and an address nobody ever registered, so the success wording says what was
   * DONE ("sent again") and never what is TRUE about the account.
   */
  async function doResend(address: string) {
    setResend(null);
    if (!turnstileSiteKey) {
      setResend({ ok: false, text: t("auth.turnstileMissingRedeploy") });
      return;
    }
    if (!token) {
      setResend({ ok: false, text: t("auth.turnstileRequiredBelow") });
      return;
    }
    setResendBusy(true);

    const formData = new FormData();
    formData.set("email", address);
    formData.set(TURNSTILE_FIELD_NAME, token);

    let result;
    try {
      result = await resendConfirmation(formData);
    } catch (err) {
      result = { ok: false as const, message: actionErrorMessage(t, err) };
    }

    setResendBusy(false);
    // Spent, whatever the outcome. Same reason as `fail()`.
    setToken(null);
    setResetSignal((n) => n + 1);
    setResend(
      result.ok
        ? { ok: true, text: t("auth.confirm.resent", { email: address }) }
        : { ok: false, text: result.message },
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setProblems([]);
    setUnconfirmed(null);
    setResend(null);

    if (!turnstileSiteKey) {
      setError(t("auth.turnstileMissingRedeploy"));
      return;
    }
    if (!token) {
      setError(t("auth.turnstileRequiredBelow"));
      return;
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
    formData.set(TURNSTILE_FIELD_NAME, token);

    let result;
    try {
      result = isSignup ? await signUp(formData) : await signIn(formData);
    } catch (err) {
      // Version skew, network, anything escaping the action.
      fail(actionErrorMessage(t, err));
      return;
    }

    if (!result.ok) {
      // A machine tag, not the sentence — the sentence is translated.
      if (result.reason === "unconfirmed") setUnconfirmed(email);
      fail(result.message, result.problems ?? []);
      return;
    }

    if (result.needsEmailConfirmation) {
      // The form is replaced from here. See `sent` above.
      setSent(email);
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

  /*
    THE POST-SIGNUP STATE REPLACES THE FORM — issue #15 Part B.

    An early return, not a banner above the fields. The state being described is
    "your account exists and you are now blocked on an action in a different
    application"; leaving the fields and an enabled "Create account" button on
    screen underneath a one-line note said the opposite, and it read like the
    validation hints beside it.

    Every hook is declared above this line, so returning here is safe.
  */
  if (sent) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="k-card p-7 w-full max-w-sm">
          <div
            className="k-mono text-[11px] tracking-wider uppercase mb-1"
            style={{ color: "var(--verify)" }}
          >
            Karant
          </div>
          <h1 className="text-xl font-bold mb-1">{t("auth.confirm.title")}</h1>

          <p className="text-sm mt-3 leading-relaxed">
            {/* THE ADDRESS IS NAMED. A typo now looks different from a success. */}
            {t("auth.confirm.bodyLead")} <b>{sent}</b> {t("auth.confirm.bodyRest")}
          </p>

          <p className="k-muted text-xs mt-3 leading-relaxed">
            {t("auth.confirm.wrongAddress")}
          </p>

          {/*
            WHAT THE MESSAGE WILL LOOK LIKE, said before it arrives.

            This deployment has no custom SMTP, so the confirmation is sent by
            the authentication provider's shared mailer and carries neither
            Karant's name nor Karant's domain — which is also, exactly, the shape
            of a phishing attempt, and the rational response to one of those is
            to delete it. Issue #15 Part C is the real fix and it lives in the
            Supabase dashboard, not in this repository. DELETE THIS PARAGRAPH
            when the templates and sender are Karant's own.
          */}
          <p className="k-muted text-xs mt-3 leading-relaxed">
            {t("auth.confirm.senderNote")}
          </p>

          <hr className="my-4" style={{ borderColor: "var(--line)" }} />

          <p className="text-xs font-medium mb-2">{t("auth.confirm.notArrived")}</p>

          {turnstileSiteKey ? (
            <TurnstileWidget
              siteKey={turnstileSiteKey}
              resetSignal={resetSignal}
              onToken={setToken}
            />
          ) : (
            <p className="text-xs" style={{ color: "var(--crit)" }}>
              {t("auth.turnstileMissingRedeploy")}
            </p>
          )}

          <button
            type="button"
            className="k-btn-ghost text-xs px-3 py-1.5 mt-3"
            onClick={() => void doResend(sent)}
            disabled={resendBusy || !turnstileSiteKey}
          >
            {resendBusy ? t("auth.confirm.resending") : t("auth.confirm.resend")}
          </button>

          {resend && (
            <p
              className="text-xs mt-2"
              style={{ color: resend.ok ? "var(--verify)" : "var(--crit)" }}
              role="status"
            >
              {resend.text}
            </p>
          )}

          <p className="k-muted text-xs mt-5 text-center">{footer}</p>
        </div>
      </main>
    );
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

          {turnstileSiteKey ? (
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
              {/*
                THE WAY OUT, WHERE THE STRANDED USER ACTUALLY IS — issue #15.
                "That email is not confirmed yet" used to be the end of the road:
                the account exists, cannot be used, and nothing on the page could
                send the message again. The challenge above has already been
                reset by `fail()`, so the button waits on a fresh token.
              */}
              {unconfirmed && (
                <div className="mt-2">
                  <button
                    type="button"
                    className="k-btn-ghost text-xs px-3 py-1.5"
                    onClick={() => void doResend(unconfirmed)}
                    disabled={resendBusy || !turnstileSiteKey}
                  >
                    {resendBusy ? t("auth.confirm.resending") : t("auth.confirm.resend")}
                  </button>
                </div>
              )}
            </div>
          )}

          {resend && !sent && (
            <p
              className="text-sm px-3 py-2 rounded"
              style={{
                background: resend.ok ? "var(--verify-bg)" : "var(--crit-bg)",
                color: resend.ok ? "var(--verify)" : "var(--crit)",
                borderLeft: `2px solid ${resend.ok ? "var(--verify)" : "var(--crit)"}`,
              }}
              role="status"
            >
              {resend.text}
            </p>
          )}

          <button
            type="submit"
            className="k-btn px-4 py-2 text-sm mt-1"
            disabled={busy || !turnstileSiteKey}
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
