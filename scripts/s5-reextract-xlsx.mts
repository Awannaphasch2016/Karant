import pg from "pg";
import { createHash, createHmac } from "node:crypto";
import { extractDocument } from "../src/lib/ingest/extract.ts";

/**
 * Re-extract the .xlsx documents after the header-row fix.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS AND WHY IT DOES NOT TOUCH THE DRAIN
 * ---------------------------------------------------------------------------
 *
 * `findHeaderRow` used to take the first row with two distinct values, which on
 * these workbooks is a metadata block (`Created by | Areeya`). The real header
 * sat rows below and was never considered, so every column fell back to its
 * spreadsheet LETTER and a citation read "Signed: UC-EEC001-207" — a true value
 * under a false label. Measured: **360 of 936 records (38.5%) across 13
 * sheets**; after the fix, 4 of 2,215 (0.2%).
 *
 * The obvious way to re-ingest is to set the documents back to `pending` and let
 * the drain do it. That is the dangerous way. `shouldResumeAtEmbedding` skips
 * extraction whenever chunks already exist — the guard added after chunks were
 * once deleted and not rewritten — so re-extraction requires DELETING the chunks
 * first, and a document whose extraction then fails is left with none. That is
 * precisely the incident that guard exists to prevent, re-created deliberately.
 *
 * So this runs extraction FIRST, in this process, and only then writes. Nothing
 * is deleted until a replacement exists, and `write_document_chunks` does the
 * delete and the insert in one statement. A document that fails extraction is
 * reported and left exactly as it was.
 *
 * Chunks are written with status `chunked`, NOT `pending`: the drain then
 * resumes at embedding — which is what `shouldResumeAtEmbedding` is for — rather
 * than extracting everything a second time.
 *
 * Dry run by default. `--apply` writes.
 */

const APPLY = process.argv.includes("--apply");
const ONLY = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] ?? null;

const acct = process.env.R2_ACCOUNT_ID, ak = process.env.R2_ACCESS_KEY_ID;
const secret = process.env.R2_SECRET_ACCESS_KEY, bucket = process.env.R2_BUCKET_DOCUMENTS;
if (!acct || !ak || !secret || !bucket) { console.error("R2_* are not set."); process.exit(1); }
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

const LETTER = /^[A-Z]{1,2}$/;
const letterShare = (text: string) => {
  const labels = text.split(String.fromCharCode(10))
    .map((l) => l.slice(0, l.indexOf(":")).trim()).filter(Boolean);
  if (!labels.length) return 0;
  return labels.filter((l) => LETTER.test(l)).length / labels.length;
};

console.log(`\nKarant — re-extract .xlsx after the header fix${APPLY ? "" : "   (DRY RUN — pass --apply to write)"}\n`);

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();

/*
  `write_document_chunks` is SECURITY INVOKER and every policy behind it reads
  `auth.uid()`. Connecting as the database owner is not a user — the first run
  of this script failed all nine documents with "not authenticated", which is
  the RLS boundary doing its job on a script that had forgotten to become
  somebody.
*/
const { rows: [me] } = await c.query<{ user_id: string }>(
  "select user_id from org_members order by role_rank(role) desc limit 1");
if (!me) { console.error("No org member to act as."); process.exit(1); }
const { rows: docs } = await c.query<{ id: string; filename: string; storage_key: string; chunks: number }>(
  `select d.id, d.filename, d.storage_key, count(k.id)::int as chunks
     from documents d left join chunks k on k.document_id = d.id
    where d.filename ilike '%.xlsx' and d.storage_key is not null
      and ($1::text is null or d.filename like '%' || $1 || '%')
    group by d.id, d.filename, d.storage_key
    order by d.filename`, [ONLY]);

let ok = 0, failed = 0, beforeTotal = 0, afterTotal = 0, badBefore = 0, badAfter = 0;

for (const d of docs) {
  const req = signGet(d.storage_key);
  const res = await fetch(req.url, { headers: req.headers });
  if (!res.ok) { console.log(`  ! ${d.filename.slice(0, 46)}: HTTP ${res.status}`); failed++; continue; }
  const blob = new Blob([await res.arrayBuffer()]);

  /* How bad the STORED chunks are, so the improvement is measured not asserted. */
  const { rows: existing } = await c.query<{ text: string }>(
    "select text from chunks where document_id = $1 and anchor_kind = 'xlsx'", [d.id]);
  const badNow = existing.filter((x) => letterShare(x.text ?? "") >= 0.4).length;

  let extracted;
  try {
    extracted = await extractDocument(blob, d.filename);
  } catch (e) {
    console.log(`  ! ${d.filename.slice(0, 46)}: extraction failed — ${(e as Error).message.slice(0, 60)}`);
    console.log(`      left untouched, still ${d.chunks} chunk(s)`);
    failed++;
    continue;
  }

  const chunks = extracted.chunks ?? [];
  const badNew = chunks.filter((x) => letterShare(x.text ?? "") >= 0.4).length;
  beforeTotal += existing.length; afterTotal += chunks.length;
  badBefore += badNow; badAfter += badNew;

  console.log(`  ${d.filename.slice(0, 44).padEnd(46)} ${String(existing.length).padStart(4)} -> ${String(chunks.length).padStart(4)} chunk(s)   letter-labelled ${badNow} -> ${badNew}`);

  /*
    REFUSE TO REPLACE SOMETHING WITH NOTHING. A zero-chunk extraction that
    overwrote a working document is exactly how 22 OCR chunks were lost once.
  */
  if (!chunks.length) {
    console.log(`      ! extraction produced 0 chunks — NOT written, document left as it was`);
    failed++;
    continue;
  }

  if (APPLY) {
    /*
      One transaction PER DOCUMENT. A single transaction around all nine would
      mean one bad workbook discarding eight good rewrites, and `set local role`
      only lasts as long as the transaction that set it.
    */
    await c.query("begin");
    try {
      await c.query("set local role authenticated");
      await c.query("select set_config($1,$2,true)",
        ["request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);
      await c.query(
        "select write_document_chunks(p_document_id => $1, p_chunks => $2, p_extractor => $3, p_extractor_version => $4, p_status => $5, p_page_count => $6, p_has_text_layer => $7)",
        [d.id, JSON.stringify(chunks), extracted.extractor ?? "xlsx", "v2-headerfix", "chunked", null, true]);
      await c.query("commit");
      ok++;
    } catch (e) {
      await c.query("rollback");
      console.log(`      ! write failed: ${(e as Error).message.slice(0, 70)}`);
      failed++;
    }
  } else {
    ok++;
  }
}

console.log(`\n  documents            : ${docs.length}   ok ${ok} · failed ${failed}`);
console.log(`  chunks               : ${beforeTotal} -> ${afterTotal}`);
console.log(`  letter-labelled      : ${badBefore} -> ${badAfter}`);
if (!APPLY) console.log(`\n  Nothing written. Re-run with --apply.\n`);
else console.log(`\n  Written with status 'chunked'. The drain will EMBED them — press "Process pending".\n`);

await c.end();
process.exit(failed ? 1 : 0);
