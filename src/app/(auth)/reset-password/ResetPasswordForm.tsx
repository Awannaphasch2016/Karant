"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthCard, AuthCardMark } from "../AuthCard";
import { updatePassword } from "../actions";
import { checkPassword, passwordStrength, PASSWORD_MIN_LENGTH } from "../form-constants";
import type { PasswordProblem } from "@/lib/auth/password-policy";
import { useT } from "@/lib/i18n/provider";

/**
 * Set a new password, having arrived through a recovery link.
 *
 * No "current password" field: getting here required a session minted from a
 * single-use code mailed to the address on the account, and asking for a
 * password the person has by definition forgotten would make the flow useless.
 *
 * The email is shown because a recovery link is a powerful thing to act on
 * blind — someone forwarded a link, or two accounts in one browser, and the
 * name on the account is the only way to notice before the password changes.
 */
export function ResetPasswordForm({ email }: { email: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [problems, setProblems] = useState<PasswordProblem[]>([]);
  const [done, setDone] = useState(false);
  const router = useRouter();
  const t = useT();

  const localCheck = checkPassword(password, email);
  const strength = passwordStrength(password);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setProblems([]);

    setBusy(true);
    try {
      const formData = new FormData();
      formData.set("password", password);
      formData.set("confirm", confirm);
      const result = await updatePassword(formData);
      if (result.ok) {
        setDone(true);
        /*
          The recovery session is a real session, so the app is reachable now.
          Refreshed rather than pushed so the server re-reads the cookie and the
          nav renders as signed in.
        */
        router.refresh();
      } else {
        setError(result.message);
        setProblems(result.problems ?? []);
      }
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <AuthCard>
        <AuthCardMark />
        <h1 className="text-xl font-bold mb-1">{t("auth.reset.doneTitle")}</h1>
        <p className="k-muted text-sm">
          {t("auth.reset.doneBody", { email })}
        </p>
        <p className="k-muted text-sm mt-3">
          {t("auth.reset.doneOtherDevices")}
        </p>
        <p className="text-sm mt-5">
          <Link href="/projects" style={{ color: "var(--verify)" }}>
            {t("auth.reset.goToProjects")}
          </Link>
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <AuthCardMark />
      <h1 className="text-xl font-bold mb-1">{t("auth.reset.title")}</h1>
      <p className="k-muted text-sm mb-5">
        {t("auth.reset.ledeFor", { email })}
      </p>

      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs k-muted">{t("auth.fields.newPassword")}</span>
          <input
            type="password"
            name="password"
            required
            minLength={PASSWORD_MIN_LENGTH}
            autoComplete="new-password"
            className="k-select px-3 py-2 text-sm"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy}
          />
          <span className="k-muted text-[11px]">
            {t("auth.passwordHint", { min: PASSWORD_MIN_LENGTH })}
          </span>
        </label>

        {/* Live and non-blocking — the real gate is the same check server-side. */}
        {password.length > 0 && !localCheck.ok && (
          <ul className="text-[11px] k-muted list-disc pl-4 space-y-0.5">
            {localCheck.problems.map((p) => (
              <li key={p.key}>{t(p.key, p.vars)}</li>
            ))}
          </ul>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-xs k-muted">{t("auth.fields.repeatPassword")}</span>
          <input
            type="password"
            name="confirm"
            required
            autoComplete="new-password"
            className="k-select px-3 py-2 text-sm"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            disabled={busy}
          />
          {confirm.length > 0 && confirm !== password && (
            <span className="text-[11px]" style={{ color: "var(--crit)" }}>
              {t("auth.passwordsDiffer")}
            </span>
          )}
        </label>

        {error && (
          <div
            className="text-sm px-3 py-2 rounded"
            style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
            role="alert"
          >
            {error}
            {problems.length > 0 && (
              <ul className="mt-1 list-disc pl-4 space-y-0.5">
                {problems.map((p) => (
                  <li key={p.key}>{t(p.key, p.vars)}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <button
          type="submit"
          className="k-btn px-4 py-2 text-sm mt-1"
          disabled={busy || password.length === 0 || password !== confirm}
        >
          {busy ? t("auth.reset.submitting") : t("auth.reset.submit")}
        </button>
        <span className="k-muted text-[11px]">{t("auth.reset.strength", { score: strength })}</span>
      </form>
    </AuthCard>
  );
}
