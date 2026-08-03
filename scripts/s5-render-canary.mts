import pg from "pg";
import { createHash, createHmac } from "node:crypto";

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
const secret = process.env.R2_SECRET_ACCESS_KEY, bucket = process.env.R2_BUCKET_NAME;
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

const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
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
  const doc = await pdfjs.getDocument({ data: bytes, useSystemFonts: true, verbosity: 0 }).promise;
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

console.log(`\n${pass} passed · ${fail} failed\n`);
process.exit(fail ? 1 : 0);
