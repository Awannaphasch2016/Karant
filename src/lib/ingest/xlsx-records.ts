import { colName, type Sheet } from "./xlsx.ts";

/**
 * Grid → citable records — the other half of S3's XLSX path.
 *
 * ------------------------------------------------------------------------
 * THE PROBLEM THIS SOLVES, IN THE MEASURED CASE
 * ------------------------------------------------------------------------
 *
 * `19.WP-SE-Traceabilities-01`: 1010 × 30 cells declared, 193 non-empty
 * (0.64% density), 108 merge ranges. **One logical requirement spans B12:M24,
 * with the column name in row 10.**
 *
 * Citing "C17" on that sheet returns a bare string. No requirement id, no
 * module, no test result, no column meaning — a citation that resolves to
 * nothing a reader can act on, which for this product is the same as no
 * citation. PHASE-1 §8 is explicit: the `xlsx` anchor carries `sheet_name`,
 * `sheet_id`, `anchor_cell`, `cell_range`, `header_path` and `record_label`,
 * because it must name **a resolved table fragment, not a cell reference**.
 *
 * ------------------------------------------------------------------------
 * THE TWO HEURISTICS, NAMED AS HEURISTICS
 * ------------------------------------------------------------------------
 *
 * Neither is a specification — spreadsheets have no schema and these are
 * inferences that will sometimes be wrong. Both are chosen so that being wrong
 * degrades to "less useful" rather than to "wrong content":
 *
 *   HEADER ROW — the first row carrying at least two non-empty cells. Rows
 *   above it hold one cell or none: a title, a document number, a date. They
 *   become the sheet preamble rather than being mistaken for data.
 *
 *   RECORD GROUPING — consecutive rows sharing the same value in the key
 *   column are ONE record. This is what makes B12:M24 a single requirement
 *   rather than thirteen fragments: merges were already propagated into the
 *   grid, so all thirteen rows carry the requirement id, and grouping on it
 *   reassembles exactly the span the author drew.
 *
 * If the header guess is wrong, a record still contains its own cell values and
 * still cites a real range — the labels are just less helpful. Nothing is
 * fabricated and nothing is dropped.
 */

export type XlsxField = {
  /** The header chain for this column, outermost first. */
  headerPath: string[];
  value: string;
  /** Where this value actually is, for the viewer to highlight. */
  cell: string;
};

export type XlsxRecord = {
  sheetName: string;
  sheetId: number;
  /** Top-left cell of the record. */
  anchorCell: string;
  /** The full span, e.g. `B12:M24`. */
  cellRange: string;
  /** The key column's header chain — what this record IS. */
  headerPath: string[];
  /** The key column's value — a requirement id, a milestone name. */
  recordLabel: string;
  fields: XlsxField[];
  /** Rendered for indexing and for quoting back verbatim. */
  text: string;
};

/** A row with fewer than this many values is not a header. */
const MIN_HEADER_CELLS = 2;

/**
 * How many rows above the header row may contribute to a header path.
 *
 * One. A merged group header sits directly above its column headers; anything
 * further up is a title, and walking further would staple the document's name
 * onto every field.
 */
const HEADER_DEPTH = 1;

function rowValues(sheet: Sheet, row: number): Map<number, string> {
  return sheet.grid.get(row) ?? new Map();
}

/**
 * The first row with at least two DISTINCT values. -1 when there is no table.
 *
 * "Distinct" is doing the real work, and the first version of this function
 * omitted it and was wrong on the very sheet this module exists for.
 *
 * A merged group header — `D9:M9` holding one label across ten columns — has
 * its value propagated into all ten cells by `applyMerges`. Counting cells, it
 * looks like a ten-column header row and wins over the actual header row
 * beneath it. Everything downstream then shifts: the key column is picked from
 * the wrong row, records group on the wrong value, and the citation range
 * starts two rows too high.
 *
 * Counting distinct values separates them cleanly. A group header is one value
 * repeated; a header row is several different ones.
 */
export function findHeaderRow(sheet: Sheet): number {
  for (let r = 0; r <= sheet.maxRow; r++) {
    const distinct = new Set(rowValues(sheet, r).values());
    if (distinct.size >= MIN_HEADER_CELLS) return r;
  }
  return -1;
}

/**
 * Build the header chain for every column.
 *
 * A merged group header directly above the column header contributes the outer
 * level, so a column ends up as e.g. `["ผลการทดสอบ", "รอบที่ 2"]` — which is
 * the difference between a citation that reads "Test result / Round 2: Passed"
 * and one that reads "Passed".
 */
function buildHeaderPaths(sheet: Sheet, headerRow: number): Map<number, string[]> {
  const paths = new Map<number, string[]>();
  const header = rowValues(sheet, headerRow);

  for (const [col, label] of header) {
    const chain: string[] = [];
    for (let up = HEADER_DEPTH; up >= 1; up--) {
      const r = headerRow - up;
      if (r < 0) continue;
      const above = rowValues(sheet, r).get(col);
      // Skip a group header identical to the column header — merges propagate
      // values downward as well as across, so this happens routinely and would
      // otherwise produce "Module / Module".
      if (above && above !== label) chain.push(above);
    }
    chain.push(label);
    paths.set(col, chain);
  }
  return paths;
}

/**
 * The key column: the leftmost column that has a header AND a value on the
 * first data row.
 *
 * Leftmost rather than "the one called id", because the corpus is Thai and
 * matching on a column name would mean maintaining a list of the words a Thai
 * government template might use for "requirement number".
 */
function findKeyColumn(sheet: Sheet, headerRow: number, headerPaths: Map<number, string[]>): number {
  const cols = [...headerPaths.keys()].sort((a, b) => a - b);
  for (let r = headerRow + 1; r <= sheet.maxRow; r++) {
    const row = rowValues(sheet, r);
    if (row.size === 0) continue;
    for (const c of cols) if (row.get(c)) return c;
    break;                                  // only the first data row is asked
  }
  return cols[0] ?? 0;
}

/**
 * Turn one sheet into records.
 *
 * Empty rows are skipped, not treated as record boundaries — at 0.64% density
 * a blank row inside a merged span is the norm, and splitting on one would
 * shatter exactly the records this exists to keep whole.
 */
export function recordsFromSheet(sheet: Sheet, maxRecords = 5000): XlsxRecord[] {
  const headerRow = findHeaderRow(sheet);
  if (headerRow === -1) return [];

  const headerPaths = buildHeaderPaths(sheet, headerRow);
  const keyCol = findKeyColumn(sheet, headerRow, headerPaths);
  const records: XlsxRecord[] = [];

  let groupKey: string | null = null;
  let groupTop = -1;
  let groupBottom = -1;
  let groupRows: number[] = [];

  const flush = () => {
    if (groupKey === null || !groupRows.length) return;
    if (records.length >= maxRecords) return;

    const fields: XlsxField[] = [];
    let minCol = Infinity;
    let maxCol = -Infinity;

    for (const r of groupRows) {
      for (const [col, value] of rowValues(sheet, r)) {
        if (col < minCol) minCol = col;
        if (col > maxCol) maxCol = col;
        // The key column is the record's identity, carried on every row of a
        // merged span. Repeating it as a field would restate it once per row.
        if (col === keyCol && value === groupKey) continue;
        fields.push({
          headerPath: headerPaths.get(col) ?? [colName(col)],
          value,
          cell: `${colName(col)}${r + 1}`,
        });
      }
    }

    if (!Number.isFinite(minCol)) return;

    const keyPath = headerPaths.get(keyCol) ?? [];
    const anchorCell = `${colName(minCol)}${groupTop + 1}`;
    const cellRange = `${anchorCell}:${colName(maxCol)}${groupBottom + 1}`;

    /*
      Rendered as `Header path: value` lines rather than as a CSV row.

      A CSV row is unreadable without its header, and the header is a separate
      chunk that retrieval may not return alongside it. Repeating the label on
      every value costs characters and makes each record independently
      meaningful — which is the whole point of citing a fragment.
    */
    const lines = [
      `${keyPath.join(" / ") || "Record"}: ${groupKey}`,
      ...fields.map((f) => `${f.headerPath.join(" / ")}: ${f.value}`),
    ];

    records.push({
      sheetName: sheet.name,
      sheetId: sheet.sheetId,
      anchorCell,
      cellRange,
      headerPath: keyPath,
      recordLabel: groupKey,
      fields,
      text: lines.join("\n"),
    });
  };

  for (let r = headerRow + 1; r <= sheet.maxRow; r++) {
    const row = rowValues(sheet, r);
    if (row.size === 0) continue;

    const key = row.get(keyCol) ?? "";

    if (key && key !== groupKey) {
      flush();
      groupKey = key;
      groupTop = r;
      groupRows = [];
    } else if (groupKey === null) {
      // Data before any key value — keep it under a placeholder rather than
      // dropping it. Losing content is worse than labelling it awkwardly.
      groupKey = "(unlabelled)";
      groupTop = r;
      groupRows = [];
    }

    groupRows.push(r);
    groupBottom = r;
  }
  flush();

  return records;
}

/** Every record of every sheet, in workbook order. */
export function recordsFromWorkbook(sheets: Sheet[]): XlsxRecord[] {
  return sheets.flatMap((s) => recordsFromSheet(s));
}
