/**
 * The demo repository's file set — the decision-driven generator behind BOTH
 * demo surfaces (#74).
 *
 * -----------------------------------------------------------------------------
 * ONE GENERATOR, TWO CONSUMERS
 * -----------------------------------------------------------------------------
 *
 * Born inside `src/app/(app)/solver-showcase/repo.ts`, where it built the zip a
 * showcase viewer downloads client-side. The virtual station provider
 * (`v2-virtual.ts`) needs the same file set SERVER-side, as Execute's recorded
 * output on a real run — so the pure part lives here, under `src/lib/`, and the
 * showcase imports it back. The showcase keeps the zip wrapper, the README and
 * the fixture `build.log`; the virtual provider deliberately takes NEITHER of
 * those two files:
 *
 *   · no README.md — `packageRun` composes the archive's README from the run's
 *     own rows, and Execute shipping one would collide with it;
 *   · no build.log — the archive's banner is CHOSEN from `build.log`, and a
 *     fixture log claiming `exit 0` would make the archive claim a build that
 *     never happened. Absence is the honest fact.
 *
 * The pages are genuine, if small, working code — not inert stubs — and they
 * are built FROM the decisions recorded during the run (the refund threshold,
 * the approval chain, the delete-account semantics, the chosen direction's
 * accent colour), never from the brief directly: that field is free text the
 * viewer typed, and splicing it into a `.tsx` file could hand back a file that
 * does not parse.
 *
 * -----------------------------------------------------------------------------
 * THE PLANTED DEFECT IS A REAL ONE
 * -----------------------------------------------------------------------------
 *
 * `tsconfigPaths: false` emits the file set with run 7450ad44's shipped defect
 * — pages importing through `@/` while `tsconfig.json` declares neither
 * `baseUrl` nor `paths`. `checkBuildability`'s `alias-without-paths` rule finds
 * it by READING the files, which is what gives the virtual demo a real incident
 * at Verify; `tsconfigPaths: true` is the repaired set the same rule stays
 * silent on. Both states are canaried by `npm run virtual-walk-checks`.
 */

export type DemoDecision = { label: string; value: string };

/* The fixed vocabulary of this one scripted scenario (see
   src/app/(app)/solver-showcase/data.ts) — every resolution ever recorded is
   one of these ids or the slider's own format, so matching by VALUE (not by
   which ask produced it) is enough to tell them apart even though
   `design_tradeoffs` is asked three times. */
export const REFINEMENTS: Record<string, { label: string; hex: string }> = {
  B1: { label: "Cool neutrals — blue-grey chrome", hex: "#4a6f8f" },
  B2: { label: "Warm neutrals — sand chrome, blue accents", hex: "#8f7a4a" },
  B3: { label: "High contrast — ink chrome, white cards", hex: "#22302b" },
};
export const DIRECTIONS: Record<string, string> = {
  A: "Institutional — dense tables, muted palette",
  B: "Product-modern — cards, generous whitespace",
  C: "Editorial — large type, single column",
};
export const DELETIONS: Record<string, { label: string; note: string }> = {
  soft: { label: "Soft delete", note: "Row kept, flagged. Support can restore. PDPA erasure NOT met." },
  anonymise: { label: "Anonymise", note: "Orders kept, identity stripped. Reporting intact. Irreversible." },
  hard: { label: "Hard delete", note: "Row and orders gone. Reporting loses history. Strongest erasure claim." },
};
export const ACTIONS: Record<string, string> = {
  apply: "Applied the tsconfig paths remediation",
  reject: "Rejected the remediation and sent it back",
  accept: "Accepted the run",
  changes: "Requested changes before accepting",
  inspect: "Inspected the evidence before deciding",
};
export const CHAINS: Record<string, string> = {
  single: "one manager approves",
  dual: "manager approval, then finance above 3× the threshold",
};

export function pickDecision<T>(decisions: DemoDecision[], table: Record<string, T>): T | null {
  for (let i = decisions.length - 1; i >= 0; i--) {
    const hit = table[decisions[i].value];
    if (hit) return hit;
  }
  return null;
}

/** A resolution id or the slider's own string, turned into a sentence for the README. */
export function describeDecision(value: string): string {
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

/**
 * The code files of the demo repository, README-less and log-less on purpose
 * (see the header). `tsconfigPaths: false` plants the 7450ad44 defect.
 */
export function demoRepoFiles(input: {
  decisions: DemoDecision[];
  tsconfigPaths: boolean;
}): { path: string; content: string }[] {
  const design = pickDecision(input.decisions, REFINEMENTS) ?? REFINEMENTS.B2;
  const deletion = pickDecision(input.decisions, DELETIONS) ?? DELETIONS.anonymise;
  const thresholdEntry = input.decisions.find((d) => d.value.includes(" · "));
  const [thresholdAmount, chainId] = thresholdEntry ? thresholdEntry.value.split(" · ") : ["฿5,000", "dual"]; // guard-allow:no-thai-in-ui — fixture default inside the mocked repo
  const chainLabel = CHAINS[chainId] ?? CHAINS.dual;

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

  /* With `tsconfigPaths` the fix from the incident surface is applied — not
     just described. Without it, this is the file as 7450ad44 shipped it. */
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
        ...(input.tsconfigPaths ? { baseUrl: ".", paths: { "@/*": ["./*"] } } : {}),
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

  return [
    { path: "package.json", content: packageJson },
    { path: "tsconfig.json", content: tsconfigJson },
    { path: "next.config.ts", content: nextConfigTs },
    { path: "app/layout.tsx", content: layoutTsx },
    { path: "app/globals.css", content: globalsCss },
    { path: "app/page.tsx", content: pageTsx },
    { path: "app/refunds/page.tsx", content: refundsTsx },
    { path: "app/account/page.tsx", content: accountTsx },
    { path: "components/Portal.tsx", content: portalTsx },
  ];
}
