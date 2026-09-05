#!/usr/bin/env node
/**
 * Ingest the REAL corpus, so S3's measurements are measurements.
 *
 *   node scripts/s3-ingest-corpus.mjs <dir> [<dir> …]
 *
 * SPRINTS.md S3: "A 56-file project reaches queryable from text-layer content —
 * publish the real number, per-file and per-project, not the aspirational ~90 s."
 *
 * Uploads each file to R2 and records it as `pending`. Extraction is then the
 * drain route's job, exactly as it is for a browser upload — this script is a
 * stand-in for the browser's hashing and PUT, nothing more, so what gets
 * measured afterwards is the real pipeline.
 *
 * One file at a time, deliberately. 334 MB across 61 files is not something to
 * hold in memory at once.
 */
import { createHash, createHmac } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join, basename, extname } from "node:path";
import pg from "pg";
import "./load-env.mjs";

const dirs = process.argv.slice(2);
if (!dirs.length) {
  console.error("usage: node scripts/s3-ingest-corpus.mjs <dir> [<dir> …]");
  process.exit(1);
}

const acct = process.env.R2_ACCOUNT_ID, ak = process.env.R2_ACCESS_KEY_ID;
const secret = process.env.R2_SECRET_ACCESS_KEY, bucket = process.env.R2_BUCKET_DOCUMENTS;
const host = `${acct}.r2.cloudflarestorage.com`;

function signPut(key, payload) {
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const hash = createHash("sha256").update(payload).digest("hex");
  const path = `/${bucket}/${key}`;
  const canonical = ["PUT", path, "", `host:${host}`, `x-amz-content-sha256:${hash}`,
    `x-amz-date:${amzDate}`, "", "host;x-amz-content-sha256;x-amz-date", hash].join("\n");
  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope,
    createHash("sha256").update(canonical).digest("hex")].join("\n");
  const h = (k, d) => createHmac("sha256", k).update(d).digest();
  const sk = h(h(h(h(`AWS4${secret}`, dateStamp), "auto"), "s3"), "aws4_request");
  const sig = createHmac("sha256", sk).update(toSign).digest("hex");
  return { url: `https://${host}${path}`, headers: {
    "x-amz-date": amzDate, "x-amz-content-sha256": hash,
    Authorization: `AWS4-HMAC-SHA256 Credential=${ak}/${scope}, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${sig}` } };
}

const MIME = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".zip": "application/zip",
};

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(p));
    else out.push(p);
  }
  return out;
}

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();
const { rows: proj } = await c.query("select id, org_id, name from projects order by created_at limit 1");
if (!proj.length) { console.error("No project exists. Create one in the app first."); process.exit(1); }
const { id: projectId, org_id: orgId, name: projectName } = proj[0];
console.log(`ingesting into project "${projectName}"\n`);

let files = [];
for (const d of dirs) files.push(...await walk(d));
console.log(`${files.length} file(s) found\n`);

const seen = new Map();          // sha -> first filename, to measure dedupe
let uploaded = 0, deduped = 0, skipped = 0, bytes = 0;
const t0 = Date.now();

for (const path of files) {
  const ext = extname(path).toLowerCase();
  const name = basename(path);

  /*
    The archive is expanded HERE rather than stored whole, using the same
    module the browser uses. PHASE-1: the GIT `OneDrive_1_…zip` is a verified
    100% duplicate of the tree extracted beside it, so this is also the case
    that proves dedupe on the real corpus.
  */
  if (ext === ".zip") {
    const { readZipEntries, extractZipEntry } = await import("../src/lib/ingest/zip.ts");
    const { openAsBlob } = await import("node:fs");
    const blob = await openAsBlob(path);
    let entries;
    try { entries = await readZipEntries(blob); }
    catch (e) { console.log(`  SKIP  ${name} — ${e.message.slice(0, 60)}`); skipped++; continue; }

    console.log(`  ZIP   ${name} -> ${entries.length} entr(ies)`);
    for (const entry of entries) {
      const buf = Buffer.from(await (await extractZipEntry(blob, entry)).arrayBuffer());
      await store(entry.path, buf, MIME[extname(entry.path).toLowerCase()] ?? "application/octet-stream");
    }
    continue;
  }

  if (!MIME[ext]) { skipped++; continue; }
  await store(name, readFileSync(path), MIME[ext]);
}

async function store(filename, buf, mime) {
  const sha = createHash("sha256").update(buf).digest("hex");
  if (seen.has(sha)) {
    console.log(`  DUP   ${filename.slice(0, 52)}  = ${seen.get(sha).slice(0, 30)}`);
    deduped++;
    return;
  }
  seen.set(sha, filename);

  const key = `${orgId}/${sha}`;
  const req = signPut(key, buf);
  const res = await fetch(req.url, { method: "PUT", headers: req.headers, body: buf });
  if (!res.ok) { console.log(`  FAIL  ${filename} — R2 ${res.status}`); skipped++; return; }

  const { rowCount } = await c.query(
    `insert into documents (org_id, project_id, source_type, sha256, storage_key,
                            filename, mime, size_bytes, status)
     values ($1,$2,'file',$3,$4,$5,$6,$7,'pending')
     on conflict (org_id, sha256) do nothing`,
    [orgId, projectId, sha, key, filename, mime, buf.length]);

  if (rowCount === 0) { deduped++; console.log(`  DUP   ${filename.slice(0, 52)}  (already held)`); return; }
  uploaded++;
  bytes += buf.length;
  console.log(`  ok    ${filename.slice(0, 52).padEnd(52)} ${(buf.length / 1048576).toFixed(2)} MB`);
}

console.log(`\n${uploaded} uploaded · ${deduped} deduped · ${skipped} skipped`);
console.log(`${(bytes / 1048576).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`unique by content: ${seen.size}`);
console.log(`\nNow drain: POST /api/ingest/drain  {"projectId":"${projectId}"}`);
await c.end();
