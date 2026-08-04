"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LOCALES, LOCALE_LABELS, type Locale } from "@/lib/i18n/config";
import { useLocale, useT } from "@/lib/i18n/provider";
import { setLocale } from "@/app/locale-action";

/**
 * EN / TH.
 *
 * ---------------------------------------------------------------------------
 * TWO BUTTONS, NOT A `<select>`
 * ---------------------------------------------------------------------------
 *
 * With exactly two options a select costs a click to discover what the choice
 * even is, and on a phone it opens a native picker for a decision that should be
 * one tap. It becomes the wrong control at four or five languages; at two it is
 * ceremony.
 *
 * Each button is labelled with the language's OWN name — `English`, `ไทย` — and
 * those are never translated. A reader who has landed in a language they cannot
 * read needs to recognise their own; showing them "Thai" in Thai script, or
 * "อังกฤษ" when they want English, defeats the only purpose the control has.
 *
 * `aria-pressed` rather than `aria-current`: this is a toggle over a set, not
 * navigation, and the page does not change.
 */
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const current = useLocale();
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <div className={`flex items-center gap-1 ${className}`} role="group" aria-label={t("language.label")}>
      {LOCALES.map((locale: Locale) => {
        const active = locale === current;
        return (
          <button
            key={locale}
            type="button"
            lang={locale}
            disabled={pending || active}
            aria-pressed={active}
            aria-label={t("language.switchTo", { language: LOCALE_LABELS[locale] })}
            title={t("language.switchTo", { language: LOCALE_LABELS[locale] })}
            onClick={() =>
              start(async () => {
                await setLocale(locale);
                /*
                  The cookie is already written by the time this runs, so the
                  refresh re-renders every server component against the new
                  dictionary — including the root layout, which is what changes
                  `<html lang>`.
                */
                router.refresh();
              })
            }
            className="k-btn-ghost text-[11px] px-2 py-1"
            style={
              active
                ? { color: "var(--nav-fg)", opacity: 1, fontWeight: 600 }
                : { color: "var(--nav-fg-dim)", opacity: 0.75 }
            }
          >
            {LOCALE_LABELS[locale]}
          </button>
        );
      })}
    </div>
  );
}
