import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

/**
 * One place that loads pdf.js, so JBIG2 decodes everywhere or fails loudly.
 *
 * ---------------------------------------------------------------------------
 * WHAT WENT WRONG WITHOUT THIS
 * ---------------------------------------------------------------------------
 *
 * Measured 2026-08-03 on `1.WP-PS-SOW-01_SOW`, a 40-page scanned SOW:
 *
 *   - each page paints TWO image XObjects: a pale JPEG background and a JBIG2
 *     layer carrying the actual text
 *   - pdf.js could not initialise its JBIG2 decoder, so the second never
 *     resolved. `harvestPdf` counted 40 of 80 images as "unresolved" and
 *     returned only the backgrounds
 *   - OCR was therefore sent 40 near-blank pages (ink 0.5%), paid for them, and
 *     stored the model's descriptions of blank paper as the document's content
 *
 * pdf.js said so plainly, and `verbosity: 0` was hiding it:
 *
 *     #instantiateWasm: Ensure that the `wasmUrl` API parameter is provided.
 *     #getJsModule: Cannot find package 'nulljbig2_nowasm_fallback.js'
 *     Unable to decode image "img_p5_2": "Jbig2Error: JBig2 failed to initialize"
 *
 * Note `null` concatenated with the filename — with no `wasmUrl`, BOTH the wasm
 * and its JavaScript fallback are unreachable.
 *
 * ---------------------------------------------------------------------------
 * WHY A FETCH SHIM IS PART OF THE FIX
 * ---------------------------------------------------------------------------
 *
 * `wasmUrl` alone is not enough here. pdf.js loads the binary with `fetch()`,
 * and **Node's fetch refuses the `file:` scheme** — so pointing `wasmUrl` at
 * `node_modules` still failed, just with a shorter error. Teaching `fetch` that
 * one scheme is what lets the decoder initialise.
 *
 * Measured after the fix, same page: both XObjects DECODED, and the rendered
 * page went from **0.50% ink to 7.90%** — against 5.98% for a TOR page that
 * never had this problem. The text is there; it simply was never decoded.
 *
 * The shim is deliberately narrow: `file:` only, everything else delegated to
 * the real fetch untouched, and installed once.
 */

let installed = false;

/** Teach `fetch` the `file:` scheme, once. Everything else is passed through. */
function installFileFetch(): void {
  if (installed) return;
  installed = true;
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input
      : input instanceof URL ? input.href
      : (input as Request).url;
    if (url.startsWith("file://")) {
      const buf = await readFile(fileURLToPath(url));
      return new Response(new Uint8Array(buf), {
        status: 200,
        headers: { "content-type": url.endsWith(".wasm") ? "application/wasm" : "application/octet-stream" },
      });
    }
    return real(input, init);
  }) as typeof fetch;
}

/**
 * Where `jbig2.wasm` and its JS fallback live, as a URL pdf.js can use.
 *
 * Resolved from the installed package rather than from a hard-coded relative
 * path, so it survives a different working directory and a bundler that
 * relocates the app but keeps `node_modules`.
 */
function wasmUrl(): string {
  const require_ = createRequire(import.meta.url);
  const entry = require_.resolve("pdfjs-dist/legacy/build/pdf.mjs");
  // .../pdfjs-dist/legacy/build/pdf.mjs -> .../pdfjs-dist/wasm/
  const pkg = dirname(dirname(dirname(entry)));
  return pathToFileURL(join(pkg, "wasm") + "/").href;
}

export type PdfjsModule = Awaited<typeof import("pdfjs-dist/legacy/build/pdf.mjs")>;

/**
 * The pdf.js module plus the document parameters every caller in this codebase
 * should use.
 *
 * `verbosity: 1` is deliberate and is the second half of the fix. The failure
 * above was silent for as long as it was silenced: at `verbosity: 0` a document
 * whose every image fails to decode looks exactly like one with nothing to
 * decode. Warnings go somewhere a caller can see them.
 */
export async function loadPdfjs(): Promise<{
  pdfjs: PdfjsModule;
  docParams: { wasmUrl: string; verbosity: number };
}> {
  installFileFetch();
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  return { pdfjs, docParams: { wasmUrl: wasmUrl(), verbosity: 1 } };
}
