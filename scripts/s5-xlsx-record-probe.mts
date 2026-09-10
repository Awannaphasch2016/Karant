import { createHash, createHmac } from "node:crypto";
import pg from "pg";
import { extractXlsx } from "../src/lib/ingest/xlsx.ts";
import { findHeaderRow, recordsFromSheet } from "../src/lib/ingest/xlsx-records.ts";

/**
 * What a citation on an `.xlsx` actually SAYS, against the real workbook.
 *
 * ---------------------------------------------------------------------------
 * WHY A PROBE AND NOT A FIXTURE
 * ---------------------------------------------------------------------------
 *
 * S5 asks that clicking a citation on a spreadsheet shows a resolved record —
 * requirement id, module, header path — rather than a cell reference. The values
 * were right and the LABELS were wrong: `Signed`, `E`, `C` where the true header
 * names belong. A hand-written fixture would have encoded whatever shape I
 * imagined, and the shape is the whole defect — this workbook puts its records
 * in `B11:H34`, so the header is not the row above the first record.
 *
 * So this reads the file the corpus was built from, out of R2, and prints what a
 * reader would see. Read-only: it writes nothing and re-ingests nothing.
 *
 *   node --env-file=.env.local scripts/s5-xlsx-record-probe.mts [--sheet=NAME]
 */

const acct = process.env.R2_ACCOUNT_ID;
const ak = process.env.R2_ACCESS_KEY_ID;
const secret = process.env.R2_SECRET_ACCESS_KEY;
const bucket = process.env.R2_BUCKET_DOCUMENTS;
if (!acct || !ak || !secret || !bucket) {
  console.error("\nR2 credentials are not set. This probe reads the real workbook; it cannot run without them.\n");
  process.exit(1);
}
const host = `${acct}.r2.cloudflarestorage.com`;

/** SigV4 for a GET, mirroring `s3-ingest-corpus.mjs`'s PUT. */
function signGet(key: string) {
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const empty = createHash("sha256").update("").digest("hex");
  const path = `/${bucket}/${key}`;
  const canonical = ["GET", path, "", `host:${host}`, `x-amz-content-sha256:${empty}`,
    `x-amz-date:${amzDate}`, "", "host;x-amz-content-sha256;x-amz-date", empty].join("\n");
  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope,
    createHash("sha256").update(canonical).digest("hex")].join("\n");
  const h = (k: string | Buffer, d: string) => createHmac("sha256", k).update(d).digest();
  const sk = h(h(h(h(`AWS4${secret}`, dateStamp), "auto"), "s3"), "aws4_request");
  const sig = createHmac("sha256", sk).update(toSign).digest("hex");
  return {
    url: `https://${host}${path}`,
    headers: {
      "x-amz-date": amzDate,
      "x-amz-content-sha256": empty,
      Authorization: `AWS4-HMAC-SHA256 Credential=${ak}/${scope}, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${sig}`,
    },
  };
}

const wantSheet = process.argv.find((a) => a.startsWith("--sheet="))?.split("=")[1] ?? "";
const wantFile = process.argv.find((a) => a.startsWith("--file="))?.split("=")[1] ?? "Traceab";

/*
  `--all` sweeps every workbook in the corpus instead of opening one.

  A fix verified on the sheet that motivated it has been verified on the sheet
  that motivated it. The header-band rule consumes a row that used to become a
  record, so the risk it carries is the mirror of the bug: eating real data on a
  sheet whose second row is not a header. Only the corpus can say.
*/
const sweepAll = process.argv.includes("--all");

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();
const { rows } = await c.query(
  sweepAll
    ? "select id, filename, storage_key from documents where filename ilike '%.xlsx' order by filename"
    : "select id, filename, storage_key from documents where filename ilike $1 order by filename limit 1",
  sweepAll ? [] : [`%${wantFile}%`],
);
await c.end();

if (sweepAll) {
  let sheets = 0, records = 0, bareFields = 0, totalFields = 0, bareRecords = 0, failed = 0;
  console.log(`\nKarant — xlsx record labels across ${rows.length} workbook(s)\n`);
  for (const d of rows) {
    let ss;
    try {
      const rq = signGet(d.storage_key);
      const rs = await fetch(rq.url, { headers: rq.headers });
      if (!rs.ok) throw new Error(`HTTP ${rs.status}`);
      ss = await extractXlsx(await rs.blob());
    } catch (err) {
      failed++;
      console.log(`  \x1b[31mSKIP\x1b[0m ${d.filename} — ${err instanceof Error ? err.message : err}`);
      continue;
    }
    let fileRecords = 0, fileBare = 0;
    for (const sheet of ss) {
      sheets++;
      for (const rec of recordsFromSheet(sheet, 5000)) {
        records++; fileRecords++;
        /* `--labels` dumps an identity line per record so two runs can be diffed. */
        if (process.argv.includes("--labels")) {
          console.log(`LBL	${d.filename}	${sheet.name}	${rec.cellRange}	${rec.recordLabel.replace(/\s+/g, " ").slice(0, 60)}	section=${(rec.section ?? "").replace(/\s+/g, " ").slice(0, 40)}`);
        }
        const bare = rec.fields.filter((f) => /^[A-Z]{1,3}$/.test(f.headerPath.join(" > ")));
        bareFields += bare.length;
        totalFields += rec.fields.length;
        if (rec.fields.length && bare.length > rec.fields.length / 2) { bareRecords++; fileBare++; }
      }
    }
    const flag = fileBare ? `\x1b[31m${fileBare} bare\x1b[0m` : "\x1b[32mok\x1b[0m";
    console.log(`  ${String(fileRecords).padStart(5)} record(s)  ${flag.padEnd(20)} ${d.filename}`);
  }
  const pct = records ? ((bareRecords / records) * 100).toFixed(1) : "0.0";
  console.log(`\n  ${rows.length} workbook(s) · ${sheets} sheet(s) · ${records} record(s) · ${totalFields} field(s)`);
  console.log(`  ${bareRecords} record(s) (${pct}%) carry mostly bare column letters · ${bareFields} bare field(s)`);
  if (failed) console.log(`  ${failed} workbook(s) could not be read`);
  console.log("");
  process.exit(0);
}
if (!rows.length) {
  console.error(`\nNo document matching "${wantFile}".\n`);
  process.exit(1);
}
const doc = rows[0];
console.log(`\nKarant — xlsx record labels\n\n  file : ${doc.filename}\n  key  : ${doc.storage_key}\n`);

const req = signGet(doc.storage_key);
const res = await fetch(req.url, { headers: req.headers });
if (!res.ok) {
  console.error(`\nR2 returned HTTP ${res.status}: ${(await res.text()).slice(0, 300)}\n`);
  process.exit(1);
}
const blob = await res.blob();
const sheets = await extractXlsx(blob);

console.log(`  ${sheets.length} sheet(s): ${sheets.map((s) => s.name).join(" · ")}\n`);

for (const sheet of sheets) {
  if (wantSheet && sheet.name !== wantSheet) continue;

  const header = findHeaderRow(sheet);
  const records = recordsFromSheet(sheet, 5000);
  console.log(`\x1b[1m  ${sheet.name}\x1b[0m`);
  console.log(`    grid        : rows 1–${sheet.maxRow}, cols 1–${sheet.maxCol}, ${sheet.nonEmpty} non-empty`);
  console.log(`    headerRow   : ${header}`);
  console.log(`    records     : ${records.length}`);

  /*
    The first record is the one the box quotes, and the labels are the point.
    A bare column letter or a header that is not a header is the defect: a reader
    seeing "Signed: UC-EEC001-207" is being told something false.
  */
  /*
    THE GRID, AROUND THE HEADER. Printed because the defect is a SHAPE, and no
    amount of reading the algorithm tells you what shape this workbook is. Rows
    are shown with their real numbers so a claim about "the row above" can be
    checked rather than assumed.
  */
  const from = Math.max(1, header - 3);
  const to = Math.min(sheet.maxRow, header + 5);
  console.log(`    grid rows ${from}–${to}:`);
  for (let r = from; r <= to; r++) {
    const cells = sheet.grid.get(r);
    const line: string[] = [];
    for (let col = 1; col <= sheet.maxCol; col++) {
      line.push((cells?.get(col) ?? "").replace(/\s+/g, " ").slice(0, 18));
    }
    const mark = r === header ? " \x1b[33m<- headerRow\x1b[0m" : "";
    console.log(`      ${String(r).padStart(3)} | ${line.map((x) => x.padEnd(18)).join("| ")}${mark}`);
  }
  console.log("");

  records.slice(0, 3).forEach((rec, i) => {
    console.log(`    record ${i + 1}: label=${JSON.stringify(rec.recordLabel)} range=${rec.cellRange}`);
  });
  console.log("");

  /* `--record=N` picks which one to open, 1-based. The first is often a header
     row the detector mistook for data, and the interesting one is a real row. */
  const pick = Number(process.argv.find((a) => a.startsWith("--record="))?.split("=")[1] ?? 1);
  const first = records[pick - 1];
  if (!first) { console.log("    (no records)\n"); continue; }

  const label = (f: (typeof first.fields)[number]) => f.headerPath.join(" > ");

  console.log(`    record      : ${first.recordLabel || "(none)"}`);
  console.log(`    headerPath  : ${first.headerPath.join(" > ") || "(none)"}`);
  console.log(`    provenance  : ${sheet.name}!${first.cellRange}`);
  console.log("    fields      :");
  for (const f of first.fields) {
    const bare = /^[A-Z]{1,3}$/.test(label(f));
    const mark = bare ? " \x1b[31m<- bare column letter\x1b[0m" : "";
    console.log(`        ${label(f).padEnd(24)} -> ${String(f.value).replace(/\s+/g, " ").slice(0, 56)}${mark}`);
  }

  const bareCount = first.fields.filter((f) => /^[A-Z]{1,3}$/.test(label(f))).length;
  console.log(
    bareCount === 0
      ? "\n    \x1b[32mno bare column letters — every field carries a real header\x1b[0m\n"
      : `\n    \x1b[31m${bareCount} field(s) labelled with a bare column letter\x1b[0m\n`,
  );
}
