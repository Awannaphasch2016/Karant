#!/usr/bin/env node
/**
 * S4 — typed defect extraction.
 *
 *   npm run defect-checks
 *
 * The fourth typed table. What makes this one different from `risks` and
 * `corrections` is that FILLED AND UNFILLED ROWS SIT IN THE SAME SHEET — the
 * software house pastes its test-case list into the defect scaffold and fills in
 * only the rows that actually failed.
 *
 * So the assertions are mostly about refusal: 98 scaffold rows across four
 * copies of the same form, and 6 real defects.
 */
import pg from "pg";
import "./load-env.mjs";
import { defectsFromSheet } from "../src/lib/ingest/typed/defects.ts";
import type { Sheet } from "../src/lib/ingest/xlsx.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

function sheet(name: string, rows: (string | null)[][]): Sheet {
  const grid = new Map<number, Map<number, string>>();
  let maxCol = 0;
  rows.forEach((cells, r) => {
    const m = new Map<number, string>();
    cells.forEach((v, c) => { if (v != null && v !== "") { m.set(c, v); maxCol = Math.max(maxCol, c); } });
    if (m.size) grid.set(r, m);
  });
  return { name, sheetId: 1, grid, merges: [], maxRow: rows.length - 1, maxCol, nonEmpty: 0 };
}

const HEADER = ["Defect ID", "Test Case ID", "Title", "Description", "Steps to Reproduce",
  "Expected Result", "Actual Result", "Severity", "Priority"];

/*
  The real shape: the header repeated on three consecutive rows, then a mix of
  scaffold rows (every column right of Description holding one merge-propagated
  string) and genuinely filled ones.
*/
const MIXED = sheet("GIT Defect Report (STAGING)", [
  HEADER, HEADER, HEADER,
  // Scaffold: expected === actual, because the merge spans E:I.
  ["TC_Training_3", "TC_Training_3", "กรณีลบข้อมูล 1 รายการ", "เลือกรายการที่ต้องการลบ",
   "ระบบแสดง Popup ยืนยัน", "ระบบแสดง Popup ยืนยัน", "ระบบแสดง Popup ยืนยัน", "ระบบแสดง Popup ยืนยัน", "ระบบแสดง Popup ยืนยัน"],
  ["TC_Training_4", "TC_Training_4", "กรณีลบข้อมูลหลายรายการ", "คลิก Checkbox",
   "ระบบแสดง Popup ยืนยัน", "ระบบแสดง Popup ยืนยัน", "ระบบแสดง Popup ยืนยัน", "ระบบแสดง Popup ยืนยัน", "ระบบแสดง Popup ยืนยัน"],
  // Filled: expected differs from actual, and Severity/Priority are single words.
  ["DEF-001", "TC_Calendar_8", "ระบบไม่สามารถจัดลำดับข้อมูลปฏิทินได้", "กดปุ่มจัดเรียง",
   "กดปุ่ม", "ข้อมูลถูกบันทึกและแสดงรายการที่จัดเรียง", "ระบบไม่บันทึกข้อมูลและแสดงข้อมูลคงเดิม", "Major", "Major"],
]);

// ---------------------------------------------------------------------------
console.log("\nFilled and unfilled rows in the same sheet");
// ---------------------------------------------------------------------------

const r = defectsFromSheet(MIXED);

check("the one filled row is extracted",
  r.defects.length === 1 && r.defects[0].ref === "DEF-001",
  `${r.defects.length} defect(s): ${r.defects.map((d) => d.ref).join(", ")}`);

/*
  THE DISCRIMINATOR, AND IT IS A DEFINITION RATHER THAN A HEURISTIC.

  A defect whose expected result EQUALS its actual result is not a defect — if
  the system did what was expected, nothing is wrong. On the template every
  column right of `Description` holds one merge-propagated string, so the two
  agree and the row is refused.
*/
check("scaffold rows are refused as template_scaffold, not silently dropped",
  r.skipped.filter((s) => s.reason === "template_scaffold").length === 2,
  `${r.skipped.length} skipped: ${[...new Set(r.skipped.map((s) => s.reason))].join(", ")}`);

check("the header's own repeats are refused separately",
  r.skipped.some((s) => s.reason === "header_repeat"),
  `${r.skipped.filter((s) => s.reason === "header_repeat").length} header repeat(s)`);

/*
  The skip list is not diagnostics. "24 rows refused as scaffold" and "this file
  has no defect report" are completely different facts, and a bare count of zero
  cannot tell them apart.
*/
check("every refusal carries a reason",
  r.skipped.every((s) => Boolean(s.reason)), `${r.skipped.length} refusal(s), all explained`);

check("the test case is carried in the anchor — 0005 has no column for it",
  r.defects[0]?.anchor.related_test_case === "TC_Calendar_8",
  r.defects[0]?.anchor.related_test_case);

// ---------------------------------------------------------------------------
console.log("\nA report with a blank Actual Result is incomplete, not a template");
// ---------------------------------------------------------------------------

/*
  The equality test requires BOTH sides. A report where someone recorded the
  expectation and had not yet filled in what happened is unfinished work, and
  dropping it would hide a defect that exists.
*/
const partial = defectsFromSheet(sheet("GIT Defect Report (STAGING)", [
  HEADER,
  ["DEF-009", "TC_X_1", "ระบบค้างเมื่อกดบันทึก", "กดบันทึก", "กดปุ่ม", "ระบบบันทึกข้อมูล", null, "High", "High"],
]));
check("a defect with no Actual Result recorded is still extracted",
  partial.defects.length === 1 && partial.defects[0].ref === "DEF-009",
  `${partial.defects.length} defect(s)`);

// ---------------------------------------------------------------------------
console.log("\nAgainst the real corpus");
// ---------------------------------------------------------------------------

if (!process.env.DIRECT_URL) {
  console.log("  \x1b[33mSKIP\x1b[0m  DIRECT_URL is not set.");
} else {
  const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
  await c.connect();
  const { rows: whoRows } = await c.query(`select m.user_id, p.id project_id from org_members m
    join projects p on p.org_id = m.org_id order by role_rank(m.role) desc limit 1`);
  const me = whoRows[0];
  await c.query("begin");
  await c.query("set local role authenticated");
  await c.query("select set_config($1,$2,true)", [
    "request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);

  const { rows: [s] } = await c.query("select * from defect_summary($1)", [me.project_id]);

  check("the corpus really does contain defects",
    Number(s.total) === 6 && Number(s.distinct_refs) === 3,
    `${s.total} rows / ${s.distinct_refs} distinct refs across ${s.documents} document(s)`);

  check("every defect names the test case it came from",
    Number(s.linked_to_test_case) === Number(s.total),
    `${s.linked_to_test_case} of ${s.total} linked, ${s.distinct_test_cases} distinct test case(s)`);

  /*
    THE CROSS-CHECK BETWEEN TWO INDEPENDENTLY BUILT EXTRACTORS.

    `test-cases.ts` found three distinct failures by scanning a result column
    for Pass/Fail vocabulary. `defects.ts` found three defects by comparing
    expected against actual in a different sheet of a different file. If both
    are right they must name the same three test cases — and nothing in either
    module knows the other exists.
  */
  const { rows: joined } = await c.query(`
    select d.anchor->>'related_test_case' tc,
           (select count(*)::int from test_cases t
             where t.ref = d.anchor->>'related_test_case' and t.result = 'fail') fails
      from defects d
     group by 1, 2 order by 1`);

  check("every test case a defect names has failing rows in test_cases",
    joined.length > 0 && joined.every((j: { fails: number }) => j.fails > 0),
    joined.map((j: { tc: string; fails: number }) => `${j.tc}=${j.fails}`).join(" "));

  const { rows: [fails] } = await c.query(
    "select count(distinct ref)::int n from test_cases where result = 'fail'");
  check("the two extractors agree on HOW MANY test cases failed",
    Number(fails.n) === Number(s.distinct_test_cases),
    `test_cases says ${fails.n} distinct failures, defects names ${s.distinct_test_cases}`);

  await c.query("rollback");
  await c.end();
}

console.log(`\n${"=".repeat(72)}`);
if (failed) console.log(`failing: ${problems.join(", ")}\n`);
summary({ name: "defect-checks", passed, failed });
console.log("");
