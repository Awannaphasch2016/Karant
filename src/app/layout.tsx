import type { Metadata } from "next";
import { Sarabun, IBM_Plex_Mono } from "next/font/google";
import { getLocale, messagesFor } from "@/lib/i18n/dictionary";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";
import { I18nProvider } from "@/lib/i18n/provider";
import "./globals.css";

// Sarabun carries both Thai and Latin. The INTERFACE is English, but the
// CORPUS is Thai — every quoted clause, filename and citation snippet on screen
// comes out of a Thai government document. Dropping the "thai" subset would
// leave those rendering in a fallback face, or as boxes. It is also the face
// embedded in those PDFs, so a quote renders in the shape the reader saw in the
// original.
const display = Sarabun({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "700"],
  variable: "--font-display",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "KarantAI — Knowledge Layer",
  description: "Persistent engineering knowledge layer, per client",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  /*
    `lang` describes the INTERFACE, and the interface now has two languages, so
    it follows the reader's choice rather than being fixed at "en". It is what a
    screen reader uses to pick a voice: announcing Thai labels with an English
    voice is not a cosmetic problem.

    Thai passages quoted out of the CORPUS are content, not interface, and are
    unaffected — they carry their own `lang="th"` on the element wherever they
    are rendered, in either interface language.

    Reading the cookie here makes every route dynamic. That is already true of
    this app in practice: `(app)` pages all call `createClient()` and read the
    session, and the ones that do not are auth pages marked `force-dynamic`
    anyway. Nothing was being served from a static cache that is not now.
  */
  const locale = await getLocale();

  return (
    <html lang={locale} className={`${display.variable} ${mono.variable}`}>
      {/*
        `suppressHydrationWarning` ON THE BODY, AND ONLY THE BODY.

        Reported 2026-09-14: a hydration mismatch naming two attributes React
        found on the client and not in the server HTML —
        `data-new-gr-c-s-check-loaded` and `data-gr-ext-installed`. Both are
        Grammarly's; `gr-` is its content script, which stamps `<body>` before
        React hydrates. Nothing in this repository writes them and nothing here
        can stop them.

        It suppresses ONE LEVEL — this element's own attributes and text, never
        its children — so a genuine mismatch anywhere inside the app still
        reports. That is the whole reason it goes here and not on `<html>`:
        `lang={locale}` is a real product decision, and a wrong language on the
        document is exactly the mismatch this must not be able to hide.

        Left un-suppressed, the console carries a permanent false positive on
        every page, which is how a real hydration error gets scrolled past.
      */}
      <body suppressHydrationWarning>
        {/*
          One dictionary crosses to the browser, not both. `messagesFor(locale)`
          is what the reader chose; English rides along as the per-key fallback
          so a missing translation degrades to a readable label rather than to
          `nav.spend`.
        */}
        <I18nProvider
          locale={locale}
          messages={messagesFor(locale)}
          fallback={messagesFor(DEFAULT_LOCALE)}
        >
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
