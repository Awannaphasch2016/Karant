"use client";

import { createContext, useContext, useMemo } from "react";
import { DEFAULT_LOCALE, type Locale } from "./config";

/**
 * The dictionary, client side.
 *
 * ---------------------------------------------------------------------------
 * THE MESSAGES ARE PASSED DOWN, NOT IMPORTED HERE
 * ---------------------------------------------------------------------------
 *
 * A client component that imported both JSON files would put BOTH languages in
 * every browser bundle, forever, whichever one the reader picked. The server
 * already knows the locale — it read the cookie — so it hands down one
 * dictionary and this holds it.
 *
 * The lookup is duplicated from `dictionary.ts` rather than shared, and that is
 * deliberate: that module is `server-only`, and importing it from a client
 * component is a build error by design. The duplicated part is fifteen lines of
 * object walking with no policy in it; the policy — which locale, what falls
 * back to what — stays on the server where the cookie is.
 */

type Messages = Record<string, unknown>;

type I18nValue = {
  locale: Locale;
  messages: Messages;
  /** English, always loaded, so a missing key degrades to a readable label. */
  fallback: Messages;
};

const I18nContext = createContext<I18nValue>({
  locale: DEFAULT_LOCALE,
  messages: {},
  fallback: {},
});

export function I18nProvider({
  locale,
  messages,
  fallback,
  children,
}: I18nValue & { children: React.ReactNode }) {
  const value = useMemo(
    () => ({ locale, messages, fallback }),
    [locale, messages, fallback],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

function lookup(source: unknown, key: string): unknown {
  return key
    .split(".")
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined,
      source,
    );
}

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  );
}

export type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** `const t = useT()` — the same call shape as the server's `await getT()`. */
export function useT(): Translate {
  const { messages, fallback } = useContext(I18nContext);
  return (key, vars) => {
    const hit = lookup(messages, key) ?? lookup(fallback, key);
    return typeof hit === "string" ? interpolate(hit, vars) : key;
  };
}

/** For the rare component that must know which language it is rendering. */
export function useLocale(): Locale {
  return useContext(I18nContext).locale;
}
