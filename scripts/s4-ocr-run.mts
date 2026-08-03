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
 * `--dry` harvests the page images, prices the run and stops. Nothing is sent
 * and nothing is written. Run it, read the number, then run without the flag.
 */
import { createHash, createHmac } from "node:crypto";
import pg from "pg";
import "./load-env.mjs";
import { harvestPdf } from "../src/lib/ingest/images/harvest.ts";
import { ocrDocument } from "../src/lib/ingest/ocr/ocr-run.ts";
import { estimateOcrUsd } from "../src/lib/ingest/ocr/vision-ocr.ts";
import { resolveModel } from "../src/lib/ai/catalogue.ts";
import { makeR2Store } from "./r2-store.mts";

const DRY = process.argv.includes("--dry");
const LIMIT = Number(process.argv.find((a) => a.startsWith("--pages="))?.split("=")[1] ?? Infinity);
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
const secret = process.env.R2_SECRET_ACCESS_KEY, bucket = process.env.R2_BUCKET_NAME;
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
    For a scan-only PDF the page IS a single full-page image, so harvesting the
    XObjects gives the page images directly — no renderer, no canvas.
  */
  const { images, unresolved, pageCount } = await harvestPdf(bytes, d.id);
  /*
    ENCODE THE RAW PIXELS. This is not optional and it was missed once.

    `harvestPdf` returns pdf.js's RAW pixel buffers — the cascade measurement
    computes its facts straight from them, which is why the encode was removed.
    A vision model cannot: it needs an actual PNG or JPEG, and sending raw bytes
    labelled `image/png` produced a 400 from the provider on every page.

    JPEG at quality 85, downscaled to 1600 on the long edge. Full-resolution
    PNG is several times the bytes for no legibility gain on a scanned page, and
    the model bills on pixels either way.
  */
  const sharp = (await import("sharp")).default;
  const raws = images
    .filter((i) => i.raw)
    .sort((a, b) => a.pageIndex - b.pageIndex)
    .slice(0, LIMIT);

  const pages: { pageIndex: number; bytes: Uint8Array; width: number; height: number }[] = [];
  for (const i of raws) {
    try {
      const encoded = await sharp(Buffer.from(i.bytes), {
        raw: { width: i.raw!.width, height: i.raw!.height, channels: i.raw!.channels },
      }).resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 85 }).toBuffer();
      const meta = await sharp(encoded).metadata();
      pages.push({
        pageIndex: i.pageIndex,
        bytes: new Uint8Array(encoded),
        width: meta.width ?? i.raw!.width,
        height: meta.height ?? i.raw!.height,
      });
    } catch (e) {
      console.log(`   ! page ${i.pageIndex + 1} could not be encoded: ${(e as Error).message.slice(0, 60)}`);
    }
  }

  const estimate = pages.reduce((n, p) => n + estimateOcrUsd(p.width, p.height, PRICE), 0);
  grandPages += pages.length;
  grandEstimate += estimate;

  console.log(`   ${pages.length} page image(s)${unresolved ? `, ${unresolved} XObject(s) pdf.js had not parsed` : ""}  ~$${estimate.toFixed(3)}`);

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
