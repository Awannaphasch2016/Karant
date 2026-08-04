"use client";

import { useState } from "react";
import Link from "next/link";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { AuthCard, AuthCardMark } from "../AuthCard";
import { requestPasswordReset } from "../actions";
import { TURNSTILE_FIELD_NAME } from "../form-constants";

/**
 * Ask for a reset link.
 *
 * The confirmation is deliberately phrased "if an account exists". The action
 * behind it answers identically whether or not the address is registered — see
 * `requestPasswordReset` — and copy that promised an email outright would be a
 * lie in exactly the case the ambiguity exists to protect.
 */
export function ForgotPasswordForm({ turnstileSiteKey }: { turnstileSiteKey: string | null }) {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError(null);

    if (!token) {
      setError("Complete the verification challenge, then submit.");
      return;
    }

    setBusy(true);
    try {
      const formData = new FormData();
      formData.set("email", email);
      formData.set(TURNSTILE_FIELD_NAME, token);
      const result = await requestPasswordReset(formData);
      if (result.ok) setSent(true);
      else setError(result.message);
    } finally {
      setBusy(false);
      /* A Turnstile token is single-use; a retry needs a fresh one. */
      setToken(null);
      setResetSignal((n) => n + 1);
    }
  }

  if (sent) {
    return (
      <AuthCard>
        <AuthCardMark />
        <h1 className="text-xl font-bold mb-1">Check your email</h1>
        <p className="k-muted text-sm">
          If an account exists for <span className="k-mono">{email}</span>, a link to set a new
          password is on its way. It expires in about an hour and can be used once.
        </p>
        <p className="k-muted text-sm mt-3">
          <strong>Open it in this browser.</strong> The link is tied to the one that asked for it,
          so opening it elsewhere will not work.
        </p>
        <p className="text-sm mt-5">
          <Link href="/login" style={{ color: "var(--verify)" }}>
            Back to sign in
          </Link>
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <AuthCardMark />
      <h1 className="text-xl font-bold mb-1">Reset your password</h1>
      <p className="k-muted text-sm mb-5">
        Enter the email you registered with and we will send a link to set a new one.
      </p>

      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs k-muted">Email</span>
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

        {/*
          Turnstile renders a FIXED 300px iframe — it does not flex. On a 320px
          phone the card's content box is narrower than that, so the choice is
          between this one element scrolling and the whole PAGE scrolling
          sideways. A page that pans horizontally makes every other field feel
          broken, so the overflow is contained on the wrapper below.
        */}
        {turnstileSiteKey ? (
          <div className="mt-1 max-w-full overflow-x-auto">
            <TurnstileWidget siteKey={turnstileSiteKey} resetSignal={resetSignal} onToken={setToken} />
          </div>
        ) : (
          <p
            className="text-sm px-3 py-2 rounded"
            style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
            role="alert"
          >
            Bot verification is not configured — <span className="k-mono">TURNSTILE_SITE_KEY</span> is
            unset, so this form cannot be submitted.
          </p>
        )}

        {error && (
          <div
            className="text-sm px-3 py-2 rounded"
            style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
            role="alert"
          >
            {error}
          </div>
        )}

        <button type="submit" className="k-btn px-4 py-2 text-sm mt-1" disabled={busy || !turnstileSiteKey}>
          {busy ? "Sending…" : "Send reset link"}
        </button>
      </form>

      <p className="k-muted text-sm mt-5">
        Remembered it?{" "}
        <Link href="/login" style={{ color: "var(--verify)" }}>
          Sign in
        </Link>
      </p>
    </AuthCard>
  );
}
