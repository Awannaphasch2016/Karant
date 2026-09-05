#!/usr/bin/env node
/**
 * S4 — typed test-case extraction.
 *
 *   npm run typed-checks
 *
 * SPRINTS.md S4: *"'How many test cases failed?' is answered by SQL over
 * `test_cases`, returns the true count, and reports BOTH total and
 * distinct-ref counts."*
 *
 * Two halves. The first is pure — synthetic sheets through
 * `testCasesFromSheet`, no database — and includes the canaries for the two
 * ways this extractor can be silently wrong. The second asserts against the
 * rows the real corpus actually produced.
 */
import pg from "pg";
import "./load-env.mjs";
import { testCasesFromSheet } from "../src/lib/ingest/typed/test-cases.ts";
import type { Sheet } from "../src/lib/ingest/xlsx.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

/** Build a sheet from rows of cell values. Columns and rows are 0-based, as xlsx.ts has them. */
function sheet(name: string, rows: (string | null)[][]): Sheet {
  const grid = new Map<number, Map<number, string>>();
  let maxCol = 0;
  rows.forEach((cells, r) => {
    const m = new Map<number, string>();
    cells.forEach((v, cIdx) => { if (v != null && v !== "") { m.set(cIdx, v); maxCol = Math.max(maxCol, cIdx); } });
    if (m.size) grid.set(r, m);
  });
  return { name, sheetId: 1, grid, merges: [], maxRow: rows.length - 1, maxCol, nonEmpty: 0 };
}

// ---------------------------------------------------------------------------
console.log("\nThe Thai result vocabulary");
// ---------------------------------------------------------------------------

/*
  THE MOST DANGEROUS LINE IN THE MODULE.

  `ผ่าน` is "pass". `ไม่ผ่าน` is "did not pass" — and it CONTAINS `ผ่าน`. A
  matcher that tests the shorter pattern first reads every failure in the corpus
  as a success, returns a clean number, and gives a client a report saying
  nothing failed.

  This is asserted rather than commented, because a future edit that reorders
  the vocabulary list would otherwise produce no error at all.
*/
const thai = testCasesFromSheet(sheet("GIT Test Case (UAT)", [
  ["TC-001", "กรณีเพิ่มข้อมูล", "กดปุ่ม", "ระบบบันทึก", "ผ่าน"],
  ["TC-002", "กรณีลบข้อมูล", "กดปุ่ม", "ระบบลบ", "ไม่ผ่าน"],
  ["TC-003", "กรณีค้นหา", "กรอก", "ระบบแสดง", "ผ่าน"],
  ["TC-004", "กรณีแก้ไข", "กดปุ่ม", "ระบบแก้ไข", "ไม่ผ่าน"],
]));

check("ไม่ผ่าน is a FAILURE, not a pass containing the word ผ่าน",
  thai.filter((t) => t.result === "fail").length === 2,
  `${thai.filter((t) => t.result === "fail").length} fail, ${thai.filter((t) => t.result === "pass").length} pass of ${thai.length}`);

check("the failing rows are the ones that said ไม่ผ่าน",
  thai.filter((t) => t.result === "fail").map((t) => t.ref).join(",") === "TC-002,TC-004",
  thai.filter((t) => t.result === "fail").map((t) => t.ref).join(", "));

/*
  TWO SEPARATE GUARDS, ASSERTED SEPARATELY, BECAUSE THEY FAIL SEPARATELY.

  A canary that stripped the regex anchors stayed GREEN — the vocabulary
  ordering silently covered for them, and only removing both defences breaks
  the classification. So neither can be asserted by removing the other, and
  each gets a case aimed at what it alone rejects.
*/

// Guard 1 — LENGTH. A comments column of Thai prose about testing must not
// become the result column, whatever words the sentences happen to contain.
const prose = testCasesFromSheet(sheet("GIT Test Case (UAT)", [
  ["TC-001", "กรณีเพิ่มข้อมูล", "กดปุ่ม", "ระบบบันทึก", "ผ่านการทดสอบเรียบร้อยแล้ว"],
  ["TC-002", "กรณีลบข้อมูล", "กดปุ่ม", "ระบบลบ", "ยังไม่ผ่านการตรวจรับจากลูกค้า"],
  ["TC-003", "กรณีค้นหา", "กรอก", "ระบบแสดง", "ผ่านการทดสอบเรียบร้อยแล้ว"],
  ["TC-004", "กรณีแก้ไข", "กดปุ่ม", "ระบบแก้ไข", "ผ่านการทดสอบเรียบร้อยแล้ว"],
]));
check("a column of SENTENCES is not a result column — the 24-character guard",
  prose.length === 0,
  `${prose.length} row(s) from a column of prose`);

/*
  Guard 2 — ANCHORING. `ผ่านแล้ว` ("passed already", 8 characters) clears the length
  guard comfortably and still is not a verdict. Only `^…$` rejects it: an
  unanchored `/(ผ่าน)/` matches it happily and would score the column as
  results.
*/
const shortProse = testCasesFromSheet(sheet("GIT Test Case (UAT)", [
  ["TC-001", "กรณีเพิ่มข้อมูล", "กดปุ่ม", "ระบบบันทึก", "ผ่านแล้ว"],
  ["TC-002", "กรณีลบข้อมูล", "กดปุ่ม", "ระบบลบ", "ผ่านแล้ว"],
  ["TC-003", "กรณีค้นหา", "กรอก", "ระบบแสดง", "ผ่านแล้ว"],
  ["TC-004", "กรณีแก้ไข", "กดปุ่ม", "ระบบแก้ไข", "ผ่านแล้ว"],
]));
check("a SHORT string merely containing ผ่าน is not a verdict — the anchors",
  shortProse.length === 0,
  `"ผ่านแล้ว" (8 chars, under the length guard) -> ${shortProse.length} row(s)`);

// ---------------------------------------------------------------------------
console.log("\nWhat is NOT a test sheet");
// ---------------------------------------------------------------------------

/*
  The real risk register cleared the result-column bar with a treatment-status
  column of `Done`, and produced 30 test cases from a document containing none.
  A wrong row here is a wrong answer to one of the three demo questions.
*/
const risk = testCasesFromSheet(sheet("Internal Risk", [
  ["1", "Project Management Issue", "การวางแผนโครงการ", "1", "Done"],
  ["2", "Resource Issue", "ทรัพยากรไม่เพียงพอ", "4", "Done"],
  ["3", "Technical Issue", "ปัญหาทางเทคนิค", "2", "Done"],
  ["4", "Schedule Issue", "ตารางงานล่าช้า", "3", "Done"],
]));
check("a risk register with a `Done` column yields NO test cases",
  risk.length === 0, `${risk.length} row(s)`);

const noRefs = testCasesFromSheet(sheet("GoNoGo Checklist", [
  ["1", "Database backup verified", "ops", "Pass"],
  ["2", "Rollback plan signed off", "ops", "Pass"],
  ["3", "Monitoring alerts armed", "ops", "Pass"],
  ["4", "Load test complete", "ops", "Pass"],
]));
check("a checklist with results but NO test references yields nothing",
  noRefs.length === 0, `${noRefs.length} row(s)`);

// ---------------------------------------------------------------------------
console.log("\nColumns, dates and anchors");
// ---------------------------------------------------------------------------

const dated = testCasesFromSheet(sheet("GIT Test Case (STAGING)", [
  ["Created by", "Areeya", null, null, null, null],
  ["TC_Service fee_07", "กรณีจัดลำดับข้อมูล", "กดปุ่ม", "ระบบแสดง", "Pass", "2024-11-26"],
  ["TC_Service fee_08", "การจัดเรียง Top", "กดปุ่ม", "ระบบแสดง", "Pass", "2024-11-26"],
  ["TC_Service fee_11", "กรณีค้นหาจาก Keyword", "กรอก", "ระบบแสดง", "Fail", "2024-11-26"],
  ["TC_Service fee_12", "กรณีลบ", "กดปุ่ม", "ระบบลบ", "Pass", "3/2/2568"],
]));

check("a reference containing a SPACE is still a reference",
  dated.some((t) => t.ref === "TC_Service fee_07"),
  dated.map((t) => t.ref).filter(Boolean).slice(0, 2).join(", "));

check("the date column is found despite a heading cell above it",
  dated.filter((t) => t.runOn === "2024-11-26").length === 3,
  `${dated.filter((t) => t.runOn).length} of ${dated.length} rows carry a date`);

/*
  Buddhist Era, folded. PHASE-1 §F: CE = BE − 543. Left alone, 2567 stores a
  delivery date 543 years in the future, which sorts and filters as though the
  work has not happened.
*/
check("a Buddhist-Era date is folded to CE",
  dated.find((t) => t.ref === "TC_Service fee_12")?.runOn === "2025-02-03",
  `3/2/2568 -> ${dated.find((t) => t.ref === "TC_Service fee_12")?.runOn} (expected 2025-02-03)`);

check("run_kind comes from the sheet name",
  dated.every((t) => t.runKind === "staging"), dated[0]?.runKind);

check("the anchor resolves to a ROW, not a sheet",
  Boolean(dated[0]?.anchor.anchor_cell && dated[0]?.anchor.cell_range?.includes(":")),
  `${dated[0]?.anchor.anchor_cell} in ${dated[0]?.anchor.cell_range}`);

// ---------------------------------------------------------------------------
console.log("\nAgainst the real corpus");
// ---------------------------------------------------------------------------

const URL_ = process.env.DIRECT_URL;
if (!URL_) {
  console.log("  \x1b[33mSKIP\x1b[0m  DIRECT_URL is not set — the corpus half needs the live index.");
} else {
  const c = new pg.Client({ connectionString: URL_ });
  await c.connect();
  const { rows: whoRows } = await c.query(`select m.user_id, p.id project_id from org_members m
    join projects p on p.org_id = m.org_id order by role_rank(m.role) desc limit 1`);
  const me = whoRows[0];

  await c.query("begin");
  await c.query("set local role authenticated");
  await c.query("select set_config($1,$2,true)", [
    "request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);

  const { rows: [s] } = await c.query("select * from test_case_summary($1)", [me.project_id]);
  const { rows: fails } = await c.query("select * from failed_test_cases($1)", [me.project_id]);

  check("typed rows exist for the real corpus",
    Number(s.total_cases) > 0,
    `${s.total_cases} rows across ${s.documents} document(s)`);

  /*
    BOTH NUMBERS, AND THEY DISAGREE ON PURPOSE.

    The same suite was filed as a test report AND a UAT report, so each failing
    case is recorded twice. 6 overstates how much is broken; 3 understates how
    often it was observed. Neither alone is the answer.
  */
  check("total and distinct failure counts are BOTH reported and differ",
    Number(s.total_failed) === 6 && Number(s.distinct_failed) === 3,
    `${s.total_failed} recorded runs across ${s.distinct_failed} distinct case(s)`);

  check("the failing cases are named, not just counted",
    fails.length === 3 && fails.every((f: { ref: string }) => /^TC/.test(f.ref)),
    fails.map((f: { ref: string }) => f.ref).join(", "));

  /*
    NOT FROM THE CHUNKS. Reading test cases out of chunk text gives 1,688
    entries for 71 references — the 150-character overlap counts each record
    roughly 24 times. A count derived that way is wrong by a factor, in the
    direction that makes a project look far better tested than it is.
  */
  const { rows: [ch] } = await c.query(
    `select count(*)::int n from chunks k join documents d on d.id = k.document_id
      where d.doc_type in ('test_case','uat','test_report')`);
  check("the typed count is independent of the chunk count",
    Number(s.total_cases) !== ch.n,
    `${s.total_cases} typed rows vs ${ch.n} chunks — different populations, as they must be`);

  check("every failing row carries a run date",
    fails.every((f: { last_run_on: Date | null }) => f.last_run_on !== null),
    fails.map((f: { last_run_on: Date | null }) => f.last_run_on?.toISOString().slice(0, 10)).join(", "));

  await c.query("rollback");
  await c.end();
}

console.log(`\n${"=".repeat(72)}`);
if (failed) console.log(`failing: ${problems.join(", ")}\n`);
summary({ name: "typed-checks", passed, failed });
console.log("");
