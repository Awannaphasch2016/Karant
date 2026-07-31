"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Sign-in and sign-up share a form because they differ by one call. Splitting
 * them into two components duplicates the error handling, and the error
 * handling is the part that matters — a wrong password and an unconfirmed email
 * are different problems and must not both read "something went wrong".
 */
export function AuthForm({
  mode,
  next,
  initialError,
  footer,
}: {
  mode: "signin" | "signup";
  next: string;
  initialError?: string;
  footer: ReactNode;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [notice, setNotice] = useState<string | null>(null);

  const isSignup = mode === "signup";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    const supabase = createClient();
    try {
      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;

        // With email confirmation on, signUp succeeds but returns no session.
        // Saying "account created" and then redirecting to a page that bounces
        // them back to sign-in is the worst possible version of this.
        if (!data.session) {
          setNotice(
            "Account created. Check your email to confirm it, then come back and sign in.",
          );
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }

      // refresh() so the server components re-run with the new cookie before
      // the navigation lands; push() alone can render the old session.
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(readableAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="k-card p-7 w-full max-w-sm">
        <div
          className="k-mono text-[11px] tracking-wider uppercase mb-1"
          style={{ color: "var(--verify)" }}
        >
          Karant
        </div>
        <h1 className="text-xl font-bold mb-1">
          {isSignup ? "Create an account" : "Sign in"}
        </h1>
        <p className="k-muted text-sm mb-5">
          {isSignup
            ? "Create an account, then set up your organisation."
            : "Use the email and password you registered with."}
        </p>

        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs k-muted">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              className="k-select px-3 py-2 text-sm"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs k-muted">Password</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete={isSignup ? "new-password" : "current-password"}
              className="k-select px-3 py-2 text-sm"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
            />
            {isSignup && (
              <span className="k-muted text-[11px]">At least 8 characters.</span>
            )}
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

          <button type="submit" className="k-btn px-4 py-2 text-sm mt-1" disabled={busy}>
            {busy ? "Working…" : isSignup ? "Create account" : "Sign in"}
          </button>
        </form>

        <p className="k-muted text-xs mt-5 text-center">{footer}</p>
      </div>
    </main>
  );
}

/**
 * Supabase returns a small set of messages that a user can act on and a lot
 * that they cannot. Translate the actionable ones; pass the rest through rather
 * than flattening everything to "something went wrong", which tells a user
 * nothing and tells support less.
 */
function readableAuthError(err: unknown): string {
  const message =
    typeof err === "object" && err !== null && "message" in err
      ? String((err as { message: unknown }).message)
      : String(err);

  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "Incorrect email or password.";
  if (m.includes("email not confirmed"))
    return "That email is not confirmed yet — check your inbox first.";
  if (m.includes("user already registered"))
    return "An account already exists for that email. Try signing in instead.";
  if (m.includes("password should be at least")) return "That password is too short.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Too many attempts. Wait a moment and try again.";
  if (m.includes("fetch") || m.includes("network"))
    return "Cannot reach the server — check that NEXT_PUBLIC_SUPABASE_URL is set correctly.";
  return message;
}
