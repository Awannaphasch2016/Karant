#!/usr/bin/env node
/**
 * Caption the corpus's embedded images.
 *
 *   npm run caption:run -- --dry
 *   npm run caption:run
 *
 * ---------------------------------------------------------------------------
 * OOXML ONLY, AND THAT IS THE WHOLE REASON THIS CAN RUN WITHOUT AZURE
 * ---------------------------------------------------------------------------
 *
 * PHASE-1 §7 step 9 forbids lifting the one-image-per-page PDF XObject, and its
 * stated reason is geometry: *"the image sits at y-offset 502.4 under a clip
 * path, so XObject-derived bboxes are wrong by more than half a page."* A
 * caption anchored to the wrong half of a page is worse than no caption.
 *
 * **None of that applies to OOXML.** `.docx`, `.xlsx` and `.pptx` store images
 * as discrete files under `word/media/`, `xl/media/` and `ppt/media/`. They are
 * whole images, not clipped placements, and the anchor is the zip entry path —
 * exact, resolvable, and nothing to do with page coordinates.
 *
 * So this captions OOXML media and skips PDF XObjects entirely. Captions for
 * figures inside PDFs still need Azure `output=figures`, and that box stays
 * open.
 *
 * ---------------------------------------------------------------------------
 * A CAPTION IS NOT A QUOTATION
 * ---------------------------------------------------------------------------
 *
 * Every chunk written here is `citable = false`. A caption is the model's
 * description of a picture, not words the document contains — quoting one as
 * though the document said it would be a fabrication, in the same way a
 * transcription is. It makes the image FINDABLE; it is never evidence.
 */
import { createHash, createHmac } from "node:crypto";
import pg from "pg";
import "./load-env.mjs";
import { harvestOoxml } from "../src/lib/ingest/images/harvest.ts";
import { runCascade } from "../src/lib/ingest/images/cascade.ts";
import { captionDocumentImages } from "../src/lib/ingest/images/caption-run.ts";
import { estimateCaptionUsd } from "../src/lib/ingest/images/caption.ts";
import { COMPONENTS_BY_ID, MODELS_BY_ID } from "../src/lib/ai/catalogue.ts";
import { prepareChunkText, hasThai } from "../src/lib/ingest/normalise.ts";
import type { ChunkRow } from "../src/lib/ingest/extract.ts";

const DRY = process.argv.includes("--dry");
const MAX_PER_DOC = Number(process.argv.find((a) => a.startsWith("--max="))?.split("=")[1] ?? Infinity);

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

const component = COMPONENTS_BY_ID.get("vision_caption");

const c = new pg.Client({ connectionString: URL_ });
await c.connect();

/*
  THE ORG'S CHOICE, NOT THE CATALOGUE DEFAULT.

  0006 splits these deliberately: the catalogue is compile-time data, and which
  model an org points a component at is TENANT data in `ai_settings`. Reading
  only the catalogue default ignored an admin's decision entirely — this script
  tried to call Anthropic directly and failed on every image with
  `ANTHROPIC_API_KEY must be set`, while the org had selected the OpenRouter
  route through the admin UI and acknowledged the disclosure to do it.

  Falls back to the catalogue default when the org has expressed no preference,
  exactly as `resolveModel()` does for every other caller.
*/
const { rows: [saved] } = await c.query(
  `select s.model_id from ai_settings s
     join org_members m on m.org_id = s.org_id
    where s.component_id = 'vision_caption'
    order by role_rank(m.role) desc limit 1`);

const modelId = saved?.model_id ?? component?.defaultModelId ?? "openrouter-claude-haiku-4-5";
const model = MODELS_BY_ID.get(modelId);

/*
  RESUMABLE BY DEFAULT.

  A document that already has caption chunks is skipped, because re-running
  would call the model again for every image in it. The idempotency key stops
  the LEDGER double-counting; it does not stop the vendor being paid twice —
  measured the hard way when this run was killed halfway and the obvious retry
  would have re-bought 15 documents' worth of captions.

  `--recaption` overrides it, for when the prompt or the model has changed.
*/
const RECAPTION = process.argv.includes("--recaption");

const { rows: docs } = await c.query(`
  select id, org_id, project_id, filename, storage_key
    from documents
   where mime like '%openxmlformats%' and storage_key is not null
     ${RECAPTION ? "" : `and not exists (
       select 1 from chunks k
        where k.document_id = documents.id
          and coalesce(k.anchor->>'caption','false') = 'true')`}
   order by filename`);

const { rows: [me] } = await c.query(
  "select m.user_id from org_members m order by role_rank(m.role) desc limit 1");

console.log(`\nKarant — captioning embedded images`);
console.log(`model: ${model?.label ?? modelId}${saved ? "  (org setting)" : "  (catalogue default)"}`);
console.log(`${docs.length} OOXML document(s). PDF XObjects are SKIPPED — their bboxes are unusable.\n`);

function rpcShim() {
  return {
    rpc: async (name: string, params: Record<string, unknown> = {}) => {
      const keys = Object.keys(params).filter((k) => params[k] !== undefined);
      const args = keys.map((k, i) => `${k} => $${i + 1}`).join(", ");
      try {
        const r = await c.query(`select * from ${name}(${args})`, keys.map((k) => params[k]));
        return { data: r.rows, error: null };
      } catch (e) { return { data: null, error: { message: (e as Error).message } }; }
    },
  } as never;
}

let grandCandidates = 0, grandSurvivors = 0, grandCaptioned = 0, grandEmpty = 0, grandSpent = 0, grandEstimate = 0;

for (const d of docs) {
  const req = signGet(d.storage_key);
  let blob: Blob;
  try {
    const res = await fetch(req.url, { headers: req.headers });
    if (!res.ok) continue;
    blob = await res.blob();
  } catch { continue; }

  const images = (await harvestOoxml(blob, d.id)).slice(0, MAX_PER_DOC);
  if (!images.length) continue;

  /*
    FILTER FIRST. `captionDocumentImages` runs the cascade itself, but the dry
    run needs the survivor count to price the work — so it is run here too and
    the numbers agree because it is the same function with the same thresholds.
  */
  const cascade = await runCascade(images);
  const survivors = cascade.decisions.filter((x) => x.keep);
  const estimate = survivors.reduce(
    (n, s) => n + estimateCaptionUsd(s.width ?? 1280, s.height ?? 1280), 0);

  grandCandidates += images.length;
  grandSurvivors += survivors.length;
  grandEstimate += estimate;

  console.log(`${d.filename.slice(0, 48)}`);
  console.log(`   ${images.length} image(s) -> ${survivors.length} survivor(s)  ~$${estimate.toFixed(4)}`);

  if (DRY || !survivors.length) continue;

  await c.query("begin");
  try {
    await c.query("set local role authenticated");
    await c.query("select set_config($1,$2,true)", [
      "request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);

    const run = await captionDocumentImages({
      supabase: rpcShim(), documentId: d.id, orgId: d.org_id,
      projectId: d.project_id, images, modelId,
    });

    grandCaptioned += run.captioned;
    grandEmpty += run.emptyContent;
    grandSpent += run.usdSpent;

    /*
      Written through `append_caption_chunks` (0029), not directly and not
      through `write_document_chunks`.

      Directly is impossible: 0008 removed the blanket grants and
      `authenticated` holds SELECT on `chunks` — measured, `permission denied
      for table chunks`. And `write_document_chunks` is delete-then-insert for
      the WHOLE document, which would erase every text chunk this file has.

      0029 replaces captions and leaves text alone, and stamps `citable = false`
      itself rather than trusting what is passed.
    */
    const rows = run.captions.map((cap) => {
      const origin = images.find((i) => i.id === cap.id)?.origin ?? cap.id;
      const prepared = prepareChunkText(cap.caption);
      return {
        text: prepared.text,
        text_seg: prepared.textSeg,
        lang: hasThai(prepared.text) ? "th" : "en",
        anchor: {
          kind: "image",
          // The zip entry path: exact, resolvable, nothing to do with page
          // coordinates — which is why OOXML can be captioned and a PDF
          // XObject cannot.
          media_path: origin,
          model: modelId,
        },
        char_length: prepared.charLength,
      };
    });

    let written = 0;
    if (rows.length) {
      const { rows: [w] } = await c.query(
        "select append_caption_chunks($1, $2) n", [d.id, JSON.stringify(rows)]);
      written = Number(w.n);
    }

    await c.query("commit");
    console.log(`   captioned ${run.captioned}, ${run.emptyContent} said NO_CONTENT, ` +
      `${written} chunk(s) stored, $${run.usdSpent.toFixed(4)}` +
      (run.spendReason ? `  [stopped: ${run.spendReason}]` : ""));
    for (const e of run.errors.slice(0, 4)) console.log(`   ! ${e.slice(0, 110)}`);
  } catch (e) {
    await c.query("rollback");
    console.log(`   FAILED, rolled back: ${(e as Error).message.slice(0, 90)}`);
  }
}

console.log("");
if (DRY) {
  console.log(`DRY RUN — nothing sent, nothing written.`);
  console.log(`${grandCandidates} image(s) -> ${grandSurvivors} survivor(s) after the free cascade`);
  console.log(`about $${grandEstimate.toFixed(3)} at ${model?.label ?? modelId} list price.`);
  console.log(`\nRun without --dry to caption.`);
} else {
  console.log(`${grandCandidates} image(s) -> ${grandSurvivors} survivor(s) -> ${grandCaptioned} caption(s)`);
  console.log(`${grandEmpty} reported no meaningful content. spent $${grandSpent.toFixed(4)}`);
  console.log(`\nEvery caption is citable = false. A caption describes a picture; it is not evidence.`);
}

await c.end();
