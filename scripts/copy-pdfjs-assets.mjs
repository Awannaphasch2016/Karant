import { cpSync, mkdirSync, existsSync, rmSync, readdirSync } from "node:fs";
import { join } from "node:path";

/*
  Copy the pdf.js runtime assets into `public/` so the browser can fetch them.

  ---------------------------------------------------------------------------
  WHY THIS IS A BUILD STEP AND NOT AN IMPORT
  ---------------------------------------------------------------------------

  S5 asks for `pdfjs-dist` pinned and **`wasmUrl` wired as a build step**, and
  the reason is specific to this corpus.

  pdfjs-dist 6 decodes JBIG2 and JPEG2000 in WebAssembly. `wasm/jbig2.wasm` ships
  alongside `wasm/jbig2_nowasm_fallback.js`, and when `wasmUrl` is not set the
  library takes whichever path it can — which, for a scanned bilevel page, is the
  difference between a rendered page and a blank one.

  Three of this corpus's PDFs use JBIG2, including `1.WP-PS-SOW-01_SOW`, the SOW
  the acceptance criteria quote from. `npm run render-canary` proves those pages
  render **in Node**, using the legacy build, which resolves its wasm from the
  filesystem. That proves nothing about the browser, where the same file is
  fetched over HTTP from a path we have to provide. Hence this.

  `cmaps/` is copied for the same class of reason. Thai PDFs commonly use CID
  fonts with predefined CMaps that are NOT embedded; without them the text layer
  extracts as blank or as the wrong glyphs — a silent failure that looks like a
  bad scan rather than a missing asset.

  Assets are copied rather than imported so their URLs are stable and
  cache-friendly, and so a bundler change cannot quietly relocate them.
*/

const SRC = "node_modules/pdfjs-dist";
const OUT = "public/pdfjs";

if (!existsSync(SRC)) {
  console.error(`pdfjs-dist is not installed at ${SRC} — run npm install first.`);
  process.exit(1);
}

/*
  Removed and rewritten rather than merged. A stale worker from a previous
  version is worse than a missing one: it loads, it runs, and it disagrees with
  the main library in ways that surface as decode errors on individual pages.
*/
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const items = [
  ["build/pdf.worker.min.mjs", "pdf.worker.min.mjs"],
  ["wasm", "wasm"],
  ["cmaps", "cmaps"],
  ["standard_fonts", "standard_fonts"],
  ["iccs", "iccs"],
];

for (const [from, to] of items) {
  const src = join(SRC, from);
  if (!existsSync(src)) {
    console.error(`MISSING: ${src} — pdfjs-dist layout changed; the viewer will not render correctly.`);
    process.exit(1);
  }
  cpSync(src, join(OUT, to), { recursive: true });
}

/*
  Assert the one file whose absence is silent. Everything else fails loudly:
  no worker means no document at all, no cmaps means visibly wrong glyphs. A
  missing `jbig2.wasm` means three specific files render blank and the rest of
  the product looks perfect.
*/
const jbig2 = join(OUT, "wasm", "jbig2.wasm");
if (!existsSync(jbig2)) {
  console.error("MISSING: jbig2.wasm — scanned SOW pages would render blank.");
  process.exit(1);
}

const wasm = readdirSync(join(OUT, "wasm")).filter((f) => f.endsWith(".wasm"));
console.log(`pdfjs assets -> ${OUT}  (worker, ${wasm.length} wasm, cmaps, standard_fonts)`);
