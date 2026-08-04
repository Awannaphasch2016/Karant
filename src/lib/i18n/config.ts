/**
 * Which languages the INTERFACE speaks, and how the choice is remembered.
 *
 * ---------------------------------------------------------------------------
 * A COOKIE, NOT A URL SEGMENT
 * ---------------------------------------------------------------------------
 *
 * The obvious alternative is `/en/projects` and `/th/projects`, which is what
 * most i18n libraries do. It was rejected for one specific reason: this app's
 * `middleware.ts` already decides authentication on `pathname`, holds a list of
 * PUBLIC_PATHS, preserves `?next=` across sign-in, and rescues a Supabase
 * recovery `code` that lands on the wrong route. Putting a locale segment in
 * front of every path means every one of those comparisons has to learn to skip
 * it — and the failure mode of getting that wrong is an auth check that silently
 * stops matching.
 *
 * A cookie changes no route, so none of that logic moves. The cost is that a
 * link cannot carry a language, which matters for a public marketing site and
 * not at all for an application every user signs in to.
 *
 * ---------------------------------------------------------------------------
 * ENGLISH IS THE DEFAULT AND THE FALLBACK, DELIBERATELY
 * ---------------------------------------------------------------------------
 *
 * A missing Thai key renders its English counterpart rather than a blank or a
 * raw key name. A half-translated screen is awkward; a screen with `nav.spend`
 * written across it is broken, and one with gaps is worse than either — the
 * reader cannot tell whether the label is missing or the value is.
 */

export const LOCALES = ["en", "th"] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

/**
 * Read by the server on every render and written by the switcher.
 *
 * Not `NEXT_LOCALE`: that name is Next.js's own convention for its built-in i18n
 * routing, and this app deliberately does not use that. Sharing the name would
 * invite a future maintainer to switch the built-in system on and find it
 * half-configured from a cookie nobody meant to feed it.
 */
export const LOCALE_COOKIE = "karant-locale";

/** A year. The choice is a preference, not a session fact. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Narrow an untrusted string — a cookie is user input. */
export function asLocale(value: string | undefined | null): Locale {
  return LOCALES.includes(value as Locale) ? (value as Locale) : DEFAULT_LOCALE;
}

/** What each language calls ITSELF. A language menu in a language you cannot
 *  read is useless, so these are never translated. */
export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  th: "ไทย", // guard-allow:no-thai-in-ui — an endonym, never translated
};
