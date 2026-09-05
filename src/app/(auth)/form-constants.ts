/**
 * The handful of values the auth FORM needs, in a client-safe module.
 */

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
