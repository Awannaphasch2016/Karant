/**
 * The origin of the deployment actually serving this request.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS NOT AN ENVIRONMENT VARIABLE
 * ---------------------------------------------------------------------------
 *
 * Measured 2026-08-04, in production, by `requestPasswordReset`: the first
 * version read `NEXT_PUBLIC_APP_URL`, which was set locally and not on Vercel.
 * `origin` came out empty, `redirectTo` became a RELATIVE path, and Supabase —
 * which requires an absolute URL — discarded it without complaint and
 * substituted the project's Site URL. The mail that arrived pointed at the bare
 * origin, the code landed on `/`, middleware sent that to `/login`, and nothing
 * ever exchanged it. No error appeared anywhere.
 *
 * Request headers cannot be empty: they describe the deployment serving this
 * request, so they are right on localhost, on a preview URL and in production,
 * with nothing to configure and nothing to forget. The env var stays as a
 * fallback for a context with no request headers.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS CANNOT FIX
 * ---------------------------------------------------------------------------
 *
 * Supabase ALSO substitutes the Site URL when the `redirect_to` it is given is
 * not on the project's Redirect URLs allow-list. `<origin>/auth/callback` must
 * be listed under Authentication > URL Configuration in the dashboard, for every
 * origin the product is served from, or a correct value here silently regresses
 * to the same broken behaviour. That is dashboard state, invisible to review.
 *
 * Lifted out of `src/app/(auth)/actions.ts` when sign-up needed the same
 * derivation as password reset — issue #15 Part A. One copy, because two copies
 * is the shape a rule takes just before one of them gets a fix the other does
 * not.
 */

/** Just enough of `Headers` to read one, so this stays testable without one. */
export type HeaderReader = { get(name: string): string | null };

/**
 * `""` when no absolute origin can be derived. Callers must check — a relative
 * `redirectTo` is not a smaller problem than no email; it produces a message
 * whose link goes somewhere useless, which is harder to diagnose than a failure
 * at the point of asking.
 */
export function requestOrigin(h: HeaderReader, envFallback?: string): string {
  const forwardedHost = h.get("x-forwarded-host") ?? h.get("host");
  const forwardedProto =
    h.get("x-forwarded-proto") ?? (forwardedHost?.startsWith("localhost") ? "http" : "https");
  const fromRequest = forwardedHost ? `${forwardedProto}://${forwardedHost}` : "";
  return (fromRequest || (envFallback ?? "")).trim().replace(/\/$/, "");
}

export function isAbsoluteOrigin(origin: string): boolean {
  return /^https?:\/\//.test(origin);
}

/**
 * Where every emailed Supabase link for this product must land.
 *
 * `/auth/callback` is the only route that trades a single-use `code` for
 * cookies, it is public in middleware, and it validates `next` through
 * `safeNext`. Naming it HERE rather than leaving it to the project's Site URL is
 * the point of issue #15 Part A: dashboard state differs between projects and
 * is invisible to review, and a destination in the repo can be read.
 */
export function callbackUrl(origin: string, next?: string): string {
  const base = `${origin}/auth/callback`;
  return next ? `${base}?next=${encodeURIComponent(next)}` : base;
}
