"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthCard, AuthCardMark } from "../AuthCard";
import { requestPasswordReset } from "../actions";
import { useT } from "@/lib/i18n/provider";

/**
 * Ask for a reset link.
 *
 * The confirmation is deliberately phrased "if an account exists". The action
 * behind it answers identically whether or not the address is registered — see
 * `requestPasswordReset` — and copy that promised an email outright would be a
 * lie in exactly the case the ambiguity exists to protect.
 */
export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const t = useT();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError(null);

    setBusy(true);
    try {
      const formData = new FormData();
      formData.set("email", email);
      const result = await requestPasswordReset(formData);
      if (result.ok) setSent(true);
      else setError(result.message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <AuthCard>
        <AuthCardMark />
        <h1 className="text-xl font-bold mb-1">{t("auth.forgot.sentTitle")}</h1>
        <p className="k-muted text-sm">
          {t("auth.forgot.sentBody", { email })}
        </p>
        <p className="k-muted text-sm mt-3">
          <strong>{t("auth.forgot.sentSameBrowser")}</strong> {t("auth.forgot.sentSameBrowserRest")}
        </p>
        <p className="text-sm mt-5">
          <Link href="/login" style={{ color: "var(--verify)" }}>
            {t("auth.forgot.backToSignIn")}
          </Link>
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <AuthCardMark />
      <h1 className="text-xl font-bold mb-1">{t("auth.forgot.title")}</h1>
      <p className="k-muted text-sm mb-5">
        {t("auth.forgot.lede")}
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

        {error && (
          <div
            className="text-sm px-3 py-2 rounded"
            style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
            role="alert"
          >
            {error}
          </div>
        )}

        <button type="submit" className="k-btn px-4 py-2 text-sm mt-1" disabled={busy}>
          {busy ? t("auth.forgot.submitting") : t("auth.forgot.submit")}
        </button>
      </form>

      <p className="k-muted text-sm mt-5">
        {t("auth.forgot.remembered")}{" "}
        <Link href="/login" style={{ color: "var(--verify)" }}>
          {t("auth.signIn.submit")}
        </Link>
      </p>
    </AuthCard>
  );
}
