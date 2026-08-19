import "server-only";
import { cookies } from "next/headers";
import { asLocale, DEFAULT_LOCALE, LOCALE_COOKIE, type Locale } from "./config";
import en from "@/messages/en.json";
import th from "@/messages/th.json";

/**
 * The interface dictionary, server side.
 *
 * ---------------------------------------------------------------------------
 * BOTH FILES ARE IMPORTED, NOT LOADED ON DEMAND
 * ---------------------------------------------------------------------------
 *
 * A dynamic `import(`./messages/${locale}.json`)` looks tidier and is worse
 * here: the bundler cannot see which files that resolves to, so it either bails
 * out or ships a loader that reads from disk at request time. Two static imports
 * are a few kilobytes each, tree-shake per route, and — the part that matters —
 * make a missing or malformed translation file a BUILD error rather than a
 * runtime one on somebody's screen.
 *
 * ---------------------------------------------------------------------------
 * ENGLISH IS THE FALLBACK FOR EVERY KEY, INDIVIDUALLY
 * ---------------------------------------------------------------------------
 *
 * Not "fall back to English if the Thai file is missing" — per KEY. A
 * part-translated screen reads awkwardly; a screen with `nav.spend` printed on
 * it is broken. And an untranslated key is the normal state during a migration,
 * so the common case must degrade to something a person can read.
 */

type Messages = typeof en;

const DICTIONARIES: Record<Locale, Messages> = {
  en,
  /*
    `as Messages` is a promise the shapes match, and `messages-checks` is what
    makes it true: it compares the two key sets and fails on a Thai key English
    does not have. Without that, a typo in th.json would silently fall back
    forever and look like a missing translation rather than a mistake.
  */
  th: th as Messages,
};

/** The locale for THIS request, from the cookie the switcher writes. */
export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  return asLocale(store.get(LOCALE_COOKIE)?.value);
}

/** Walk `a.b.c` without `any`, returning undefined rather than throwing. */
function lookup(source: unknown, key: string): unknown {
  return key
    .split(".")
    .reduce<unknown>((node, part) => (node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined), source);
}

/**
 * `{name}` placeholders, filled from `vars`.
 *
 * Deliberately dumb: no plural rules, no dates, no number formatting. Thai has
 * no plural inflection, and dates and numbers already go through `en-GB`
 * formatting elsewhere in this codebase — a second, subtly different formatter
 * hidden in the translation layer is how two screens come to disagree about what
 * the same value looks like.
 */
function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  );
}

export type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Resolve a key against a locale, falling back to English, then to the key. */
export function translateWith(locale: Locale, key: string, vars?: Record<string, string | number>): string {
  const hit = lookup(DICTIONARIES[locale], key) ?? lookup(DICTIONARIES[DEFAULT_LOCALE], key);
  /*
    The key itself is the last resort, and it is visible on purpose. A blank
    would look like a layout bug and get chased for an hour; `projects.title` on
    screen names the thing that is missing and where to add it.
  */
  return typeof hit === "string" ? interpolate(hit, vars) : key;
}

/**
 * A DATA VALUE'S LABEL, falling back to the value ITSELF.
 *
 * CLAUDE.md: "Data values are not labels … An unknown value prints RAW rather
 * than a guessed translation: an unlisted status is a schema change, and
 * inventing wording for it would hide that."
 *
 * `translateWith` returns the KEY when a translation is missing, which is right
 * for a UI string — `projects.title` on screen names what is absent. It is
 * wrong for a data value: `asks.decisionPoint.some_new_thing` tells a reader
 * nothing, where `some_new_thing` tells them a value exists that this build
 * has never heard of, which is the fact worth knowing.
 */
export function labelOrRaw(
  t: Translate,
  key: string,
  raw: string,
): string {
  const hit = t(key);
  return hit === key ? raw : hit;
}

/** For a server component: `const t = await getT()`. */
export async function getT(): Promise<Translate> {
  const locale = await getLocale();
  return (key, vars) => translateWith(locale, key, vars);
}

/** The whole dictionary for a locale — handed to the client provider once. */
export function messagesFor(locale: Locale): Messages {
  return DICTIONARIES[locale];
}

export { DICTIONARIES };
