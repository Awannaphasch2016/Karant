/**
 * Email and password rules, checked on both sides.
 *
 * The client check exists so a user learns about a weak password while typing
 * rather than after a round trip. The server check exists because the client
 * one is a suggestion — a server action is a public HTTP endpoint and anything
 * can post to it.
 *
 * Shared module, no `server-only`: this is the one case where the same code
 * genuinely must run in both places, and two copies would drift.
 *
 * Supabase enforces its own minimum server-side (dashboard > Authentication >
 * Policies). Ours is stricter and runs first, so the user sees our message
 * rather than a generic "password should be at least 6 characters".
 */

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Length is doing most of the work here, deliberately.
 *
 * NIST SP 800-63B dropped mandatory composition rules — forcing a symbol
 * reliably produces `Password1!` and little else. A 12-character floor plus a
 * check against the obvious patterns beats four character classes at 8.
 * The composition requirement below is kept deliberately mild for that reason:
 * it catches `aaaaaaaaaaaa`, not creativity.
 */
const COMMON_PATTERNS = [
  /^(.)\1+$/,                       // aaaaaaaaaaaa
  /^(012|123|234|345|456|567|678|789|890)+/,
  /^(abc|qwe|asd|zxc)/i,
  /password|passwd|letmein|welcome|admin|karant/i,
];

/**
 * A problem, as a KEY and its numbers — not as a sentence.
 *
 * This module runs on both sides, and neither side may hold the wording: the
 * server has `getT()` and the browser has `useT()`, and they are different
 * functions. Returning `{ key, vars }` lets whichever side is RENDERING resolve
 * it, which is also the only arrangement in which the same rule can produce an
 * English sentence for one reader and a Thai one for the next.
 */
export type PasswordProblem = { key: string; vars?: Record<string, string | number> };
export type PasswordCheck = { ok: true } | { ok: false; problems: PasswordProblem[] };

export function checkPassword(password: string, email?: string): PasswordCheck {
  const problems: PasswordProblem[] = [];

  if (password.length < PASSWORD_MIN_LENGTH) {
    problems.push({
      key: "policy.tooShort",
      vars: { min: PASSWORD_MIN_LENGTH, length: password.length },
    });
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    problems.push({ key: "policy.tooLong", vars: { max: PASSWORD_MAX_LENGTH } });
  }

  // Mild composition: two distinct classes. Enough to reject a single repeated
  // character or a bare word, not enough to force `P@ssw0rd`.
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  if (password.length < 20 && classes < 2) {
    problems.push({ key: "policy.mixClasses" });
  }

  if (COMMON_PATTERNS.some((re) => re.test(password))) {
    problems.push({ key: "policy.commonPattern" });
  }

  // A password containing the local part of your own email is one an attacker
  // guesses first, and they already have the email.
  const local = email?.split("@")[0]?.toLowerCase();
  if (local && local.length >= 3 && password.toLowerCase().includes(local)) {
    problems.push({ key: "policy.containsEmail" });
  }

  return problems.length ? { ok: false, problems } : { ok: true };
}

/**
 * Email shape.
 *
 * Deliberately permissive. The only authority on whether an address exists is
 * the confirmation email, which this project already requires
 * (`mailer_autoconfirm` is false). A strict regex here rejects valid addresses
 * — plus-addressing, new TLDs, non-ASCII local parts — and buys nothing that
 * the round trip does not already prove.
 */
/** `problem` is a KEY, for the same reason `PasswordProblem` is. */
export function checkEmail(email: string): { ok: true } | { ok: false; problem: string } {
  const trimmed = email.trim();
  if (trimmed.length === 0) return { ok: false, problem: "policy.emailEmpty" };
  if (trimmed.length > 254) return { ok: false, problem: "policy.emailTooLong" };
  if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(trimmed)) {
    return { ok: false, problem: "policy.emailShape" };
  }
  return { ok: true };
}

/**
 * 0–4, for a strength meter. Presentation only — `checkPassword` decides.
 */
export function passwordStrength(password: string): 0 | 1 | 2 | 3 | 4 {
  if (!password) return 0;
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= PASSWORD_MIN_LENGTH) score++;
  if (password.length >= 16) score++;
  if (classes >= 3) score++;
  if (COMMON_PATTERNS.some((re) => re.test(password))) score = Math.min(score, 1);
  return Math.min(score, 4) as 0 | 1 | 2 | 3 | 4;
}
