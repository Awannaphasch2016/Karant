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
  /**
   * The merged band this record sits under — usually the module or subsystem.
   * See `isTitleBand`: nothing else in the sheet carries it.
   */
  section?: string;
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
 * How far down a sheet a header row may be found, and how far below it we look
 * for the data that proves it is one.
 */
const MAX_HEADER_SCAN = 40;
const SUPPORT_WINDOW = 25;

/**
 * The row that actually labels the table's columns.
 *
 * ---------------------------------------------------------------------------
 * WHY "FIRST ROW WITH TWO DISTINCT VALUES" WAS NOT ENOUGH
 * ---------------------------------------------------------------------------
 *
 * That rule survived one real trap — a merged group header, whose single value
 * is propagated across ten cells and only ever counts as ONE distinct value —
 * and fell straight into another.
 *
 * These workbooks open with a METADATA BLOCK: two or three cells of
 * `Created by | Areeya`, `ชื่อโครงการ | URL`, `Project Name | โครงการ…`. That is
 * two distinct values on row 1, so it won, and the real header five or ten rows
 * below was never considered. Every column then fell back to its spreadsheet
 * LETTER, and a citation rendered "Signed: UC-EEC001-207" — a true value under a
 * false label, which is worse than no label at all.
 *
 * Measured across the corpus before this change: **360 of 936 records (38.5%)
 * across 13 sheets** carried mostly letter labels.
 *
 * ---------------------------------------------------------------------------
 * WHAT SEPARATES A HEADER FROM A METADATA BLOCK
 * ---------------------------------------------------------------------------
 *
 * Not position, and not the number of distinct values — a metadata block has
 * those too, and can even repeat down several rows. What a header row has is
 * WIDTH backed by DEPTH: it labels many columns, and those same columns keep
 * being filled in the rows beneath it. A metadata block is two columns wide and
 * supports nothing.
 *
 * So every candidate is scored `width x support` and the best wins. A tie goes
 * to the earlier row, because a genuine header precedes its data.
 */
export function findHeaderRow(sheet: Sheet): number {
  /*
    WIDTH FIRST, DEPTH ONLY TO QUALIFY AND TO BREAK TIES.

    Scoring `width x support` looks reasonable and is not: a two-column metadata
    block stacked four rows deep scores 8, and so does a four-column header with
    two data rows. The tie went to the earlier row, which is the metadata block —
    caught by the fixture in `s3-ingest-checks`, not by the corpus, where tables
    are deep enough to hide it.

    What actually distinguishes a header is WIDTH. A metadata block is two
    columns wide however far down it repeats; a table header labels every column
    of its table. So support only has to prove the row is followed by data at
    all, and width decides.
  */
  let best = -1, bestWidth = 0, bestSupport = 0;
  const limit = Math.min(sheet.maxRow, MAX_HEADER_SCAN);

  for (let r = 0; r <= limit; r++) {
    const row = rowValues(sheet, r);
    const distinct = new Set(row.values());
    if (distinct.size < MIN_HEADER_CELLS) continue;

    const cols = [...row.keys()];
    /*
      A row counts as SUPPORTED by the row below it when most of its labelled
      columns are filled there. "Most" rather than "all": real tables leave
      optional columns blank, and demanding every column would reject the header
      of any table with a sparse field.
      */
    const need = Math.max(2, Math.ceil(cols.length * 0.6));
    let support = 0;
    for (let d = 1; d <= SUPPORT_WINDOW && r + d <= sheet.maxRow; d++) {
      const below = rowValues(sheet, r + d);
      if (cols.filter((cc) => (below.get(cc) ?? "") !== "").length >= need) support++;
    }

    if (support === 0) continue;   // labels with nothing beneath them are not a table
    if (cols.length > bestWidth || (cols.length === bestWidth && support > bestSupport)) {
      bestWidth = cols.length;
      bestSupport = support;
      best = r;
    }
  }

  /*
    Nothing scored: no row is followed by data that fills its columns. Fall back
    to the old rule rather than returning "no table", because a one-record sheet
    is still worth citing and would otherwise vanish from the index entirely.
  */
  if (best === -1) {
    for (let r = 0; r <= sheet.maxRow; r++) {
      if (new Set(rowValues(sheet, r).values()).size >= MIN_HEADER_CELLS) return r;
    }
  }
  return best;
}

/**
 * A header label as a reader should see it.
 *
 * Header cells in these workbooks wrap: `Customer Requirement\n(Refer to
 * TOR/SOW)`. The newline is a layout instruction inside a spreadsheet cell, and
 * carrying it into a citation breaks the line in the middle of a label.
 */
const headerLabel = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Does `upper` label GROUPS of the columns that `lower` labels individually?
 *
 * ---------------------------------------------------------------------------
 * THE SHAPE THIS EXISTS FOR, MEASURED
 * ---------------------------------------------------------------------------
 *
 * `19.WP-SE-Traceabilities-01`, sheet `INSEE Traceability` (Excel rows 8 and 9):
 *
 *     8 | No. | Customer Requirement | Function/Program Mapping | System Implementation Process x5
 *     9 | No. | Customer Requirement | Function/Program Mapping | Design Specification | Coding Ref./Rev. | Test Case ID | Test Case Description | Remarks
 *
 * Both rows are eight columns wide, so `findHeaderRow` — which scores WIDTH and
 * breaks ties toward the earlier row — returned row 8. Two things then went
 * wrong at once and neither raised anything:
 *
 *   - row 9 became a DATA RECORD whose every value is a column name
 *   - the five grouped columns all took the label `System Implementation
 *     Process`, so a record showed `System Implementation Process: Payment
 *     Gateway` and `System Implementation Process: pmg` — two different columns
 *     under one name, and the module label the citation is FOR was gone
 *
 * A group row is recognised by the thing that makes it one: a value merged
 * across adjacent columns. Excel propagates a merged value into every cell it
 * covers, so the signature is a run of identical adjacent labels — and beneath
 * that run, distinct labels in the same columns.
 */
function isGroupRowAbove(upper: Map<number, string>, lower: Map<number, string>): boolean {
  const cols = [...upper.keys()].sort((a, b) => a - b);
  if (cols.length < MIN_HEADER_CELLS) return false;

  /* A run of the same value across adjacent columns — a merged span. */
  let spanCols: number[] = [];
  for (let i = 0; i < cols.length; i++) {
    const run = [cols[i]];
    while (
      i + 1 < cols.length &&
      cols[i + 1] === cols[i] + 1 &&
      upper.get(cols[i + 1]) === upper.get(cols[i])
    ) {
      run.push(cols[++i]);
    }
    if (run.length >= 2 && run.length > spanCols.length) spanCols = run;
  }
  if (spanCols.length < 2) return false;

  /*
    The row below must actually resolve that span — distinct labels in the
    merged columns. Data would not: a merged group over five columns of numbers
    has distinct values too, so the check that separates them is that `lower`
    labels AT LEAST as many columns as `upper`. A data row under a wide header
    is routinely sparser; a second header row is not.
  */
  if (lower.size < upper.size) return false;
  const under = new Set(spanCols.map((c) => lower.get(c) ?? "").filter(Boolean));
  return under.size >= 2;
}

/**
 * The rows that together label the table's columns.
 *
 * Usually one. Two when the table has a group row above its column row — see
 * `isGroupRowAbove`. Returned as a band rather than folded into `findHeaderRow`
 * so that function keeps meaning "the top of the header", which is what its
 * own tests and the sheet-shape probe assert.
 */
export function findHeaderBand(sheet: Sheet): { top: number; bottom: number } {
  const top = findHeaderRow(sheet);
  if (top === -1) return { top, bottom: top };

  /*
    THE KEY COLUMN IS MERGED DOWN THE WHOLE HEADER BAND, and that is the signal.

    A first draft extended by one row using `isGroupRowAbove` alone, on the
    written assumption that "three-level headers exist in principle and not in
    this corpus". `11.WP-SE-Correction-01`, sheet `GIT  Test Case`, falsifies it
    in three rows (grid 3-5):

        3 | Test Scenario ( TH/EN) | … | WWP  WWP  WWP  WWP | GIT  GIT  GIT  GIT
        4 | Test Scenario ( TH/EN) | … | Test result for attempt …  (x8)
        5 | Test Scenario ( TH/EN) | … | Test Status | Test date | Issue | Remark

    `isGroupRowAbove` cannot see rows 3→4, because row 4 resolves row 3's merged
    span with ANOTHER merged span rather than with distinct labels. What holds
    across every header row and stops at the first data row is the LEFTMOST
    column: a column header spanning group rows is one cell merged vertically, so
    Excel propagates the identical value down the band. Row 6 is
    `ระบบบริหารจัดการค่าบริการ` — different, and the band ends.

    Either signal extends the band. The vertical merge catches the three-row
    case; `isGroupRowAbove` catches a band whose first column is not merged.
  */
  let bottom = top;
  const anchorCol = Math.min(...rowValues(sheet, top).keys());
  const anchorValue = rowValues(sheet, top).get(anchorCol);

  /*
    Capped. Each row consumed is a row of real data lost if the guess is wrong,
    and the failure this exists to fix is a header row eaten as data — so the
    bound errs toward keeping content. Four is one more than the deepest header
    measured in this corpus.
  */
  const MAX_BAND = 4;
  while (bottom - top < MAX_BAND - 1 && bottom + 1 <= sheet.maxRow) {
    const next = rowValues(sheet, bottom + 1);
    if (next.size === 0) break;
    const merged = Boolean(anchorValue) && next.get(anchorCol) === anchorValue;
    if (!merged && !isGroupRowAbove(rowValues(sheet, bottom), next)) break;
    /* A band with no data under it is not a band — it is the table's last rows. */
    if (bottom + 2 > sheet.maxRow) break;
    bottom++;
  }
  return { top, bottom };
}

/**
 * Build the header chain for every column.
 *
 * A merged group header contributes the outer level, so a column ends up as e.g.
 * `["ผลการทดสอบ", "รอบที่ 2"]` — the difference between a citation that reads
 * "Test result / Round 2: Passed" and one that reads "Passed".
 *
 * The group may sit ABOVE the band (a single header row with a merged title over
 * it) or BE the band's top row (a two-row header). Both are walked here, so the
 * chain is built the same way whichever shape the workbook uses.
 */
function buildHeaderPaths(sheet: Sheet, band: { top: number; bottom: number }): Map<number, string[]> {
  const paths = new Map<number, string[]>();
  const columnRow = rowValues(sheet, band.bottom);

  /*
    Columns come from the BOTTOM row of the band — the one that labels columns
    individually. A column the group row covers but the column row leaves blank
    still deserves the group's label, so those are added afterwards.
  */
  /*
    EVERY row of the band contributes columns, not just the top and the bottom.

    A three-row band's middle row can label a column the other two leave blank,
    and taking only the ends dropped it — the union is the only reading that
    cannot lose a label.
  */
  const cols = new Set<number>();
  for (let r = band.top; r <= band.bottom; r++) for (const k of rowValues(sheet, r).keys()) cols.add(k);

  for (const col of [...cols].sort((a, b) => a - b)) {
    const chain: string[] = [];
    /* Levels above the band, then the band's own rows, outermost first. */
    for (let r = band.top - HEADER_DEPTH; r <= band.bottom; r++) {
      if (r < 0) continue;
      const cell = rowValues(sheet, r).get(col);
      if (!cell) continue;
      const label = headerLabel(cell);
      // Merges propagate downward as well as across, so a group header
      // identical to the column header is routine and would produce
      // "Module / Module".
      if (label && chain[chain.length - 1] !== label) chain.push(label);
    }
    if (chain.length) paths.set(col, chain);
  }
  return paths;
}

/**
 * A row whose every filled cell carries the SAME value across three or more
 * columns — a merged band spanning the table.
 *
 * ---------------------------------------------------------------------------
 * WHY THESE ARE CARRIED, NOT DROPPED
 * ---------------------------------------------------------------------------
 *
 * They arrive as records with eight identical fields — a citation that says
 * nothing, sitting between two that say a lot — so the first version of this
 * skipped them. **Diffing the corpus before and after showed that was wrong.**
 * Removing them deleted 120 records, and among them:
 *
 *     11.WP-SE-Correction-01 · GIT Test Case · A113:L113 · "- Vote & Poll"
 *     11.WP-SE-Correction-01 · GIT Test Case · A127:L127 · "กระดานข้อคิดเห็น"
 *     11.WP-SE-Correction-01 · GIT Test Case · A141:L141 · "ระบบการขอใช้สิทธิ…"
 *
 * Those are MODULE HEADINGS. Each names the subsystem the test cases beneath it
 * belong to, and nothing else in the sheet carries that name — dropping them
 * destroyed the only copy.
 *
 * No shape distinguishes a module heading from a project title: both are one
 * value merged across every column. So neither is dropped. The band becomes the
 * SECTION of the records that follow it, which loses nothing and gives every
 * test case the module name it sits under — the "module" S5's acceptance box
 * asks a citation to resolve.
 *
 * Three columns rather than two, because a genuine two-column row that happens
 * to repeat a value is a real, if dull, record.
 */
function isTitleBand(row: Map<number, string>): boolean {
  if (row.size < 3) return false;
  return new Set(row.values()).size === 1;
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
  const band = findHeaderBand(sheet);
  const headerRow = band.bottom;
  if (band.top === -1) return [];

  const headerPaths = buildHeaderPaths(sheet, band);
  const keyCol = findKeyColumn(sheet, headerRow, headerPaths);
  const records: XlsxRecord[] = [];

  let section: string | null = null;
  let sectionRow = -1;
  /*
    A SECTION WITH NOTHING UNDER IT IS STILL CONTENT.

    Carrying a band onto the records beneath it loses the band entirely when no
    record follows — a heading at the foot of a sheet, or two bands in a row.
    Measured: `การจัดระดับความเสี่ยง (Risk Level)` went from 50 occurrences to
    ZERO, and `บริษัทฯ เห็นชอบ และยืนยันการใช้งาน…` from 4 to zero. Both are real
    text a reader might cite.

    So an unused section is emitted as a record of its own, exactly as it was
    before sections existed. Nothing this file does may delete a value that is
    in the workbook.
  */
  let sectionUsed = false;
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
      ...(section ? [`Section: ${section}`] : []),
      `${keyPath.join(" / ") || "Record"}: ${groupKey}`,
      ...fields.map((f) => `${f.headerPath.join(" / ")}: ${f.value}`),
    ];

    sectionUsed = true;
    records.push({
      sheetName: sheet.name,
      sheetId: sheet.sheetId,
      anchorCell,
      cellRange,
      headerPath: keyPath,
      recordLabel: groupKey,
      ...(section ? { section } : {}),
      fields,
      text: lines.join("\n"),
    });
  };

  /*
    THE ROWS THE BAND SWALLOWED ARE EMITTED ONCE, AS A PREAMBLE.

    Before the band existed, `headerRow + 1 …` were ordinary records, so widening
    the header deletes them. Their VALUES mostly survive as labels — but only on
    columns some record has data in. Measured across the corpus, fifteen distinct
    strings vanished entirely, among them `October`, `week 1`, `Remarks` (all
    headers of empty columns) and `ระดับชั้นความลับ : ภายใน` — a confidentiality
    marking, which is not a string this product may quietly drop.

    So the swallowed rows come back as one record. It is noise; it is not a
    falsehood, and this file's own rule settles the trade: *losing content is
    worse than labelling it awkwardly.* Emitted only when the band actually
    widened, so a one-row header adds nothing.
  */
  if (band.bottom > band.top) {
    const lines: string[] = [];
    let lo = Infinity, hi = -Infinity;
    /*
      From `band.top`, not `band.top + 1`. The rows I SWALLOWED start one below,
      and restoring only those is enough to undo the regression — but the top row
      was never emitted either, so a header label on a column no record fills has
      always been absent. Including it costs nothing (the record is emitted
      anyway) and makes the guarantee total rather than partial.
    */
    for (let r = band.top; r <= band.bottom; r++) {
      const row = rowValues(sheet, r);
      if (!row.size) continue;
      lo = Math.min(lo, ...row.keys());
      hi = Math.max(hi, ...row.keys());
      lines.push([...row.values()].map((v) => v.replace(/\s+/g, " ").trim()).join(" · "));
    }
    if (lines.length && Number.isFinite(lo)) {
      const anchor = `${colName(lo)}${band.top + 1}`;
      records.push({
        sheetName: sheet.name,
        sheetId: sheet.sheetId,
        anchorCell: anchor,
        cellRange: `${anchor}:${colName(hi)}${band.bottom + 1}`,
        headerPath: [],
        recordLabel: "Column headings",
        fields: [],
        text: `Column headings: ${lines.join(" | ")}`,
      });
    }
  }

  /** A band that never reached a record is emitted as one. See `sectionUsed`. */
  const emitUnusedSection = () => {
    if (section === null || sectionUsed || sectionRow < 0) return;
    if (records.length >= maxRecords) return;
    const row = rowValues(sheet, sectionRow);
    const cols = [...row.keys()];
    if (!cols.length) return;
    const minCol = Math.min(...cols);
    const anchorCell = `${colName(minCol)}${sectionRow + 1}`;
    records.push({
      sheetName: sheet.name,
      sheetId: sheet.sheetId,
      anchorCell,
      cellRange: `${anchorCell}:${colName(Math.max(...cols))}${sectionRow + 1}`,
      headerPath: [],
      recordLabel: section,
      fields: [],
      text: section,
    });
    sectionUsed = true;
  };

  for (let r = headerRow + 1; r <= sheet.maxRow; r++) {
    const row = rowValues(sheet, r);
    if (row.size === 0) continue;
    /*
      A merged band names what follows it. Carried onto the records beneath
      rather than emitted as a record of its own or discarded — see
      `isTitleBand` for the corpus diff that ruled out discarding.
    */
    if (isTitleBand(row)) {
      flush();
      emitUnusedSection();
      section = [...row.values()][0];
      sectionRow = r;
      sectionUsed = false;
      groupKey = null;
      groupRows = [];
      continue;
    }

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
  emitUnusedSection();

  return records;
}

/** Every record of every sheet, in workbook order. */
export function recordsFromWorkbook(sheets: Sheet[]): XlsxRecord[] {
  return sheets.flatMap((s) => recordsFromSheet(s));
}
