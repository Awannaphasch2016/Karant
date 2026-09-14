import type { Sheet } from "../xlsx.ts";
import { colName } from "../xlsx.ts";
import { nfc } from "../normalise.ts";

/**
 * Typed extraction of test cases from a spreadsheet.
 *
 * SPRINTS.md S4: *"'How many test cases failed?' is answered by SQL over
 * `test_cases`, returns the true count, and reports both total and
 * distinct-ref counts."*
 *
 * ---------------------------------------------------------------------------
 * WHY THIS READS THE SOURCE FILE AND NOT THE CHUNKS
 * ---------------------------------------------------------------------------
 *
 * Chunks overlap by 150 characters, deliberately, so that a clause split across
 * a boundary is still retrievable whole from one side or the other. That is
 * right for retrieval and fatal for counting: measured on this corpus, reading
 * test cases out of chunk text gives **1,688 entries for 71 distinct refs** —
 * the same record counted roughly 24 times.
 *
 * A number derived that way is not slightly wrong, it is wrong by a factor, and
 * it would be wrong in the direction that makes a project look far more tested
 * than it is. So typed rows come from the grid.
 *
 * ---------------------------------------------------------------------------
 * WHY COLUMNS ARE DETECTED BY VALUE AND NOT BY HEADER
 * ---------------------------------------------------------------------------
 *
 * Because on the real corpus the headers are not there to be read. Every test
 * sheet in the GIT project puts a metadata block above the table, so
 * `findHeaderRow()` locks onto `Created by` and the real column names —
 * whatever they are — are never seen. The columns arrive labelled `A`, `B`,
 * `C`, and matching on those would be matching on nothing.
 *
 * What IS reliable is what the cells contain. A column holding `Pass`, `Fail`,
 * `Pass`, `Pass` is the result column in any language and under any heading,
 * including none. So each column is scored on the vocabulary it holds, and the
 * table is located from the columns rather than the columns from the table.
 *
 * This is a heuristic and is labelled as one: `source_confidence` records how
 * strong the signal was, and a sheet where no result column is found yields no
 * rows rather than a guess.
 */

/** A row extracted from the grid, before it is written. */
export type TestCaseRow = {
  ref: string | null;
  title: string;
  steps: string | null;
  expected: string | null;
  actual: string | null;
  result: "pass" | "fail" | "blocked" | "not_run" | "unknown";
  runKind: "staging" | "uat" | "regression" | "unknown";
  runOn: string | null;
  /** 0–1. How strongly the source looked like a test table. */
  sourceConfidence: number;
  /** Resolves to the row, not the sheet — S5 has to highlight this. */
  anchor: {
    kind: "xlsx";
    sheet_name: string;
    sheet_id: number;
    row: number;
    cell_range: string;
    anchor_cell: string;
  };
};

/*
  RESULT VOCABULARY, THAI AND ENGLISH.

  `ผ่าน` is "pass" and `ไม่ผ่าน` is "did not pass" — the second CONTAINS the
  first. Get this wrong and every failure in the corpus reads as a success:
  no error, no warning, a clean number, and a client report saying nothing
  failed. It is the most dangerous line in this file.

  TWO INDEPENDENT DEFENCES, AND EITHER ONE ALONE IS SUFFICIENT. Measured:

    vocabulary                          ไม่ผ่าน   ผ่าน
    anchored + ไม่ผ่าน first (shipped)   fail     pass
    anchored + ผ่าน first                fail     pass
    UNanchored + ไม่ผ่าน first           fail     pass
    UNanchored + ผ่าน first              PASS     pass   <- wrong

  Only removing BOTH breaks it. This was established by experiment after two
  successive versions of this comment each credited the wrong single mechanism
  — first the ordering, then the anchoring — and after a canary that stripped
  the anchors alone stayed green, because the ordering silently covered for it.

  Do not "simplify" either one on the grounds that the other is doing the work.
  Neither is. Both are, redundantly, and that redundancy is the only reason a
  single careless edit here has not already produced a report saying nothing
  failed.

  A THIRD, SEPARATE GUARD handles prose: `classifyResult` rejects anything over
  24 characters, so a comments column of Thai sentences about testing cannot
  become the result column. That is a length check, not a pattern one, and it is
  asserted separately.

  ---------------------------------------------------------------------------
  WHY THERE IS THAI IN `src/` AT ALL — guard-allow:no-thai-in-ui
  ---------------------------------------------------------------------------

  CLAUDE.md: "a Thai literal there is a hard-coded label that slipped in, NEVER
  content, because real Thai arrives at runtime from the database." That has
  been true of every file in `src/` until this one, and the guard should stay
  exactly as strict as it is.

  This is the exception the rule did not anticipate: a Thai MATCHER, not a Thai
  message. Nothing here is ever rendered. These strings are compared against
  cell values coming out of a spreadsheet, in the same category as the `hasThai`
  character class that already carries this marker in `scripts/` — and the
  comparison has to happen inside the extraction path, which is `src/`.

  Moving them out would mean either a second copy of the vocabulary or escaping
  them as `ไม...`, and an unreadable escape sequence is the last thing
  the most dangerous classification in the codebase needs.
*/
const RESULT_WORDS: [RegExp, TestCaseRow["result"]][] = [
  [/^(ไม่ผ่าน|ไม่ ผ่าน)$/u, "fail"],        // guard-allow:no-thai-in-ui — matcher vocabulary, never rendered
  [/^(fail(ed)?|ng|not ?ok|error)$/iu, "fail"],
  [/^(blocked|block|n\/?a|ไม่สามารถทดสอบได้)$/iu, "blocked"],   // guard-allow:no-thai-in-ui — matcher vocabulary
  [/^(not[ _-]?run|pending|ยังไม่ทดสอบ|รอทดสอบ)$/iu, "not_run"], // guard-allow:no-thai-in-ui — matcher vocabulary
  [/^(ผ่าน)$/u, "pass"],                    // guard-allow:no-thai-in-ui — matcher vocabulary
  /*
    `done` is deliberately NOT here.

    It was, and it made the risk register look like a test sheet: `Internal
    Risk` carries a treatment-status column full of `Done`, which cleared the
    density threshold and produced 30 test cases out of a document containing
    none. "This task is complete" and "this test passed" are different claims,
    and only one of them belongs in `test_cases`.
  */
  [/^(pass(ed)?|ok|success(ful)?)$/iu, "pass"],
];

function classifyResult(raw: string): TestCaseRow["result"] | null {
  const v = nfc(raw).trim();
  if (!v || v.length > 24) return null;
  for (const [re, out] of RESULT_WORDS) if (re.test(v)) return out;
  return null;
}

/**
 * A test reference: `TC_Training_1`, `TC-001`, `UAT-12`, `REQ_4.2`.
 *
 * Anchored, because a *sentence mentioning* TC_Training_1 is not a reference —
 * it is prose about one, and treating it as a row would invent test cases out
 * of a description of them.
 */
/*
  Spaces are allowed INSIDE the reference, because the corpus writes
  `TC_Service fee_07`. The first draft excluded them and found zero references
  in a corpus with seventy-one — a regex that was tested against what the
  reference ought to look like rather than against what it does.
*/
const REF = /^(TC|UAT|IT|ST|REQ|CR)[ _-]?[A-Za-z0-9][A-Za-z0-9._ -]{0,48}$/;

const DATE = /^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})$/;

/** Values in a column, skipping blanks. */
function column(sheet: Sheet, col: number): { row: number; value: string }[] {
  const out: { row: number; value: string }[] = [];
  for (const [row, cells] of sheet.grid) {
    const v = cells.get(col);
    if (v && v.trim()) out.push({ row, value: v.trim() });
  }
  return out.sort((a, b) => a.row - b.row);
}

/** Which run this sheet represents, from its name. */
function runKindOf(sheetName: string): TestCaseRow["runKind"] {
  const n = sheetName.toLowerCase();
  if (n.includes("uat")) return "uat";
  if (n.includes("staging") || n.includes("stage")) return "staging";
  if (n.includes("regression") || n.includes("regress")) return "regression";
  return "unknown";
}

/** A sheet is a test sheet, or it is not. Never "probably". */
const MIN_RESULT_CELLS = 3;
const MIN_REF_CELLS = 3;

/**
 * Extract typed test cases from one sheet.
 *
 * Returns [] when the sheet does not look like a test table. That is the
 * correct output for a Doc_Control tab or a go/no-go checklist, and it is much
 * better than rows invented from a sheet that happens to contain the word
 * "Pass" — a wrong row in `test_cases` is a wrong answer to "how many failed",
 * which is one of the three demo questions.
 */
export function testCasesFromSheet(sheet: Sheet): TestCaseRow[] {
  // --- locate the result column ------------------------------------------
  let resultCol = -1;
  let resultHits = 0;

  for (let col = 0; col <= sheet.maxCol; col++) {
    const values = column(sheet, col);
    if (!values.length) continue;
    const hits = values.filter((v) => classifyResult(v.value) !== null).length;
    /*
      Density, not just count. A 400-row sheet with three stray "OK"s in a
      comments column is not a result column, and the count alone cannot tell
      the two apart.
    */
    if (hits >= MIN_RESULT_CELLS && hits / values.length >= 0.5 && hits > resultHits) {
      resultCol = col;
      resultHits = hits;
    }
  }
  if (resultCol < 0) return [];

  // --- locate the reference column ---------------------------------------
  let refCol = -1;
  let refHits = 0;
  for (let col = 0; col <= sheet.maxCol; col++) {
    if (col === resultCol) continue;
    const values = column(sheet, col);
    if (!values.length) continue;
    const hits = values.filter((v) => REF.test(v.value)).length;
    if (hits >= MIN_REF_CELLS && hits > refHits) {
      refCol = col;
      refHits = hits;
    }
  }

  /*
    A REFERENCE COLUMN IS REQUIRED, AND IT IS THE DISCRIMINATOR.

    A result column alone is not enough to call something a test sheet. The
    real risk register cleared that bar — a treatment-status column of `Done`,
    `Done`, `Done` — and produced 30 test cases from a document that contains
    none. Wrong rows here are worse than missing ones: "how many test cases
    failed" is one of the three demo answers, and it is computed by counting
    this table.

    Requiring `TC_*` / `UAT-*` references somewhere in the sheet separates the
    two cleanly, because registers key on bare numbers and test tables do not.
    Individual rows may still lack a reference; the SHEET may not.
  */
  if (refCol < 0) return [];

  /*
    A DATE COLUMN IS OPTIONAL AND MUST NOT BE MISTAKEN FOR CONTENT.

    Picked before the text columns so that a date does not get assigned as the
    title of every row — which is what happens when columns are taken in order
    and the date sits between the reference and the description.
  */
  let dateCol = -1;
  for (let col = 0; col <= sheet.maxCol; col++) {
    if (col === resultCol || col === refCol) continue;
    const values = column(sheet, col);
    /*
      Density, not unanimity. The first draft required EVERY value in the
      column to parse as a date, and found none: the real sheets put a heading
      or a stray note in the same column, and one non-date cell disqualified a
      column of two hundred dates. `run_on` came back null for all 883 rows,
      which reads as "the tests have no recorded date" rather than as a
      detection bug — the quiet kind of wrong.
    */
    const dates = values.filter((v) => DATE.test(v.value)).length;
    if (dates >= MIN_RESULT_CELLS && dates / values.length >= 0.6) {
      dateCol = col;
      break;
    }
  }

  /*
    The remaining text columns, left to right, are title / steps / expected.

    Positional, and openly so. There is no vocabulary that distinguishes "what
    the tester did" from "what the system should do" — both are free Thai prose
    — and inventing a classifier for them would be guessing with extra steps.
    Excel convention puts them in that order, the corpus follows it, and
    `source_confidence` carries the fact that this part is positional.
  */
  const textCols: number[] = [];
  for (let col = 0; col <= sheet.maxCol; col++) {
    if (col === resultCol || col === refCol || col === dateCol) continue;
    const values = column(sheet, col);
    if (!values.length) continue;
    const meanLen = values.reduce((n, v) => n + v.value.length, 0) / values.length;
    if (meanLen >= 8) textCols.push(col);
  }

  const runKind = runKindOf(sheet.name);
  const rows: TestCaseRow[] = [];

  for (const { row, value } of column(sheet, resultCol)) {
    const result = classifyResult(value);
    if (!result) continue;                       // a stray word in the column

    const cells = sheet.grid.get(row);
    if (!cells) continue;

    const at = (col: number) => (col >= 0 ? (cells.get(col) ?? "").trim() : "");
    const ref = refCol >= 0 ? at(refCol) : "";

    /*
      A ROW WITHOUT A REFERENCE IS STILL A TEST CASE — but a row without a
      reference AND without a title is a stray cell, and writing it would put a
      row with no content into a table someone will count.
    */
    const title = at(textCols[0] ?? -1);
    if (!ref && !title) continue;

    /*
      And a row whose reference does not look like one is skipped rather than
      stored with a junk ref: `distinct ref` is one of the two numbers this
      table exists to report, and it is only meaningful if the refs are real.
    */
    const cleanRef = ref && REF.test(ref) ? ref : null;

    rows.push({
      ref: cleanRef,
      title: title || cleanRef || "(untitled)",
      steps: at(textCols[1] ?? -1) || null,
      expected: at(textCols[2] ?? -1) || null,
      actual: at(textCols[3] ?? -1) || null,
      result,
      runKind,
      runOn: dateCol >= 0 && DATE.test(at(dateCol)) ? normaliseDate(at(dateCol)) : null,
      /*
        Confidence, and it is a report rather than a decoration. The result
        column was found by vocabulary and is the strong signal; a reference
        column raises it; purely positional text columns do not.
      */
      sourceConfidence: cleanRef ? 0.9 : 0.6,
      anchor: {
        kind: "xlsx",
        sheet_name: sheet.name,
        sheet_id: sheet.sheetId,
        row,
        cell_range: `${colName(Math.min(refCol >= 0 ? refCol : resultCol, ...textCols, resultCol))}${row}:${colName(Math.max(resultCol, ...textCols))}${row}`,
        anchor_cell: `${colName(refCol >= 0 ? refCol : (textCols[0] ?? resultCol))}${row}`,
      },
    });
  }

  return rows;
}

/** `31/12/2024` and `2024-12-31` both become `2024-12-31`. */
function normaliseDate(raw: string): string | null {
  const v = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(v);
  if (!m) return null;
  const [, d, mo, y] = m;
  let year = Number(y);
  if (year < 100) year += 2000;
  /*
    Buddhist Era, folded to CE. PHASE-1 §F: CE = BE − 543. A BE year in a date
    column is not exotic in this corpus — it is the default in Thai government
    documents — and left alone it would store a delivery date 543 years in the
    future, which sorts and filters as though the work has not happened.
  */
  if (year > 2400) year -= 543;
  return `${year}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

/** Every sheet in a workbook. */
export function testCasesFromWorkbook(sheets: Sheet[]): TestCaseRow[] {
  return sheets.flatMap((s) => testCasesFromSheet(s));
}
