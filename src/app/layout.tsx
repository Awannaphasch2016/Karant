import type { Metadata } from "next";
import { Sarabun, IBM_Plex_Mono } from "next/font/google";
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // lang="en" describes the INTERFACE, which is what a screen reader uses to
  // pick a voice. Thai passages quoted out of the corpus are content: when they
  // are rendered they carry their own lang="th" on the element.
  return (
    <html lang="en" className={`${display.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
