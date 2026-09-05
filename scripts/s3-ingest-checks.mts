#!/usr/bin/env node
/**
 * S3 — free extraction. Offline checks over the pure ingest modules.
 *
 *   npm run ingest-checks
 *
 * No database, no network, no credentials. Everything here is a property the
 * extraction path depends on and that fails SILENTLY when broken — a file
 * routed to the wrong parser yields an empty extraction that looks exactly like
 * a blank document.
 */
import { sniff, sniffMagic, extensionKind } from "../src/lib/ingest/sniff.ts";
import { summary } from "./lib/summary.mjs";

const results: { name: string; pass: boolean; detail: string }[] = [];
const record = (name: string, pass: boolean, detail = "") => {
  results.push({ name, pass, detail });
  console.log(`  ${pass ? "\x1b[32mPASS\x1b[0m" : "\x1b[31mFAIL\x1b[0m"}  ${name}`);
  if (detail) for (const l of detail.split("\n")) console.log(`        ${l}`);
};

const bytes = (...parts: (number[] | string)[]) => {
  const out: number[] = [];
  for (const p of parts) {
    if (typeof p === "string") out.push(...[...p].map((c) => c.charCodeAt(0)));
    else out.push(...p);
  }
  return Uint8Array.from(out);
};

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const pad = (n: number) => new Array(n).fill(0x20);

console.log("\nKarant — S3 ingest checks\n");

// ---------------------------------------------------------------------------
// 1. Magic bytes identify each kind the free path routes.
// ---------------------------------------------------------------------------
const cases: [string, Uint8Array, string][] = [
  ["PDF",   bytes("%PDF-1.7\n"),                          "pdf"],
  ["DOCX",  bytes(ZIP, pad(26), "word/document.xml"),     "docx"],
  ["XLSX",  bytes(ZIP, pad(26), "xl/workbook.xml"),       "xlsx"],
  ["PPTX",  bytes(ZIP, pad(26), "ppt/presentation.xml"),  "pptx"],
  ["ZIP",   bytes(ZIP, pad(26), "folder/readme.txt"),     "zip"],
  ["PNG",   bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]),  "image"],
  ["JPEG",  bytes([0xff, 0xd8, 0xff, 0xe0]),              "image"],
  ["text",  bytes("# A markdown heading\n\nbody text\n"), "text"],
  ["email", bytes("From: a@b.test\nSubject: hi\n\nbody"), "email"],
];
for (const [label, head, expected] of cases) {
  const got = sniffMagic(head);
  record(`magic: ${label} -> ${expected}`, got === expected, got === expected ? "" : `got "${got}"`);
}

// ---------------------------------------------------------------------------
// 2. A NUL byte means binary, never text.
//
// Without this a scanned TIFF renamed .txt would be handed to the text parser
// and produce a document full of replacement characters that still indexes.
// ---------------------------------------------------------------------------
record(
  "a NUL byte is never text",
  sniffMagic(bytes("hello", [0x00], "world")) === "unknown",
  `got "${sniffMagic(bytes("hello", [0x00], "world"))}"`,
);

// ---------------------------------------------------------------------------
// 3. THE BYTES WIN over the extension.
//
// The failure this prevents: a renamed scan routed to the DOCX parser extracts
// nothing, and "no text" is indistinguishable from "blank template".
// ---------------------------------------------------------------------------
const renamed = sniff(bytes("%PDF-1.7\n"), "contract.docx");
record(
  "a PDF named .docx is treated as a PDF, and the disagreement is recorded",
  renamed.kind === "pdf" && renamed.mismatch === true && Boolean(renamed.note),
  `kind=${renamed.kind} mismatch=${renamed.mismatch}\nnote: ${renamed.note ?? "(none)"}`,
);

// ---------------------------------------------------------------------------
// 4. …EXCEPT when a zip carries no OOXML part name inside the sniff window.
//
// A large [Content_Types].xml can push `word/` past 4 KB. Trusting the
// extension there beats sending a real DOCX to the archive expander, which
// would "expand" it into its own XML parts as if they were user documents.
// ---------------------------------------------------------------------------
const bigHeader = sniff(bytes(ZIP, pad(200)), "report.docx");
record(
  "a zip named .docx with no part name in the window is treated as DOCX",
  bigHeader.kind === "docx",
  `kind=${bigHeader.kind} (byMagic=${bigHeader.byMagic}, byExtension=${bigHeader.byExtension})`,
);

// ---------------------------------------------------------------------------
// 5. Legacy Office is recognised in order to be REFUSED, not mis-parsed.
//
// An OLE2 .doc is not a zip. Left unrecognised it would fall through to the
// binary branch and be skipped with no explanation; named here, the extractor
// can say "convert this to .docx first".
// ---------------------------------------------------------------------------
const ole2 = bytes([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
record(
  "a legacy OLE2 .doc is not mistaken for a zip or for text",
  sniffMagic(ole2) === "unknown",
  `got "${sniffMagic(ole2)}"`,
);

// ---------------------------------------------------------------------------
// 6. An empty file says so.
// ---------------------------------------------------------------------------
const empty = sniff(new Uint8Array(0), "scan.pdf", 0);
record(
  "a 0-byte file is reported as empty rather than as an unknown format",
  Boolean(empty.note?.includes("empty")),
  `note: ${empty.note ?? "(none)"}`,
);

// ---------------------------------------------------------------------------
// 7. Thai filenames do not break extension mapping.
//
// `.pdf` is `.pdf` whatever precedes it, but the split is on a string that may
// contain Thai — and a naive byte-wise split would cut a multi-byte character.
// ---------------------------------------------------------------------------
record(
  "a Thai filename still yields its extension",
  extensionKind("รายงานประจำปี.pdf") === "pdf",
  `got "${extensionKind("รายงานประจำปี.pdf")}"`,   // guard-allow:no-thai-in-ui
);

// ===========================================================================
// DOCX — 22 of the 61 measured files, and the parser with the sharpest traps.
// ===========================================================================

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const u16le = (v: number) => { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, v, true); return b; };
const u32le = (v: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0, true); return b; };

/**
 * A minimal, VALID multi-entry zip. Valid matters: an invalid one fails in the
 * archive reader and never reaches the code under test — which is how the
 * first version of the "not a Word document" check passed for the wrong reason.
 *
 * Entries are STORED (method 0) and flagged UTF-8 (0x800), so the names need no
 * codepage guessing. That is the opposite of the Thai-Windows case
 * `zip-checks` covers, and deliberately so: this file is testing parsers, not
 * the archive reader.
 */
function makeZip(files: [path: string, body: string][]): Blob {
  const locals: BlobPart[] = [];
  const centrals: BlobPart[] = [];
  let offset = 0;

  for (const [path, body] of files) {
    const name = new TextEncoder().encode(path);
    const data = new TextEncoder().encode(body);
    const crc = crc32(data);
    locals.push(u32le(0x04034b50), u16le(20), u16le(0x800), u16le(0), u16le(0), u16le(0),
      u32le(crc), u32le(data.length), u32le(data.length), u16le(name.length), u16le(0), name, data);
    centrals.push(u32le(0x02014b50), u16le(20), u16le(20), u16le(0x800), u16le(0), u16le(0), u16le(0),
      u32le(crc), u32le(data.length), u32le(data.length), u16le(name.length), u16le(0), u16le(0),
      u16le(0), u16le(0), u32le(0), u32le(offset), name);
    offset += 30 + name.length + data.length;
  }

  const cdSize = files.reduce((n, [p]) => n + 46 + new TextEncoder().encode(p).length, 0);
  return new Blob([...locals, ...centrals,
    u32le(0x06054b50), u16le(0), u16le(0), u16le(files.length), u16le(files.length),
    u32le(cdSize), u32le(offset), u16le(0)]);
}

/** A minimal, valid .docx containing exactly the given document.xml body. */
const makeDocx = (bodyXml: string) =>
  makeZip([[
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8"?>` +
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
      `<w:body>${bodyXml}</w:body></w:document>`,
  ]]);

const { extractDocx } = await import("../src/lib/ingest/docx.ts");

// --- the regex trap -------------------------------------------------------
// /<w:t[^>]*>(.*?)<\/w:t>/ matches the PREFIX of <w:tab/>, then swallows
// everything to the next </w:t>. On this input it duplicates "SECOND".
const tabTrap = await extractDocx(makeDocx(
  `<w:p><w:r><w:t>FIRST</w:t><w:tab/><w:t>SECOND</w:t></w:r></w:p>`,
));
record(
  "docx: <w:tab/> becomes a tab and duplicates no text (the 6x inflation trap)",
  tabTrap.text === "FIRST\tSECOND" && (tabTrap.text.match(/SECOND/g) ?? []).length === 1,
  `got ${JSON.stringify(tabTrap.text)}`,
);

// --- Thai rule 1: <w:br/> is a space-less JOIN ----------------------------
// guard-allow:no-thai-in-ui — corpus fixtures, not UI strings.
const thaiBreak = await extractDocx(makeDocx(
  `<w:p><w:r><w:t>ผู้รับ</w:t><w:br/><w:t>จ้าง</w:t></w:r></w:p>`,
));
record(
  "docx: <w:br/> between Thai runs joins with NO space",
  thaiBreak.text === "ผู้รับจ้าง",
  `got ${JSON.stringify(thaiBreak.text)}  (a space here would invent a word boundary the segmenter honours)`,
);

// --- and the opposite need for English ------------------------------------
const englishBreak = await extractDocx(makeDocx(
  `<w:p><w:r><w:t>hello</w:t><w:br/><w:t>world</w:t></w:r></w:p>`,
));
record(
  "docx: <w:br/> between English words joins WITH a space",
  englishBreak.text === "hello world",
  `got ${JSON.stringify(englishBreak.text)}`,
);

// --- xml:space="preserve" -------------------------------------------------
const preserved = await extractDocx(makeDocx(
  `<w:p><w:r><w:t xml:space="preserve">contract </w:t><w:t>value</w:t></w:r></w:p>`,
));
record(
  'docx: xml:space="preserve" keeps the only separator a run had',
  preserved.text === "contract value",
  `got ${JSON.stringify(preserved.text)}`,
);

// --- field codes and tracked deletions are NOT content --------------------
const dropped = await extractDocx(makeDocx(
  `<w:p><w:r><w:t>keep</w:t></w:r>` +
  `<w:r><w:instrText>MERGEFIELD Name</w:instrText></w:r>` +
  `<w:del><w:r><w:t>RETRACTED</w:t></w:r></w:del>` +
  `<w:r><w:t>me</w:t></w:r></w:p>`,
));
record(
  "docx: field codes and tracked deletions are dropped, not indexed",
  dropped.text === "keepme" && !dropped.text.includes("MERGEFIELD") && !dropped.text.includes("RETRACTED"),
  `got ${JSON.stringify(dropped.text)}`,
);

// --- entities -------------------------------------------------------------
const entities = await extractDocx(makeDocx(
  `<w:p><w:r><w:t>R&amp;D &#x0E01; &lt;tag&gt;</w:t></w:r></w:p>`,
));
record(
  "docx: entities resolve, including numeric Thai codepoints",
  entities.text === "R&D ก <tag>",
  `got ${JSON.stringify(entities.text)}`,
);

// --- paragraphs and tables ------------------------------------------------
const structured = await extractDocx(makeDocx(
  `<w:p><w:r><w:t>one</w:t></w:r></w:p>` +
  `<w:tbl><w:tr><w:tc><w:p><w:r><w:t>a</w:t></w:r></w:p></w:tc>` +
  `<w:tc><w:p><w:r><w:t>b</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`,
));
record(
  "docx: paragraphs separate, table cells stay on one row, tables are flagged",
  structured.text.startsWith("one\n") && structured.hasTables === true && structured.text.includes("a"),
  `got ${JSON.stringify(structured.text)}  hasTables=${structured.hasTables}`,
);

// --- a zip that is not a Word document fails clearly -----------------------
let refused = "";
try {
  await extractDocx(makeZip([["xl/workbook.xml", "<workbook/>"]]));
} catch (e) {
  refused = e instanceof Error ? e.message : String(e);
}
record(
  "docx: a zip without word/document.xml is refused with a message that says why",
  refused.includes("word/document.xml"),
  refused || "(no error thrown)",
);

// ===========================================================================
// XLSX — 9 files in the corpus, and the format where a cell is not a citation.
//
// Shape being modelled, from PHASE-1 §8: 19.WP-SE-Traceabilities-01 declares
// 1010 x 30 cells, holds 193 non-empty (0.64% density), and has 108 merge
// ranges. One requirement spans B12:M24 with its column name in row 10.
// ===========================================================================

const { extractXlsx, parseRef, colName, excelSerialToIso } = await import("../src/lib/ingest/xlsx.ts");

// guard-allow:no-thai-in-ui — corpus fixtures, not UI strings.
const SHARED = ["รหัสความต้องการ", "โมดูล", "ผลการทดสอบ", "REQ-001", "ผ่าน"];

function makeXlsx(sheetXml: string, opts: { styles?: string } = {}): Blob {
  return makeZip([
    ["xl/workbook.xml",
      `<workbook xmlns:r="x"><sheets>` +
      `<sheet name="Traceability" sheetId="7" r:id="rId1"/>` +
      `</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels",
      `<Relationships><Relationship Id="rId1" Target="worksheets/sheetA.xml"/></Relationships>`],
    ["xl/sharedStrings.xml",
      `<sst>${SHARED.map((s) => `<si><t>${s}</t></si>`).join("")}</sst>`],
    ["xl/styles.xml", opts.styles ?? `<styleSheet><cellXfs><xf numFmtId="0"/></cellXfs></styleSheet>`],
    ["xl/worksheets/sheetA.xml", `<worksheet><sheetData>${sheetXml}</sheetData></worksheet>`],
  ]);
}

// --- cell reference arithmetic -------------------------------------------
record(
  "xlsx: multi-letter column refs round-trip (Z, AA, AB)",
  parseRef("A1")?.col === 0 && parseRef("Z1")?.col === 25 &&
    parseRef("AA1")?.col === 26 && parseRef("AB12")?.row === 11 &&
    colName(0) === "A" && colName(25) === "Z" && colName(26) === "AA",
  `AA -> ${parseRef("AA1")?.col}, colName(26) -> ${colName(26)}`,
);

// --- 1. shared strings ----------------------------------------------------
// Read the sheet alone and every Thai label comes back as the integer index.
const sharedSheet = await extractXlsx(makeXlsx(
  `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>`,
));
record(
  "xlsx: shared strings resolve to Thai text, not to their index",
  sharedSheet[0].grid.get(0)?.get(0) === SHARED[0] && sharedSheet[0].grid.get(0)?.get(1) === SHARED[1],
  `A1=${JSON.stringify(sharedSheet[0].grid.get(0)?.get(0))} B1=${JSON.stringify(sharedSheet[0].grid.get(0)?.get(1))}`,
);

// --- 2. merges ------------------------------------------------------------
// A header spanning B1:D1 is stored ONLY in B1. Without propagation, columns
// C and D lose the only thing that says what their values mean.
const merged = await extractXlsx(makeXlsx(
  `<row r="1"><c r="B1" t="s"><v>2</v></c></row>` +
  `<row r="2"><c r="B2" t="s"><v>4</v></c><c r="C2" t="s"><v>4</v></c></row>` +
  `</sheetData><mergeCells count="1"><mergeCell ref="B1:D1"/></mergeCells><sheetData>`,
));
const row0 = merged[0].grid.get(0);
record(
  "xlsx: a merged header propagates across its whole range",
  row0?.get(1) === SHARED[2] && row0?.get(2) === SHARED[2] && row0?.get(3) === SHARED[2],
  `B1=${JSON.stringify(row0?.get(1))} C1=${JSON.stringify(row0?.get(2))} D1=${JSON.stringify(row0?.get(3))}` +
    `\nmerges parsed: ${merged[0].merges.length}`,
);

// --- 3. date serials ------------------------------------------------------
/*
  Both ends of the discontinuity, not just the realistic one.

  Excel's serials are two linear ranges either side of a phantom 1900-02-29 at
  serial 60. Asserting only a modern date would pass against the common
  "just use 1899-12-30" shortcut, which is a day out below serial 60 — the
  first draft did exactly that and this check caught it.
*/
record(
  "xlsx: date serials are correct BOTH sides of Excel's phantom 1900-02-29",
  excelSerialToIso(1) === "1900-01-01" &&
    excelSerialToIso(59) === "1900-02-28" &&
    excelSerialToIso(60) === "1900-02-29" &&
    excelSerialToIso(61) === "1900-03-01" &&
    excelSerialToIso(45000) === "2023-03-15",
  `1 -> ${excelSerialToIso(1)} · 59 -> ${excelSerialToIso(59)} · 60 -> ${excelSerialToIso(60)} ` +
    `· 61 -> ${excelSerialToIso(61)} · 45000 -> ${excelSerialToIso(45000)}`,
);

const dated = await extractXlsx(makeXlsx(
  `<row r="1"><c r="A1" s="1"><v>45000</v></c><c r="B1" s="0"><v>45000</v></c></row>`,
  { styles: `<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>` },
));
record(
  "xlsx: a date-styled number becomes a date; an unstyled one stays a number",
  dated[0].grid.get(0)?.get(0) === "2023-03-15" && dated[0].grid.get(0)?.get(1) === "45000",
  `styled=${JSON.stringify(dated[0].grid.get(0)?.get(0))} unstyled=${JSON.stringify(dated[0].grid.get(0)?.get(1))}`,
);

// A currency format containing a quoted "y" must NOT be read as a date.
const currency = await extractXlsx(makeXlsx(
  `<row r="1"><c r="A1" s="1"><v>45000</v></c></row>`,
  { styles: `<styleSheet><numFmts><numFmt numFmtId="200" formatCode="&quot;y&quot;#,##0"/></numFmts>` +
             `<cellXfs><xf numFmtId="0"/><xf numFmtId="200"/></cellXfs></styleSheet>` },
));
record(
  "xlsx: a quoted literal in a currency format is not mistaken for a date token",
  currency[0].grid.get(0)?.get(0) === "45000",
  `got ${JSON.stringify(currency[0].grid.get(0)?.get(0))}`,
);

// --- sheet identity -------------------------------------------------------
record(
  "xlsx: sheet name and id come from workbook.xml, and the file from its r:id",
  sharedSheet[0].name === "Traceability" && sharedSheet[0].sheetId === 7,
  `name=${sharedSheet[0].name} sheetId=${sharedSheet[0].sheetId}` +
    `  (the worksheet is sheetA.xml, NOT sheet1.xml — resolved via r:id)`,
);

// --- inline strings, booleans and errors ----------------------------------
const mixed = await extractXlsx(makeXlsx(
  `<row r="1">` +
  `<c r="A1" t="inlineStr"><is><t>inline</t></is></c>` +
  `<c r="B1" t="b"><v>1</v></c>` +
  `<c r="C1" t="e"><v>#REF!</v></c>` +
  `</row>`,
));
record(
  "xlsx: inline strings and booleans read; error cells are not content",
  mixed[0].grid.get(0)?.get(0) === "inline" && mixed[0].grid.get(0)?.get(1) === "TRUE" &&
    mixed[0].grid.get(0)?.get(2) === undefined,
  `A1=${JSON.stringify(mixed[0].grid.get(0)?.get(0))} B1=${JSON.stringify(mixed[0].grid.get(0)?.get(1))} ` +
    `C1=${JSON.stringify(mixed[0].grid.get(0)?.get(2))}`,
);

// --- a zip that is not a workbook fails clearly ---------------------------
let xrefused = "";
try {
  await extractXlsx(makeZip([["word/document.xml", "<w:document/>"]]));
} catch (e) { xrefused = e instanceof Error ? e.message : String(e); }
record(
  "xlsx: a zip without xl/workbook.xml is refused with a message that says why",
  xrefused.includes("xl/workbook.xml"),
  xrefused || "(no error thrown)",
);

// ===========================================================================
// XLSX RECORDS — reproducing the measured traceability sheet.
//
// PHASE-1 §8: "One logical requirement spans B12:M24, with the column name in
// row 10." Citing C17 there yields a bare string with no requirement id, no
// module and no test result. These checks assert the opposite outcome.
// ===========================================================================

const { recordsFromSheet } = await import("../src/lib/ingest/xlsx-records.ts");

// guard-allow:no-thai-in-ui — corpus fixtures, not UI strings.
const TRACE = [
  "ตารางสอบทาน",        // 0 title, alone on its row
  "รหัสความต้องการ",     // 1 header: requirement id
  "โมดูล",              // 2 header: module
  "ผลการทดสอบ",         // 3 header: test result
  "REQ-001",            // 4 the id, merged down B12:B24
  "ระบบบัญชี",           // 5 module value
  "ผ่าน",               // 6 result value
  "REQ-002",            // 7 a second requirement
  "รอบที่ 2",            // 8 group header above the result column
];
const t = (i: number) => `<v>${i}</v>`;

const traceSheet = makeZip([
  ["xl/workbook.xml",
    `<workbook xmlns:r="x"><sheets><sheet name="Traceability" sheetId="3" r:id="rId1"/></sheets></workbook>`],
  ["xl/_rels/workbook.xml.rels",
    `<Relationships><Relationship Id="rId1" Target="worksheets/s.xml"/></Relationships>`],
  ["xl/sharedStrings.xml", `<sst>${TRACE.map((s) => `<si><t>${s}</t></si>`).join("")}</sst>`],
  ["xl/styles.xml", `<styleSheet><cellXfs><xf numFmtId="0"/></cellXfs></styleSheet>`],
  ["xl/worksheets/s.xml",
    `<worksheet><sheetData>` +
    // row 8: a title, alone — must NOT be taken for the header row
    `<row r="8"><c r="B8" t="s">${t(0)}</c></row>` +
    // row 9: a merged group header sitting above the result column
    `<row r="9"><c r="D9" t="s">${t(8)}</c></row>` +
    // row 10: the column headers  <- the measured position
    `<row r="10"><c r="B10" t="s">${t(1)}</c><c r="C10" t="s">${t(2)}</c><c r="D10" t="s">${t(3)}</c></row>` +
    // rows 12-24: ONE requirement. The id is merged down B12:B24.
    `<row r="12"><c r="B12" t="s">${t(4)}</c><c r="C12" t="s">${t(5)}</c></row>` +
    `<row r="17"><c r="D17" t="s">${t(6)}</c></row>` +
    `<row r="24"><c r="M24" t="s">${t(6)}</c></row>` +
    // a second requirement, so grouping has to end somewhere
    `<row r="25"><c r="B25" t="s">${t(7)}</c><c r="C25" t="s">${t(5)}</c></row>` +
    `</sheetData>` +
    `<mergeCells count="2">` +
    `<mergeCell ref="B12:B24"/><mergeCell ref="D9:M9"/>` +
    `</mergeCells></worksheet>`],
]);

const traceSheets = await extractXlsx(traceSheet);
const recs = recordsFromSheet(traceSheets[0]);

record(
  "xlsx records: a merged requirement spanning 13 rows is ONE record, not 13",
  recs.length === 2 && recs[0].recordLabel === "REQ-001" && recs[1].recordLabel === "REQ-002",
  `records=${recs.length} labels=${recs.map((r) => r.recordLabel).join(", ")}`,
);

/*
  A METADATA BLOCK IS NOT A HEADER ROW.

  Every workbook in this corpus opens with two or three cells of
  `Created by | Areeya`, `ชื่อโครงการ | URL`, `Project Name | …`. That is two
  DISTINCT values, so the old "first row with two distinct values" rule took it
  as the header and the real table five rows below was never considered. Every
  column then fell back to its spreadsheet letter and a citation read
  "Signed: UC-EEC001-207" — a true value under a false label.

  Measured across the corpus: 360 of 936 records (38.5%) across 13 sheets.
  After the fix: 4 of 2,084 (0.2%).
*/
{
  // guard-allow:no-thai-in-ui — corpus fixtures, not UI strings.
  const META = [
    "Created by", "Areeya", "Created date", "xx/xx/xx",
    "รหัสความต้องการ", "โมดูล", "ผลการทดสอบ", "ผู้ทดสอบ",
    "REQ-100", "ระบบบัญชี", "ผ่าน", "สมชาย",
    "REQ-101", "ระบบรายงาน", "ไม่ผ่าน", "สมหญิง",
  ];
  const m = (i: number) => `<v>${i}</v>`;
  const metaSheet = makeZip([
    ["xl/workbook.xml",
      `<workbook xmlns:r="x"><sheets><sheet name="TC" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels",
      `<Relationships><Relationship Id="rId1" Target="worksheets/s.xml"/></Relationships>`],
    ["xl/sharedStrings.xml", `<sst>${META.map((x) => `<si><t>${x}</t></si>`).join("")}</sst>`],
    ["xl/styles.xml", `<styleSheet><cellXfs><xf numFmtId="0"/></cellXfs></styleSheet>`],
    ["xl/worksheets/s.xml",
      `<worksheet><sheetData>` +
      // rows 1-2: the metadata block — two distinct values each, and NOT a header
      `<row r="1"><c r="A1" t="s">${m(0)}</c><c r="B1" t="s">${m(1)}</c></row>` +
      `<row r="2"><c r="A2" t="s">${m(2)}</c><c r="B2" t="s">${m(3)}</c></row>` +
      // row 5: the real header — four columns, filled by the rows beneath it
      `<row r="5"><c r="A5" t="s">${m(4)}</c><c r="B5" t="s">${m(5)}</c>` +
      `<c r="C5" t="s">${m(6)}</c><c r="D5" t="s">${m(7)}</c></row>` +
      `<row r="6"><c r="A6" t="s">${m(8)}</c><c r="B6" t="s">${m(9)}</c>` +
      `<c r="C6" t="s">${m(10)}</c><c r="D6" t="s">${m(11)}</c></row>` +
      `<row r="7"><c r="A7" t="s">${m(12)}</c><c r="B7" t="s">${m(13)}</c>` +
      `<c r="C7" t="s">${m(14)}</c><c r="D7" t="s">${m(15)}</c></row>` +
      `</sheetData></worksheet>`],
  ]);

  const metaSheets = await extractXlsx(new Blob([metaSheet]));
  const { findHeaderRow: fhr } = await import("../src/lib/ingest/xlsx-records.ts");
  const chosen = fhr(metaSheets[0]);
  record(
    "xlsx records: a two-cell metadata block is NOT taken for the header row",
    chosen === 4,
    `chose row ${chosen + 1} (expected row 5, the four-column header with data beneath it)`,
  );

  const metaRecs = recordsFromSheet(metaSheets[0]);
  const labels = (metaRecs[0]?.text ?? "").split(String.fromCharCode(10))
    .map((l) => l.slice(0, l.indexOf(":")).trim()).filter(Boolean);
  record(
    "xlsx records: its fields are labelled by the header, never by column letters",
    labels.length > 0 && !labels.some((l) => /^[A-Z]{1,2}$/.test(l)),
    `labels: ${labels.slice(0, 4).join(", ") || "(none)"}`,
  );

  /*
    CANARY: the old rule must be seen to fail this fixture. Otherwise the two
    checks above pass for any implementation and prove nothing.
  */
  const oldRule = (() => {
    const sh = metaSheets[0];
    for (let r = 0; r <= sh.maxRow; r++) {
      if (new Set((sh.grid.get(r) ?? new Map()).values()).size >= 2) return r;
    }
    return -1;
  })();
  record(
    "xlsx records: CANARY — the old first-two-distinct rule DOES pick the metadata block",
    oldRule === 0,
    `old rule chose row ${oldRule + 1}; the fix chose row ${chosen + 1}`,
  );
}

record(
  "xlsx records: the title row is not mistaken for the header row",
  recs[0]?.headerPath.at(-1) === TRACE[1],
  `key headerPath=${JSON.stringify(recs[0]?.headerPath)} (expected to end with the id column header)`,
);

record(
  "xlsx records: the range spans the merge — B12 through M24",
  recs[0]?.anchorCell === "B12" && recs[0]?.cellRange === "B12:M24",
  `anchorCell=${recs[0]?.anchorCell} cellRange=${recs[0]?.cellRange}`,
);

record(
  "xlsx records: a merged group header becomes an outer level of the header path",
  recs[0]?.fields.some((f) => f.headerPath.length === 2 &&
    f.headerPath[0] === TRACE[8] && f.headerPath[1] === TRACE[3]),
  `paths=${JSON.stringify(recs[0]?.fields.map((f) => f.headerPath))}`,
);

record(
  "xlsx records: the rendered text names every value, so the record cites alone",
  Boolean(recs[0]?.text.includes(`${TRACE[1]}: REQ-001`)) &&
    Boolean(recs[0]?.text.includes(`${TRACE[2]}: ${TRACE[5]}`)),
  (recs[0]?.text ?? "(none)").split("\n").map((l) => `  ${l}`).join("\n"),
);

record(
  "xlsx records: the key value is not repeated once per merged row",
  (recs[0]?.text.match(/REQ-001/g) ?? []).length === 1,
  `occurrences=${(recs[0]?.text.match(/REQ-001/g) ?? []).length}`,
);

// ===========================================================================
// CHUNKING — PHASE-1 §6.1 item 5. Characters, never tokens.
// ===========================================================================

const { chunkText, CHUNK } = await import("../src/lib/ingest/chunk.ts");
const cp = (s: string) => Array.from(s).length;

// guard-allow:no-thai-in-ui — corpus fixtures, not UI strings.
const THAI_CLAUSE = "ผู้รับจ้างต้องออกแบบและเสนอให้กรมทรัพยากรทางทะเลและชายฝั่งเห็นชอบก่อนดำเนินการ";

// --- the floor: never split inside a grapheme cluster ---------------------
// This is the whole reason the ladder must not end in ''. A wall of Thai with
// no spaces and no numbering has no clause, blank-line or (few) word
// boundaries — so the grapheme floor is what actually runs.
const wall = THAI_CLAUSE.repeat(60);          // ~4,600 codepoints, no spaces
const wallChunks = chunkText(wall);
const rejoined = wallChunks.map((c, i) =>
  i === 0 ? c.text : c.text.slice(Array.from(wallChunks[i - 1].text).length - (wallChunks[i - 1].endChar - c.startChar))).join("");

/*
  THE GRAPHEME FLOOR, ACTUALLY EXERCISED.

  The check below this one — a wall of real Thai prose — does NOT reach the
  floor, and a canary proved it: deleting the grapheme lookup entirely left it
  green. `Intl.Segmenter('th')` finds word boundaries inside unspaced Thai, so
  the word rung always catches first. A test whose subject never runs is worse
  than no test, because it reports on something it cannot see.

  This input has no word boundary at all. Measured:

    'ก' + 'ก่'.repeat(1200)  ->  2,401 codepoints, ONE word segment

  The leading character is not decoration — it sets the PARITY. Without it the
  hard-max cut at index 1600 lands on an even offset, which in this repetition
  is a consonant, and a broken chunker passes by luck. A canary proved that too:
  the fixture was 'ก่'.repeat(1200) and deleting the floor left the test green.

  With the shift, index 1600 is U+0E48 MAI EK — a combining tone mark. A cut
  there is exactly the "separated a consonant from its vowel" failure that bans
  a splitter ladder ending in ''.
*/
const oneWord = "ก" + "ก่".repeat(1200);
const oneWordChunks = chunkText(oneWord);
const COMBINING = /^[ัิ-ฺ็-๎]/;

record(
  "chunk: text with NO word boundary falls to the grapheme floor, not mid-syllable",
  oneWordChunks.length > 1 && oneWordChunks.every((c) => !COMBINING.test(c.text)),
  `${oneWordChunks.length} chunks; first codepoint of each: ` +
    oneWordChunks.map((c) => "U+" + c.text.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")).join(" ") +
    `\nboundaries: ${oneWordChunks.map((c) => c.boundary).join(", ")}`,
);

record(
  "chunk: a wall of unspaced Thai splits without orphaning a combining mark",
  // A chunk must never START with a Thai combining mark — that is exactly what
  // "separated a consonant from its vowel" looks like in the output.
  wallChunks.every((c) => !/^[ัิ-ฺ็-๎]/.test(c.text)),
  `${wallChunks.length} chunks; first characters: ` +
    wallChunks.slice(0, 6).map((c) => JSON.stringify(c.text[0])).join(" "),
);

record(
  "chunk: every chunk respects the hard maximum of 1,600 characters",
  wallChunks.every((c) => cp(c.text) <= CHUNK.hardMax),
  `sizes: ${wallChunks.map((c) => cp(c.text)).join(", ")}`,
);

// --- offsets are codepoints and address the ORIGINAL text -----------------
const wallChars = Array.from(wall);
record(
  "chunk: startChar/endChar are codepoint offsets into the original text",
  wallChunks.every((c) => wallChars.slice(c.startChar, c.endChar).join("") === c.text),
  `checked ${wallChunks.length} chunks by slicing the source with each offset pair`,
);

// --- clause boundaries win over everything else ---------------------------
const numbered = Array.from({ length: 40 }, (_, i) =>
  `${i + 1}.1 ${THAI_CLAUSE}`).join("\n");
const numberedChunks = chunkText(numbered);
/*
  Asserted on the BOUNDARY, not on the chunk's first character.

  The first version required every chunk after the first to begin with a digit,
  and failed against correct output. Overlap means a chunk starts ~150
  characters BEFORE the boundary that ended its predecessor — deliberately, so
  a clause split across two chunks is still findable in both. The test was
  contradicting the design, not catching a defect.
*/
record(
  "chunk: a numbered clause is preferred as a split point",
  numberedChunks.length > 1 &&
    numberedChunks.slice(0, -1).every((c) => c.boundary === "clause"),
  `boundaries: ${numberedChunks.map((c) => c.boundary).join(", ")}\n` +
    `chunk starts: ${numberedChunks.map((c) => JSON.stringify(c.text.slice(0, 6))).join(" ")}`,
);

// --- Thai-numeral clauses too --------------------------------------------
/** Thai digits ๐-๙ are U+0E50..U+0E59; built by codepoint, not by escape splicing. */
const thaiDigit = (d: number) => String.fromCodePoint(0x0e50 + d);
const thaiNumbered = Array.from({ length: 40 }, (_, i) =>
  `${thaiDigit(4)}.${thaiDigit((i % 9) + 1)} ${THAI_CLAUSE}`).join("\n");
const thaiNumberedChunks = chunkText(thaiNumbered);
record(
  "chunk: Thai-numeral clause numbers are recognised as boundaries",
  thaiNumberedChunks.some((c) => c.boundary === "clause"),
  `boundaries: ${thaiNumberedChunks.map((c) => c.boundary).join(", ")}`,
);

// --- blank lines ----------------------------------------------------------
const paragraphs = Array.from({ length: 40 }, () => THAI_CLAUSE).join("\n\n");
const paraChunks = chunkText(paragraphs);
record(
  "chunk: blank lines are used when there is no clause numbering",
  paraChunks.some((c) => c.boundary === "blank-line"),
  `boundaries: ${paraChunks.map((c) => c.boundary).join(", ")}`,
);

// --- overlap --------------------------------------------------------------
record(
  "chunk: consecutive chunks overlap, so a clause split across them is findable",
  wallChunks.length > 1 && wallChunks.slice(1).every((c, i) => c.startChar < wallChunks[i].endChar),
  wallChunks.slice(0, 4).map((c) => `[${c.startChar}, ${c.endChar})`).join(" "),
);

// --- short text is one chunk, and a trailing scrap merges ------------------
const short = chunkText("a short note");
record(
  "chunk: text below the maximum is a single chunk",
  short.length === 1 && short[0].startChar === 0 && short[0].endChar === cp("a short note"),
  `chunks=${short.length}`,
);

record(
  "chunk: no chunk is shorter than the standalone minimum except a lone one",
  wallChunks.length === 1 || wallChunks.every((c) => cp(c.text) >= CHUNK.minStandalone),
  `smallest=${Math.min(...wallChunks.map((c) => cp(c.text)))} (minStandalone=${CHUNK.minStandalone})`,
);

// --- the budget is in CHARACTERS, not tokens ------------------------------
// PHASE-1: the same Thai sentence is 71 tokens on cl100k and 31 on o200k.
// Asserting against codepoints is what makes chunk size mean one thing.
record(
  "chunk: budgets are codepoints — Array.from, never String.length",
  wallChunks.every((c) => cp(c.text) === c.endChar - c.startChar),
  "each chunk's codepoint length equals its offset span",
);

// ===========================================================================
// PDF — 29 files, 551 pages, 470 with a text layer (85.3%).
// ===========================================================================

const { extractPdf, runLooksCorrupt, TEXT_LAYER_MIN_CHARS } =
  await import("../src/lib/ingest/pdf.ts");

/** A minimal, valid PDF whose single page holds `text`. */
function makePdf(pages: string[]): Uint8Array {
  const objs: string[] = [];
  const kids = pages.map((_, i) => `${3 + i * 2} 0 R`).join(" ");
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
  const fontObj = 3 + pages.length * 2;
  pages.forEach((text, i) => {
    const pageNo = 3 + i * 2;
    const contentNo = pageNo + 1;
    objs[pageNo] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ` +
      `/Resources << /Font << /F1 ${fontObj} 0 R >> >> /Contents ${contentNo} 0 R >>`;
    const stream = `BT /F1 12 Tf 72 780 Td (${text}) Tj ET`;
    objs[contentNo] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });
  objs[fontObj] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let i = 1; i <= fontObj; i++) {
    offsets[i] = pdf.length;
    pdf += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${fontObj + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= fontObj; i++) pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${fontObj + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array([...pdf].map((c) => c.charCodeAt(0)));
}

// --- per-page text-layer routing -----------------------------------------
// PHASE-1 §7 step 6: the decision is PER PAGE. One short page inside an
// otherwise text-bearing file must not drag the whole file to a vendor, and
// one long page must not make a scanned file look extracted.
const LONG = "This page carries a genuine text layer with well over forty characters on it.";
const pdfMixed = await extractPdf(makePdf([LONG, "tiny", LONG]));
record(
  `pdf: the text-layer decision is per PAGE at ${TEXT_LAYER_MIN_CHARS} characters`,
  pdfMixed.pageCount === 3 && pdfMixed.pagesWithText === 2 && pdfMixed.pagesWithoutText === 1 &&
    pdfMixed.pages[1].hasTextLayer === false,
  `pages=${pdfMixed.pageCount} withText=${pdfMixed.pagesWithText} without=${pdfMixed.pagesWithoutText}\n` +
    `char counts: ${pdfMixed.pages.map((p) => p.charCount).join(", ")}`,
);

record(
  "pdf: page_index is 0-based and each page keeps its own geometry",
  pdfMixed.pages.map((p) => p.pageIndex).join(",") === "0,1,2" &&
    pdfMixed.pages.every((p) => p.widthPt === 595 && p.heightPt === 842),
  `indices=${pdfMixed.pages.map((p) => p.pageIndex).join(",")} ` +
    `size=${pdfMixed.pages[0].widthPt}x${pdfMixed.pages[0].heightPt}pt`,
);

record(
  "pdf: runs carry codepoint offsets that address the page text",
  pdfMixed.pages[0].runs.length > 0 &&
    pdfMixed.pages[0].runs.every((r) =>
      Array.from(pdfMixed.pages[0].text).slice(r.charStart, r.charEnd).join("").length > 0),
  `${pdfMixed.pages[0].runs.length} run(s); first spans [${pdfMixed.pages[0].runs[0]?.charStart}, ${pdfMixed.pages[0].runs[0]?.charEnd})`,
);

// --- glyph corruption, per run -------------------------------------------
// guard-allow:no-thai-in-ui — corpus fixtures, not UI strings.
const CLEAN_THAI = "ผู้รับจ้างต้องออกแบบและเสนอ";
const ORPHANED_MARKS = "ิ่้าี์่";   // marks with no bases
const PUA_RUN = " report";
const REPLACEMENT_RUN = "cost �� table";

record(
  "pdf: clean Thai is NOT flagged as corrupt",
  runLooksCorrupt(CLEAN_THAI) === false,
  `"${CLEAN_THAI}" -> ${runLooksCorrupt(CLEAN_THAI)}`,
);

record(
  "pdf: a run with more combining marks than base consonants IS flagged",
  runLooksCorrupt(ORPHANED_MARKS) === true,
  `orphaned marks -> ${runLooksCorrupt(ORPHANED_MARKS)} ` +
    "(each Thai consonant carries at most two marks, so marks > bases cannot be well-formed)",
);

record(
  "pdf: Private Use Area characters are flagged — a subset font with no ToUnicode",
  runLooksCorrupt(PUA_RUN) === true && runLooksCorrupt(REPLACEMENT_RUN) === true,
  `PUA -> ${runLooksCorrupt(PUA_RUN)} · U+FFFD -> ${runLooksCorrupt(REPLACEMENT_RUN)}`,
);

/*
  MARK SUBSTITUTION — a mark REPLACED rather than duplicated.

  Measured on the corpus 2026-08-03: 368 of 2,027 chunks (18.2%) across 13
  documents carried this, all stored `quality_flag = 'clean'` and all quotable.
  The mark-ratio rule cannot see it because substituted text has FEWER marks
  than well-formed Thai, not more.
*/
// guard-allow:no-thai-in-ui — corrupt corpus text, verbatim, as a fixture
const SUBSTITUTED = [
  "สารบัญเรื่อง หน*าหลักการและเหตุผล",        // หน้า
  "ค7าใช:จ7ายในการพัฒนาโครงการ",              // ค่าใช้จ่าย
  "เครื่องคอมพิวเตอรNแมiขiาย STAGING",        // คอมพิวเตอร์แม่ข่าย
  "การพัฒนาระบบต+นแบบ (Prototype model)",     // ต้นแบบ
  "ปรับปรุงเว็บไซต>สถาบันวิจัย",               // เว็บไซต์
];
record(
  "pdf: a mark REPLACED by a digit, symbol or lone letter IS flagged",
  SUBSTITUTED.every((t) => runLooksCorrupt(t)),
  `${SUBSTITUTED.filter((t) => runLooksCorrupt(t)).length} of ${SUBSTITUTED.length} detected`,
);

/*
  THE FALSE POSITIVES THAT BROKE TWO EARLIER ATTEMPTS.

  Thai puts . , / - ( ) _ next to letters constantly. A first pattern flagged
  all of these, which would have made most of the corpus unquotable — a
  worse outcome than the bug, and one that would have looked like caution.
*/
// guard-allow:no-thai-in-ui — legitimate Thai punctuation, as a fixture
const LEGITIMATE = [
  "เวลา 13.30 น.วาระที่ 1 เรื่องที่แจ้งให้ทราบ",   // น.ว — abbreviation
  "ต้องสอดคล้องตามพ.ร.บ. ว่าด้วยการกระทำความผิด", // พ.ร.บ.
  "สามารถ แก้ไข / ลบ / ปิด/เนื้อหาได้",           // ปิด/เ
  "การรับ-ส่งข้อมูลสามารถดำเนินการได้",           // รับ-ส่ง
  "(องค์การมหาชน)ชื่อเว็บไซต์",                   // )ช
  "ชื่อโครงการ_หัวข้อการประชุม_เวอร์ชั่น",         // filename template
  "ระบบ GIT Omni Channel รองรับผู้ใช้",           // embedded English
  "งบประมาณปี ๒๕๖๗ จำนวน ๕๐๐ บาท",              // Thai numerals
];
record(
  "pdf: legitimate Thai punctuation and embedded English are NOT flagged",
  LEGITIMATE.every((t) => !runLooksCorrupt(t)),
  LEGITIMATE.filter((t) => runLooksCorrupt(t)).map((t) => t.slice(0, 24)).join(" · ") || "none flagged",
);

/*
  CANARY: the rule must be able to say NO for the right reason.

  A lone Latin letter between two Thai characters is corruption; a WORD of them
  is an English term the document really contains. If the second were flagged,
  every Thai sentence mentioning a system name would become unquotable.
*/
record(
  "pdf: CANARY — one letter between Thai is corrupt, a whole word is not",
  // guard-allow:no-thai-in-ui — minimal pair
  runLooksCorrupt("แมiขiาย") === true && runLooksCorrupt("ระบบGITพร้อม") === false,
  // guard-allow:no-thai-in-ui — minimal pair
  `lone letter -> ${runLooksCorrupt("แมiขiาย")} · word -> ${runLooksCorrupt("ระบบGITพร้อม")}`,
);

record(
  "pdf: plain English and numbers are never flagged",
  !runLooksCorrupt("Section 4.3.1 Payment milestones 1,250,000 THB") &&
    !runLooksCorrupt("") && !runLooksCorrupt("   "),
  "no Thai marks present, so the ratio test does not apply",
);

// ===========================================================================
// classifyDocument — the free classifier, and a SECURITY decision.
//
// doc_type feeds sensitivity_for_doc_type() in 0003:
//   contract, cost_sheet -> 30 (manager+) · sow, tor -> 20 (senior+) · else 0
// so a contract read as `unclassified` is a junior reading contract terms.
// ===========================================================================

const { classifyDocument, looksLikeBlankTemplate } =
  await import("../src/lib/ingest/classify.ts");

const cls = (filename: string, text = "", kind = "docx") =>
  classifyDocument({ filename, kind, text });

// --- filename beats content ----------------------------------------------
// A contract that MENTIONS a cost sheet is still a contract.
const contractMentioning = cls("SOW-DMCR-MOU.docx", "This agreement references the attached cost sheet and price schedule.");
record(
  "classify: the filename outranks a passing mention in the content",
  contractMentioning.docType === "sow" || contractMentioning.docType === "contract",
  `-> ${contractMentioning.docType}\n  signals: ${contractMentioning.signals.join(" · ")}`,
);

// --- Thai filenames ------------------------------------------------------
// guard-allow:no-thai-in-ui — corpus fixtures, not UI strings.
const thaiCases: [string, string][] = [
  ["สัญญาจ้างพัฒนาระบบ.docx", "contract"],
  ["ขอบเขตของงาน-DMCR.docx", "sow"],
  ["ข้อกำหนดและขอบเขตงาน.pdf", "tor"],
  ["ใบเสนอราคา-2569.xlsx", "cost_sheet"],
  ["รายงานการประชุม-ครั้งที่-3.docx", "meeting_record"],
  ["คู่มือการใช้งานระบบ.pdf", "user_manual"],
];
for (const [filename, expected] of thaiCases) {
  const got = cls(filename).docType;
  record(`classify: ${filename} -> ${expected}`, got === expected, got === expected ? "" : `got ${got}`);
}

// --- English filenames ---------------------------------------------------
const englishCases: [string, string][] = [
  ["19.WP-SE-Traceabilities-01.xlsx", "traceability"],
  ["TOR_final_v3.pdf", "tor"],
  ["BOQ-phase-2.xlsx", "cost_sheet"],
  ["UAT-Report-signed.pdf", "uat_report"],
  ["Project Plan 2026.xlsx", "project_plan"],
];
for (const [filename, expected] of englishCases) {
  const got = cls(filename).docType;
  record(`classify: ${filename} -> ${expected}`, got === expected, got === expected ? "" : `got ${got}`);
}

// --- the acronym boundary, both directions -------------------------------
/*
  `\b` treats `_` as a WORD character, so `/\btor\b/` never matched
  `TOR_final_v3.pdf` — the exact filename shape this corpus uses. Measured
  before the fix: that name classified as `unclassified`, which would have left
  a TOR at sensitivity 0 AND invisible to the coverage gate.

  The fix must not swing the other way into bare substring matching.
*/
const overEager: [string, string][] = [
  ["software-architecture.docx", "sow"],       // 'sow' inside 'software'
  ["translation-notes.docx", "sla"],           // 'sla' inside 'translation'
  ["torch-integration.md", "tor"],             // 'tor' inside 'torch'
];
for (const [filename, mustNotBe] of overEager) {
  const got = cls(filename).docType;
  record(
    `classify: "${filename}" is not read as ${mustNotBe} — the acronym is a substring, not a word`,
    got !== mustNotBe,
    `-> ${got}`,
  );
}

// --- THE ASYMMETRY -------------------------------------------------------
// Where the evidence is ambiguous between a commercial type and a general one,
// the commercial (more restrictive) label must win. Over-restriction is
// recoverable by asking a manager; a leak is not.
const ambiguous = cls("meeting-notes-about-the-contract.docx");
record(
  "classify: an ambiguous name resolves to the RESTRICTIVE type, and says so",
  ambiguous.docType === "contract" && ambiguous.erredRestrictive === true,
  `-> ${ambiguous.docType}  erredRestrictive=${ambiguous.erredRestrictive}\n` +
    `  ${ambiguous.signals.filter((s) => s.includes("safer")).join("") || "(no safer-error signal)"}`,
);

const contentOnly = cls("scan_0042.pdf", "สัญญาจ้างเลขที่ 12/2569 ระหว่างกรมทรัพยากรทางทะเล");  // guard-allow:no-thai-in-ui
record(
  "classify: an unhelpful filename still yields the restrictive type from content",
  contentOnly.docType === "contract" && contentOnly.erredRestrictive === true,
  `-> ${contentOnly.docType} erredRestrictive=${contentOnly.erredRestrictive}`,
);

// --- nothing matched is `unclassified`, never a guess ---------------------
const nothing = cls("IMG_2049.docx", "some prose with no document-type words in it at all");
record(
  "classify: no signal means unclassified — never a guess",
  nothing.docType === "unclassified" && nothing.signals.length === 0,
  `-> ${nothing.docType}, ${nothing.signals.length} signal(s)`,
);

// --- blank templates -----------------------------------------------------
// A blank form is indistinguishable from a real document by every other
// measure: right title, right headings, right doc_type. It will be retrieved
// and cited as though it stated something. What it states is where to write.
const blank = "ชื่อโครงการ: ______________________\nผู้รับจ้าง: ______________________\nวันที่: ..................\nมูลค่า: ______________________";  // guard-allow:no-thai-in-ui
record(
  "classify: a form full of fill-in rules is flagged as a blank template",
  looksLikeBlankTemplate(blank) === true,
  `fill-in ratio over the threshold`,
);
record(
  "classify: real prose is NOT flagged as a blank template",
  looksLikeBlankTemplate(THAI_CLAUSE.repeat(6)) === false &&
    looksLikeBlankTemplate("A short note.") === false,
  "prose has no fill-in runs; text under 40 chars is not judged at all",
);

// --- fragments, from the filename only -----------------------------------
// Content-based fragment detection would mean deciding a document "starts
// mid-sentence", which on unspaced Thai produces false positives on whole
// files — and a false fragment flag makes a good document look untrustworthy.
const frag = cls("TOR-part-2.pdf");
record(
  "classify: a filename that names a part flags a fragment, with a reason",
  frag.isFragment === true && Boolean(frag.fragmentNote),
  `isFragment=${frag.isFragment} note: ${frag.fragmentNote}`,
);
record(
  "classify: an ordinary filename is not a fragment",
  cls("TOR_final_v3.pdf").isFragment === false,
  "version suffixes and dates must not read as page ranges",
);


// ===========================================================================
// XLSX RECORDS: a MULTI-ROW header band, a section band, and what must not be
// lost. Every case here was found by reading the real corpus, not imagined.
// ===========================================================================
{
  const { findHeaderBand } = await import("../src/lib/ingest/xlsx-records.ts");

  // guard-allow:no-thai-in-ui — corpus fixtures, not UI strings.
  const B = [
    "No.",                 // 0  key column header, merged down the whole band
    "System Implementation Process", // 1 group header, merged across 2 columns
    "Design Specification",// 2  sub-header, left column of the group
    "Test Case ID",        // 3  sub-header, right column of the group
    "โครงการ Insee",        // 4  a title band across the table
    "PJ : INSEE-001",      // 5  the record's id
    "Payment Gateway",     // 6  a value under Design Specification
    "EEC001-TC001",        // 7  a value under Test Case ID
    "Remarks",             // 8  a header whose column holds NO data
  ];
  const v = (i: number) => `<v>${i}</v>`;
  const zip = makeZip([
    ["xl/workbook.xml",
      `<workbook xmlns:r="x"><sheets><sheet name="Trace" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels",
      `<Relationships><Relationship Id="rId1" Target="worksheets/s.xml"/></Relationships>`],
    ["xl/sharedStrings.xml", `<sst>${B.map((x) => `<si><t>${x}</t></si>`).join("")}</sst>`],
    ["xl/styles.xml", `<styleSheet><cellXfs><xf numFmtId="0"/></cellXfs></styleSheet>`],
    ["xl/worksheets/s.xml",
      `<worksheet><sheetData>` +
      // row 1: group header — merged across C1:D1, and "No." merged down A1:A2
      `<row r="1"><c r="A1" t="s">${v(0)}</c><c r="C1" t="s">${v(1)}</c><c r="E1" t="s">${v(8)}</c></row>` +
      // row 2: the column headers
      `<row r="2"><c r="C2" t="s">${v(2)}</c><c r="D2" t="s">${v(3)}</c></row>` +
      // row 3: a title band across every column — a module heading
      `<row r="3"><c r="A3" t="s">${v(4)}</c><c r="B3" t="s">${v(4)}</c><c r="C3" t="s">${v(4)}</c><c r="D3" t="s">${v(4)}</c></row>` +
      // rows 4-5: one record
      `<row r="4"><c r="A4" t="s">${v(5)}</c><c r="C4" t="s">${v(6)}</c></row>` +
      `<row r="5"><c r="D5" t="s">${v(7)}</c></row>` +
      `</sheetData><mergeCells count="2"><mergeCell ref="C1:D1"/><mergeCell ref="A1:A2"/></mergeCells></worksheet>`],
  ]);

  const [sheet] = await extractXlsx(zip);
  const band = findHeaderBand(sheet);
  const recs = recordsFromSheet(sheet);
  const data = recs.filter((r) => r.recordLabel === "PJ : INSEE-001");

  record(
    "xlsx band: a two-row header is read as ONE band, not a header plus a record",
    band.bottom === band.top + 1,
    `band rows ${band.top + 1}-${band.bottom + 1} (0-based ${band.top}..${band.bottom})`,
  );

  record(
    "xlsx band: CANARY: the column-header row does not become a record",
    !recs.some((r) => r.recordLabel === "Design Specification" || r.recordLabel === "Test Case ID"),
    "its values are column names; as a record they would read as data",
  );

  const paths = data[0]?.fields.map((f) => f.headerPath.join(" > ")) ?? [];
  record(
    "xlsx band: a grouped column carries group AND column, not the group alone",
    paths.includes("System Implementation Process > Design Specification") &&
      paths.includes("System Implementation Process > Test Case ID"),
    paths.join(" | ") || "(no fields)",
  );

  record(
    "xlsx band: CANARY: two grouped columns do not share one label",
    new Set(paths).size === paths.length,
    "identical labels on different columns is the defect this fixes",
  );

  record(
    "xlsx section: a merged band becomes the SECTION of what follows it",
    data[0]?.section === "โครงการ Insee",
    `section=${data[0]?.section ?? "(none)"}`,
  );

  record(
    "xlsx section: CANARY: and is not emitted as a record of its own",
    !recs.some((r) => r.recordLabel === "โครงการ Insee" && r.fields.length > 0),
    "eight identical fields is a citation that says nothing",
  );

  /*
    The band swallowed row 2, and `Remarks` labels a column no record fills — so
    without the preamble record the string would vanish from the corpus. Fifteen
    real strings did, measured, including a confidentiality marking.
  */
  const allText = recs.map((r) => r.text).join("\n");
  record(
    "xlsx band: CANARY: a header whose column holds no data is still in the text",
    allText.includes("Remarks"),
    "losing content is worse than labelling it awkwardly",
  );
}

// ---------------------------------------------------------------------------
const failed = results.filter((r) => !r.pass);
console.log("");
summary({ name: "ingest-checks", passed: results.length - failed.length, failed: failed.length });
