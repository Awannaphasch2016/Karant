import type { Database } from "@/lib/supabase/database.types";

/**
 * Which organisation the interface is currently showing.
 *
 * ---------------------------------------------------------------------------
 * THE DATABASE HAS ALWAYS BEEN MULTI-ORG. THE APP NEVER WAS.
 * ---------------------------------------------------------------------------
 *
 * `org_members` has primary key `(org_id, user_id)`, so a person has always
 * been able to belong to several orgs, and `karant_whoami()` has always
 * returned one row per membership — it has no `LIMIT`. What did not exist was
 * anywhere to record which of those rows the reader is currently looking at, so
 * six call sites took `whoami?.[0]` and, before 0046 added an `ORDER BY`, "row
 * zero" was whatever Postgres felt like returning.
 *
 * ---------------------------------------------------------------------------
 * A COOKIE, AND IT CARRIES NO AUTHORITY
 * ---------------------------------------------------------------------------
 *
 * Same reasoning as `karant-locale`, and the same shape deliberately: a cookie
 * changes no route, so `middleware.ts` — which decides auth on `pathname`,
 * holds PUBLIC_PATHS, preserves `?next=` and rescues the recovery `code` — does
 * not have to learn about organisations.
 *
 * **The cookie selects among memberships the database already returned.** It
 * cannot grant one. `pickOrg` resolves it against `karant_whoami()`'s rows and
 * falls back when it names an org the caller is not in, exactly as `asLocale`
 * narrows an unknown language to `en`. RLS remains the boundary; this decides
 * which of several permitted views is on screen.
 *
 * ---------------------------------------------------------------------------
 * IT HOLDS AN ID, NOT A SLUG
 * ---------------------------------------------------------------------------
 *
 * `karant_whoami()` returns `org_id` and `org_name` and no slug, so an id can
 * be checked against the membership set with no second query and nothing to
 * trust. A slug would need a lookup against `orgs`, and would silently fall
 * back to the default the day somebody renames one.
 *
 * `/factory/[orgSlug]` still uses slugs — a URL should be readable. That is a
 * separate resolution, and a slug that resolves to nothing is a 404 rather than
 * a quiet switch.
 */

export type Membership =
  Database["public"]["Functions"]["karant_whoami"]["Returns"][number];

export const ORG_COOKIE = "karant-org";

/** A year. Which org you work in is a preference, not a session fact. */
export const ORG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * Narrow an untrusted cookie against what the database actually returned.
 *
 * Pure, so it can be tested without a session. Returns `undefined` only when
 * the caller belongs to no org at all — `layout.tsx` redirects to `/onboarding`
 * on exactly that condition, and has since before this file existed.
 *
 * The fallback is `memberships[0]`, which 0046 made deterministic by ordering
 * `karant_whoami()` on `(o.name, o.id)`. That ordering decides a DEFAULT and
 * never an authorisation — a person with no cookie lands somewhere stable
 * rather than somewhere arbitrary.
 */
export function pickOrg(
  memberships: readonly Membership[],
  cookieValue: string | undefined | null,
): Membership | undefined {
  const named = cookieValue
    ? memberships.find((m) => m.org_id === cookieValue)
    : undefined;
  return named ?? memberships[0];
}
