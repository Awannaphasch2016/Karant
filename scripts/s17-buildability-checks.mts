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
import { checkBuildability, blockingOf, assessCoverage, describeReport, parseJsonc } from "../src/lib/factory/buildability.ts";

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

console.log("\nWhat it says, and refuses to say\n");

const clean = describeReport([], assessCoverage(fixed)).join(" ");
check("a clean result still says what would slip through",
  clean.includes("type error") && clean.includes("floor and not a ceiling"));
check("a described finding leads with the count",
  describeReport(checkBuildability(shipped), assessCoverage(shipped)).join(" ")
    .includes("1 problem(s) that would stop a build"));
check("CANARY: no wording anywhere claims a build succeeded",
  !/(all tests? pass|build succeeded|production[- ]ready|fully tested|verified working)/i
    .test([
      ...describeReport([], assessCoverage(fixed)),
      ...describeReport(checkBuildability(shipped), assessCoverage(shipped)),
      ...describeReport(checkBuildability(python), pyCoverage),
    ].join(" ")),
  "the same phrases scripts/guards.mjs refuses in src/");

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
console.log();
process.exit(failed ? 1 : 0);
