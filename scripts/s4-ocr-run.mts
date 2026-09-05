#!/usr/bin/env node
/**
 * Transcribe the scan-only documents with a vision model.
 *
 *   npm run ocr:run -- --dry
 *   npm run ocr:run
 *
 * A STOPGAP for Azure Document Intelligence. Three documents in this corpus
 * have no text layer at all — including the ทุ่นทะเล TOR that several
 * acceptance criteria quote from — so they produce 0 chunks and are invisible
 * to every search. This makes them searchable.
 *
 * It does NOT make them quotable. Every chunk written here is `citable = false`
 * with `anchor.has_bbox = false`: a vision model returns text without spans,
 * and may return text that is NEARLY what the page said. That is set in
 * `ocr-run.ts`, not here, so no caller can forget it.
 *
 * ---------------------------------------------------------------------------
 * THIS SPENDS REAL MONEY. `--dry` FIRST.
 * ---------------------------------------------------------------------------
 *
 * `--dry` RENDERS the page images, prices the run and stops. Nothing is sent
 * and nothing is written. Run it, read the number, then run without the flag.
 */
import { createHash, createHmac } from "node:crypto";
import pg from "pg";
import "./load-env.mjs";
import { loadPdfjs } from "../src/lib/ingest/pdfjs-runtime.ts";
import { ocrDocument } from "../src/lib/ingest/ocr/ocr-run.ts";
import { estimateOcrUsd } from "../src/lib/ingest/ocr/vision-ocr.ts";
import { resolveModel } from "../src/lib/ai/catalogue.ts";
import { makeR2Store } from "./r2-store.mts";

const DRY = process.argv.includes("--dry");
const LIMIT = Number(process.argv.find((a) => a.startsWith("--pages="))?.split("=")[1] ?? Infinity);

/**
 * Long edge in pixels for the rendered page.
 *
 * 2400, not the 1600 the old encoder targeted, and the reason is measured
 * rather than assumed. The JBIG2 text layer in these scans is natively
 * 2305x1620; rendering to 1600 on the long edge produced 1132 pixels of width,
 * roughly HALF the horizontal detail, which is not enough to keep Thai tone
 * marks apart.
 *
 * Compared on the same page, same model, 2026-08-03:
 *
 *     1600 -> 1132x1600   1721 input tokens   "ผูรับจัง"  "จอีดนโมองาน"
 *     2400 -> 1698x2400   1721 input tokens   "ผู้รับจ้าง" "การจ้างข้าง"
 *
 * **Identical input tokens.** The provider normalises an image to its own tile
 * budget, so the larger render bills the same and simply gives it a sharper
 * source to downsample. The old assumption that "the model bills on pixels"
 * held for the harvested images and does not hold here.
 */
const LONG_EDGE = 2400;

/** A page below BOTH of these is blank and is not worth paying to transcribe. */
const INK_MIN = 0.0025;
const SD_MIN = 3;
/*
  `--force` re-does documents that already carry vision-OCR chunks.

  Needed because a partial run — say `--pages=2` — leaves the document with
  chunks, and the default filter then skips it forever with 40 pages unread.
  `write_document_chunks` is delete-then-insert, so a forced re-run replaces
  rather than appends.

  It NO LONGER re-pays the vendor for pages already transcribed. It used to, and
  the note here recorded that: the idempotency key protects the LEDGER from
  double-counting, not the API from being called twice. Worse, `record_usage`
  answers a repeated key with `on conflict do nothing`, so the second purchase
  was real money that produced no ledger line at all.

  The artifact cache from `0027` is now wired in, keyed on the sha256 of each
  page image. A page already bought is read back instead of re-analysed, and
  `--force` re-chunks for nothing.
*/
const FORCE = process.argv.includes("--force");

/*
  `--only=<substring>` restricts the run to matching filenames.

  Added because the first targeted re-run had no way to be targeted: `--force`
  re-processes every scan-only document, so repairing ONE document that came out
  short meant re-buying all 92 pages instead of the 21 that were missing. The
  cost difference on this corpus is about $0.28 against $0.06, and it scales with
  the corpus rather than with the repair.
*/
const ONLY = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] ?? null;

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

/** Haiku 4.5 list price. An estimate for the gate; the invoice settles it. */
const PRICE = { inputPerToken: 1 / 1_000_000, outputPerToken: 5 / 1_000_000 };

const c = new pg.Client({ connectionString: URL_ });
await c.connect();

const { rows: docs } = await c.query(`
  select d.id, d.org_id, d.project_id, d.filename, d.storage_key
    from documents d
   where d.has_text_layer = false
     and d.storage_key is not null
     ${FORCE ? "" : "and not exists (select 1 from chunks k where k.document_id = d.id)"}
     ${ONLY ? "and d.filename like $1" : ""}
   order by d.filename`, ONLY ? [`%${ONLY}%`] : []);

if (ONLY) console.log(`\n--only=${ONLY} — ${docs.length} document(s) match.`);

/*
  THE MODEL COMES FROM `ai_settings`, NOT FROM A CATALOGUE DEFAULT.

  This used to read `COMPONENTS_BY_ID.get("vision_ocr").defaultModelId`, so
  choosing a model on step 7 in the admin screen moved a dropdown and changed
  nothing about what ran. A setting that never reaches the thing it configures
  is worse than no setting: it reports a decision that was never applied, and
  neither screen can tell you it was ignored.

  Resolved PER ORG, because these documents can span tenants and the choice is
  per tenant — `ai_settings` is one row per (org, component).
*/
const orgIds = [...new Set(docs.map((d) => d.org_id as string))];
const settings: { org_id: string; model_id: string }[] = orgIds.length
  ? (await c.query(
      `select org_id, model_id from ai_settings
        where component_id = 'ocr' and org_id = any($1::uuid[])`, [orgIds])).rows
  : [];
const savedByOrg = new Map(settings.map((r) => [r.org_id, r.model_id]));

/*
  No store means every page is bought again on every run, so its absence is
  announced rather than defaulted past. `makeR2Store` returns null when R2 is
  unconfigured instead of handing back something that throws on first use.
*/
const store = makeR2Store();
if (!store) {
  console.log("\n! R2 is not configured, so the paid-response cache is OFF.");
  console.log("  Pages already transcribed WILL be bought again, and record_usage");
  console.log("  will not record the repeat purchase. Set R2_* in .env.local.");
}
const modelForOrg = (orgId: string) => resolveModel("ocr", savedByOrg.get(orgId) ?? null);

console.log(`\nKarant — vision transcription of scan-only documents`);
for (const orgId of orgIds) {
  const r = modelForOrg(orgId);
  console.log(
    `org ${orgId.slice(0, 8)} -> ${r?.model.label ?? "unresolved"}` +
    (r ? (r.chosen ? "  (chosen)" : "  (catalogue default)") : "") +
    (r?.readiness === "not_ready" ? "  [ON HOLD]" : ""));
}
console.log(`${docs.length} document(s) with no text layer and no chunks\n`);

if (!docs.length) { console.log("Nothing to do."); await c.end(); process.exit(0); }

/*
  A REAL SUPABASE CLIENT IS NOT AVAILABLE HERE, so the RPCs go through a shim
  onto the same database. The FUNCTIONS are the real ones — `spend_gate` and
  `record_usage` behave exactly as they do in the drain, including refusing an
  over-cap page and rejecting a duplicate idempotency key.
*/
const { rows: [me] } = await c.query(`
  select m.user_id from org_members m order by role_rank(m.role) desc limit 1`);

function rpcShim() {
  return {
    rpc: async (name: string, params: Record<string, unknown> = {}) => {
      const keys = Object.keys(params).filter((k) => params[k] !== undefined);
      const args = keys.map((k, i) => `${k} => $${i + 1}`).join(", ");
      try {
        const r = await c.query(`select * from ${name}(${args})`, keys.map((k) => params[k]));
        /*
          A SCALAR-RETURNING FUNCTION MUST ARRIVE AS A SCALAR.

          PostgREST hands `rpc("record_extraction_artifact")` back as `true`,
          because the function returns boolean. Through this shim it arrived as
          `[{ record_extraction_artifact: true }]`, so `data === true` in
          `saveArtifact` was always false and `created` always read as "someone
          already had it".

          Nothing depends on it today — the caller only checks `error` — which is
          exactly why it would have been found late. `0027` ties that return
          value to whether a `usage_ledger` line may be written, so the first
          caller to honour that contract through this script would have silently
          recorded nothing.

          Unwrapped only when the result is one row of one column named after the
          function. `spend_gate`, `record_usage` and `find_extraction_artifact`
          all return multi-column rows and are untouched.
        */
        const cols = r.fields?.length === 1 ? r.fields[0].name : null;
        const scalar = r.rows.length === 1 && cols === name;
        return { data: scalar ? (r.rows[0] as Record<string, unknown>)[name] : r.rows, error: null };
      } catch (e) { return { data: null, error: { message: (e as Error).message } }; }
    },
  } as never;
}

let grandPages = 0, grandEstimate = 0, grandSpent = 0, grandChunks = 0, grandIllegible = 0;

for (const d of docs) {
  console.log(`${d.filename.slice(0, 50)}`);

  /*
    REFUSE BEFORE DOWNLOADING, NOT AFTER SPENDING.

    Three ways the org's selection does not fit this script, and none of them
    may fall back to "run Haiku anyway" — that transcribes pages with a model
    the operator did not choose and bills them for it.

    The Azure case is the one that matters. It is a document-intelligence
    service with a different client and a different output shape, and it is the
    only selection whose output would be CITABLE. Silently substituting a vision
    model would write citable = false chunks while the screen said Azure.
  */
  const picked = modelForOrg(d.org_id);
  if (!picked) {
    console.log(`   ! no model resolved for step 7 in this org — skipped\n`); continue;
  }
  if (picked.readiness === "not_ready") {
    console.log(`   ! step 7 is set to ${picked.model.label}, which is on hold — skipped.`);
    console.log(`     ${(picked.holdReason ?? "").slice(0, 150)}\n`); continue;
  }
  if (!picked.model.capabilities.includes("vision")) {
    console.log(`   ! step 7 is set to ${picked.model.label}, which this script cannot drive.`);
    console.log(`     This transcribes with a vision model; that selection needs its own client.\n`);
    continue;
  }
  const modelId = picked.model.id;

  const req = signGet(d.storage_key);
  const bytes = new Uint8Array(await (await fetch(req.url, { headers: req.headers })).arrayBuffer());

  /*
    RENDER THE PAGE. DO NOT HARVEST ITS IMAGES.

    ---------------------------------------------------------------------------
    WHY THIS CHANGED, MEASURED
    ---------------------------------------------------------------------------

    This used to say "for a scan-only PDF the page IS a single full-page image,
    so harvesting the XObjects gives the page images directly — no renderer, no
    canvas." That is true of a plain scan and false of every mixed-raster one,
    which is what a "compress to PDF" tool produces.

    Measured 2026-08-03 on `1.WP-PS-SOW-01_SOW`: each page paints TWO image
    XObjects — a pale JPEG background and a JBIG2 layer carrying the text. The
    consequences were, in order:

      - pdf.js could not initialise its JBIG2 decoder, so the text layer never
        resolved. `harvestPdf` reported 40 of 80 images "unresolved" and returned
        backgrounds only. Fixed in `pdfjs-runtime.ts` — 0 unresolved now
      - even decoded, that layer is RGBA with the text in the ALPHA channel and
        RGB black throughout. Encoded to JPEG on its own it is a SOLID BLACK
        PAGE, which is verbatim what the other SOW's transcription reported:
        "almost entirely black or not properly scanned"

    Harvesting cannot fix the second problem, because the page is only correct
    when its layers are COMPOSITED — which is what rendering does and what a
    list of XObjects cannot express. Rendered, the same page goes from 0.50% ink
    to 7.90%.

    The cost is a canvas and some CPU. The benefit is 55 pages of this corpus
    that were transcribed as blank paper, and paid for.
  */
  const { pdfjs, docParams } = await loadPdfjs();
  const { createCanvas } = await import("@napi-rs/canvas");
  const sharp = (await import("sharp")).default;

  /*
    LISTEN FOR DECODE FAILURES rather than silencing them. `verbosity: 0` is what
    let the original bug run for a whole corpus: a page whose every image failed
    to decode renders white and looks exactly like a page with nothing on it.
  */
  const decodeFailed = new Set<number>();
  let renderingPage = 0;
  const realWarn = console.warn;
  let saidWasmNote = false;
  console.warn = (...a: unknown[]) => {
    const line = a.map(String).join(" ");
    if (/unable to decode image|Jbig2Error|JpxError/i.test(line)) { decodeFailed.add(renderingPage); return; }
    /*
      "Unable to load wasm data" reads like a failure and is not one: streaming
      instantiation does not work under Node, pdf.js falls back to its
      JavaScript decoder, and the image decodes correctly. Measured — the page
      renders at 6.32% ink either way. Said once, in words an operator can act
      on, rather than repeated per document in words that suggest breakage.
    */
    if (/instantiateWasm|Unable to load wasm data/i.test(line)) {
      if (!saidWasmNote) {
        saidWasmNote = true;
        realWarn("   (pdf.js is using its JavaScript JBIG2 decoder — the wasm build does not stream under Node. Output is identical, decoding is slower.)");
      }
      return;
    }
    realWarn(...a);
  };

  const pages: { pageIndex: number; bytes: Uint8Array; width: number; height: number }[] = [];
  const skipped: string[] = [];
  let pageCount = 0;

  try {
    const doc = await pdfjs.getDocument({ data: bytes, useSystemFonts: true, ...docParams }).promise;
    pageCount = doc.numPages;

    for (let n = 1; n <= Math.min(pageCount, LIMIT); n++) {
      renderingPage = n;
      try {
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: LONG_EDGE / Math.max(base.width, base.height) });
        const w = Math.ceil(viewport.width), h = Math.ceil(viewport.height);

        const canvas = createCanvas(w, h);
        const ctx = canvas.getContext("2d");
        /*
          White first. A transparent canvas encodes to BLACK in JPEG, which has
          no alpha — and a black page is what the model described last time.
        */
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, w, h);
        await page.render({ canvas: canvas as never, canvasContext: ctx as never, viewport }).promise;

        /*
          REFUSE TO BUY A PAGE WE KNOW IS INCOMPLETE. A decode failure means part
          of this page is missing, and paying a vision model to describe what
          survived is exactly how 55 chunks of "the image appears to be mostly
          blank" entered the index.
        */
        if (decodeFailed.has(n)) {
          skipped.push(`page ${n}: an image failed to decode — not sent`);
          continue;
        }

        /*
          AND REFUSE TO BUY A BLANK ONE. Two signals, as in `render-canary`:
          either alone has a blind spot. This is the guard that would have
          stopped the original spend even without the decode check.
        */
        const px = ctx.getImageData(0, 0, w, h).data;
        let ink = 0, tot = 0, sum = 0, sumSq = 0;
        for (let q = 0; q < px.length; q += 16) {
          const l = 0.2126 * px[q] + 0.7152 * px[q + 1] + 0.0722 * px[q + 2];
          sum += l; sumSq += l * l; tot++;
          if (l < 250) ink++;
        }
        const mean = sum / tot;
        const sd = Math.sqrt(Math.max(0, sumSq / tot - mean * mean));
        if (ink / tot < INK_MIN || sd < SD_MIN) {
          skipped.push(`page ${n}: renders blank (ink ${(ink / tot * 100).toFixed(2)}%, sd ${sd.toFixed(1)}) — not sent`);
          continue;
        }

        const encoded = await sharp(canvas.toBuffer("image/png")).jpeg({ quality: 85 }).toBuffer();
        pages.push({ pageIndex: n - 1, bytes: new Uint8Array(encoded), width: w, height: h });

        /*
          Ink is reported on a dry run because it is the one number that
          distinguishes a correct render from the bug this replaced. Both pass
          the blank guard: the broken harvest produced 0.50%, a properly
          composited page produces about 6%. A price with no ink figure beside it
          would have looked completely healthy on the day 55 pages were wasted.
        */
        if (DRY) console.log(`     page ${n}: ${w}x${h}  ink ${(ink / tot * 100).toFixed(2)}%  sd ${sd.toFixed(1)}`);
      } catch (e) {
        skipped.push(`page ${n}: ${(e as Error).message.slice(0, 60)}`);
      }
    }
  } finally {
    console.warn = realWarn;
  }

  /*
    Named, never silent. A page this script declined to buy is a page with no
    transcription, and "we skipped it" must not look like "there was nothing
    there".
  */
  for (const line of skipped) console.log(`   ! ${line}`);

  const estimate = pages.reduce((n, p) => n + estimateOcrUsd(p.width, p.height, PRICE), 0);
  grandPages += pages.length;
  grandEstimate += estimate;

  console.log(`   ${pages.length} page image(s) rendered${skipped.length ? `, ${skipped.length} not sent` : ""}  ~$${estimate.toFixed(3)}`);

  if (DRY || !pages.length) continue;

  await c.query("begin");
  try {
    await c.query("set local role authenticated");
    await c.query("select set_config($1,$2,true)", [
      "request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);

    const { result, chunks } = await ocrDocument({
      supabase: rpcShim(), documentId: d.id, orgId: d.org_id, projectId: d.project_id,
      pages, modelId, price: PRICE, store: store ?? undefined,
    });

    if (chunks.length) {
      const { error } = await c.query(
        "select write_document_chunks(p_document_id => $1, p_chunks => $2, p_extractor => $3, p_extractor_version => $4, p_status => $5, p_page_count => $6, p_has_text_layer => $7)",
        /*
          `pageCount`, NOT `pages.length`. The latter counts IMAGES, and a scanned
          page can carry more than one image XObject — `4.WP-PS-SOW-01` carries
          two, so this wrote 42 for a 21-page document. The corrupted value then
          made `page-gate-checks` report the document as half untranscribed, and
          re-buying it to fix a problem that did not exist cost $0.0851.
        */
        [d.id, JSON.stringify(chunks), "vision_ocr", "v1", "chunked", pageCount, false],
      ).then(() => ({ error: null })).catch((e) => ({ error: e as Error }));
      if (error) console.log(`   write failed: ${error.message.slice(0, 80)}`);
    }

    await c.query("commit");
    grandSpent += result.usdSpent;
    grandChunks += chunks.length;
    grandIllegible += result.illegible;
    console.log(`   transcribed ${result.transcribed}/${pages.length}` +
      (result.reused ? `, ${result.reused} reused free` : "") + `, ${chunks.length} chunk(s), ` +
      `${result.illegible} illegible marker(s), $${result.usdSpent.toFixed(4)}` +
      (result.spendReason ? `  [stopped: ${result.spendReason}]` : ""));
    for (const e of result.errors.slice(0, 3)) console.log(`   ! ${e.slice(0, 92)}`);
  } catch (e) {
    await c.query("rollback");
    console.log(`   FAILED, rolled back: ${(e as Error).message.slice(0, 90)}`);
  }
}

console.log("");
if (DRY) {
  console.log(`DRY RUN — nothing sent, nothing written.`);
  console.log(`${grandPages} page(s) would cost about $${grandEstimate.toFixed(3)} at Haiku 4.5 list price.`);
  console.log(`(Priced with the Haiku constant. Another selection prices differently.)`);
  console.log(`Azure Document Intelligence would be about $${(grandPages * 0.01).toFixed(2)} for the same pages.`);
  console.log(`\nRun without --dry to transcribe.`);
} else {
  console.log(`${grandPages} page(s) transcribed · ${grandChunks} chunk(s) written · ${grandIllegible} illegible marker(s)`);
  console.log(`spent $${grandSpent.toFixed(4)} (estimated $${grandEstimate.toFixed(3)})`);
  console.log(`\nEvery chunk is citable = false. These pages inform an answer; they are never quoted.`);
}

await c.end();
