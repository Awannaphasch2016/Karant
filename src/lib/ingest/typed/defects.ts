import type { Sheet } from "../xlsx.ts";
import { colName } from "../xlsx.ts";
import { nfc } from "../normalise.ts";

/**
 * Typed extraction of a defect report.
 *
 * The fourth of the tables SPRINTS.md S4 names as carrying the demo answers,
 * after `test_cases`, `risks` and `corrections`.
 *
 * ---------------------------------------------------------------------------
 * THE CORPUS HAS BOTH FILLED AND UNFILLED COPIES OF THE SAME FORM
 * ---------------------------------------------------------------------------
 *
 * This extractor was nearly not built, on the claim that "the corpus has no
 * defect register distinct from Issue Case". That claim was wrong, and it was
 * wrong because nobody looked. There are FOUR `GIT Defect Report (STAGING)`
 * sheets, and they are not the same:
 *
 *   20.…_Template            0 defects, 25 rows refused as scaffold
 *   26.…_UAT                 0 defects, 25 rows refused
 *   24.…_Test Report_Result  3 REAL DEFECTS, 24 rows refused
 *   27.…_UAT Report          3 REAL DEFECTS, 24 rows refused
 *
 * DEF-001, DEF-002 and DEF-003 link by `Test Case ID` to TC_Calendar_8,
 * TC_GIT Channel_4 and TC_Service fee_11 — exactly the three failures
 * `test-cases.ts` found independently.
 *
 * So filled and unfilled rows sit in the SAME SHEET, and the extractor has to
 * separate them row by row rather than accepting or rejecting a file.
 *
 * ---------------------------------------------------------------------------
 * THE TRAP: A TEMPLATE ROW LOOKS EXACTLY LIKE A DEFECT
 * ---------------------------------------------------------------------------
 *
 * Scaffold rows have a reference, a title and paragraphs of Thai. A column scan
 * accepts them, and 24 invented defects would enter a table a software house
 * uses to argue about delivery quality.
 *
 * What gives them away is the merge propagation: **a defect whose Expected
 * Result equals its Actual Result is not a defect.** That is the definition of
 * the thing, not a heuristic about this file — if the system did what was
 * expected, nothing is wrong. Rows where those two columns agree are dropped,
 * and the reason is recorded rather than inferred from a low count.
 */

export type DefectRow = {
  ref: string | null;
  testCaseRef: string | null;
  summary: string;
  module: string | null;
  surface: string | null;
  priority: string | null;
  status: string | null;
  expected: string | null;
  actual: string | null;
  sourceConfidence: number;
  anchor: {
    kind: "xlsx";
    sheet_name: string;
    sheet_id: number;
    row: number;
    cell_range: string;
    anchor_cell: string;
    /*
      The test case this defect came from. Carried in the ANCHOR because 0005's
      `defects` table has no column for it — even though `Test Case ID` is the
      second column of the software house's own form, and is what makes DEF-001
      traceable to TC_Calendar_8. Raised in 0028 rather than worked around
      silently; a first-class column is a change to 0005.
    */
    related_test_case?: string;
  };
};

/**
 * Header vocabulary, taken from the software house's own form.
 *
 * Order matters — the first token that appears wins, so headings that contain
 * others come first. `Test Case ID` must be tested before `Defect ID`, or a
 * substring match on "id" claims the wrong column.
 */
const HEADERS: { field: string; tokens: string[] }[] = [
  { field: "testCaseRef", tokens: ["test case id", "test case", "related test"] },
  { field: "ref", tokens: ["defect id", "bug id", "issue id", "defect no"] },
  { field: "expected", tokens: ["expected result", "expected"] },
  { field: "actual", tokens: ["actual result", "actual"] },
  { field: "priority", tokens: ["priority", "severity"] },
  { field: "status", tokens: ["status", "state"] },
  { field: "module", tokens: ["module", "service", "system"] },
  { field: "surface", tokens: ["surface", "page", "screen"] },
  { field: "summary", tokens: ["title", "description", "summary", "defect"] },
];

const norm = (s: string) => nfc(s).toLowerCase().replace(/\s+/g, " ").trim();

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

/** Why a row that looked like a defect was not written. */
export type DefectSkip = { row: number; reason: "template_scaffold" | "no_summary" | "header_repeat" };

export type DefectExtraction = { defects: DefectRow[]; skipped: DefectSkip[] };

/**
 * Extract defects from one sheet, and report what was deliberately not taken.
 *
 * The skip list is not diagnostics. On this corpus the whole sheet is skipped,
 * and "24 rows dropped as template scaffold" is a completely different fact
 * from "this file has no defect report" — a bare count of zero cannot tell
 * them apart, and the difference is what a user needs to know.
 */
export function defectsFromSheet(sheet: Sheet): DefectExtraction {
  const mapped = mapColumns(sheet);
  if (!mapped) return { defects: [], skipped: [] };

  const { headerRow, columns } = mapped;
  const summaryCol = columns.get("summary");
  if (summaryCol == null) return { defects: [], skipped: [] };

  const cols = [...columns.values()];
  const defects: DefectRow[] = [];
  const skipped: DefectSkip[] = [];

  for (const { row, value } of column(sheet, summaryCol)) {
    if (row <= headerRow) continue;

    const cells = sheet.grid.get(row);
    if (!cells) continue;
    const at = (field: string) => {
      const col = columns.get(field);
      return col == null ? null : (cells.get(col) ?? "").trim() || null;
    };

    const summary = value;
    if (summary.length < 4) { skipped.push({ row, reason: "no_summary" }); continue; }

    // The header's own second and third lines — these forms repeat it.
    if (HEADERS.some(({ tokens }) => tokens.some((t) => norm(summary) === t))) {
      skipped.push({ row, reason: "header_repeat" });
      continue;
    }

    const expected = at("expected");
    const actual = at("actual");

    /*
      THE DISCRIMINATOR.

      A defect whose expected result EQUALS its actual result is not a defect —
      that is what the words mean. On the template every column from `Steps to
      Reproduce` rightwards holds one merge-propagated string, so expected and
      actual agree on all 24 rows and all 24 are correctly refused.

      Requires BOTH to be present: a report that simply leaves `Actual Result`
      blank is incomplete, not a template, and is kept.
    */
    if (expected && actual && norm(expected) === norm(actual)) {
      skipped.push({ row, reason: "template_scaffold" });
      continue;
    }

    /*
      And a second signature of the same thing: priority holding a paragraph of
      Thai rather than a word. `Severity` and `Priority` are single-token
      columns in every real report; a sentence there is the merged block again,
      reaching further right than expected and equal comparison could catch.
    */
    const priority = at("priority");
    if (priority && priority.length > 24) {
      skipped.push({ row, reason: "template_scaffold" });
      continue;
    }

    defects.push({
      ref: at("ref"),
      testCaseRef: at("testCaseRef"),
      summary,
      module: at("module"),
      surface: at("surface"),
      priority,
      status: at("status"),
      expected,
      actual,
      sourceConfidence: Math.min(1, columns.size / HEADERS.length),
      anchor: {
        kind: "xlsx",
        sheet_name: sheet.name,
        sheet_id: sheet.sheetId,
        row,
        cell_range: `${colName(Math.min(...cols))}${row + 1}:${colName(Math.max(...cols))}${row + 1}`,
        anchor_cell: `${colName(summaryCol)}${row + 1}`,
        ...(at("testCaseRef") ? { related_test_case: at("testCaseRef") as string } : {}),
      },
    });
  }

  return { defects, skipped };
}

export function defectsFromWorkbook(sheets: Sheet[]): DefectExtraction {
  const all = sheets.map((s) => defectsFromSheet(s));
  return {
    defects: all.flatMap((r) => r.defects),
    skipped: all.flatMap((r) => r.skipped),
  };
}
