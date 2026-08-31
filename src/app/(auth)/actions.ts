"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { TURNSTILE_FIELD_NAME as TURNSTILE_FIELD } from "./form-constants";
import { checkEmail, checkPassword, type PasswordProblem } from "@/lib/auth/password-policy";
import { callbackUrl, isAbsoluteOrigin, requestOrigin } from "@/lib/auth/origin";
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

/**
 * `reason` is a MACHINE tag, not a message. The form needs to know that a
 * sign-in failed specifically because the address is unconfirmed, so it can
 * offer to send the mail again — and matching on the rendered sentence would
 * break the moment someone reads the interface in Thai. Issue #15 Part B.
 */
export type AuthFailureReason = "unconfirmed";

export type AuthResult =
  | { ok: true; needsEmailConfirmation: boolean }
  | { ok: false; message: string; reason?: AuthFailureReason; problems?: PasswordProblem[] };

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
  if (!captchaToken) {
    return { ok: false, message: t("auth.turnstileRequired") };
  }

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
    options: { captchaToken },
  });
  if (error) {
    const reason = failureReason(error.message);
    const message = readableAuthError(t, error.message);
    return reason ? { ok: false, message, reason } : { ok: false, message };
  }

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

  /*
    THE CONFIRMATION LINK'S DESTINATION IS SET HERE, IN CODE — issue #15 Part A.

    Without `emailRedirectTo` the link names no destination and Supabase
    substitutes whatever Site URL the PROJECT has configured. That worked or did
    not work according to dashboard state which differs between projects, is
    invisible to code review, and nothing in the repo recorded. `/auth/callback`
    is the only route that can redeem the code, so it is the only correct
    answer, and now it is written down.

    Refused rather than sent when no absolute origin can be derived: an account
    created with a link that goes nowhere is worse than a sign-up that failed
    out loud, because the account exists and cannot be used.
  */
  const origin = requestOrigin(await headers(), process.env.NEXT_PUBLIC_APP_URL);
  if (!isAbsoluteOrigin(origin)) {
    return { ok: false, message: t("authError.noOrigin") };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { captchaToken, emailRedirectTo: callbackUrl(origin) },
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
 * Send the confirmation email again — issue #15 Part B.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS AN ACTION AND NOT A MODULE BEHIND `/api/v1` (ADR-0006)
 * ---------------------------------------------------------------------------
 *
 * One door says every operation lives in a caller-agnostic module with a bearer
 * route. `apiCtx` authenticates that route with a signed-in user's access token,
 * verified by `auth.getUser(token)` before any query. The caller of THIS
 * operation is by definition a person who has no session and cannot get one —
 * that is the whole state it exists to unblock. There is no bearer token to
 * present, so there is no route that could take one, and the operation carries
 * nothing an agent should have. It belongs with the other pre-session auth
 * calls in this file, which the guard exempts as a unit.
 *
 * ---------------------------------------------------------------------------
 * IT ANSWERS THE SAME WAY WHETHER OR NOT THE ACCOUNT EXISTS
 * ---------------------------------------------------------------------------
 *
 * Same allow-list as `requestPasswordReset`, and for the same reason: a form
 * that distinguishes "no such account" from "already confirmed" from "sent" is
 * an account-enumeration oracle. Errors are reported only where they say
 * something about the REQUEST — a rate limit, an SMTP failure, a captcha
 * verdict — and never where they say something about the ADDRESS.
 *
 * Reporting a rate limit matters more here than anywhere: this project has no
 * custom SMTP, so it uses Supabase's built-in mailer at 2 emails per hour for
 * the WHOLE project. A resend button that silently does nothing past that is
 * the same failure the sign-up state was filed for.
 */
export async function resendConfirmation(formData: FormData): Promise<AuthResult> {
  const t = await getT();
  const captchaToken = requireToken(formData.get(TURNSTILE_FIELD));
  if (!captchaToken) {
    return { ok: false, message: t("auth.turnstileRequired") };
  }

  const email = String(formData.get("email") ?? "").trim();
  const emailCheck = checkEmail(email);
  if (!emailCheck.ok) return { ok: false, message: t(emailCheck.problem) };

  const origin = requestOrigin(await headers(), process.env.NEXT_PUBLIC_APP_URL);
  if (!isAbsoluteOrigin(origin)) {
    return { ok: false, message: t("authError.noOrigin") };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { captchaToken, emailRedirectTo: callbackUrl(origin) },
  });

  if (error && saysNothingAboutTheAccount(error.message)) {
    return { ok: false, message: readableAuthError(t, error.message) };
  }

  return { ok: true, needsEmailConfirmation: true };
}

/**
 * An ALLOW-LIST, not a deny-list: a Supabase error message nobody has seen
 * before is hidden by default. Hiding one that should have been shown is a
 * smaller harm than leaking one that should have been hidden.
 */
function saysNothingAboutTheAccount(message: string): boolean {
  const m = message.toLowerCase();
  return (
    /captcha|timeout-or-duplicate/.test(m) ||
    /rate limit|too many|over_email_send_rate_limit/.test(m) ||
    /error sending|smtp|mail(er)?\b/.test(m)
  );
}

/** The machine tag behind an error message. See `AuthFailureReason`. */
function failureReason(message: string): AuthFailureReason | null {
  return message.toLowerCase().includes("email not confirmed") ? "unconfirmed" : null;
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
    THE ORIGIN COMES FROM THE REQUEST, NOT FROM AN ENVIRONMENT VARIABLE. The
    measurement behind that — and what it still cannot fix — moved to
    `src/lib/auth/origin.ts` when sign-up needed the same derivation (#15).

    Refused rather than sent. A relative `redirectTo` is not a smaller problem
    than no email — it produces an email whose link goes somewhere useless, which
    is harder to diagnose than a failure at the point of asking.
  */
  const origin = requestOrigin(await headers(), process.env.NEXT_PUBLIC_APP_URL);
  if (!isAbsoluteOrigin(origin)) {
    return { ok: false, message: t("authError.noOrigin") };
  }

  const redirectTo = callbackUrl(origin, "/reset-password");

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
  if (error && saysNothingAboutTheAccount(error.message)) {
    return { ok: false, message: readableAuthError(t, error.message) };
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
