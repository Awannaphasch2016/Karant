/**
 * Multi-file output — path safety, and whether the application hangs together.
 *
 * ---------------------------------------------------------------------------
 * WHY THESE ARE THE CHECKS WORTH HAVING
 * ---------------------------------------------------------------------------
 *
 * A bundle fails in two ways that a single document cannot. It escapes — a path
 * that climbs out of the archive and writes somewhere it should not when a
 * person unzips it. And it dangles — a `<script src>` pointing at a file that
 * was never produced, which presents as a blank screen and an error in a
 * console nobody was looking at.
 *
 * Both are cheap to check and invisible until someone opens the result, which
 * is exactly the combination that earns a suite.
 *
 * Run: npm run bundle-checks
 */
import {
  isSafeBundlePath, validateBundle, danglingReferences, externalReferences, bundleBytes,
} from "../src/lib/factory/bundle.ts";
import { bundleAssertions, allPassed } from "../src/lib/factory/assert.ts";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

console.log("\nPaths that cannot escape the archive\n");

for (const good of ["index.html", "css/styles.css", "js/app.js", "assets/img/logo.svg"]) {
  check(`accepts ${good}`, isSafeBundlePath(good));
}
for (const [label, bad] of [
  ["traversal", "../escape.js"],
  ["nested traversal", "js/../../escape.js"],
  ["absolute", "/etc/passwd"],
  ["backslash", "js\\app.js"],
  ["a space", "my app.js"],
  ["a hidden file", ".env"],
  ["no extension", "js/app"],
  ["too deep", "a/b/c/d/e/f/g.js"],
] as const) {
  check(`refuses ${label}`, !isSafeBundlePath(bad), JSON.stringify(bad));
}

/* RAISED TO SIX SEGMENTS, 2026-08-08. Four fitted a self-contained page and
   refused an ordinary project: a live run asked for Next.js and the layout it
   needs was rejected by the validator before anybody saw it. These are the
   paths that were refused and now are not. */
for (const real of [
  "package.json",
  "src/app/page.tsx",
  "src/app/layout.tsx",
  "src/components/ui/Button.tsx",
  "src/app/components/ui/forms/Input.tsx",
]) {
  check(`accepts the project path ${real}`, isSafeBundlePath(real));
}

console.log("\nKeeping what is safe, and saying what was refused\n");

const v = validateBundle({
  entry: "index.html",
  proposed: [
    { path: "index.html", content: "<html><script src='js/app.js'></script></html>" },
    { path: "js/app.js", content: "console.log(1)" },
    { path: "../escape.js", content: "bad" },
    { path: "index.html", content: "duplicate" },
    { path: "empty.js", content: "   " },
  ],
});
check("keeps the safe files", v.files.length === 2, v.files.map((f) => f.path).join(", "));
check("refuses the unsafe path", v.dropped.some((d) => d.why === "unsafe path"));
check("refuses the duplicate", v.dropped.some((d) => d.why === "duplicate path"),
  "two files at one path means the archive means two things");
check("refuses the empty file", v.dropped.some((d) => d.why === "empty"));
check("every refusal is REPORTED", v.dropped.length === 3,
  v.dropped.map((d) => `${d.path}:${d.why}`).join(" · "));
check("the entry survives", v.entry === "index.html");

/* An entry that did not survive validation would send a reader to a file that
   is not there. It falls back rather than naming something absent. */
const lost = validateBundle({
  entry: "missing.html",
  proposed: [{ path: "index.html", content: "<html></html>" }],
});
check("an entry that did not land falls back to index.html", lost.entry === "index.html");
check("CANARY: a real entry is NOT overridden",
  validateBundle({ entry: "app.html", proposed: [{ path: "app.html", content: "x" }] }).entry === "app.html",
  "if the fallback always won, the check above would pass for the wrong reason");

console.log("\nWhether the application hangs together\n");

const calc = [
  { path: "index.html", content: `<html><head><link href="css/styles.css" rel="stylesheet"></head><body><script src="js/calc.js"></script></body></html>` },
  { path: "css/styles.css", content: "body{margin:0}" },
  { path: "js/calc.js", content: "function add(a,b){return a+b}" },
];
check("a well-formed calculator has no dangling references",
  danglingReferences(calc).length === 0,
  `${calc.length} files, ${bundleBytes(calc)} bytes`);

const broken = [
  { path: "index.html", content: `<html><script src="js/missing.js"></script></html>` },
];
const dangles = danglingReferences(broken);
check("a script pointing at a file that was never produced is CAUGHT",
  dangles.length === 1 && dangles[0].ref === "js/missing.js",
  "the most common way generated multi-file output fails, and invisible until you open it");

/* A browser resolves relative to the referring file. A check that resolved from
   the root would pass things the browser then fails on. */
const nested = [
  { path: "css/theme.css", content: `@import url("../js/x.js");` },
  { path: "js/x.js", content: "//" },
];
check("references resolve relative to the referring FILE, as a browser does",
  danglingReferences(nested).length === 0,
  "css/theme.css -> ../js/x.js -> js/x.js");

const cdn = [{ path: "index.html", content: `<script src="https://cdn.example.com/x.js"></script>` }];
check("a CDN reference is caught as not self-contained",
  externalReferences(cdn).length === 1,
  "fails on an offline reader or a blocked network — a realistic Tuesday");
check("CANARY: a local reference is not mistaken for external",
  externalReferences(calc).length === 0);

console.log("\nWhat gate 5 will say\n");

const good = bundleAssertions({
  files: calc, entry: "index.html", dropped: [],
  dangling: danglingReferences(calc), external: externalReferences(calc),
});
check("a coherent bundle passes every assertion", allPassed(good),
  good.filter((a) => !a.ok).map((a) => a.key).join(",") || "all green");

const bad = bundleAssertions({
  files: broken, entry: "index.html", dropped: [{ path: "x.js", why: "unsafe path" }],
  dangling: danglingReferences(broken), external: [],
});
check("a broken bundle fails, and names what broke",
  !allPassed(bad) && bad.some((a) => a.key === "bundleReferencesResolve" && !a.ok),
  bad.filter((a) => !a.ok).map((a) => a.key).join(","));
check("...including the file that was refused",
  bad.some((a) => a.key === "bundleNothingDropped" && !a.ok),
  "a bundle missing the one file that would have made it work looks finished");

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
console.log();
process.exit(failed ? 1 : 0);
