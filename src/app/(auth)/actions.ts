"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { verifyTurnstile, clientIpFrom, TURNSTILE_FIELD } from "@/lib/turnstile";
import { checkEmail, checkPassword } from "@/lib/auth/password-policy";

/**
 * Sign-in and sign-up, moved server-side.
 *
 * They used to call `supabase.auth.*` straight from the browser. Turnstile
 * cannot work that way: siteverify needs the secret, the secret cannot reach
 * the client, and a verdict the client computes is a verdict the client can
 * forge. So the browser now posts here, this verifies the token, and only then
 * does Supabase get called.
 *
 * The session still lands in cookies exactly as before — `createClient()` is
 * the `@supabase/ssr` server client and writes them through `next/headers`.
 * Nothing about RLS changes: the same Supabase JWT, the same
 * `request.jwt.claims`, the same policies.
 *
 * ORDER MATTERS. Turnstile is checked BEFORE the password, and both before
 * Supabase. Validating cheap things first would let an unverified client
 * enumerate which emails are registered by timing the difference.
 */

export type AuthResult =
  | { ok: true; needsEmailConfirmation: boolean }
  | { ok: false; message: string; problems?: string[] };

async function gate(token: string | null): Promise<{ ok: true } | { ok: false; message: string }> {
  const h = await headers();
  const result = await verifyTurnstile(token, clientIpFrom(h));
  return result.ok ? { ok: true } : { ok: false, message: result.reason };
}

export async function signIn(formData: FormData): Promise<AuthResult> {
  const token = formData.get(TURNSTILE_FIELD);
  const verified = await gate(typeof token === "string" ? token : null);
  if (!verified.ok) return { ok: false, message: verified.message };

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const emailCheck = checkEmail(email);
  if (!emailCheck.ok) return { ok: false, message: emailCheck.problem };
  if (!password) return { ok: false, message: "Enter your password." };

  /*
    No checkPassword() here on purpose. Sign-in must accept whatever the account
    was created with — tightening the policy later would otherwise lock out
    every existing user, silently, with a message about password strength that
    makes no sense when they are typing the password that has always worked.
  */
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, message: readableAuthError(error.message) };

  return { ok: true, needsEmailConfirmation: false };
}

export async function signUp(formData: FormData): Promise<AuthResult> {
  const token = formData.get(TURNSTILE_FIELD);
  const verified = await gate(typeof token === "string" ? token : null);
  if (!verified.ok) return { ok: false, message: verified.message };

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const emailCheck = checkEmail(email);
  if (!emailCheck.ok) return { ok: false, message: emailCheck.problem };

  // Server-side too, not only in the browser. A server action is a public HTTP
  // endpoint; the client-side check is a courtesy to the person typing.
  const passwordCheck = checkPassword(password, email);
  if (!passwordCheck.ok) {
    return {
      ok: false,
      message: "That password does not meet the requirements.",
      problems: passwordCheck.problems,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return { ok: false, message: readableAuthError(error.message) };

  /*
    `mailer_autoconfirm` is false on this project, so signUp succeeds and
    returns NO session. Reporting "account created" and redirecting would land
    the user on a page that bounces them straight back to sign-in.

    The `profiles` row already exists at this point — the trigger in 0007 fires
    on INSERT — with email_confirmed_at still null until they click the link.
  */
  return { ok: true, needsEmailConfirmation: data.session === null };
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
}

/**
 * Supabase returns a few messages a user can act on and many they cannot.
 * Translate the actionable ones; pass the rest through. "Something went wrong"
 * tells the user nothing and tells whoever reads the report less.
 */
function readableAuthError(message: string): string {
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
