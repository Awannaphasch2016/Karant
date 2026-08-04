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
      <body>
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
