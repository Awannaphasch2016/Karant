#!/usr/bin/env node
/**
 * S4 — typed risk-register extraction.
 *
 *   npm run risk-checks
 *
 * Two halves: synthetic sheets through `risksFromSheet` with no database, then
 * assertions against the rows the real corpus produced.
 *
 * The synthetic half exists because the failure modes here are all "extracted
 * something that was not a risk" — a header row, a project title, a criteria
 * tab — and those are invisible in an aggregate count.
 */
import pg from "pg";
import "./load-env.mjs";
import { risksFromSheet } from "../src/lib/ingest/typed/risks.ts";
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

/*
  The shape of a real register, including the parts that are not risks: a
  metadata block above the table and the header repeated on the row below
  itself. Both appear in every file in this corpus.
*/
const REAL_SHAPE = sheet("Internal Risk", [
  ["", "Project Name :", "โครงการงานพัฒนาปรับปรุง GIT"],
  ["", "ผู้ทำการประเมินความเสี่ยง", "นายวัฒนพล"],
  ["", "Risk Cluster", "Risk Identify", "มาตรการควบคุมในปัจจุบัน", "โอกาสในการเกิด\r\n(Proability)", "ความรุนแรง (Severity)", "ผู้รับผิดชอบ"],
  ["", "Internal Risk", "Risk Identify", "มาตรการควบคุมในปัจจุบัน", "โอกาสในการเกิด\r\n(Proability)", "ความรุนแรง (Severity)", "ผู้รับผิดชอบ"],
  ["1", "Project Management Issues", "การวางแผนโครงการที่ไม่ดี", "มีการประชุมวางแผน", "1", "4", "ทีมประเมินความเสี่ยง"],
  ["2", "Resource Constraints", "บุคลากรที่มีทักษะไม่เพียงพอ", "จัดอบรมเพิ่มเติม", "1", "4", "ทีมประเมินความเสี่ยง"],
  ["3", "Technical Challenges", "ความยากลำบากทางเทคนิค", "ทบทวนสถาปัตยกรรม", "2", "3", "ทีมประเมินความเสี่ยง"],
]);

// ---------------------------------------------------------------------------
console.log("\nWhat is and is not a risk");
// ---------------------------------------------------------------------------

const rows = risksFromSheet(REAL_SHAPE);

check("the three data rows are extracted", rows.length === 3, `${rows.length} row(s)`);

/*
  THE HEADER MUST NOT BECOME A RISK.

  `Risk Identify` sits in the description column on BOTH header rows. Extracted,
  it becomes a risk called "Risk Identify" with no likelihood — indistinguishable
  from a real risk nobody scored, in a table someone counts.
*/
check("the header row is NOT extracted as a risk",
  !rows.some((r) => /risk identify/i.test(r.description)),
  rows.map((r) => r.description.slice(0, 18)).join(" | "));

check("the metadata block above the table is NOT extracted",
  !rows.some((r) => r.description.includes("โครงการงานพัฒนาปรับปรุง")),
  `${rows.length} row(s), none from the project header`);

check("the register's own row number becomes the ref",
  rows.map((r) => r.ref).join(",") === "1,2,3",
  rows.map((r) => r.ref).join(","));

check("likelihood and impact are kept in their own columns, not swapped",
  rows[0]?.likelihood === "1" && rows[0]?.impact === "4",
  `L=${rows[0]?.likelihood} I=${rows[0]?.impact}`);

check("category, mitigation and owner are mapped by heading",
  rows[0]?.category === "Project Management Issues" &&
    rows[0]?.mitigation === "มีการประชุมวางแผน" &&
    rows[0]?.owner === "ทีมประเมินความเสี่ยง",
  `${rows[0]?.category} / ${rows[0]?.owner}`);

/*
  The anchor must resolve to what a person sees in Excel. The grid is 0-based;
  Excel is 1-based. An off-by-one here points every citation at the row above.
*/
check("the anchor is 1-based, as Excel shows it",
  rows[0]?.anchor.anchor_cell === "C5",
  `${rows[0]?.anchor.anchor_cell} (grid row 4 -> Excel row 5)`);

// ---------------------------------------------------------------------------
console.log("\nSheets that are not registers");
// ---------------------------------------------------------------------------

/*
  Every one of these files ships four tabs beside the two real registers —
  Update Log, Risk Criteria, STD. Extracting from them would inflate the count
  with scoring rubrics presented as risks.
*/
const criteria = risksFromSheet(sheet("Risk Criteria", [
  ["Level", "Description"],
  ["1", "Very Low"],
  ["2", "Low"],
  ["3", "Medium"],
]));
check("a scoring-criteria tab yields no risks", criteria.length === 0, `${criteria.length} row(s)`);

const log = risksFromSheet(sheet("Update Log", [
  ["Version", "Date", "Changed by"],
  ["1.0", "2024-10-01", "Areeya"],
]));
check("an update log yields no risks", log.length === 0, `${log.length} row(s)`);

/*
  A sheet with SOME risk vocabulary but no description column must yield
  nothing: `risks.description` is NOT NULL in 0005, and a row whose description
  had to be invented is a risk the client never logged.
*/
const noDesc = risksFromSheet(sheet("Partial", [
  ["", "Risk Cluster", "โอกาสในการเกิด", "ความรุนแรง (Severity)", "ผู้รับผิดชอบ"],
  ["1", "Internal Risk", "2", "3", "someone"],
]));
check("a sheet with no DESCRIPTION column yields nothing",
  noDesc.length === 0, `${noDesc.length} row(s)`);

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

  const { rows: [s] } = await c.query("select * from risk_summary($1)", [me.project_id]);

  check("the real registers produced rows",
    Number(s.total) > 0, `${s.total} risks across ${s.documents} document(s)`);

  check("every risk carries an owner and a mitigation",
    Number(s.with_owner) === Number(s.total) && Number(s.with_mitigation) === Number(s.total),
    `${s.with_owner} owned, ${s.with_mitigation} mitigated of ${s.total}`);

  check("every risk is scored on both axes",
    Number(s.scored) === Number(s.total),
    `${s.scored} of ${s.total} carry numeric likelihood x impact`);

  /*
    RE-EXTRACTION MUST NOT DUPLICATE.

    The drain re-claimed one register mid-run — 0019 resuming a document with
    unembedded chunks — so this file was extracted TWICE in one pass. 30 rows
    per document is the delete-then-insert working; 60 would be the upsert bug
    0022's header warns about.
  */
  const { rows: perDoc } = await c.query(
    `select document_id, count(*)::int n from risks group by 1 order by 2 desc`);
  check("a re-extracted document holds ONE set of rows, not two",
    perDoc.every((d: { n: number }) => d.n === perDoc[0].n),
    perDoc.map((d: { n: number }) => d.n).join(" + "));

  /*
    REPORTED, NOT ASSERTED.

    Nothing in this corpus scores 9 or above, so an assertion on
    `high_exposure > 0` would be asserting a property of one client's register
    rather than of the code. The number is printed so a corpus that does score
    higher is visible.
  */
  const { rows: [max] } = await c.query(
    `select max(likelihood::int * impact::int) m from risks
      where likelihood ~ '^\\d+$' and impact ~ '^\\d+$'`);
  console.log(`  \x1b[36mREPORT\x1b[0m  highest exposure in this corpus is ${max.m} (L x I); ` +
    `${s.high_exposure} risk(s) at 9 or above`);

  check("materialised is false everywhere — it needs `corrections` to join against",
    Number(s.materialised) === 0, `${s.materialised} materialised`);

  await c.query("rollback");
  await c.end();
}

console.log(`\n${"=".repeat(72)}`);
if (failed) console.log(`failing: ${problems.join(", ")}\n`);
summary({ name: "risk-checks", passed, failed });
console.log("");
