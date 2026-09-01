"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { TURNSTILE_FIELD_NAME as TURNSTILE_FIELD } from "./form-constants";
import { checkEmail, checkPassword, type PasswordProblem } from "@/lib/auth/password-policy";
import { getT, type Translate } from "@/lib/i18n/dictionary";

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
  | { ok: false; message: string; problems?: PasswordProblem[] };

/**
 * Fail fast when the widget produced nothing, so the user gets a sentence
 * instead of Supabase's `captcha protection: request disallowed`.
 */
function requireToken(token: unknown): string | null {
  return typeof token === "string" && token.length > 0 ? token : null;
}

export async function signIn(formData: FormData): Promise<AuthResult> {
  const t = await getT();
  const captchaToken = requireToken(formData.get(TURNSTILE_FIELD));

  /*
    TURNSTILE TEMPORARILY DISABLED ON SIGN-IN — 2026-08-28. Paired with
    `TURNSTILE_OFF` in `AuthForm.tsx`; `signUp` and `requestPasswordReset`
    below are UNCHANGED and still refuse a missing token.

    TO RESTORE: un-comment the three lines below and drop the `?? undefined`
    from the `options` argument.

    ⚠ This does not turn the captcha off. Supabase runs siteverify (see the
    block comment at the top of this file), so while "Enable Captcha
    protection" is on in the dashboard, sign-in without a token still fails
    with `captcha protection: request disallowed`.
  */
  // if (!captchaToken) {
  //   return { ok: false, message: t("auth.turnstileRequired") };
  // }

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const emailCheck = checkEmail(email);
  if (!emailCheck.ok) return { ok: false, message: t(emailCheck.problem) };
  if (!password) return { ok: false, message: t("authError.enterPassword") };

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
    // `?? undefined` so the key is absent rather than null when no widget ran.
    options: { captchaToken: captchaToken ?? undefined },
  });
  if (error) return { ok: false, message: readableAuthError(t, error.message) };

  return { ok: true, needsEmailConfirmation: false };
}

export async function signUp(formData: FormData): Promise<AuthResult> {
  const t = await getT();
  const captchaToken = requireToken(formData.get(TURNSTILE_FIELD));
  if (!captchaToken) {
    return { ok: false, message: t("auth.turnstileRequired") };
  }

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const emailCheck = checkEmail(email);
  if (!emailCheck.ok) return { ok: false, message: t(emailCheck.problem) };

  // Server-side too, not only in the browser. A server action is a public HTTP
  // endpoint; the client-side check is a courtesy to the person typing.
  const passwordCheck = checkPassword(password, email);
  if (!passwordCheck.ok) {
    return {
      ok: false,
      message: t("auth.passwordPolicyFailed"),
      problems: passwordCheck.problems,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { captchaToken },
  });
  if (error) return { ok: false, message: readableAuthError(t, error.message) };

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
function readableAuthError(t: Translate, message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return t("authError.badCredentials");
  if (m.includes("email not confirmed")) return t("authError.unconfirmed");
  if (m.includes("user already registered")) return t("authError.alreadyRegistered");
  if (m.includes("password should be at least")) return t("authError.passwordTooShort");
  /*
    The email cap is a PROJECT-WIDE hourly limit, not a per-user one, and on the
    built-in mailer it is 2/hour — measured on this project. "Wait a moment" is
    wrong by an order of magnitude and sends someone retrying into the same wall.
  */
  if (m.includes("over_email_send_rate_limit") || (m.includes("rate limit") && m.includes("email")))
    return t("authError.emailRateLimit");
  if (m.includes("error sending") || m.includes("smtp")) return t("authError.smtp");
  if (m.includes("rate limit") || m.includes("too many")) return t("authError.rateLimit");
  // Supabase's own captcha verdict, surfaced in words the user can act on.
  // `timeout-or-duplicate` means the token was already spent — a retry with the
  // same one, which is why every failure path resets the widget.
  if (m.includes("captcha") || m.includes("timeout-or-duplicate")) return t("authError.captcha");
  if (m.includes("fetch") || m.includes("network")) return t("authError.network");
  return message;
}

/* =========================================================================
   PASSWORD RESET
   ========================================================================= */

/**
 * Send a reset link.
 *
 * ---------------------------------------------------------------------------
 * THIS ANSWERS THE SAME WAY WHETHER OR NOT THE ACCOUNT EXISTS
 * ---------------------------------------------------------------------------
 *
 * A form that says "no account with that email" is an account-enumeration
 * oracle: an attacker feeds it a list and learns which of your clients' staff
 * are registered. For a product whose customers are named Thai government
 * contractors, that list has value on its own, separately from any password.
 *
 * So there is ONE return value on the success path and it is not conditional on
 * anything Supabase said. `resetPasswordForEmail` is documented not to reveal
 * the difference either, but the guarantee has to be OURS — a vendor changing
 * that behaviour must not turn our form into a directory.
 *
 * The consequence is deliberate: someone who mistypes their address gets a
 * confirmation and no email. That is the correct trade, and the copy on the
 * page says "if an account exists" so the confirmation does not lie.
 */
export async function requestPasswordReset(formData: FormData): Promise<AuthResult> {
  const t = await getT();
  const captchaToken = requireToken(formData.get(TURNSTILE_FIELD));
  if (!captchaToken) {
    return { ok: false, message: t("auth.turnstileRequired") };
  }

  const email = String(formData.get("email") ?? "").trim();
  const emailCheck = checkEmail(email);
  if (!emailCheck.ok) return { ok: false, message: t(emailCheck.problem) };

  /*
    THE ORIGIN COMES FROM THE REQUEST, NOT FROM AN ENVIRONMENT VARIABLE.

    ---------------------------------------------------------------------------
    MEASURED 2026-08-04, IN PRODUCTION
    ---------------------------------------------------------------------------

    The first version read `NEXT_PUBLIC_APP_URL`. It is set locally and was not
    set on Vercel, so `origin` was "" and `redirectTo` came out as the RELATIVE
    `/auth/callback?next=%2Freset-password`. Supabase requires an absolute URL,
    discarded it without complaint, and substituted the project's Site URL. The
    mail that arrived carried:

        redirect_to=https://karant-ai.vercel.app

    — the bare origin. The recovery `code` therefore landed on `/`, middleware
    sent that to `/login`, and nothing ever exchanged it. The user saw a sign-in
    page and no way to set a password, with no error anywhere.

    `headers()` cannot be empty: it describes the deployment actually serving
    this request, so it is right on localhost, on a preview URL and in
    production, with nothing to configure and nothing to forget. The env var
    remains only as a fallback for a context with no request headers.

    NOTE, and it is not something code can fix: Supabase ALSO substitutes the
    Site URL when `redirect_to` is not on the project's Redirect URLs allow-list.
    `<origin>/auth/callback` must be listed under Authentication > URL
    Configuration or this silently regresses to the same broken behaviour.
  */
  const h = await headers();
  const forwardedHost = h.get("x-forwarded-host") ?? h.get("host");
  const forwardedProto = h.get("x-forwarded-proto") ?? (forwardedHost?.startsWith("localhost") ? "http" : "https");
  const fromRequest = forwardedHost ? `${forwardedProto}://${forwardedHost}` : "";
  const origin = (fromRequest || (process.env.NEXT_PUBLIC_APP_URL ?? "")).trim().replace(/\/$/, "");

  /*
    Refused rather than sent. A relative `redirectTo` is not a smaller problem
    than no email — it produces an email whose link goes somewhere useless, which
    is harder to diagnose than a failure at the point of asking.
  */
  if (!/^https?:\/\//.test(origin)) {
    return { ok: false, message: t("authError.noOrigin") };
  }

  const redirectTo = `${origin}/auth/callback?next=%2Freset-password`;

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo,
    captchaToken,
  });

  /*
    WHICH FAILURES ARE HIDDEN, AND WHICH ARE NOT.

    ---------------------------------------------------------------------------
    THE FIRST VERSION HID EVERYTHING, AND THAT WAS WRONG
    ---------------------------------------------------------------------------

    It reported success for every error except a captcha rejection, reasoning
    that anything else might reveal whether the account exists. Measured
    2026-08-04: this project has NO custom SMTP, so it uses Supabase's built-in
    mailer, which is capped at `rate_limit_email_sent: 2` per hour for the whole
    project. Past that, Supabase refuses to send and returns an error — and this
    function answered "Check your email" anyway.

    Which is precisely the failure this codebase exists to refuse: reporting a
    success it did not earn. The person waits for an email that was never sent,
    and nothing anywhere says so.

    The distinction that actually matters is not "error vs no error". It is
    whether the answer depends on WHO was asked about:

      leaks existence     "user not found", "email not confirmed" — the account
                          is the subject. Swallowed, always.
      says nothing        rate limits, SMTP failures, captcha verdicts — these
                          are about the request and the infrastructure, and are
                          identical for a registered address and an unknown one.
                          Reported.

    So this is an ALLOW-LIST, not a deny-list: a new Supabase error message is
    hidden by default, and hiding one that should have been shown is a smaller
    harm than leaking one that should have been hidden.
  */
  if (error) {
    const m = error.message.toLowerCase();
    const saysNothingAboutTheAccount =
      /captcha|timeout-or-duplicate/.test(m) ||
      /rate limit|too many|over_email_send_rate_limit/.test(m) ||
      /error sending|smtp|mail(er)?\b/.test(m);

    if (saysNothingAboutTheAccount) {
      return { ok: false, message: readableAuthError(t, error.message) };
    }
  }

  return { ok: true, needsEmailConfirmation: false };
}

/**
 * Set a new password, for someone who arrived through a recovery link.
 *
 * There is no "current password" field and there does not need to be: reaching
 * this action at all requires the recovery session that `/auth/callback` minted
 * from a single-use code that was mailed to the address on the account. The
 * session IS the proof. `updateUser` refuses without one, so the check below is
 * a clear message rather than the security boundary.
 */
export async function updatePassword(formData: FormData): Promise<AuthResult> {
  const t = await getT();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password !== confirm) {
    return { ok: false, message: t("auth.passwordsDiffer") };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, message: t("authError.resetSpent") };
  }

  /* The same policy sign-up enforces. A reset must not be a way around it. */
  const passwordCheck = checkPassword(password, user.email ?? "");
  if (!passwordCheck.ok) {
    return {
      ok: false,
      message: t("auth.passwordPolicyFailed"),
      problems: passwordCheck.problems,
    };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false, message: readableAuthError(t, error.message) };

  return { ok: true, needsEmailConfirmation: false };
}
