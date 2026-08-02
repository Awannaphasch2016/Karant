import type { Sheet } from "../xlsx.ts";
import { colName } from "../xlsx.ts";
import { nfc } from "../normalise.ts";

/**
 * Typed extraction of a correction / issue register.
 *
 * The third of the four typed tables SPRINTS.md S4 names as carrying the demo
 * answers, after `test_cases` and `risks`.
 *
 * ---------------------------------------------------------------------------
 * `caused_by` IS NOT IN THE DOCUMENT, AND THAT IS THE FINDING
 * ---------------------------------------------------------------------------
 *
 * 0005 calls `caused_by` *"the most valuable column in the whole migration"*,
 * because *"the GIT project's formal 30-item risk register predicted none of
 * its three real blockers, and two of those were caused by the client"* — and
 * says that fact *"is only recoverable if this is recorded at extraction
 * time"*.
 *
 * Measured against the real file, both halves of that check out and the last
 * clause does not:
 *
 *   - the risk register really does hold exactly **30 items** (extracted, and
 *     none of them names a server-access or analytics dependency)
 *   - `Correction Register` really does hold exactly **3 rows**, and reading
 *     them, two are client dependencies: one waiting on server credentials,
 *     one on an analytics property
 *   - **no column anywhere in the workbook states who caused anything.** The
 *     sheet has `Assign`, `Open By`, `Status`, `Priority`, `ผลกระทบโครงการ`
 *     and `วิธีการแก้ไขปัญหา`. Cause is inferable by a human reading Thai
 *     free text, and by nothing else.
 *
 * So this extractor writes `caused_by = 'unknown'` and does not guess. Deriving
 * "the client caused this" from a fix method that mentions requesting access
 * would be an inference presented as a record — and it would be presented to a
 * software house in a dispute with its client about exactly that question.
 *
 * The column is still worth having, and the two ways to fill it honestly are a
 * human pass in the UI or the S4 LLM extractor with the sentence it based the
 * judgement on stored alongside. Neither is this file's job.
 *
 * ---------------------------------------------------------------------------
 * ONE WORKBOOK, THREE REGISTERS
 * ---------------------------------------------------------------------------
 *
 * `11.WP-SE-Correction-01` carries `Issue Case` (63 rows of QA findings),
 * `Correction Register` (the 3 formal blockers) and `Issue Customer` (a
 * placeholder, one empty row). They use different column names for the same
 * things — `Case` against `Correction Register`, `QA_DateOpen` against
 * `Date Open` — so the header vocabulary below carries both.
 */

export type CorrectionRow = {
  ref: string | null;
  summary: string;
  module: string | null;
  discipline: string | null;
  severity: string | null;
  raisedBy: string | null;
  raisedOn: string | null;
  closedOn: string | null;
  fixMethod: string | null;
  causedBy: "vendor" | "client" | "third_party" | "unknown";
  sourceConfidence: number;
  anchor: {
    kind: "xlsx";
    sheet_name: string;
    sheet_id: number;
    row: number;
    cell_range: string;
    anchor_cell: string;
  };
};

/**
 * Header vocabulary, covering both registers in the same workbook.
 *
 * Matched as substrings of the normalised heading, because these cells carry
 * embedded newlines and bilingual parentheticals.
 *
 * Order matters — the first token that appears wins, so headings that contain
 * others are listed first. `QA_DateOpen` must be tested before `Date`, or the
 * date column captures the QA name's neighbour.
 */
const HEADERS: { field: string; tokens: string[] }[] = [
  { field: "raisedOn", tokens: ["qa_dateopen", "date open", "dateopen", "raised on"] },
  { field: "closedOn", tokens: ["end date", "closed on", "date closed"] },
  { field: "raisedBy", tokens: ["qa_name open", "open by", "raised by", "reported by"] },
  // `Assign` is who fixes it — a discipline in this corpus (Dev, HTML), not a person.
  { field: "discipline", tokens: ["assign", "discipline", "team"] },
  { field: "module", tokens: ["service", "module", "system", "component"] },
  { field: "severity", tokens: ["priority", "severity"] },
  // guard-allow:no-thai-in-ui — header vocabulary matched against spreadsheet cells, never rendered
  { field: "fixMethod", tokens: ["วิธีการแก้ไข", "fix method", "resolution", "solution"] },
  { field: "summary", tokens: ["correction register", "case", "issue", "problem", "defect"] },
];

const norm = (s: string) => nfc(s).toLowerCase().replace(/\s+/g, " ").trim();

const DATE = /^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})$/;

/** A row needs at least this many recognised headings to be the header row. */
const MIN_HEADER_MATCHES = 4;

function column(sheet: Sheet, col: number): { row: number; value: string }[] {
  const out: { row: number; value: string }[] = [];
  for (const [row, cells] of sheet.grid) {
    const v = cells.get(col);
    if (v && v.trim()) out.push({ row, value: v.trim() });
  }
  return out.sort((a, b) => a.row - b.row);
}

function mapColumns(sheet: Sheet): { headerRow: number; columns: Map<string, number> } | null {
  let best: { headerRow: number; columns: Map<string, number> } | null = null;
  for (const [row, cells] of sheet.grid) {
    const columns = new Map<string, number>();
    for (const [col, raw] of [...cells].sort((a, b) => a[0] - b[0])) {
      const text = norm(raw);
      if (!text) continue;
      for (const { field, tokens } of HEADERS) {
        if (columns.has(field)) continue;
        if (tokens.some((t) => text.includes(t))) { columns.set(field, col); break; }
      }
    }
    if (columns.size >= MIN_HEADER_MATCHES && (!best || columns.size > best.columns.size)) {
      best = { headerRow: row, columns };
    }
  }
  return best;
}

/** `31/12/2024` and `2024-12-31` both become `2024-12-31`; Buddhist Era folds to CE. */
function normaliseDate(raw: string | null): string | null {
  if (!raw) return null;
  const v = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(v);
  if (!m) return null;
  const [, d, mo, y] = m;
  let year = Number(y);
  if (year < 100) year += 2000;
  // PHASE-1 §F: CE = BE - 543. Left alone, a BE year stores a date 543 years
  // in the future and sorts as though the work has not happened.
  if (year > 2400) year -= 543;
  return `${year}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

/**
 * Extract corrections from one sheet.
 *
 * Returns [] for the sheets that sit beside the real registers in the same
 * workbook — `Doc_Control`, `Plan`, `GoNoGo Checklist` — and for the empty
 * `Issue Customer` placeholder.
 */
export function correctionsFromSheet(sheet: Sheet): CorrectionRow[] {
  const mapped = mapColumns(sheet);
  if (!mapped) return [];

  const { headerRow, columns } = mapped;

  /*
    `corrections.summary` is NOT NULL in 0005. A row whose summary had to be
    invented is an issue the client never raised, in a table that will be used
    to argue about what went wrong on the project.
  */
  const summaryCol = columns.get("summary");
  if (summaryCol == null) return [];

  const cols = [...columns.values()];
  const rows: CorrectionRow[] = [];

  for (const { row, value } of column(sheet, summaryCol)) {
    // Strictly below the header, and below its repeat. See risks.ts.
    if (row <= headerRow) continue;

    const cells = sheet.grid.get(row);
    if (!cells) continue;
    const at = (field: string) => {
      const col = columns.get(field);
      return col == null ? null : (cells.get(col) ?? "").trim() || null;
    };

    const summary = value;
    if (summary.length < 4) continue;

    /*
      A row that repeats the heading is the header's own second line — these
      workbooks merge two rows of headings — and a row that repeats the
      project title is the metadata block. Both look like content to a column
      scan.
    */
    if (norm(summary) === norm(sheet.name)) continue;
    if (HEADERS.some(({ tokens }) => tokens.some((t) => norm(summary) === t))) continue;

    // The register's own numbering, in an unlabelled column left of the rest.
    const leftmost = Math.min(...cols);
    let ref: string | null = null;
    for (let col = 0; col < leftmost; col++) {
      const v = (cells.get(col) ?? "").trim();
      if (/^\d{1,4}$/.test(v)) { ref = v; break; }
    }

    const raisedOn = at("raisedOn");
    const closedOn = at("closedOn");

    rows.push({
      ref,
      summary,
      module: at("module"),
      discipline: at("discipline"),
      severity: at("severity"),
      raisedBy: at("raisedBy"),
      raisedOn: raisedOn && DATE.test(raisedOn) ? normaliseDate(raisedOn) : null,
      closedOn: closedOn && DATE.test(closedOn) ? normaliseDate(closedOn) : null,
      fixMethod: at("fixMethod"),
      /*
        ALWAYS 'unknown'. See the header — no column in this workbook states
        who caused anything, and inferring it from Thai free text would put an
        inference into a table a software house may use in a dispute with its
        client. It is filled by a human or by the LLM path, with the sentence
        the judgement rests on stored beside it.
      */
      causedBy: "unknown",
      sourceConfidence: Math.min(1, columns.size / HEADERS.length),
      anchor: {
        kind: "xlsx",
        sheet_name: sheet.name,
        sheet_id: sheet.sheetId,
        row,
        cell_range: `${colName(Math.min(...cols))}${row + 1}:${colName(Math.max(...cols))}${row + 1}`,
        anchor_cell: `${colName(summaryCol)}${row + 1}`,
      },
    });
  }

  return rows;
}

export function correctionsFromWorkbook(sheets: Sheet[]): CorrectionRow[] {
  return sheets.flatMap((s) => correctionsFromSheet(s));
}
