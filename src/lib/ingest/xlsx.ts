import { parseXml } from "./xml.ts";
import { readZipEntries, extractZipEntry, type ZipEntry } from "./zip.ts";
import { nfc } from "./normalise.ts";

/**
 * XLSX → merge-resolved grids — S3 step 3.
 *
 * ------------------------------------------------------------------------
 * WHY A CELL IS NOT A CITATION, AND THEREFORE WHY THIS FILE EXISTS
 * ------------------------------------------------------------------------
 *
 * Measured on `19.WP-SE-Traceabilities-01`: **1010 × 30 cells declared, 193
 * non-empty — 0.64% density — and 108 merge ranges.** One logical requirement
 * spans B12:M24, with the column name in row 10.
 *
 * Citing "C17" on that sheet yields a bare string with no requirement id, no
 * module, no test result and no column meaning. It is a reference that resolves
 * to nothing a reader can act on, which for this product is the same as no
 * citation at all.
 *
 * So the unit here is a RESOLVED TABLE FRAGMENT, not a cell. Getting there
 * needs three things the naive reader skips:
 *
 *   1. SHARED STRINGS. Text does not live in the sheet. A cell with `t="s"`
 *      holds an INDEX into `xl/sharedStrings.xml`; read the sheet alone and
 *      every Thai label comes back as the integer 47.
 *   2. MERGES. A merged range stores its value in the TOP-LEFT cell only —
 *      every other cell in the range is present and empty. With 108 ranges on
 *      one sheet, ignoring this drops most of the labels and leaves the values
 *      they belonged to unattributed.
 *   3. DATE SERIALS. Excel stores a date as a number and says so only through
 *      the style. Left alone, `2026-03-15` is indexed and later quoted as
 *      `46096`.
 *
 * This module produces the grid. Turning a grid into records with header paths
 * is the next layer up.
 */

/** A1 → { col: 0, row: 0 }. Handles multi-letter columns (Z, AA, AB…). */
export function parseRef(ref: string): { col: number; row: number } | null {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!m) return null;
  let col = 0;
  for (const ch of m[1]) col = col * 26 + (ch.charCodeAt(0) - 64);
  return { col: col - 1, row: Number(m[2]) - 1 };
}

/** 0 → A, 25 → Z, 26 → AA. The inverse of parseRef's column half. */
export function colName(col: number): string {
  let n = col + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export type MergeRange = { top: number; left: number; bottom: number; right: number };

export type Sheet = {
  name: string;
  /** 1-based sheet order as Excel shows it. */
  sheetId: number;
  /** `grid[row][col]`, sparse — a missing entry is an empty cell. */
  grid: Map<number, Map<number, string>>;
  merges: MergeRange[];
  maxRow: number;
  maxCol: number;
  /** Non-empty cell count, before merge propagation. */
  nonEmpty: number;
};

/*
  Excel's date serials are NOT a single linear mapping, and pretending they are
  is the usual bug.

  Lotus 1-2-3 wrongly treated 1900 as a leap year; Excel copied the bug for
  file compatibility and still shows a phantom **1900-02-29 at serial 60**.
  So the sequence has a discontinuity:

    serial  1  ->  1900-01-01     epoch 1899-12-31
    serial 59  ->  1900-02-28     epoch 1899-12-31
    serial 60  ->  1900-02-29     a date that never existed
    serial 61  ->  1900-03-01     epoch 1899-12-30
    serial 45000 -> 2023-03-15    epoch 1899-12-30

  The widely-copied "just use 1899-12-30" advice is right for every date this
  corpus actually contains — Thai government project documents from the 2020s
  are all above serial 44000 — and wrong by a day below serial 60. Caught by a
  check asserting both ends rather than only the realistic one.

  Both epochs are kept because the cost is two constants, and a date silently
  off by one is exactly the class of defect that reaches a citation.
*/
const EPOCH_BEFORE_PHANTOM_MS = Date.UTC(1899, 11, 31);
const EPOCH_AFTER_PHANTOM_MS = Date.UTC(1899, 11, 30);
/** Serial 60 is the leap day that never happened. */
const PHANTOM_SERIAL = 60;

/** Built-in numFmtId values that mean "this number is a date or a time". */
const BUILTIN_DATE_FMTS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);

/**
 * Excel serial → ISO date.
 *
 * Whole serials render as a date; fractional ones carry a time and render as a
 * timestamp, because a delivery deadline of "15/03/2026 17:00" loses its
 * meaning at day resolution.
 */
export function excelSerialToIso(serial: number): string {
  // Serial 60 is Excel's phantom 1900-02-29. Report it as what the file says
  // rather than silently shifting it to a real date — a spreadsheet that
  // genuinely contains serial 60 has a data-entry problem worth seeing.
  if (Math.floor(serial) === PHANTOM_SERIAL) return "1900-02-29";

  const epoch = serial < PHANTOM_SERIAL ? EPOCH_BEFORE_PHANTOM_MS : EPOCH_AFTER_PHANTOM_MS;
  const ms = epoch + Math.round(serial * 86400000);
  const d = new Date(ms);
  if (!Number.isFinite(d.getTime())) return String(serial);
  const iso = d.toISOString();
  return serial % 1 === 0 ? iso.slice(0, 10) : iso.slice(0, 19).replace("T", " ");
}

async function readEntry(blob: Blob, entries: ZipEntry[], path: string): Promise<string | null> {
  const e = entries.find((x) => x.path === path);
  if (!e) return null;
  return (await extractZipEntry(blob, e)).text();
}

/** `xl/sharedStrings.xml` → an ordered array of strings. */
function parseSharedStrings(xml: string): string[] {
  const out: string[] = [];
  let inSi = false;
  let inT = false;
  // `<rPh>` holds phonetic guides for CJK and is NOT content; including it
  // duplicates the visible text. Thai does not use it, Japanese-authored
  // templates in a mixed corpus do.
  let inRph = 0;
  let buf = "";

  for (const ev of parseXml(xml)) {
    if (ev.type === "open") {
      if (ev.name === "si") { inSi = true; buf = ""; }
      else if (ev.name === "rPh") inRph++;
      else if (ev.name === "t" && inSi && !inRph) inT = true;
    } else if (ev.type === "close") {
      if (ev.name === "si") { inSi = false; out.push(buf); }
      else if (ev.name === "rPh") { if (inRph) inRph--; }
      else if (ev.name === "t") inT = false;
    } else if (ev.type === "text" && inT) {
      // A single <si> may hold many <t> runs when the cell has mixed
      // formatting. They are ONE string and must be concatenated with nothing
      // between them — a separator here would split a Thai word.
      buf += ev.value;
    }
  }
  return out;
}

/** `xl/styles.xml` → for each cellXf index, is it a date format? */
function parseDateStyles(xml: string): boolean[] {
  const customIsDate = new Map<number, boolean>();
  const xfIsDate: boolean[] = [];
  let inCellXfs = false;

  for (const ev of parseXml(xml)) {
    if (ev.type === "open") {
      if (ev.name === "numFmt") {
        const id = Number(ev.attrs.numFmtId);
        const code = ev.attrs.formatCode ?? "";
        // Strip quoted literals and colour/condition blocks before looking for
        // date tokens, or a currency format like `"y"#,##0` reads as a date.
        const bare = code.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "");
        customIsDate.set(id, /[ymdhs]/i.test(bare));
      } else if (ev.name === "cellXfs") {
        inCellXfs = true;
      } else if (ev.name === "xf" && inCellXfs) {
        const id = Number(ev.attrs.numFmtId ?? 0);
        xfIsDate.push(BUILTIN_DATE_FMTS.has(id) || customIsDate.get(id) === true);
      }
    } else if (ev.type === "close" && ev.name === "cellXfs") {
      inCellXfs = false;
    }
  }
  return xfIsDate;
}

/** One worksheet XML → a sparse grid plus its merge ranges. */
function parseSheet(xml: string, shared: string[], dateStyles: boolean[]): Omit<Sheet, "name" | "sheetId"> {
  const grid = new Map<number, Map<number, string>>();
  const merges: MergeRange[] = [];
  let maxRow = -1;
  let maxCol = -1;
  let nonEmpty = 0;

  let ref = "";
  let type = "";
  let styleIsDate = false;
  let inV = false;
  let inIsT = false;
  let value = "";

  const put = (row: number, col: number, text: string) => {
    if (!text) return;
    let r = grid.get(row);
    if (!r) { r = new Map(); grid.set(row, r); }
    r.set(col, text);
    if (row > maxRow) maxRow = row;
    if (col > maxCol) maxCol = col;
    nonEmpty++;
  };

  for (const ev of parseXml(xml)) {
    if (ev.type === "open") {
      if (ev.name === "c") {
        ref = ev.attrs.r ?? "";
        type = ev.attrs.t ?? "";
        const s = ev.attrs.s;
        styleIsDate = s !== undefined && dateStyles[Number(s)] === true;
        value = "";
      } else if (ev.name === "v") {
        inV = true;
      } else if (ev.name === "t") {
        inIsT = true;                       // inline string <is><t>
      } else if (ev.name === "mergeCell" && ev.attrs.ref) {
        const [a, b] = ev.attrs.ref.split(":");
        const tl = parseRef(a);
        const br = parseRef(b ?? a);
        if (tl && br) merges.push({ top: tl.row, left: tl.col, bottom: br.row, right: br.col });
      }
      continue;
    }

    if (ev.type === "close") {
      if (ev.name === "v") inV = false;
      else if (ev.name === "t") inIsT = false;
      else if (ev.name === "c") {
        const at = parseRef(ref);
        if (at && value !== "") {
          let text: string;
          if (type === "s") {
            // Shared string: the value is an INDEX, not the text.
            text = shared[Number(value)] ?? "";
          } else if (type === "inlineStr" || type === "str") {
            text = value;
          } else if (type === "b") {
            text = value === "1" ? "TRUE" : "FALSE";
          } else if (type === "e") {
            text = "";                       // #REF!, #DIV/0! — not content
          } else if (styleIsDate && value !== "" && Number.isFinite(Number(value))) {
            text = excelSerialToIso(Number(value));
          } else {
            text = value;
          }
          put(at.row, at.col, nfc(text).trim());
        }
        ref = ""; type = ""; value = ""; styleIsDate = false;
      }
      continue;
    }

    if ((inV || inIsT) && ev.value) value += ev.value;
  }

  return { grid, merges, maxRow, maxCol, nonEmpty };
}

/**
 * Propagate merged values across their ranges.
 *
 * A merged range stores its value in the top-left cell and leaves the rest
 * empty. Without this, a header spanning B10:M10 is present for column B and
 * absent for C through M — so twelve columns of data lose the only thing that
 * says what they mean.
 *
 * The grid is filled rather than the merges being consulted later, because
 * every consumer would otherwise have to know about merges and one of them
 * eventually would not.
 */
export function applyMerges(sheet: Omit<Sheet, "name" | "sheetId">): void {
  for (const m of sheet.merges) {
    const source = sheet.grid.get(m.top)?.get(m.left);
    if (!source) continue;
    for (let r = m.top; r <= m.bottom; r++) {
      let row = sheet.grid.get(r);
      if (!row) { row = new Map(); sheet.grid.set(r, row); }
      for (let c = m.left; c <= m.right; c++) {
        if (!row.has(c)) row.set(c, source);
      }
    }
    if (m.bottom > sheet.maxRow) sheet.maxRow = m.bottom;
    if (m.right > sheet.maxCol) sheet.maxCol = m.right;
  }
}

/**
 * Read every sheet of an XLSX into a merge-resolved grid.
 *
 * Sheet order and names come from `xl/workbook.xml`, and the file each sheet
 * lives in comes from the relationship id — NOT from assuming `sheet1.xml` is
 * the first sheet. Excel renumbers those on delete, so the assumption holds
 * until someone removes a tab and then silently mislabels every citation.
 */
export async function extractXlsx(blob: Blob): Promise<Sheet[]> {
  const entries = await readZipEntries(blob);

  const workbookXml = await readEntry(blob, entries, "xl/workbook.xml");
  if (!workbookXml) {
    throw new Error(
      "This .xlsx has no xl/workbook.xml. It is a zip, but not an Excel workbook — " +
        "check whether it is really a .docx or a renamed archive.",
    );
  }

  const sharedXml = await readEntry(blob, entries, "xl/sharedStrings.xml");
  const shared = sharedXml ? parseSharedStrings(sharedXml) : [];

  const stylesXml = await readEntry(blob, entries, "xl/styles.xml");
  const dateStyles = stylesXml ? parseDateStyles(stylesXml) : [];

  // r:id -> target, from xl/_rels/workbook.xml.rels
  const relsXml = await readEntry(blob, entries, "xl/_rels/workbook.xml.rels");
  const rels = new Map<string, string>();
  if (relsXml) {
    for (const ev of parseXml(relsXml)) {
      if (ev.type === "open" && ev.name === "Relationship" && ev.attrs.Id && ev.attrs.Target) {
        rels.set(ev.attrs.Id, ev.attrs.Target.replace(/^\/?xl\//, "").replace(/^\.\//, ""));
      }
    }
  }

  const declared: { name: string; sheetId: number; rid?: string }[] = [];
  for (const ev of parseXml(workbookXml)) {
    if (ev.type === "open" && ev.name === "sheet") {
      declared.push({
        name: nfc(ev.attrs.name ?? ""),
        sheetId: Number(ev.attrs.sheetId ?? declared.length + 1),
        rid: ev.attrs["r:id"],
      });
    }
  }

  const sheets: Sheet[] = [];
  for (let i = 0; i < declared.length; i++) {
    const d = declared[i];
    const target = (d.rid && rels.get(d.rid)) || `worksheets/sheet${i + 1}.xml`;
    const xml = await readEntry(blob, entries, `xl/${target}`);
    if (!xml) continue;

    const parsed = parseSheet(xml, shared, dateStyles);
    applyMerges(parsed);
    sheets.push({ name: d.name || `Sheet${i + 1}`, sheetId: d.sheetId, ...parsed });
  }

  return sheets;
}
