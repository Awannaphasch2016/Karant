/**
 * How long a new MCP connection lasts.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS IS NOT IN actions.ts
 * -----------------------------------------------------------------------------
 *
 * It was, and it cannot be. Every export from a `"use server"` module must be an
 * async function — Next refuses to build otherwise, with `Only async functions
 * are allowed to be exported in a "use server" file`. A `const` array is not an
 * async function, and `tsc` has nothing to say about it, so the failure arrives
 * at build time rather than typecheck time.
 *
 * The values belong in one place regardless of that rule: the select renders
 * them, the server action validates against them, and the checks assert them. A
 * second copy is a second thing to forget.
 *
 * -----------------------------------------------------------------------------
 * A WHITELIST OF DAY COUNTS, NOT A TIMESTAMP FROM THE BROWSER
 * -----------------------------------------------------------------------------
 *
 * `expires_at` is computed on the server from one of these four values. If the
 * form posted the date itself, a crafted request would post the year 2400 and
 * the whole control would be decoration. Four numbers can be checked against a
 * list; an arbitrary timestamp can only be argued about.
 *
 * 0054's CHECK (`expires_at > created_at`) sits under this as a backstop, not as
 * a substitute: it stops a row being born already dead, and has nothing at all
 * to say about one born in 2400.
 */
export const TTL_DAYS = [30, 90, 365, null] as const;

export type TtlDays = (typeof TTL_DAYS)[number];

/**
 * 90 days.
 *
 * Long enough that pairing a laptop does not feel disposable, short enough to
 * be worth having, and the interval most rotation policies already run on. It
 * is also what an UNRECOGNISED value falls back to — a malformed request must
 * not be the route to a credential that never expires.
 */
export const DEFAULT_TTL_DAYS: TtlDays = 90;

/** Milliseconds in a day. Named because `86_400_000` inline reads as noise. */
const DAY_MS = 86_400_000;

/**
 * The stored `expires_at` for a chosen day count, or null for never.
 *
 * Exported so the checks can assert the mapping without going through a server
 * action, and so there is exactly one place that turns a choice into a date.
 */
export function expiresAtFor(ttlDays: unknown, nowMs: number = Date.now()): string | null {
  const ok = (TTL_DAYS as readonly unknown[]).includes(ttlDays as TtlDays);
  const days = ok ? (ttlDays as TtlDays) : DEFAULT_TTL_DAYS;
  if (days === null) return null;
  return new Date(nowMs + days * DAY_MS).toISOString();
}
