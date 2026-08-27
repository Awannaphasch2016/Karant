/**
 * What can be found in a generated repository by reading it.
 *
 * ---------------------------------------------------------------------------
 * THE FIXTURE IS A REAL FAILURE, NOT AN INVENTED ONE
 * ---------------------------------------------------------------------------
 *
 * Run 7450ad44 shipped a Next.js project that did not build. Measured
 * 2026-08-08: `npm install` clean, `next build` failed with two
 * `Module not found` errors from ONE cause — `@/` imports and a tsconfig with
 * no `paths`. Adding `"baseUrl": "."` and `"paths": { "@/*": ["./*"] }` made
 * `next build` exit 0 and `next start` answer 200.
 *
 * So the suite's first duty is the pair: the checker MUST report the repo as
 * shipped and MUST fall silent on the same repo with those three lines added.
 * A checker that fires on both is noise; one that fires on neither is
 * decoration.
 *
 * ---------------------------------------------------------------------------
 * AND A FALSE BLOCKING FINDING COSTS MONEY
 * ---------------------------------------------------------------------------
 *
 * Blocking findings become open items, so Execute spends a pass on each. Every
 * check therefore has a canary here proving it stays quiet on the correct
 * shape — a rule that fires on a healthy project would make the loop rewrite
 * working code, which is worse than not checking at all.
 *
 * Run: npm run buildability-checks
 */
import { checkBuildability, blockingOf, shouldDispatchBuild, assessCoverage, describeReport, parseJsonc } from "../src/lib/factory/buildability.ts";
import { checkBuildability, blockingOf, assessCoverage, describeReport, parseJsonc } from "../src/lib/factory/buildability.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

type F = { path: string; content: string };
const ids = (files: F[]) => checkBuildability(files).map((f) => f.id).sort();
const has = (files: F[], id: string) => checkBuildability(files).some((f) => f.id === id);

console.log("\nThe repository that did not build\n");

/*
  A faithful reduction of 7450ad44: a Next.js app-router project whose page
  imports two components through `@/` while tsconfig declares no paths. Same
  defect, same shape, four files instead of fourteen.
*/
const NEXT_DEPS = {
  dependencies: { react: "^18", "react-dom": "^18", next: "^14" },
  devDependencies: { typescript: "^5", tailwindcss: "^3", postcss: "^8", autoprefixer: "^10" },
};
const shipped: F[] = [
  { path: "package.json", content: JSON.stringify({ name: "calc", scripts: { dev: "next dev" }, ...NEXT_DEPS }) },
  { path: "tsconfig.json", content: JSON.stringify({ compilerOptions: { strict: true, jsx: "preserve" } }) },
  { path: "tailwind.config.ts", content: "export default { content: ['./app/**/*.tsx'] };" },
  { path: "postcss.config.js", content: "module.exports = { plugins: { tailwindcss: {}, autoprefixer: {} } };" },
  { path: "app/globals.css", content: "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n" },
  { path: "app/layout.tsx", content: "import './globals.css';\nexport default function L({children}){return <html><body>{children}</body></html>;}" },
  { path: "app/page.tsx", content: "'use client';\nimport Calculator from '@/components/Calculator';\nexport default function P(){return <Calculator/>;}" },
  { path: "components/Calculator.tsx", content: "export default function C(){return <div/>;}" },
];

check("the repo as shipped is REPORTED",
  has(shipped, "alias-without-paths"),
  checkBuildability(shipped).map((f) => f.id).join(", ") || "nothing found");
check("...and the finding names the fix, not just the symptom",
  /baseUrl[\s\S]*paths/.test(checkBuildability(shipped)[0]?.message ?? ""),
  "a person reading this should not have to work out what to add");
check("...and it is BLOCKING, so the loop is asked to fix it",
  blockingOf(checkBuildability(shipped)).length === 1);

/* The three lines that made `next build` exit 0 on the real project. */
const fixed: F[] = shipped.map((f) =>
  f.path !== "tsconfig.json" ? f : {
    path: f.path,
    content: JSON.stringify({ compilerOptions: { strict: true, jsx: "preserve", baseUrl: ".", paths: { "@/*": ["./*"] } } }),
  });

check("CANARY: the SAME repo with baseUrl + paths added is silent",
  checkBuildability(fixed).length === 0,
  ids(fixed).join(", ") || "nothing found — matching the real build, which exited 0");

/* Relative imports were always fine; the alias rule must not have broken them. */
const relative: F[] = shipped.map((f) =>
  f.path !== "app/page.tsx" ? f : {
    path: f.path,
    content: "'use client';\nimport Calculator from '../components/Calculator';\nexport default function P(){return <Calculator/>;}",
  });
check("CANARY: the same project written with relative imports is silent",
  checkBuildability(relative).length === 0,
  "the alias rule must not fire on a project that uses no alias");

console.log("\nReferences that do not resolve\n");

check("a relative import naming no file is reported",
  has([...fixed, { path: "app/x.tsx", content: "import y from './nope';" }], "unresolved-relative-import"));
check("CANARY: an extensionless import that DOES resolve is not",
  !has([...fixed, { path: "app/x.tsx", content: "import y from '../components/Calculator';" }], "unresolved-relative-import"),
  "`../components/Calculator` is Calculator.tsx — the extension is optional");
check("CANARY: a directory import resolving to index.ts is not",
  !has([
    ...fixed,
    { path: "lib/index.ts", content: "export const a = 1;" },
    { path: "app/x.tsx", content: "import { a } from '../lib';" },
  ], "unresolved-relative-import"));

check("an undeclared package is reported",
  has([...fixed, { path: "app/x.tsx", content: "import _ from 'lodash';" }], "undeclared-dependency"));
check("CANARY: a declared package is not",
  !has([...fixed, { path: "app/x.tsx", content: "import React from 'react';" }], "undeclared-dependency"));
check("CANARY: a node builtin is not",
  !has([...fixed, { path: "app/x.tsx", content: "import fs from 'fs';\nimport path from 'node:path';" }], "undeclared-dependency"));
check("CANARY: a subpath of a declared package is not",
  !has([...fixed, { path: "app/x.tsx", content: "import Link from 'next/link';" }], "undeclared-dependency"),
  "`next/link` belongs to `next`");
check("CANARY: with NO package.json, bare imports are somebody else's business",
  !has([
    { path: "index.html", content: "<html></html>" },
    { path: "app.js", content: "import _ from 'lodash';" },
  ], "undeclared-dependency"),
  "a repository with no manifest is not a Node project");

console.log("\nNext.js wiring\n");

check("next with no layout and no _app is reported",
  has([
    { path: "package.json", content: JSON.stringify({ ...NEXT_DEPS, devDependencies: {} }) },
    { path: "index.js", content: "console.log(1);" },
  ], "next-no-entry"));
check("a root layout rendering no <html>/<body> is reported",
  has(fixed.map((f) => f.path !== "app/layout.tsx" ? f : {
    path: f.path, content: "import './globals.css';\nexport default function L({children}){return <div>{children}</div>;}",
  }), "next-layout-no-html"));
check("a hook under app/ with no \"use client\" is reported",
  has([...fixed, { path: "app/thing.tsx", content: "import {useState} from 'react';\nexport default function T(){const [a]=useState(0);return <i>{a}</i>;}" }],
      "missing-use-client"));
check("...and an event handler counts too",
  has([...fixed, { path: "app/thing.tsx", content: "export default function T(){return <button onClick={()=>{}}/>;}" }],
      "missing-use-client"));
check("CANARY: the same file WITH the directive is not",
  !has([...fixed, { path: "app/thing.tsx", content: "'use client';\nimport {useState} from 'react';\nexport default function T(){const [a]=useState(0);return <i>{a}</i>;}" }],
       "missing-use-client"));
check("CANARY: a hook OUTSIDE app/ is not",
  !has([...fixed, { path: "components/Thing.tsx", content: "import {useState} from 'react';\nexport default function T(){const [a]=useState(0);return <i>{a}</i>;}" }],
       "missing-use-client"),
  "components/ is only a server component if something under app/ imports it as one");

console.log("\nTailwind wiring\n");

const noConfig = fixed.filter((f) => f.path !== "tailwind.config.ts");
check("tailwind with no config is reported", has(noConfig, "tailwind-no-config"));
check("tailwind with no postcss config is reported",
  has(fixed.filter((f) => f.path !== "postcss.config.js"), "tailwind-no-postcss"));
check("tailwind with no @tailwind stylesheet is reported",
  has(fixed.filter((f) => f.path !== "app/globals.css"), "tailwind-no-stylesheet"));

/*
  THE QUIETEST FAILURE IN THE LIST. A globals.css nobody imports builds fine,
  renders fine, and every class silently does nothing — which presents as "the
  styling did not work" and sends people to read the Tailwind config.
*/
check("a stylesheet nothing imports is reported",
  has(fixed.map((f) => f.path !== "app/layout.tsx" ? f : {
    path: f.path, content: "export default function L({children}){return <html><body>{children}</body></html>;}",
  }), "tailwind-sheet-not-imported"),
  "builds, renders, and no class does anything");
check("CANARY: the wired-up project is silent about Tailwind",
  !ids(fixed).some((i) => i.startsWith("tailwind-")));

/*
  REGRESSION, MEASURED ON A REAL RUN, 2026-08-08.

  Run 146c2c32's root layout said `import "@/globals.css"` with a `paths`
  mapping that resolves it perfectly well — and this rule followed only
  RELATIVE specifiers, so it reported the stylesheet as imported by nothing.
  The finding is blocking, so it entered the loop as an open item, and Execute
  spent FOUR passes and about $0.11 rewriting a file that was correct.

  A false blocking finding is not a smaller mistake than a missed one. It is
  the more expensive one: a missed defect costs a person five minutes, and this
  cost four vendor calls and churn in working code.
*/
const aliasedSheet: F[] = [
  { path: "package.json", content: JSON.stringify({ ...NEXT_DEPS }) },
  { path: "tsconfig.json", content: JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@/*": ["./*"] } } }) },
  { path: "tailwind.config.ts", content: "export default { content: [] };" },
  { path: "postcss.config.js", content: "module.exports = {};" },
  { path: "globals.css", content: "@tailwind base;" },
  { path: "app/layout.tsx", content: [
      "import '@/globals.css';",
      "export default function L({children}){return <html><body>{children}</body></html>;}",
    ].join(String.fromCharCode(10)) },
];
check("an ALIASED stylesheet import counts as imported",
  !has(aliasedSheet, "tailwind-sheet-not-imported"),
  "`@/globals.css` with a paths mapping — four paid passes were spent on this");
check("CANARY: a stylesheet genuinely imported by nobody is still caught",
  has(aliasedSheet.map((f) => f.path !== "app/layout.tsx" ? f : {
    path: f.path, content: "export default function L({children}){return <html><body>{children}</body></html>;}",
  }), "tailwind-sheet-not-imported"),
  "the rule must still fire when the import really is absent");

/* And a DECLARED alias still has to land on a file. Waving every declared
   alias through was the gap that let the mapping go unchecked. */
check("a declared alias pointing at nothing is reported",
  has([...aliasedSheet, { path: "app/page.tsx", content: "import X from '@/components/Missing';" }],
      "unresolved-alias-import"));
check("CANARY: a declared alias that resolves is not",
  !has([
    ...aliasedSheet,
    { path: "components/Real.tsx", content: "export default function R(){return null;}" },
    { path: "app/page.tsx", content: "import X from '@/components/Real';" },
  ], "unresolved-alias-import"));


console.log("\ntsconfig is JSON WITH COMMENTS, and a manifest may be broken\n");

check("comments and a trailing comma still parse",
  (parseJsonc('{\n // a note\n "a": 1, /* and */ "b": [2,],\n}') as { a: number; b: number[] })?.b?.[0] === 2);
/*
  THE BUG THIS CHECK EXISTS FOR. The first implementation stashed string
  literals, stripped comments, then restored them with a loose pattern — and
  that pattern also matched bare numbers, so `{"a": 1, "b": 2}` came back
  mangled. Objects of strings parsed perfectly, so it looked like it worked.
*/
check("CANARY: bare numeric values survive intact",
  JSON.stringify(parseJsonc('{"a": 1, "b": 2, "c": [3, 4], "d": true, "e": null}'))
    === '{"a":1,"b":2,"c":[3,4],"d":true,"e":null}',
  "the mangling that only ever showed on numbers");
check("CANARY: a // inside a string is NOT treated as a comment",
  (parseJsonc('{"url": "https://example.org/x", "n": 5}') as { url: string })?.url === "https://example.org/x");
check("genuinely broken JSON returns null, it does not throw",
  parseJsonc("{ not json") === null);

check("an unparseable package.json is reported",
  has([{ path: "package.json", content: "{ oops" }], "manifest-unparseable"));
check("an unparseable tsconfig.json is reported",
  has([{ path: "package.json", content: "{}" }, { path: "tsconfig.json", content: "{ oops" }], "tsconfig-unparseable"));

console.log("\nWhat it READ, and what it will not pretend to have read\n");

/*
  THE FAILURE THIS SECTION EXISTS FOR.

  Every rule in this module is about JavaScript, TypeScript, Next.js and
  Tailwind. Hand it a Python service and it finds nothing — not because nothing
  is wrong, but because it cannot read a line of it. The empty list that comes
  back is IDENTICAL to the empty list a clean Next.js project produces.

  That is this product's cardinal error — absence of a finding reported as
  absence of a problem — and it was sitting inside the module written to
  prevent it.
*/
const python: F[] = [
  { path: "main.py", content: "import requests" },
  { path: "requirements.txt", content: "requests==2.31.0" },
  { path: "README.md", content: "# service" },
];
const pyCoverage = assessCoverage(python);
check("a Python project reports that NOTHING was checked",
  pyCoverage.blind && checkBuildability(python).length === 0,
  "no findings AND no coverage — the two facts must travel together");
check("...and its prose leads with it, in capitals",
  describeReport(checkBuildability(python), pyCoverage)[0] === "NOTHING HERE WAS CHECKED.",
  "a reader who skims must not come away thinking it was examined and found sound");
check("...and never claims the absence of a problem",
  !/no (?:problem|defect|issue)/i.test(describeReport(checkBuildability(python), pyCoverage).join(" ")));

check("CANARY: a Next.js project is NOT blind",
  !assessCoverage(fixed).blind,
  assessCoverage(fixed).recognised.length + " thing(s) recognised");
check("...and it names each of them",
  assessCoverage(fixed).recognised.join(" | ").includes("Next.js")
    && assessCoverage(fixed).recognised.join(" | ").includes("Tailwind"),
  assessCoverage(fixed).recognised.join(" · "));

/* A MIXED repository is the dangerous middle: real coverage of one half and
   none of the other, which reads as full coverage unless it says otherwise. */
const mixed: F[] = [...fixed, { path: "worker/train.py", content: "import torch" }];
const mixedCoverage = assessCoverage(mixed);
check("a mixed repository names what it did NOT read",
  !mixedCoverage.blind && mixedCoverage.unchecked.join(",") === ".py",
  JSON.stringify(mixedCoverage.unchecked));
check("...and says so in the prose",
  describeReport(checkBuildability(mixed), mixedCoverage).join(" ").includes("What was NOT read: .py"));
check("CANARY: a pure Next.js project has nothing unread to report",
  assessCoverage(fixed).unchecked.length === 0);
check("CANARY: a .md or .yml is not reported as unread code",
  assessCoverage([...fixed,
    { path: "notes.md", content: "x" },
    { path: "ci.yml", content: "x" },
  ]).unchecked.length === 0,
  "nobody expects a build check to read a readme");

console.log("\nshadcn/ui — the half a CLI writes and a model forgets\n");

/*
  ---------------------------------------------------------------------------
  THE FIXTURE IS RUN 764fce10, REDUCED
  ---------------------------------------------------------------------------

  The brief said "NextJS (TypeScript) and shadcn ui". What came back had
  `components/ui/button.tsx` styled with bg-primary, border-input, ring-ring
  and ring-offset-background, a `tailwind.config.ts` reading
  `theme: { extend: {} }`, a `globals.css` with no `:root` block, and no
  `components.json`. `npm install && npm run build` exited 0 and printed
  "Compiled successfully" — an undefined Tailwind colour is not an error, it
  emits nothing — so every button rendered bare.

  The same pair as the top of this file: it MUST fire on this, and it MUST fall
  silent on the same repository with the generated half restored.
*/
const SHADCN_DEPS = {
  dependencies: {
    react: "^18", "react-dom": "^18", next: "^14",
    "class-variance-authority": "^0.7", clsx: "^2", "tailwind-merge": "^2",
  },
  devDependencies: { typescript: "^5", tailwindcss: "^3.4.3", postcss: "^8", autoprefixer: "^10" },
};
const BUTTON = [
  "import * as React from 'react'",
  "import { cva } from 'class-variance-authority'",
  "import { cn } from '@/lib/utils'",
  "const buttonVariants = cva(",
  "  'inline-flex ring-offset-background focus-visible:ring-ring',",
  "  { variants: { variant: {",
  "      default: 'bg-primary text-primary-foreground',",
  "      destructive: 'bg-destructive text-destructive-foreground',",
  "      outline: 'border border-input bg-background hover:text-accent-foreground',",
  "      secondary: 'bg-secondary text-secondary-foreground',",
  "  } } })",
  "export const Button = (p: React.ButtonHTMLAttributes<HTMLButtonElement>) =>",
  "  <button className={cn(buttonVariants())} {...p} />",
].join("\n");

const shadcnBase: F[] = [
  { path: "package.json", content: JSON.stringify({ name: "calc", scripts: { build: "next build" }, ...SHADCN_DEPS }) },
  { path: "tsconfig.json", content: JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@/*": ["./*"] } } }) },
  { path: "postcss.config.js", content: "module.exports = { plugins: { tailwindcss: {}, autoprefixer: {} } };" },
  { path: "app/layout.tsx", content: "import './globals.css'\nexport default function L({children}:{children:React.ReactNode}){return <html><body>{children}</body></html>}" },
  { path: "app/page.tsx", content: "import { Button } from '@/components/ui/button'\nexport default function P(){return <Button>go</Button>}" },
  { path: "lib/utils.ts", content: "import { clsx } from 'clsx'\nimport { twMerge } from 'tailwind-merge'\nexport function cn(...i: unknown[]) { return twMerge(clsx(i)) }" },
  { path: "components/ui/button.tsx", content: BUTTON },
];
const shadcnShipped: F[] = [
  ...shadcnBase,
  { path: "tailwind.config.ts", content: "import type { Config } from 'tailwindcss'\nconst config: Config = { content: ['./app/**/*.tsx'], theme: { extend: {} }, plugins: [] }\nexport default config" },
  { path: "app/globals.css", content: "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n\n* { margin: 0; }\n" },
];

check("the shipped shadcn repo is reported: its colour tokens are undefined",
  has(shadcnShipped, "shadcn-tokens-undefined"),
  "run 764fce10 — built green, rendered unstyled");
check("and it is reported for having no components.json",
  has(shadcnShipped, "shadcn-no-components-json"));
check("the token finding is blocking, so the loop is asked to fix it",
  blockingOf(checkBuildability(shadcnShipped)).some((f) => f.id === "shadcn-tokens-undefined"));
check("the message names a token that is actually missing",
  checkBuildability(shadcnShipped).find((f) => f.id === "shadcn-tokens-undefined")!
    .message.includes("primary"));
check("and says why a green build proves nothing here",
  /emits nothing|build succeeds/.test(
    checkBuildability(shadcnShipped).find((f) => f.id === "shadcn-tokens-undefined")!.message));

/* The generated half restored, and NOTHING else changed. */
const TOKENS_CONFIG = [
  "import type { Config } from 'tailwindcss'",
  "const config: Config = { content: ['./app/**/*.tsx'], theme: { extend: { colors: {",
  "  background: 'hsl(var(--background))', foreground: 'hsl(var(--foreground))',",
  "  border: 'hsl(var(--border))', input: 'hsl(var(--input))', ring: 'hsl(var(--ring))',",
  "  primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },",
  "  secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },",
  "  destructive: { DEFAULT: 'hsl(var(--destructive))', foreground: 'hsl(var(--destructive-foreground))' },",
  "  accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },",
  "} } }, plugins: [] }",
  "export default config",
].join("\n");
const TOKENS_CSS = [
  "@tailwind base;", "@tailwind components;", "@tailwind utilities;", "",
  "@layer base { :root {",
  "  --background: 0 0% 100%; --foreground: 222 47% 11%;",
  "  --border: 214 32% 91%; --input: 214 32% 91%; --ring: 222 47% 11%;",
  "  --primary: 222 47% 11%; --primary-foreground: 210 40% 98%;",
  "  --secondary: 210 40% 96%; --secondary-foreground: 222 47% 11%;",
  "  --destructive: 0 84% 60%; --destructive-foreground: 210 40% 98%;",
  "  --accent: 210 40% 96%; --accent-foreground: 222 47% 11%;",
  "} }",
].join("\n");
const shadcnFixed: F[] = [
  ...shadcnBase,
  { path: "tailwind.config.ts", content: TOKENS_CONFIG },
  { path: "app/globals.css", content: TOKENS_CSS },
  { path: "components.json", content: JSON.stringify({ style: "default", tailwind: { config: "tailwind.config.ts", css: "app/globals.css" }, aliases: { components: "@/components" } }) },
];

check("CANARY: the same repo with the generated half restored is silent",
  !ids(shadcnFixed).some((id) => id.startsWith("shadcn-")),
  ids(shadcnFixed).join(", ") || "no findings at all");
check("CANARY: and nothing else fires on it either",
  ids(shadcnFixed).length === 0, ids(shadcnFixed).join(", ") || "clean");

/*
  THE BUG THIS PAIR FOUND, KEPT AS A CHECK.

  The first matcher refused to count `hsl(var(--primary-foreground))` as
  declaring `primary-foreground`, because the character before the name is a
  dash. That is the form shadcn actually ships, so a correctly fixed repository
  still earned four blocking findings — caught by running the canary rather
  than by reading the regex.
*/
check("a token declared only as `var(--x-foreground)` counts as declared",
  !has([
    ...shadcnBase,
    { path: "tailwind.config.ts", content: TOKENS_CONFIG },
    { path: "app/globals.css", content: TOKENS_CSS },
    { path: "components.json", content: "{}" },
  ], "shadcn-tokens-undefined"),
  "a dash precedes the name, which the first draft treated as a word boundary");

/*
  And the nested form has no textual occurrence at all: written with literal
  colours, `primary: { DEFAULT: '#111', foreground: '#fff' }` declares
  `primary-foreground` while containing no such string. A checker that missed
  this would fire on every hand-written palette.
*/
check("a nested literal palette declares its `-foreground` pair",
  !has([
    ...shadcnBase,
    { path: "tailwind.config.ts", content: "export default { theme: { extend: { colors: { background: '#fff', foreground: '#000', border: '#eee', input: '#eee', ring: '#111', primary: { DEFAULT: '#111', foreground: '#fff' }, secondary: { DEFAULT: '#eee', foreground: '#111' }, destructive: { DEFAULT: '#c00', foreground: '#fff' }, accent: { DEFAULT: '#eee', foreground: '#111' } } } } }" },
    { path: "app/globals.css", content: "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n" },
    { path: "components.json", content: "{}" },
  ], "shadcn-tokens-undefined"),
  "no `primary-foreground` string exists anywhere in that config");

console.log("\nWhen the shadcn rules must stand down\n");

check("CANARY: a components/ui folder with no token classes is not shadcn",
  !ids([
    { path: "package.json", content: JSON.stringify({ name: "x", ...SHADCN_DEPS }) },
    { path: "postcss.config.js", content: "module.exports = {}" },
    { path: "tailwind.config.ts", content: "export default { content: [] }" },
    { path: "app/globals.css", content: "@tailwind base;" },
    { path: "app/layout.tsx", content: "import './globals.css'\nexport default function L(){return <html><body/></html>}" },
    { path: "components/ui/box.tsx", content: "export const Box = () => <div className='p-4 bg-slate-100' />" },
  ]).some((id) => id.startsWith("shadcn-")),
  "organising components under ui/ is not a claim about a library");

check("CANARY: token classes with no components/ui folder are somebody's own palette",
  !ids([
    { path: "package.json", content: JSON.stringify({ name: "x", ...SHADCN_DEPS }) },
    { path: "postcss.config.js", content: "module.exports = {}" },
    { path: "tailwind.config.ts", content: "export default { content: [] }" },
    { path: "app/globals.css", content: "@tailwind base;" },
    { path: "app/layout.tsx", content: "import './globals.css'\nexport default function L(){return <html><body className='bg-primary'/></html>}" },
  ]).some((id) => id.startsWith("shadcn-")),
  "one signal is not enough to demand a components.json");

check("CANARY: a plugin may define the palette, so the rule stands down",
  !has([
    ...shadcnBase,
    { path: "tailwind.config.ts", content: "import daisyui from 'daisyui'\nexport default { content: [], theme: { extend: {} }, plugins: [daisyui] }" },
    { path: "app/globals.css", content: "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n" },
    { path: "components.json", content: "{}" },
  ], "shadcn-tokens-undefined"),
  "daisyUI ships primary/secondary/accent — reading a plugin's palette is out of reach");

console.log("\nThe CSS variables behind the tokens\n");

check("a config mapping var(--x) that no stylesheet defines is reported",
  has([
    ...shadcnBase,
    { path: "tailwind.config.ts", content: TOKENS_CONFIG },
    { path: "app/globals.css", content: "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n" },
    { path: "components.json", content: "{}" },
  ], "shadcn-css-variables-undefined"),
  "the utility is generated, resolves to hsl() and the browser drops it");
check("CANARY: it is silent once :root defines them",
  !has(shadcnFixed, "shadcn-css-variables-undefined"));
check("it has its own id, not folded into the token finding",
  checkBuildability([
    ...shadcnBase,
    { path: "tailwind.config.ts", content: TOKENS_CONFIG },
    { path: "app/globals.css", content: "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n" },
    { path: "components.json", content: "{}" },
  ]).filter((f) => f.id.startsWith("shadcn-")).length === 1,
  "two routes to the same invisible result, two fixes");

console.log("\nTailwind 4, which needs no config file\n");

const V4_DEPS = {
  dependencies: { react: "^18", "react-dom": "^18", next: "^15", clsx: "^2", "tailwind-merge": "^2", "class-variance-authority": "^0.7" },
  devDependencies: { typescript: "^5", tailwindcss: "^4.0.0", "@tailwindcss/postcss": "^4" },
};
const v4Base: F[] = [
  { path: "package.json", content: JSON.stringify({ name: "v4", scripts: { build: "next build" }, ...V4_DEPS }) },
  { path: "tsconfig.json", content: JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@/*": ["./*"] } } }) },
  { path: "postcss.config.mjs", content: "export default { plugins: { '@tailwindcss/postcss': {} } }" },
  { path: "app/layout.tsx", content: "import './globals.css'\nexport default function L({children}:{children:React.ReactNode}){return <html><body>{children}</body></html>}" },
  { path: "app/page.tsx", content: "import { Button } from '@/components/ui/button'\nexport default function P(){return <Button>go</Button>}" },
  { path: "lib/utils.ts", content: "import { clsx } from 'clsx'\nimport { twMerge } from 'tailwind-merge'\nexport function cn(...i: unknown[]) { return twMerge(clsx(i)) }" },
  { path: "components/ui/button.tsx", content: BUTTON },
  { path: "components.json", content: "{}" },
];
const V4_THEME = [
  '@import "tailwindcss";', "",
  "@theme {",
  "  --color-background: #fff; --color-foreground: #111;",
  "  --color-border: #eee; --color-input: #eee; --color-ring: #111;",
  "  --color-primary: #111; --color-primary-foreground: #fff;",
  "  --color-secondary: #eee; --color-secondary-foreground: #111;",
  "  --color-destructive: #c00; --color-destructive-foreground: #fff;",
  "  --color-accent: #eee; --color-accent-foreground: #111;",
  "}",
].join("\n");

check("CANARY: a v4 project with no tailwind.config is not reported for missing one",
  !has([...v4Base, { path: "app/globals.css", content: V4_THEME }], "tailwind-no-config"),
  "v4 moved configuration into CSS — this rule would have cost a paid pass");
check("CANARY: and it is silent on the tokens, which @theme declares",
  !has([...v4Base, { path: "app/globals.css", content: V4_THEME }], "shadcn-tokens-undefined"));
check("a v4 project whose @theme declares nothing IS reported",
  has([...v4Base, { path: "app/globals.css", content: '@import "tailwindcss";\n' }], "shadcn-tokens-undefined"));
check("and that message names @theme, not theme.extend.colors",
  checkBuildability([...v4Base, { path: "app/globals.css", content: '@import "tailwindcss";\n' }])
    .find((f) => f.id === "shadcn-tokens-undefined")!.message.includes("@theme"),
  "the wrong fix in the message sends the loop to a file v4 does not read");
check("a v3 project with no tailwind.config is still reported",
  has([
    { path: "package.json", content: JSON.stringify({ name: "x", devDependencies: { tailwindcss: "^3.4.3", postcss: "^8" } }) },
    { path: "postcss.config.js", content: "module.exports = {}" },
    { path: "app/globals.css", content: "@tailwind base;\n" },
    { path: "app/layout.tsx", content: "import './globals.css'\nexport default function L(){return <html><body/></html>}" },
  ], "tailwind-no-config"),
  "the v4 exemption must not switch the rule off for everybody");

console.log("\nasChild, which does nothing without Slot\n");

const SLOT_BASE: F[] = [
  { path: "package.json", content: JSON.stringify({ name: "s", dependencies: { react: "^18", "@radix-ui/react-slot": "^1" } }) },
];
check("asChild with nothing importing Slot is reported",
  has([
    { path: "package.json", content: JSON.stringify({ name: "s", dependencies: { react: "^18" } }) },
    { path: "components/ui/button.tsx", content: "export const Button = ({ asChild, ...p }: { asChild?: boolean }) => <button {...p} />" },
  ], "aschild-without-slot"),
  "the prop is accepted and ignored, so the element wraps its child");
check("CANARY: silent when Slot is imported",
  !has([
    ...SLOT_BASE,
    { path: "components/ui/button.tsx", content: "import { Slot } from '@radix-ui/react-slot'\nexport const Button = ({ asChild, ...p }: { asChild?: boolean }) => { const C = asChild ? Slot : 'button'; return <C {...p} /> }" },
  ], "aschild-without-slot"));
check("CANARY: silent when nothing uses asChild at all",
  !has(shadcnFixed, "aschild-without-slot"));

console.log("\nWhat the coverage note says about all this\n");

check("coverage names shadcn when both signals are present",
  assessCoverage(shadcnShipped).recognised.some((r) => r.includes("shadcn")));
check("CANARY: it does not name shadcn on a plain Tailwind project",
  !assessCoverage(fixed).recognised.some((r) => r.includes("shadcn")),
  "claiming a component library was examined when no rule had anything to read");
check("CANARY: no shadcn message claims anything was built or verified",
  !/(all tests? pass|build succeeded|production[- ]ready|fully tested|verified working|this builds)/i
    .test(checkBuildability(shadcnShipped).map((f) => f.message).join(" ")));

console.log("\nWhat it says, and refuses to say\n");

const clean = describeReport([], assessCoverage(fixed)).join(" ");
check("a clean result still says what would slip through",
  clean.includes("type error") && clean.includes("floor and not a ceiling"));
/* The heading used to promise "would stop a build", which was false of
   `tailwind-sheet-not-imported` and is false of every shadcn rule below: they
   compile perfectly and deliver an unstyled page. Corrected 2026-08-09, and
   asserted here so the wording cannot drift back. */
check("a described finding leads with the count",
  describeReport(checkBuildability(shipped), assessCoverage(shipped)).join(" ")
    .includes("1 problem(s) that must be fixed"));
check("the heading does NOT claim every finding stops a build",
  !describeReport(checkBuildability(shipped), assessCoverage(shipped)).join(" ")
    .includes("would stop a build"),
  "a green build would then read as proof the findings were spurious");
check("CANARY: no wording anywhere claims a build succeeded",
  !/(all tests? pass|build succeeded|production[- ]ready|fully tested|verified working)/i
    .test([
      ...describeReport([], assessCoverage(fixed)),
      ...describeReport(checkBuildability(shipped), assessCoverage(shipped)),
      ...describeReport(checkBuildability(python), pyCoverage),
    ].join(" ")),
  "the same phrases scripts/guards.mjs refuses in src/");

/* --------------------------------------------- the cascade, and its asymmetry */
console.log("\n  a paid build is gated by blocking findings; a free one is not\n");

const broken = checkBuildability([
  { path: "app/page.tsx",
    content: "import x from '@/lib/nope';" },
  { path: "tsconfig.json", content: '{"compilerOptions":{}}' },
]);

check("CANARY: the fixture actually produces blocking findings",
  blockingOf(broken).length > 0,
  `${blockingOf(broken).length} blocking — or every check below is about an empty list`);

check("a PAID build is refused when reading already found faults",
  shouldDispatchBuild(broken, "paid").dispatch === false,
  "money on a build that reading says is broken buys a failure already known");

check("...and the refusal NAMES them",
  (shouldDispatchBuild(broken, "paid").reason ?? "").includes(blockingOf(broken)[0].id),
  "a refusal with no list is one nobody can act on");

check("...and does NOT claim the project would otherwise have built",
  (shouldDispatchBuild(broken, "paid").reason ?? "").includes("not a statement"),
  "this module can say this is wrong; it can never say this builds");

check("THE HALF THAT SURPRISES: a FREE build runs anyway",
  shouldDispatchBuild(broken, "free").dispatch === true,
  "the first shadcn matcher produced FOUR blocking findings against an already-correct repo");

check("a clean read dispatches either way",
  shouldDispatchBuild([], "paid").dispatch && shouldDispatchBuild([], "free").dispatch,
  "or the gate refuses everything and the checks above pass for the wrong reason");

check("advisory findings alone never gate a paid build",
  shouldDispatchBuild(broken.filter((f) => f.severity === "advisory"), "paid").dispatch === true,
  "advisory means look, not stop");

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);

if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "buildability-checks", passed, failed });
