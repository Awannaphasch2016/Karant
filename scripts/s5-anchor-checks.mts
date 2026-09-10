import pg from "pg";
import { createHash, createHmac } from "node:crypto";
import { resolveAnchor, xlsxFields, locateSpan, highlightCapability } from "../src/lib/answer/anchor.ts";
import { nfc } from "../src/lib/ingest/normalise.ts";
import { summary } from "./lib/summary.mjs";

/**
 * Anchors: what a citation resolves to, and what a viewer may draw.
 *
 * The live section at the foot is the one that matters most. Everything about
 * exact-span highlighting rests on a single unproven assumption — that
 * `char_start` and `char_end` still address the page text a viewer will extract
 * with pdf.js. If ingest transformed the text after taking those offsets, every
 * highlight would be displaced by a drifting amount and the tests above would
 * all still pass.
 */

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { pass++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { fail++; console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
}

console.log("\nKarant — anchors\n");

// --- 1. a spreadsheet row resolves to a RECORD, not a cell reference -------
{
  const anchor = {
    kind: "xlsx", sheet_id: 3, cell_range: "A19:R19", sheet_name: "External Risk",
    anchor_cell: "A19", header_path: ["Risk Assessment of Project"],
    record_label: "Political Instability",
  };
  const text = [
    "Risk Assessment of Project: Political Instability",
    "Impact: 8",
    "Likelihood: 3",
    "Mitigation: Monitor policy announcements",
  ].join("\n");
  const r = resolveAnchor("xlsx", anchor, text);
  check("an xlsx anchor resolves to a record",
    r.kind === "xlsx" && r.record === "Political Instability" && r.sheet === "External Risk",
    r.kind === "xlsx" ? `${r.sheet} · ${r.record}` : r.kind);
  check("its fields are labelled, not positional",
    r.kind === "xlsx" && r.fields.length === 3 && r.fields[0].label === "Impact",
    r.kind === "xlsx" ? r.fields.map((f) => f.label).join(", ") : "");
  check("the cell range is kept as provenance",
    r.kind === "xlsx" && r.cellRange === "A19:R19", r.kind === "xlsx" ? r.cellRange : "");
}

// --- 2. the noise real workbooks contain -----------------------------------
{
  /*
    Measured on `20.WP-SA-TC-01`: a merged title cell repeats the project name
    across the row, producing eleven identical `X: X` lines in ONE chunk. Left
    in, they are the whole visible record.
  */
  const repeated = "Project GIT Omni Channel: Project GIT Omni Channel";
  const text = [repeated, "Created by: Areeya", repeated, "Created date: xx/xx/xx", repeated,
    "Created by: Areeya"].join("\n");
  const f = xlsxFields(text, null);
  check("a line whose label equals its value is dropped",
    !f.some((x) => x.label === x.value), `${f.length} field(s) kept`);
  check("duplicate pairs collapse",
    f.length === 2, f.map((x) => `${x.label}=${x.value}`).join(", "));
}

// --- 3. values containing colons survive -----------------------------------
{
  const f = xlsxFields("Expected result: system saves at 10:30 and shows the list", null);
  check("only the FIRST colon splits a field",
    f.length === 1 && f[0].value === "system saves at 10:30 and shows the list",
    f[0]?.value ?? "");
}

// --- 4. an OCR page admits it has no coordinates ---------------------------
{
  const r = resolveAnchor("pdf_ocr",
    { kind: "pdf_ocr", page_index: 3, has_bbox: false, extractor: "vision-ocr" }, "…");
  check("a scanned page resolves to a page and nothing more",
    r.kind === "pdf_ocr" && r.hasCoordinates === false && r.pageIndex === 3,
    r.kind === "pdf_ocr" ? `page ${r.pageIndex}, coordinates: none` : r.kind);
  check("and a viewer is told it may only highlight the page",
    highlightCapability(r) === "page", highlightCapability(r));
}

// --- 5. what each kind permits ---------------------------------------------
{
  const pdfText = resolveAnchor("pdf_text", {
    kind: "pdf_text", page_index: 49, char_start: 1041, char_end: 1365,
    page_width_pt: 595.44, page_height_pt: 841.92,
    bbox: { x: 65.04, y: 229.44, x2: 523.83, y2: 336 },
  }, "…");
  check("a text-layer PDF permits a span", highlightCapability(pdfText) === "span");
  check("an image permits nothing", highlightCapability(resolveAnchor("image", { caption: "a chart" }, "")) === "none");
  check("an unknown kind permits nothing and does not throw",
    highlightCapability(resolveAnchor("something_new", {}, "")) === "none");
}

/*
  --- 6. LOCATING A SPAN, AND THE CANARY THAT PROVES THE COUNTING ------------

  Offsets in this codebase are CHARACTER counts. Thai combining marks make a
  string's UTF-16 length larger than its character count, so `String.length`
  produces an offset that is correct for ASCII and silently wrong for the corpus
  — the failure mode `CLAUDE.md` warns about, and the reason `Array.from` is
  mandatory.
*/
{
  // guard-allow:no-thai-in-ui — corpus text in a test fixture
  const chunk = "ข้อ 7.3 ทุ่นต้องไม่เคลื่อนที่เกิน ๕๐๐ เมตร จากตำแหน่งติดตั้ง";
  // guard-allow:no-thai-in-ui — corpus text in a test fixture
  const quote = "ทุ่นต้องไม่เคลื่อนที่เกิน ๕๐๐ เมตร";

  const span = locateSpan(chunk, quote, 1000);
  const prefix = chunk.slice(0, chunk.indexOf(quote));
  check("a quoted span is located within the page",
    span !== null && span.start === 1000 + Array.from(prefix).length,
    span ? `${span.start}–${span.end}` : "null");
  check("its length is the quote's CHARACTER count",
    span !== null && span.end - span.start === Array.from(quote).length,
    span ? String(span.end - span.start) : "");

  /*
    THAI IS NOT WHERE `String.length` BREAKS, and the first version of this
    canary assumed it was — it compared the Thai quote above and failed with
    `chars 34 vs UTF-16 34`.

    Every Thai code point lives in the Basic Multilingual Plane, so each is one
    UTF-16 unit and the two counts AGREE. The rule in `CLAUDE.md` is still right
    and still necessary; what it protects against is ASTRAL characters — emoji,
    rare CJK extensions — each of which is one character and TWO UTF-16 units.
    A single emoji in a spreadsheet status column is enough, and this corpus is
    full of spreadsheets.

    So the canary uses a string where the counts genuinely differ. Testing it on
    Thai would have been a check that could not fail.
  */
  const astral = `${quote} ✅🚩`;
  check("CANARY: String.length WOULD give a wrong answer on an astral character",
    Array.from(astral).length !== astral.length,
    `chars ${Array.from(astral).length} vs UTF-16 ${astral.length}`);

  const astralChunk = `x${astral}`;
  const astralSpan = locateSpan(astralChunk, "✅🚩", 0);
  check("and locateSpan counts characters, so it stays correct through one",
    astralSpan !== null && astralSpan.end - astralSpan.start === 2,
    astralSpan ? `${astralSpan.start}–${astralSpan.end}` : "null");

  check("a quote that is not in the chunk locates nothing",
    locateSpan(chunk, "not present anywhere", 1000) === null);
  check("a chunk with no offsets locates nothing",
    locateSpan(chunk, quote, null) === null);
}

/*
  --- 7. LIVE: DO THE STORED OFFSETS STILL ADDRESS THE PAGE? -----------------

  Everything above is arithmetic. This is the assumption.

  A viewer extracts page text with pdf.js and uses `char_start`/`char_end` to
  find the run to highlight. That only works if the text ingest measured is the
  text a viewer will extract. The page text is rebuilt here the same way
  `src/lib/ingest/pdf.ts` builds it — NFC per run, a newline on `hasEOL` — and
  compared against the stored chunk.
*/
{
  const acct = process.env.R2_ACCOUNT_ID, ak = process.env.R2_ACCESS_KEY_ID;
  const secret = process.env.R2_SECRET_ACCESS_KEY, bucket = process.env.R2_BUCKET_DOCUMENTS;
  if (!acct || !ak || !secret || !bucket) {
    console.log("  \x1b[33mSKIP\x1b[0m  live offset fidelity — R2_* not set");
  } else {
    const host = `${acct}.r2.cloudflarestorage.com`;
    const signGet = (k: string) => {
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
    };

    const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
    await c.connect();
    const { rows } = await c.query<{
      filename: string; storage_key: string; page_index: number;
      char_start: number; char_end: number; text: string;
    }>(`select d.filename, d.storage_key, k.page_index,
               (k.anchor->>'char_start')::int as char_start,
               (k.anchor->>'char_end')::int   as char_end,
               k.text
          from chunks k join documents d on d.id = k.document_id
         where k.anchor_kind = 'pdf_text'
           and k.anchor ? 'char_start'
         order by k.id
         limit 24`);
    await c.end();

    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const cache = new Map<string, unknown>();
    let exact = 0, drift = 0, checked = 0;
    const examples: string[] = [];

    for (const r of rows) {
      let doc = cache.get(r.storage_key) as { getPage: (n: number) => Promise<unknown> } | undefined;
      if (!doc) {
        const req = signGet(r.storage_key);
        const res = await fetch(req.url, { headers: req.headers });
        if (!res.ok) continue;
        const bytes = new Uint8Array(await res.arrayBuffer());
        doc = await pdfjs.getDocument({ data: bytes, useSystemFonts: false, verbosity: 0 }).promise;
        cache.set(r.storage_key, doc);
      }
      const page = await doc.getPage(r.page_index + 1) as {
        getTextContent: () => Promise<{ items: { str?: string; hasEOL?: boolean }[] }>;
      };
      const content = await page.getTextContent();

      // Rebuilt exactly as src/lib/ingest/pdf.ts builds it.
      let pageText = "";
      for (const item of content.items) {
        if (!("str" in item) || !item.str) continue;
        pageText += nfc(item.str);
        if (item.hasEOL) pageText += "\n";
      }

      const chars = Array.from(pageText);
      const slice = chars.slice(r.char_start, r.char_end).join("");
      checked++;
      if (slice === r.text) exact++;
      else {
        drift++;
        if (examples.length < 3) {
          examples.push(`${r.filename.slice(0, 26)} p${r.page_index}: stored "${r.text.slice(0, 26)}…" vs page "${slice.slice(0, 26)}…"`);
        }
      }
    }

    check("VACUITY GUARD: chunks were actually compared against their pages",
      checked >= 10, `${checked} chunk(s)`);
    check("stored offsets still address the page text a viewer will extract",
      drift === 0, drift ? examples.join(" · ") : `${exact}/${checked} exact`);
  }
}

summary({ name: "anchor-checks", passed: pass, failed: fail });
