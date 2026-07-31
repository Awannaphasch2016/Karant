/**
 * The handful of values the auth FORM needs, in a client-safe module.
 *
 * `@/lib/turnstile` is `server-only` — importing it from `AuthForm` would fail
 * the build, and correctly so: it holds the siteverify call and reads
 * `TURNSTILE_SECRET_KEY`. The form needs one string out of it, so that string lives
 * here and the server module imports it from here rather than the other way
 * round.
 */

/** Field name Turnstile injects into the form. Fixed by Cloudflare. */
export const TURNSTILE_FIELD_NAME = "cf-turnstile-response";

// Re-exported so the form has one import for its validation surface.
// `password-policy` is deliberately NOT server-only: the same rules must run in
// both places, and two copies would drift.
export {
  checkPassword,
  checkEmail,
  passwordStrength,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
} from "@/lib/auth/password-policy";
