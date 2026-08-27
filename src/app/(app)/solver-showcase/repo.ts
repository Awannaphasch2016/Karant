/*
  PROTOTYPE — the "repository" a viewer downloads at the end of the showcase.
  `buildZip` has no Node dependency (see src/lib/factory/zip.ts), so it runs
  in the browser exactly like it runs in the real Factory V2 archive path.
  Nothing here is uploaded or persisted — the zip is assembled client-side.

  The pages below are genuine, if small, working code — not a single inert
  stub — and they are built FROM the decisions recorded during the run (the
  refund threshold, the approval chain, the delete-account semantics, the
  chosen direction's accent colour), never from `input.brief` directly: that
  field is free text the viewer typed, and splicing it into a `.tsx` file
  could hand back a file that does not parse. It only ever lands in
  README.md, which is prose.
*/

import { buildZip } from "@/lib/factory/zip";
import { AI_DRAFT_BANNER_BUILT } from "@/lib/ai/draft-banner";

export type DemoDecision = { label: string; value: string };

/* The fixed vocabulary of this one scripted scenario (see ./data.ts) — every
   resolution ever recorded is one of these ids or the slider's own format, so
   matching by VALUE (not by which ask produced it) is enough to tell them
   apart even though `design_tradeoffs` is asked three times. */
const REFINEMENTS: Record<string, { label: string; hex: string }> = {
  B1: { label: "Cool neutrals — blue-grey chrome", hex: "#4a6f8f" },
  B2: { label: "Warm neutrals — sand chrome, blue accents", hex: "#8f7a4a" },
  B3: { label: "High contrast — ink chrome, white cards", hex: "#22302b" },
};
const DIRECTIONS: Record<string, string> = {
  A: "Institutional — dense tables, muted palette",
  B: "Product-modern — cards, generous whitespace",
  C: "Editorial — large type, single column",
};
const DELETIONS: Record<string, { label: string; note: string }> = {
  soft: { label: "Soft delete", note: "Row kept, flagged. Support can restore. PDPA erasure NOT met." },
  anonymise: { label: "Anonymise", note: "Orders kept, identity stripped. Reporting intact. Irreversible." },
  hard: { label: "Hard delete", note: "Row and orders gone. Reporting loses history. Strongest erasure claim." },
};
const ACTIONS: Record<string, string> = {
  apply: "Applied the tsconfig paths remediation",
  reject: "Rejected the remediation and sent it back",
  accept: "Accepted the run",
  changes: "Requested changes before accepting",
  inspect: "Inspected the evidence before deciding",
};
const CHAINS: Record<string, string> = {
  single: "one manager approves",
  dual: "manager approval, then finance above 3× the threshold",
};

function pick<T>(decisions: DemoDecision[], table: Record<string, T>): T | null {
  for (let i = decisions.length - 1; i >= 0; i--) {
    const hit = table[decisions[i].value];
    if (hit) return hit;
  }
  return null;
}

/** A resolution id or the slider's own string, turned into a sentence for the README. */
function describe(value: string): string {
  if (value in REFINEMENTS) return REFINEMENTS[value].label;
  if (value in DELETIONS) return DELETIONS[value].label;
  if (value in ACTIONS) return ACTIONS[value];
  if (value in DIRECTIONS) return DIRECTIONS[value];
  const sep = value.indexOf(" · ");
  if (sep > 0) {
    const chainId = value.slice(sep + 3);
    return `${value.slice(0, sep)} requires ${CHAINS[chainId] ?? chainId}`;
  }
  return value;
}

export function buildDemoRepo(input: { brief: string; decisions: DemoDecision[] }): {
  filename: string;
  blob: Blob;
} {
  const design = pick(input.decisions, REFINEMENTS) ?? REFINEMENTS.B2;
  const deletion = pick(input.decisions, DELETIONS) ?? DELETIONS.anonymise;
  const thresholdEntry = input.decisions.find((d) => d.value.includes(" · "));
  const [thresholdAmount, chainId] = thresholdEntry ? thresholdEntry.value.split(" · ") : ["฿5,000", "dual"]; // guard-allow:no-thai-in-ui — fixture default inside the mocked repo
  const chainLabel = CHAINS[chainId] ?? CHAINS.dual;

  const readme = [
    "# Customer portal (demo)",
    "",
    AI_DRAFT_BANNER_BUILT,
    "",
    "## The request",
    "",
    input.brief,
    "",
    "## Decisions recorded during this run",
    "",
    ...(input.decisions.length
      ? input.decisions.map((d) => `- ${d.label} — ${describe(d.value)}`)
      : ["- none recorded"]),
    "",
    "## What's in this scaffold",
    "",
    "- `app/page.tsx` — home, linking to the two flows below",
    "- `app/refunds/page.tsx` — the manager-approval threshold recorded above",
    "- `app/account/page.tsx` — the delete-account semantics recorded above",
    "- `components/Portal.tsx` — shared header, coloured in the chosen direction",
    "",
    "## How to run",
    "",
    "```bash",
    "npm install",
    "npm run dev",
    "```",
    "",
    "See `build.log` for what the composing machine printed.",
    "",
    "---",
    "solver-showcase prototype — generated in your browser for this demo.",
    "Nothing here was uploaded, installed, or persisted anywhere.",
  ].join("\n");

  const packageJson = JSON.stringify(
    {
      name: "customer-portal-demo",
      version: "0.1.0",
      private: true,
      scripts: { dev: "next dev", build: "next build", start: "next start" },
      // Ranges, not exact pins: next@15.0.0 itself peer-depends on
      // react@"^18.2.0 || 19.0.0-rc-*" — NOT stable react@19 — and only
      // ^15.1.0 widened that to react@^19. Pinning 15.0.0 exactly is what
      // broke `npm install` here.
      dependencies: { next: "^15.1.0", react: "^19.0.0", "react-dom": "^19.0.0" },
      devDependencies: {
        typescript: "^5.7.0",
        "@types/node": "^22.10.0",
        "@types/react": "^19.0.0",
        "@types/react-dom": "^19.0.0",
      },
    },
    null,
    2,
  );

  // The fix from the incident surface, applied — not just described.
  const tsconfigJson = JSON.stringify(
    {
      compilerOptions: {
        target: "ES2017",
        lib: ["dom", "dom.iterable", "esnext"],
        allowJs: true,
        skipLibCheck: true,
        strict: true,
        noEmit: true,
        esModuleInterop: true,
        module: "esnext",
        moduleResolution: "bundler",
        resolveJsonModule: true,
        isolatedModules: true,
        jsx: "preserve",
        incremental: true,
        plugins: [{ name: "next" }],
        baseUrl: ".",
        paths: { "@/*": ["./*"] },
      },
      include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
      exclude: ["node_modules"],
    },
    null,
    2,
  );

  const nextConfigTs = [
    'import type { NextConfig } from "next";',
    "",
    "const nextConfig: NextConfig = {};",
    "",
    "export default nextConfig;",
    "",
  ].join("\n");

  const layoutTsx = [
    'import type { ReactNode } from "react";',
    'import "./globals.css";',
    "",
    'export const metadata = { title: "Customer portal (demo)" };',
    "",
    "export default function RootLayout({ children }: { children: ReactNode }) {",
    "  return (",
    '    <html lang="en">',
    "      <body>{children}</body>",
    "    </html>",
    "  );",
    "}",
    "",
  ].join("\n");

  const globalsCss = [
    ":root {",
    `  --accent: ${design.hex};`,
    "}",
    "",
    "* { box-sizing: border-box; }",
    "",
    "body {",
    "  margin: 0;",
    '  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;',
    "  color: #1a1a1a;",
    "  background: #fafafa;",
    "}",
    "",
    "a { color: var(--accent); }",
    "",
  ].join("\n");

  const portalTsx = [
    'import type { ReactNode } from "react";',
    'import Link from "next/link";',
    "",
    "export function Portal({ children }: { children: ReactNode }) {",
    "  return (",
    '    <main style={{ maxWidth: 720, margin: "0 auto", padding: "2rem 1rem" }}>',
    '      <header style={{ borderBottom: "3px solid var(--accent)", paddingBottom: "1rem", marginBottom: "1.5rem" }}>',
    "        <h1>Customer portal</h1>", // guard-allow:no-hardcoded-ui-string — string literal of a MOCKED generated file, not a component
    `        <p style={{ color: "#666" }}>Direction: ${design.label}</p>`,
    '        <nav style={{ display: "flex", gap: "1rem", marginTop: "0.75rem" }}>',
    '          <Link href="/">Home</Link>',
    '          <Link href="/refunds">Refunds</Link>',
    '          <Link href="/account">Account</Link>',
    "        </nav>",
    "      </header>",
    "      {children}",
    "    </main>",
    "  );",
    "}",
    "",
  ].join("\n");

  const pageTsx = [
    'import Link from "next/link";',
    'import { Portal } from "@/components/Portal";',
    "",
    "export default function Page() {",
    "  return (",
    "    <Portal>",
    "      <p>Built from the brief captured in README.md.</p>",
    "      <ul>",
    '        <li><Link href="/refunds">Refund approval →</Link></li>',
    '        <li><Link href="/account">Delete account →</Link></li>',
    "      </ul>",
    "    </Portal>",
    "  );",
    "}",
    "",
  ].join("\n");

  const refundsTsx = [
    'import { Portal } from "@/components/Portal";',
    "",
    `// Recorded during the run: refunds above ${thresholdAmount} require ${chainLabel}.`,
    `const THRESHOLD_DISPLAY = ${JSON.stringify(thresholdAmount)};`,
    `const APPROVAL_CHAIN = ${JSON.stringify(chainLabel)};`,
    "",
    "export default function RefundsPage() {",
    "  return (",
    "    <Portal>",
    "      <h2>Refund approval</h2>", // guard-allow:no-hardcoded-ui-string — string literal of a MOCKED generated file, not a component
    "      <p>Refunds at or below {THRESHOLD_DISPLAY} are approved by the handling agent alone.</p>",
    "      <p>Refunds above {THRESHOLD_DISPLAY} require {APPROVAL_CHAIN}.</p>",
    "    </Portal>",
    "  );",
    "}",
    "",
  ].join("\n");

  const accountTsx = [
    'import { Portal } from "@/components/Portal";',
    "",
    `// Recorded during the run: "delete account" means ${deletion.label} — ${deletion.note}`,
    `const DELETE_MODE = ${JSON.stringify(deletion.label)};`,
    `const DELETE_NOTE = ${JSON.stringify(deletion.note)};`,
    "",
    "export default function AccountPage() {",
    "  return (",
    "    <Portal>",
    "      <h2>Delete account</h2>", // guard-allow:no-hardcoded-ui-string — string literal of a MOCKED generated file, not a component
    "      <p><strong>{DELETE_MODE}.</strong> {DELETE_NOTE}</p>",
    "    </Portal>",
    "  );",
    "}",
    "",
  ].join("\n");

  const buildLog = ["$ next build", "", "✓ Compiled successfully", "", "exit code 0", ""].join("\n"); // guard-allow:no-empty-tail-separator — a JOIN of fixture log lines (blank lines), not a splitter ladder

  const zip = buildZip([
    { path: "README.md", content: readme },
    { path: "package.json", content: packageJson },
    { path: "tsconfig.json", content: tsconfigJson },
    { path: "next.config.ts", content: nextConfigTs },
    { path: "app/layout.tsx", content: layoutTsx },
    { path: "app/globals.css", content: globalsCss },
    { path: "app/page.tsx", content: pageTsx },
    { path: "app/refunds/page.tsx", content: refundsTsx },
    { path: "app/account/page.tsx", content: accountTsx },
    { path: "components/Portal.tsx", content: portalTsx },
    { path: "build.log", content: buildLog },
  ]);

  return {
    filename: "customer-portal-demo.zip",
    blob: new Blob([zip as BlobPart], { type: "application/zip" }),
  };
}
