"use server";

import { createClient } from "@/lib/supabase/server";
import { TURNSTILE_FIELD_NAME as TURNSTILE_FIELD } from "./form-constants";
import { checkEmail, checkPassword } from "@/lib/auth/password-policy";

/**
 * Sign-in and sign-up, server-side.
 *
 * WHO VERIFIES THE TURNSTILE TOKEN, and why it is not us.
 *
 * This file used to call `verifyTurnstile()` itself and then hand the request
 * to Supabase. That was wrong twice over, and both showed up the moment it met
 * a real project:
 *
 * 1. IT PROTECTED NOTHING. `POST /auth/v1/signup` is publicly reachable with
 *    the anon key — the key that is, by design, in the browser bundle. A bot
 *    skips this server action entirely and posts straight to Supabase.
 *    Demonstrated with one curl. A check on our endpoint cannot defend an
 *    endpoint that is not ours.
 *
 * 2. THE TOKEN IS SINGLE-USE. Cloudflare redeems it at siteverify. With
 *    Supabase's own captcha protection enabled, the token has to reach Supabase
 *    unspent; verifying it here first meant Supabase received a used one and
 *    answered `timeout-or-duplicate`.
 *
 * So the token is passed THROUGH to Supabase as `options.captchaToken`, and
 * Supabase performs siteverify at the endpoint that actually needs defending.
 * The secret lives in the Supabase dashboard (Authentication > Settings >
 * Enable Captcha protection), not in our environment.
 *
 * `src/lib/turnstile.ts` stays: it is the correct implementation for OUR OWN
 * endpoints — the S2 upload-init route and anything else we expose — where we
 * are the only server in the path and the argument above does not apply.
 *
 * Everything else is unchanged. The session lands in cookies via
 * `@supabase/ssr`, and RLS sees the same JWT and the same
 * `request.jwt.claims` it always did.
 */

export type AuthResult =
  | { ok: true; needsEmailConfirmation: boolean }
  | { ok: false; message: string; problems?: string[] };

/**
 * Fail fast when the widget produced nothing, so the user gets a sentence
 * instead of Supabase's `captcha protection: request disallowed`.
 */
function requireToken(token: unknown): string | null {
  return typeof token === "string" && token.length > 0 ? token : null;
}

export async function signIn(formData: FormData): Promise<AuthResult> {
  const captchaToken = requireToken(formData.get(TURNSTILE_FIELD));
  if (!captchaToken) {
    return { ok: false, message: "Complete the verification challenge, then submit." };
  }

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
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
    options: { captchaToken },
  });
  if (error) return { ok: false, message: readableAuthError(error.message) };

  return { ok: true, needsEmailConfirmation: false };
}

export async function signUp(formData: FormData): Promise<AuthResult> {
  const captchaToken = requireToken(formData.get(TURNSTILE_FIELD));
  if (!captchaToken) {
    return { ok: false, message: "Complete the verification challenge, then submit." };
  }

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
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { captchaToken },
  });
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
  // Supabase's own captcha verdict, surfaced in words the user can act on.
  // `timeout-or-duplicate` means the token was already spent — a retry with the
  // same one, which is why every failure path resets the widget.
  if (m.includes("captcha") || m.includes("timeout-or-duplicate"))
    return "Verification failed or expired. The challenge has been reset — try again.";
  if (m.includes("fetch") || m.includes("network"))
    return "Cannot reach the server — check that NEXT_PUBLIC_SUPABASE_URL is set correctly.";
  return message;
}
