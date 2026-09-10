import pg from "pg";
import { createHash, createHmac } from "node:crypto";
import { loadPdfjs } from "../src/lib/ingest/pdfjs-runtime.ts";
import { execFileSync } from "node:child_process";
import { writeFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

/**
 * Does page 1 of a JBIG2 scan actually RENDER?
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS AN ACCEPTANCE BOX AND NOT A NICETY
 * ---------------------------------------------------------------------------
 *
 * S5 puts it plainly: *"A confident highlight over a blank white page is the
 * worst bug this product can ship."* Every other failure in this codebase is
 * loud — a policy refuses, a citation is dropped, a gate returns `absent`. This
 * one is silent and looks like success: the viewer opens, the overlay lands
 * where the anchor says, and the page underneath it is white because the decoder
 * gave up on an image format nobody tested.
 *
 * JBIG2 is where that happens. It is a bilevel codec used by scanners and by
 * "compress to PDF" tooling, its decoder in pdf.js is a separate implementation
 * from the mainstream image path, and a failure to decode does not throw — it
 * paints nothing.
 *
 * Three files in this corpus use it, including the SOW the acceptance criteria
 * quote from.
 *
 * ---------------------------------------------------------------------------
 * WHAT IT ASSERTS
 * ---------------------------------------------------------------------------
 *
 * Page 1 is rendered headlessly, exactly as `s0-cer.mts` renders pages for
 * character-error measurement, and two independent statistics are taken:
 *
 *   - INK FRACTION — what share of pixels are not white
 *   - LUMINANCE SD — how much the page varies
 *
 * Both, because either alone has a blind spot. A page filled with one flat grey
 * has ink and no variance; a page with a single black speck has variance and
 * almost no ink. A rendered document page has both.
 */

const MAX_MB = Number(process.argv.find((a) => a.startsWith("--max-mb="))?.split("=")[1] ?? 40);

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { pass++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { fail++; console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
}

const acct = process.env.R2_ACCOUNT_ID, ak = process.env.R2_ACCESS_KEY_ID;
const secret = process.env.R2_SECRET_ACCESS_KEY, bucket = process.env.R2_BUCKET_DOCUMENTS;
if (!acct || !ak || !secret || !bucket) {
  console.error("R2_* are not set — cannot fetch document bytes.");
  process.exit(1);
}
const host = `${acct}.r2.cloudflarestorage.com`;

function signGet(k: string) {
  const d = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const ds = d.slice(0, 8), h0 = "UNSIGNED-PAYLOAD", path = `/${bucket}/${k}`;
  const canon = ["GET", path, "", `host:${host}`, `x-amz-content-sha256:${h0}`,
    `x-amz-date:${d}`, "", "host;x-amz-content-sha256;x-amz-date", h0].join("\n");
  const scope = `${ds}/auto/s3/aws4_request`;
  const ts = ["AWS4-HMAC-SHA256", d, scope, createHash("sha256").update(canon).digest("hex")].join("\n");
  const h = (kk: string | Buffer, x: string) => createHmac("sha256", kk).update(x).digest();
  const sk = h(h(h(h(`AWS4${secret}`, ds), "auto"), "s3"), "aws4_request");
  return { url: `https://${host}${path}`, headers: {
    "x-amz-date": d, "x-amz-content-sha256": h0,
    Authorization: `AWS4-HMAC-SHA256 Credential=${ak}/${scope}, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${createHmac("sha256", sk).update(ts).digest("hex")}` } };
}

console.log("\nKarant — the render canary (JBIG2)\n");

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();
const { rows: docs } = await c.query<{ id: string; filename: string; storage_key: string; size_bytes: string }>(
  `select id, filename, storage_key, size_bytes
     from documents
    where mime = 'application/pdf' and storage_key is not null
    order by filename`);
await c.end();

console.log(`  ${docs.length} PDF(s) in the corpus\n`);

/*
  Loaded through `pdfjs-runtime`, NOT with a bare import — which is the whole
  point of the fix this canary failed to catch. Without `wasmUrl` and a `file:`
  fetch shim, pdf.js cannot initialise its JBIG2 decoder, and this suite would
  keep measuring a page whose text layer never decoded.
*/
const { pdfjs, docParams } = await loadPdfjs();

/*
  WHAT THIS SUITE MISSED, AND WHY IT NOW LISTENS.

  Measured 2026-08-03: `1.WP-PS-SOW-01_SOW` page 1 rendered at **1.49% ink** and
  this canary called it non-blank. It was not blank — it was the LOGO in a pale
  JPEG background, on a page whose JBIG2 text layer had silently failed to
  decode. A pixel statistic cannot tell "sparse page" from "one of two layers is
  missing", so the page passed the very check written to catch it.

  pdf.js knew all along and `verbosity: 0` was hiding it:

      Unable to decode image "img_p5_2": "Jbig2Error: JBig2 failed to initialize"

  So the decisive assertion is no longer a threshold. It is: DID ANYTHING FAIL
  TO DECODE. Thresholds stay as a second opinion.
*/
const decodeFailures: string[] = [];
{
  const orig = { log: console.log, warn: console.warn, error: console.error };
  for (const k of ["log", "warn", "error"] as const) {
    console[k] = (...a: unknown[]) => {
      const line = a.map(String).join(" ");
      /*
        NARROW ON PURPOSE. The first version matched /wasm/ too and went red on

            #instantiateWasm: Unable to load wasm data at: file:///…

        which is NOT a failure: streaming instantiation does not work under Node,
        pdf.js falls back to its JavaScript decoder, and the image decodes. The
        proof is the pixels — page 1 of the SOW went from 1.49% ink to 6.32%
        with that warning still present.

        So this matches only the messages that mean an image was LOST. A canary
        that cries at recoverable chatter gets muted, and then it is not a canary.
      */
      if (/unable to decode image|Jbig2Error|JpxError/i.test(line)) decodeFailures.push(line);
      else orig[k](...a);
    };
  }
}
const { createCanvas } = await import("@napi-rs/canvas");

type Stats = { ink: number; sd: number; w: number; h: number };

/** Ink fraction and luminance spread, sampled every 4th pixel for speed. */
function stats(data: Uint8ClampedArray, w: number, h: number): Stats {
  let n = 0, sum = 0, sumSq = 0, dark = 0;
  for (let i = 0; i < data.length; i += 16) {
    const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    sum += l; sumSq += l * l; n++;
    if (l < 250) dark++;
  }
  const mean = sum / n;
  return { ink: dark / n, sd: Math.sqrt(Math.max(0, sumSq / n - mean * mean)), w, h };
}

async function renderPage1(bytes: Uint8Array): Promise<Stats> {
  const doc = await pdfjs.getDocument({ data: bytes, useSystemFonts: true, ...docParams }).promise;
  const page = await doc.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: 1600 / Math.max(base.width, base.height) });
  const w = Math.ceil(viewport.width), h = Math.ceil(viewport.height);
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext("2d");
  /*
    White first. A transparent canvas reads as luminance 0 with zero variance —
    indistinguishable from "rendered a black page" and the opposite of blank, so
    the canary would report the wrong failure.
  */
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, w, h);
  await page.render({ canvas: canvas as never, canvasContext: ctx as never, viewport }).promise;
  return stats(ctx.getImageData(0, 0, w, h).data as unknown as Uint8ClampedArray, w, h);
}

/*
  A page is BLANK when it has almost no ink AND almost no variation. Both, for
  the reason in the header: either statistic alone has a blind spot.
*/
const INK_MIN = 0.005;   // 0.5% of sampled pixels carry ink
const SD_MIN = 2;
const blank = (s: Stats) => s.ink < INK_MIN || s.sd < SD_MIN;

const jbig2: { filename: string; s: Stats }[] = [];
/** Kept so the decode detector can be proven to fire. See the canary below. */
/**
 * Re-create the bug in a CHILD PROCESS and report whether it is detectable.
 *
 * It cannot be re-created in this process, and finding that out took two wrong
 * attempts worth recording:
 *
 *   - running it AFTER a good render reported no failure, because pdf.js caches
 *     its decoder module process-wide once initialised
 *   - running it BEFORE, in-process, poisoned the cache the other way: every
 *     later render silently lost its text layer too, and the suite's own ink
 *     figures fell back to the broken values (1.49% instead of 6.32%)
 *
 * The cache is global and sticky in both directions, so the only honest way to
 * ask "would this be caught" is a fresh process.
 */
function probeWithoutWasm(bytes: Buffer): number {
  const file = join(tmpdir(), `karant-jbig2-canary-${process.pid}.pdf`);
  writeFileSync(file, bytes);
  try {
    const child = `
      const fs = await import('node:fs');
      const run = async () => {
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        let failures = 0;
        const orig = console.warn;
        console.warn = (...a) => {
          if (/unable to decode image|Jbig2Error|JpxError/i.test(a.map(String).join(' '))) failures++;
        };
        try {
          const doc = await pdfjs.getDocument({
            data: new Uint8Array(fs.readFileSync(process.argv[1])),
            useSystemFonts: true, verbosity: 1,
          }).promise;
          const page = await doc.getPage(1);
          const ops = await page.getOperatorList();
          for (let i = 0; i < ops.fnArray.length; i++) {
            if (ops.fnArray[i] !== pdfjs.OPS.paintImageXObject) continue;
            const n = String(ops.argsArray[i][0]);
            for (let a = 0; a < 25 && !page.objs.has(n); a++) await new Promise(r => setTimeout(r, 60));
            if (!page.objs.has(n) || !page.objs.get(n)?.data) failures++;
          }
        } catch { failures++; }
        console.warn = orig;
        process.stdout.write(String(failures));
      };
      await run();
    `;
    const out = execFileSync(process.execPath,
      ["--no-warnings", "--input-type=module", "-e", child, file],
      { cwd: process.cwd(), encoding: "utf8", timeout: 120000 });
    return Number(out.trim()) || 0;
  } catch (e) {
    /*
      A probe that cannot RUN is not a probe that found nothing. Reported as -2
      so the check says "could not be measured" rather than quietly claiming the
      detector is decoration — which is what an earlier `return 0` here did,
      hiding a `require is not defined` in the child for two runs.
    */
    console.log(`    (negative probe failed to run: ${(e as Error).message.slice(0, 100)})`);
    return -2;
  } finally {
    try { unlinkSync(file); } catch { /* best effort */ }
  }
}

/**
 * How many decode failures the SAME file raises with `wasmUrl` omitted.
 *
 * -1 until measured, in a child process — see `probeWithoutWasm`.
 */
let negativeRaised = -1;
const skipped: string[] = [];
let scanned = 0;

for (const d of docs) {
  const mb = Number(d.size_bytes) / 1024 / 1024;
  if (mb > MAX_MB) { skipped.push(`${d.filename} (${mb.toFixed(0)} MB > ${MAX_MB})`); continue; }

  const req = signGet(d.storage_key);
  const res = await fetch(req.url, { headers: req.headers });
  if (!res.ok) { skipped.push(`${d.filename} (HTTP ${res.status})`); continue; }
  const buf = Buffer.from(await res.arrayBuffer());
  scanned++;

  /*
    Detected from the bytes rather than from the filename or a stored flag.
    Nothing records "this document is JBIG2", and a canary that trusted a name
    would stop covering a file the moment someone renamed it.
  */
  if (!buf.toString("latin1").includes("/JBIG2Decode")) continue;

  /*
    The negative case cannot run here — see `negativeRaised`. It needs a process
    that has never decoded a JBIG2 image successfully, and this one is about to.
  */
  if (negativeRaised < 0) negativeRaised = probeWithoutWasm(buf);

  const s = await renderPage1(new Uint8Array(buf));
  jbig2.push({ filename: d.filename, s });
  console.log(`  rendered  ${d.filename.slice(0, 52).padEnd(54)} ${s.w}×${s.h}  ink ${(s.ink * 100).toFixed(2)}%  sd ${s.sd.toFixed(1)}`);
}

console.log("");
if (skipped.length) {
  /*
    Named, not silently dropped. A canary that quietly skips a file reports
    "all clear" for a page nobody looked at.
  */
  console.log(`  NOT SCANNED (${skipped.length}):`);
  for (const s of skipped) console.log(`    · ${s}`);
  console.log("");
}

/*
  VACUITY GUARD. Every assertion below is over `jbig2`, so an empty list would
  make them all pass while proving nothing — which is exactly what would happen
  if the fetch broke, the corpus were wiped, or the filter string changed.
*/
check("VACUITY GUARD: JBIG2 documents were actually found and rendered",
  jbig2.length > 0, `${jbig2.length} of ${scanned} scanned`);

/*
  THE CHECK THIS SUITE SHOULD HAVE HAD FROM THE START. A page that renders
  without one of its layers looks fine to every pixel statistic and is exactly
  the "confident highlight over a blank page" this box exists to prevent.
*/
check("no image failed to decode",
  decodeFailures.length === 0,
  decodeFailures.length
    ? `${decodeFailures.length} failure(s) — first: ${decodeFailures[0].slice(0, 90)}`
    : "every image on every rendered page decoded");

for (const { filename, s } of jbig2) {
  check(`page 1 renders non-blank — ${filename.slice(0, 44)}`,
    !blank(s), `ink ${(s.ink * 100).toFixed(2)}%  ·  sd ${s.sd.toFixed(1)}`);
}

/*
  CANARY: the detector must be able to say NO.

  A white canvas of the same size as a real render is what a failed JBIG2 decode
  actually produces — the page paints nothing over the white fill. If this
  reported "not blank", every check above would be decoration.
*/
{
  const w = 1200, h = 1600;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, w, h);
  const s = stats(ctx.getImageData(0, 0, w, h).data as unknown as Uint8ClampedArray, w, h);
  check("CANARY: an undecoded page IS detected as blank",
    blank(s), `ink ${(s.ink * 100).toFixed(2)}%  ·  sd ${s.sd.toFixed(1)}`);

  // And one speck of ink must not be enough to call it a page.
  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, 6, 6);
  const speck = stats(ctx.getImageData(0, 0, w, h).data as unknown as Uint8ClampedArray, w, h);
  check("CANARY: a single speck is still blank",
    blank(speck), `ink ${(speck.ink * 100).toFixed(3)}%`);
}

/*
  CANARY FOR THE DECODE DETECTOR ITSELF.

  "No image failed to decode" passes on a healthy corpus — which is also exactly
  what a broken detector does. Measured above by re-creating the bug on the same
  file, before it was rendered properly.
*/
check("CANARY: without wasmUrl the SAME file DOES report a decode failure",
  negativeRaised > 0,
  negativeRaised > 0
    ? `${negativeRaised} failure(s) raised on purpose — the detector fires`
    : negativeRaised === 0
      ? "NONE raised — the decode check above cannot fail and is decoration"
      : negativeRaised === -2
        ? "the probe could not run — see the message above"
        : "not measured — no JBIG2 document was reached")

console.log(`\n${pass} passed · ${fail} failed\n`);
process.exit(fail ? 1 : 0);
