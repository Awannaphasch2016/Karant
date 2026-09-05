#!/usr/bin/env node
/**
 * Measure the filter cascade on the REAL corpus.
 *
 *   npm run cascade:measure
 *
 * SPRINTS.md S4: *"The filter cascade's real reduction is recorded PER STAGE on
 * the 56-file corpus. Only 36.3% exact-repeat is measured; 78% end-to-end is a
 * model."*
 *
 * This turns that model into a measurement. It calls no vendor and spends
 * nothing: the cascade is SHA-256, geometry, entropy, dHash and pHash, all in
 * process.
 *
 * ---------------------------------------------------------------------------
 * WHERE THE IMAGES COME FROM, AND WHY THAT IS ALLOWED HERE
 * ---------------------------------------------------------------------------
 *
 * From the documents themselves — OOXML `media/` entries and PDF XObjects —
 * NOT from Azure `output=figures`.
 *
 * PHASE-1 §7 step 9 forbids lifting the one-image-per-page XObject, and its
 * stated reason is bounding boxes: *"the image sits at y-offset 502.4 under a
 * clip path, so XObject-derived bboxes are wrong by more than half a page."*
 * That rules out ANCHORING A CITATION to an XObject position. It does not rule
 * out reading bytes to count them, and this script produces no anchors, no
 * captions and no chunks — only counts.
 *
 * Production captions still need Azure figures. This is the measurement the
 * acceptance box asks for, and it is labelled as one in the output.
 */
import { createHash, createHmac } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import pg from "pg";
import "./load-env.mjs";
import { harvestOoxml, harvestPdf, type HarvestedImage } from "../src/lib/ingest/images/harvest.ts";
import { printImage, cascadeOverPrints, factsFromRaw, type ImagePrint } from "../src/lib/ingest/images/cascade.ts";

const ROOT = join(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const OUT = join(ROOT, "eval", "cascade-measurement.json");

const URL_ = process.env.DIRECT_URL;
if (!URL_) { console.error("DIRECT_URL is not set."); process.exit(1); }

const acct = process.env.R2_ACCOUNT_ID, ak = process.env.R2_ACCESS_KEY_ID;
const secret = process.env.R2_SECRET_ACCESS_KEY, bucket = process.env.R2_BUCKET_DOCUMENTS;
const host = `${acct}.r2.cloudflarestorage.com`;

function signGet(key: string) {
  const d = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const ds = d.slice(0, 8);
  const h0 = "UNSIGNED-PAYLOAD";
  const path = `/${bucket}/${key}`;
  const canon = ["GET", path, "", `host:${host}`, `x-amz-content-sha256:${h0}`,
    `x-amz-date:${d}`, "", "host;x-amz-content-sha256;x-amz-date", h0].join("\n");
  const scope = `${ds}/auto/s3/aws4_request`;
  const ts = ["AWS4-HMAC-SHA256", d, scope, createHash("sha256").update(canon).digest("hex")].join("\n");
  const h = (k: string | Buffer, x: string) => createHmac("sha256", k).update(x).digest();
  const sk = h(h(h(h(`AWS4${secret}`, ds), "auto"), "s3"), "aws4_request");
  return { url: `https://${host}${path}`, headers: {
    "x-amz-date": d, "x-amz-content-sha256": h0,
    Authorization: `AWS4-HMAC-SHA256 Credential=${ak}/${scope}, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${createHmac("sha256", sk).update(ts).digest("hex")}` } };
}

const c = new pg.Client({ connectionString: URL_ });
await c.connect();

const { rows: docs } = await c.query(
  "select id, filename, storage_key, mime from documents where storage_key is not null order by filename");

console.log(`\nKarant — filter cascade, measured on the real corpus`);
console.log(`${docs.length} document(s). No vendor is called; this spends nothing.\n`);

/*
  PRINTS, NOT IMAGES.

  Each document's buffers are reduced to a hash, two dimensions, an entropy
  figure and two perceptual hashes, and then DROPPED. Holding every image alive
  at once across 416 PDF pages runs to hundreds of megabytes — and this machine
  has crashed on less.
*/
const prints: ImagePrint[] = [];
let inlineSkipped = 0;
let unresolved = 0;
const perDoc: { filename: string; images: number }[] = [];

for (const d of docs) {
  const req = signGet(d.storage_key);
  let blob: Blob;
  try {
    const res = await fetch(req.url, { headers: req.headers });
    if (!res.ok) continue;
    blob = await res.blob();
  } catch { continue; }

  let found: HarvestedImage[] = [];
  try {
    if (String(d.mime).includes("openxmlformats")) {
      found = await harvestOoxml(blob, d.id);
    } else if (String(d.mime).includes("pdf")) {
      const r = await harvestPdf(new Uint8Array(await blob.arrayBuffer()), d.id);
      found = r.images;
      inlineSkipped += r.inlineSkipped;
      unresolved += r.unresolved;
    }
  } catch (e) {
    console.log(`  (skipped ${d.filename.slice(0, 40)} — ${(e as Error).message.slice(0, 44)})`);
    continue;
  }

  if (!found.length) continue;

  /*
    Reduce, then release. `printImage` computes the hash, dimensions, entropy
    and both perceptual hashes; after that the buffer is dead weight, and
    holding one per image across 416 PDF pages is hundreds of megabytes.
  */
  for (const img of found) {
    /*
      A PDF XObject arrives as raw pixels and its facts are computed directly.
      An OOXML entry is an encoded file and needs `sharp` to decode it — there
      is no raw buffer to work from.
    */
    prints.push(await printImage(img, img.raw
      ? async () => factsFromRaw(img.bytes, img.raw!.width, img.raw!.height, img.raw!.channels)
      : undefined));
    (img as { bytes?: Uint8Array }).bytes = undefined;
  }
  perDoc.push({ filename: d.filename, images: found.length });
  found.length = 0;

  console.log(`  ${String(perDoc.length).padStart(3)}. ${String(prints.length).padStart(5)} print(s) so far  ${d.filename.slice(0, 44)}`);
}
console.log("");

if (!prints.length) {
  console.log("No embedded images found. Nothing to measure.");
  await c.end();
  process.exit(1);
}

const result = cascadeOverPrints(prints);

console.log(`Harvested  ${result.input} image(s) from ${perDoc.length} document(s)`);
if (inlineSkipped) console.log(`           +${inlineSkipped} inline PDF image(s) — counted, not resolvable by name`);
if (unresolved) console.log(`           +${unresolved} XObject(s) pdf.js had not parsed — counted, not read`);
console.log(`           These are NOT filtered images. They never entered the cascade.`);
console.log("");
console.log("Per stage — share of the ORIGINAL population, so the rows sum to 100%:");
for (const s of result.stages) {
  const bar = "█".repeat(Math.round(s.shareOfInput * 40));
  const n = s.stage === "survived" ? result.kept : s.dropped;
  console.log(`  ${s.stage.padEnd(17)} ${String(n).padStart(5)}  ${(s.shareOfInput * 100).toFixed(1).padStart(5)}%  ${bar}`);
}
console.log("");
console.log(`Reduction  ${result.input} -> ${result.kept}  (${(result.reduction * 100).toFixed(1)}%)`);
console.log(`PHASE-1 modelled 1,658 -> ~363 (-78%) — that was a MODEL; this is the measurement.`);

/*
  Written to disk because the acceptance box asks for the reduction to be
  RECORDED. A number in a terminal that scrolled past is not a record, and the
  next person to change a threshold needs something to compare against.
*/
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({
  measured_on: `${docs.length} documents`,
  documents_with_images: perDoc.length,
  images_harvested: result.input,
  inline_pdf_images_counted_not_resolved: inlineSkipped,
  xobjects_unparsed_by_pdfjs: unresolved,
  kept: result.kept,
  reduction: result.reduction,
  stages: result.stages,
  note:
    "Images harvested from OOXML media entries and PDF XObjects for MEASUREMENT ONLY. " +
    "Production figures come from Azure DI output=figures — PHASE-1 §7 step 9 forbids " +
    "anchoring a citation to an XObject-derived position.",
  top_documents: perDoc.sort((a, b) => b.images - a.images).slice(0, 10),
}, null, 2) + "\n");

console.log(`\nrecorded to eval/cascade-measurement.json`);
await c.end();
