import { existsSync, mkdirSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createContext, runInContext } from "node:vm";
import { build } from "esbuild";

/*
  Bundle mermaid into a single browser script that a generated plan can inline.

  ---------------------------------------------------------------------------
  WHY THIS IS A BUILD STEP, AND WHY IT EXISTS AT ALL
  ---------------------------------------------------------------------------

  `tools/mermaid.min.js` used to be a 3.5 MB file that lived only on one
  machine, produced by hand and listed in `.gitignore`. Everything downstream of
  it was correct — `loadMermaid()` reads it, `mermaidScripts()` inlines it,
  `next.config.ts` traces it into the deployment, and the comment beside that
  trace predicts, almost word for word, what happens without it:

      the plan would still generate, diagrams would quietly degrade to source,
      and nothing would say why it worked locally

  Which is exactly what happened. Git never had the file, so no deployment ever
  had it, so every plan generated from the deployed app came out with mermaid
  SOURCE where a chart belonged — while the same code produced charts on the
  developer's laptop. Measured 2026-08-07 on two real plans.

  So the bundle is now DERIVED, from a version this repo pins and anybody can
  reproduce, in the same `prebuild` that already stages pdf.js's runtime assets
  for the same class of reason: an asset the browser needs, that no import graph
  can see.

  ---------------------------------------------------------------------------
  WHY IIFE AND NOT ESM
  ---------------------------------------------------------------------------

  The consumer is `<script>…</script>` inlined into a static file that opens
  from `file://`. A module script cannot be given that way without also being
  `type="module"`, which changes execution timing and would break the
  DOMContentLoaded handshake in `mermaidBoot()`. IIFE with a global is the shape
  that file already expects, and `footer` is what publishes it: esbuild's
  `globalName` lands the module NAMESPACE on the global, so the default export
  has to be lifted out by hand or `mermaid.initialize` is undefined.

  ---------------------------------------------------------------------------
  IT FAILS THE BUILD, DELIBERATELY
  ---------------------------------------------------------------------------

  The RUNTIME degrades gracefully and should keep doing so — a plan with source
  in place of a chart is still a true document, and says so on its face. A
  DEPLOYMENT that ships that way is a defect, and the only reason it went
  unnoticed for as long as it did is that nothing was loud about it. So this
  throws, and takes `next build` with it.
*/

const OUT = "tools/mermaid.min.js";
const ENTRY = "mermaid";

/* The module namespace's parking spot. Never read by anything but the footer
   below, which lifts `.default` off it onto the global the boot script uses. */
const NAMESPACE = "__karantMermaidNs";

/* Under 1 MB means the bundle is not mermaid — an empty shim, or a resolution
   that found a stub. Cheaper to assert than to discover in a rendered page. */
const MIN_BYTES = 1_000_000;

if (!existsSync("node_modules/mermaid")) {
  console.error("mermaid is not installed — run npm install first.");
  process.exit(1);
}

mkdirSync("tools", { recursive: true });

await build({
  entryPoints: [ENTRY],
  bundle: true,
  minify: true,
  format: "iife",
  globalName: NAMESPACE,
  platform: "browser",
  target: ["es2020"],
  legalComments: "eof",
  outfile: OUT,
  /*
    esbuild puts the module NAMESPACE at `globalName` — an object whose
    `default` is the mermaid API. `mermaidBoot()` calls `mermaid.initialize`
    and `mermaid.run` on a bare global, so this line is what connects them.

    Getting it wrong does not look like a failure. mermaid's own `startOnLoad`
    still fires and still draws the diagram, in DEFAULT colours, while the boot
    silently returns at `typeof mermaid === 'undefined'` — so the page renders,
    ignores the document's palette, and stops following the light/dark toggle.
    Measured 2026-08-07; the check below is why it was noticed at all.
  */
  footer: { js: `globalThis["mermaid"] = ${NAMESPACE}.default;` },
});

const bytes = statSync(OUT).size;
if (bytes < MIN_BYTES) {
  console.error(`${OUT} is only ${bytes} bytes — that is not mermaid. Refusing to continue.`);
  process.exit(1);
}

/*
  -----------------------------------------------------------------------------
  RUN IT, AND ASK THE GLOBAL WHETHER IT IS THERE
  -----------------------------------------------------------------------------

  A byte count cannot tell a working bundle from one that publishes its API in
  the wrong place — and that failure is invisible from the outside. Built with
  the namespace one level off, this file still LOADS, mermaid's own
  `startOnLoad` still fires, and every diagram still appears. What silently
  stops is `mermaidBoot()`, which returns at `typeof mermaid === 'undefined'`,
  so the chart is drawn in mermaid's default colours instead of the document's
  and no longer follows the light/dark toggle. A reviewer sees a chart. It was
  found by measuring a fill colour, not by looking.

  So the bundle is executed here, against DOM stubs, and asked directly. The
  stubs are the minimum mermaid touches at import time; if a future version
  reaches for more, this fails loudly at build rather than degrading quietly at
  a client's desk.
*/
const el = () => ({
  addEventListener() {}, removeEventListener() {}, appendChild() {},
  setAttribute() {}, getAttribute: () => null, remove() {},
  style: {}, classList: { add() {}, remove() {} },
  querySelectorAll: () => [], querySelector: () => null,
});

const sandbox = {
  console, setTimeout, clearTimeout, setInterval, clearInterval,
  queueMicrotask, Promise, URL, TextEncoder, TextDecoder,
  addEventListener() {}, removeEventListener() {},
  navigator: { userAgent: "node", language: "en" },
  location: { href: "http://localhost/", protocol: "http:" },
  matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
  requestAnimationFrame: (f) => setTimeout(f, 0),
  document: Object.assign(el(), {
    documentElement: el(), body: el(), head: el(),
    createElement: el, createElementNS: el, getElementById: () => null,
  }),
};
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
sandbox.self = sandbox;

try {
  createContext(sandbox);
  runInContext(await readFile(OUT, "utf8"), sandbox, { timeout: 120_000 });
} catch (err) {
  console.error(`${OUT} threw while loading: ${err.message}`);
  console.error("The bundle is not usable. Do not ship it.");
  process.exit(1);
}

const api = sandbox.mermaid;
for (const fn of ["initialize", "run"]) {
  if (typeof api?.[fn] !== "function") {
    console.error(
      `${OUT} loaded but globalThis.mermaid.${fn} is ${typeof api?.[fn]}, not a function.\n` +
      `The footer publishes the wrong object — see the note beside \`footer\` above.\n` +
      `Diagrams would still DRAW, in the wrong colours, which is why this is checked.`,
    );
    process.exit(1);
  }
}

const { default: pkg } = await import("mermaid/package.json", { with: { type: "json" } });
console.log(
  `mermaid ${pkg.version} -> ${OUT}  (${(bytes / 1_048_576).toFixed(2)} MB) · ` +
  `globalThis.mermaid.initialize/run present`,
);
