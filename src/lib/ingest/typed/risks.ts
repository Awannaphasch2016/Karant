import type { Sheet } from "../xlsx.ts";
import { colName } from "../xlsx.ts";
import { nfc } from "../normalise.ts";

/**
 * Typed extraction of a risk register.
 *
 * SPRINTS.md S4 names `defects`, `test_cases`, `risks` and `corrections` as the
 * four typed tables that carry the demo answers — `traceability` and `sla_terms`
 * are the first things to cut. This is `risks`.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS MATCHES ON HEADERS AND `test-cases.ts` DOES NOT
 * ---------------------------------------------------------------------------
 *
 * Not inconsistency — the two documents are genuinely different, and using one
 * strategy for both would work badly on one of them.
 *
 * Every GIT test sheet puts a metadata block above the table, so header
 * detection locks onto `Created by` and the real column names are never seen.
 * There, the only reliable signal is what the CELLS contain: a column of
 * `Pass`/`Fail` is the result column under any heading, including none.
 *
 * The risk registers are the opposite. Their headers are present, explicit and
 * stable — `Risk Cluster`, `Risk Identify`, `ระดับความเสี่ยง` — while their
 * VALUES are mostly bare integers (`1`, `4`, `4`) that carry no vocabulary at
 * all. A likelihood of `1` and an impact of `4` are indistinguishable by value;
 * only the heading says which is which.
 *
 * So: headers here, values there, and the reason is the document rather than
 * the convenience.
 *
 * ---------------------------------------------------------------------------
 * WHAT IS DELIBERATELY NOT SET
 * ---------------------------------------------------------------------------
 *
 * `materialised` — 0005: *"Set true when a logged risk can be matched to a
 * correction that actually happened. The register-versus-reality diff is a
 * headline Phase 1 answer."* That is a JOIN between two typed tables, not a
 * property of one spreadsheet, and guessing it from the register's own status
 * column would answer "did we mark this done" when the question is "did it
 * actually happen". Left false until `corrections` exists to join against.
 */

export type RiskRow = {
  ref: string | null;
  category: string | null;
  description: string;
  likelihood: string | null;
  impact: string | null;
  mitigation: string | null;
  owner: string | null;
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
 * Header tokens, in both languages the corpus actually uses.
 *
 * Matched as SUBSTRINGS of the normalised header, because these cells carry
 * embedded newlines and parentheticals — the real heading is
 * `โอกาสในการเกิด\r\n(Proability)`, including that typo, and an equality test
 * against any tidy string would miss every one of them.
 *
 * Order matters: the first entry whose token appears wins, so more specific
 * headings are listed before the ones they contain.
 */
const HEADERS: { field: keyof Omit<RiskRow, "sourceConfidence" | "anchor">; tokens: string[] }[] = [
  // guard-allow:no-thai-in-ui — header vocabulary matched against spreadsheet cells, never rendered
  { field: "mitigation", tokens: ["มาตรการควบคุม", "current control", "existing control"] },
  // guard-allow:no-thai-in-ui — matcher vocabulary
  { field: "likelihood", tokens: ["โอกาสในการเกิด", "probability", "likelihood"] },
  // guard-allow:no-thai-in-ui — matcher vocabulary
  { field: "impact", tokens: ["ความรุนแรง", "severity", "impact"] },
  { field: "category", tokens: ["risk cluster", "cluster", "category"] },
  { field: "description", tokens: ["risk identify", "risk description", "risk event"] },
  // guard-allow:no-thai-in-ui — matcher vocabulary
  { field: "owner", tokens: ["ผู้รับผิดชอบ", "owner", "responsible"] },
];

const norm = (s: string) => nfc(s).toLowerCase().replace(/\s+/g, " ").trim();

/** Values in a column, skipping blanks. */
function column(sheet: Sheet, col: number): { row: number; value: string }[] {
  const out: { row: number; value: string }[] = [];
  for (const [row, cells] of sheet.grid) {
    const v = cells.get(col);
    if (v && v.trim()) out.push({ row, value: v.trim() });
  }
  return out.sort((a, b) => a.row - b.row);
}

/** A row needs at least this many recognised headings to be the header row. */
const MIN_HEADER_MATCHES = 3;

/**
 * Find the header row and what each column means.
 *
 * Scans every row rather than assuming a position. The registers put their
 * headers at row 9 with a repeat at row 10, and a second file in the same
 * corpus could easily put them elsewhere — a hard-coded index would extract
 * the metadata block as risks and report a healthy count.
 */
function mapColumns(sheet: Sheet): { headerRow: number; columns: Map<string, number> } | null {
  let best: { headerRow: number; columns: Map<string, number> } | null = null;

  for (const [row, cells] of sheet.grid) {
    const columns = new Map<string, number>();
    for (const [col, raw] of cells) {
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

/**
 * Extract risks from one sheet.
 *
 * Returns [] when the sheet is not a risk register — the correct output for the
 * `Update Log`, `Risk Criteria` and `STD` tabs that sit beside the real ones in
 * every one of these files.
 */
export function risksFromSheet(sheet: Sheet): RiskRow[] {
  const mapped = mapColumns(sheet);
  if (!mapped) return [];

  const { headerRow, columns } = mapped;

  /*
    A register without a DESCRIPTION column is not one this can extract.
    `risks.description` is NOT NULL in 0005, and a row whose description had to
    be invented would be a risk the client never logged, sitting in a table
    someone counts.
  */
  const descCol = columns.get("description");
  if (descCol == null) return [];

  const rows: RiskRow[] = [];
  const cols = [...columns.values()];

  for (const { row, value } of column(sheet, descCol)) {
    /*
      Everything at or above the header row is furniture — the project name,
      the assessor, the date, and the header's own repeat on the row below it.
      Skipping strictly BELOW the header is what keeps `Risk Identify` from
      being extracted as a risk called "Risk Identify".
    */
    if (row <= headerRow + 1) continue;

    const cells = sheet.grid.get(row);
    if (!cells) continue;
    const at = (field: string) => {
      const col = columns.get(field);
      return col == null ? null : (cells.get(col) ?? "").trim() || null;
    };

    const description = value;
    if (!description || description.length < 4) continue;

    /*
      The reference is the register's own row number, in whatever column sits
      left of the mapped ones — these sheets number their risks 1, 2, 3 in an
      unlabelled column A. Taken positionally and only when it is numeric, so a
      stray text cell does not become a reference.
    */
    const leftmost = Math.min(...cols);
    let ref: string | null = null;
    for (let col = 0; col < leftmost; col++) {
      const v = (cells.get(col) ?? "").trim();
      if (/^\d{1,4}$/.test(v)) { ref = v; break; }
    }

    rows.push({
      ref,
      category: at("category"),
      description,
      likelihood: at("likelihood"),
      impact: at("impact"),
      mitigation: at("mitigation"),
      owner: at("owner"),
      /*
        Confidence reports how much of the register was actually recognised.
        A sheet where only the minimum three headings matched has had most of
        its columns guessed at, and that should be visible in the row rather
        than inferred from its emptiness.
      */
      sourceConfidence: Math.min(1, columns.size / HEADERS.length),
      anchor: {
        kind: "xlsx",
        sheet_name: sheet.name,
        sheet_id: sheet.sheetId,
        row,
        cell_range: `${colName(Math.min(...cols))}${row + 1}:${colName(Math.max(...cols))}${row + 1}`,
        anchor_cell: `${colName(descCol)}${row + 1}`,
      },
    });
  }

  return rows;
}

export function risksFromWorkbook(sheets: Sheet[]): RiskRow[] {
  return sheets.flatMap((s) => risksFromSheet(s));
}
