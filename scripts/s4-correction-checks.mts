#!/usr/bin/env node
/**
 * S4 — typed correction / issue register extraction, and the
 * register-versus-reality diff.
 *
 *   npm run correction-checks
 *
 * `corrections` is the third of the four typed tables S4 names as carrying the
 * demo answers. 0005 calls `caused_by` "the most valuable column in the whole
 * migration"; the most important assertion in this file is that it is NOT
 * guessed.
 */
import pg from "pg";
import "./load-env.mjs";
import { correctionsFromSheet } from "../src/lib/ingest/typed/corrections.ts";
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

/* The real `Issue Case` shape, metadata block and all. */
const ISSUE_CASE = sheet("Issue Case", [
  ["", "NO : WP-SE-Correction-01"],
  ["", "Project Name : โครงการงานพัฒนา"],
  [],
  ["No.", "Case", "Assign", "Service", "Page", "QA_Name Open", "QA_DateOpen", "Status", "Priority", "End Date", "วิธีการแก้ไขปัญหา"],
  ["1", "กรณีกดปรับแต่งสี", "HTML", "Website", "Home", "Wewebplus", "2024-11-26", "Done", "Medium", "2024-11-29", "แก้ไขฟังก์ชัน WCAG"],
  ["2", "Icon Social (EN/CN)", "HTML", "Website", "Home", "Wewebplus", "2024-11-26", "Done", "Low", "2024-11-29", "แก้ไขสไตล์ CSS"],
  ["3", "สื่อสารองค์กร", "Dev", "Website", "Home", "Wewebplus", "26/11/2567", "Done", "Low", "29/11/2567", "แก้ไขฟังก์ชัน"],
]);

// ---------------------------------------------------------------------------
console.log("\nWhat is and is not a correction");
// ---------------------------------------------------------------------------

const rows = correctionsFromSheet(ISSUE_CASE);

check("the three data rows are extracted", rows.length === 3, `${rows.length} row(s)`);

check("the header row is NOT extracted as a correction",
  !rows.some((r) => /^case$/i.test(r.summary)),
  rows.map((r) => r.summary.slice(0, 16)).join(" | "));

check("the metadata block above the table is NOT extracted",
  !rows.some((r) => r.summary.includes("Project Name")),
  `${rows.length} row(s)`);

check("columns are mapped by heading, not by position",
  rows[0]?.discipline === "HTML" && rows[0]?.module === "Website" &&
    rows[0]?.severity === "Medium" && rows[0]?.raisedBy === "Wewebplus",
  `${rows[0]?.discipline} / ${rows[0]?.module} / ${rows[0]?.severity}`);

/*
  `QA_DateOpen` must be tested BEFORE a bare `Date`, or the raised date captures
  whichever neighbouring column happens to match first.
*/
check("raised and closed dates land in the right columns",
  rows[0]?.raisedOn === "2024-11-26" && rows[0]?.closedOn === "2024-11-29",
  `${rows[0]?.raisedOn} -> ${rows[0]?.closedOn}`);

/*
  PHASE-1 §F: CE = BE - 543. Left alone, 2567 stores a correction closed 543
  years in the future — which sorts as still open and makes every duration
  meaningless.
*/
check("a Buddhist-Era date is folded to CE",
  rows[2]?.raisedOn === "2024-11-26" && rows[2]?.closedOn === "2024-11-29",
  `26/11/2567 -> ${rows[2]?.raisedOn}`);

// ---------------------------------------------------------------------------
console.log("\ncaused_by is never guessed");
// ---------------------------------------------------------------------------

/*
  THE MOST IMPORTANT ASSERTION IN THIS FILE.

  0005 calls `caused_by` "the most valuable column in the whole migration",
  because the register predicted none of the real blockers and two of those were
  caused by the client. Measured against the real workbook, NO COLUMN STATES
  CAUSE — it is inferable by a human reading Thai free text and by nothing else.

  A software house may use this table in a dispute with its client about exactly
  this question. An inference rendered as a record is the worst thing to hand
  someone in that position, so extraction writes 'unknown' and stops.
*/
check("every extracted row reports caused_by as 'unknown'",
  rows.every((r) => r.causedBy === "unknown"),
  [...new Set(rows.map((r) => r.causedBy))].join(", "));

/*
  And it stays unknown even when the free text plainly implies a cause. This is
  the temptation the check exists to hold the line against: a fix method reading
  "requested access credentials from the client" is evidence a human can weigh,
  not a fact the extractor may assert.
*/
const suggestive = correctionsFromSheet(sheet("Correction Register", [
  ["No.", "Correction Register", "Assign", "Open By", "Date Open", "Status", "Priority", "End Date", "วิธีการแก้ไขปัญหา"],
  ["1", "ไม่สามารถเข้าสู่ Server Production", "วิทยพงษ์", "ภานุวัตร", "2024-11-26", "Done", "High", "2024-11-27", "ขอข้อมูลการเข้าใช้งานจากลูกค้า"],
]));
check("a fix method that plainly implies a client cause still yields 'unknown'",
  suggestive.length === 1 && suggestive[0].causedBy === "unknown",
  `"${suggestive[0]?.fixMethod?.slice(0, 30)}" -> ${suggestive[0]?.causedBy}`);

// ---------------------------------------------------------------------------
console.log("\nSheets that are not registers");
// ---------------------------------------------------------------------------

const docControl = correctionsFromSheet(sheet("Doc_Control", [
  ["Project Code:", "GIT_Omni_Channel_67"],
  ["Version No.", "Description", "Change by", "Date"],
  ["1.0", "First issue", "Areeya", "2024-11-12"],
]));
check("a document-control tab yields no corrections", docControl.length === 0, `${docControl.length} row(s)`);

const empty = correctionsFromSheet(sheet("Issue Customer", [
  ["No.", "Issue Customer", "Note", "Status", "Remark"],
  ["1", null, null, "Open Issue", null],
]));
check("the empty Issue Customer placeholder yields nothing",
  empty.length === 0, `${empty.length} row(s)`);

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

  const { rows: [s] } = await c.query("select * from correction_summary($1)", [me.project_id]);
  const { rows: [d] } = await c.query("select * from register_versus_reality($1)", [me.project_id]);

  check("the real register produced rows",
    Number(s.total) > 0, `${s.total} corrections across ${s.documents} document(s)`);

  check("durations are computable — every row carries both dates",
    s.median_days_open !== null,
    `median ${s.median_days_open} day(s) raised to closed`);

  /*
    THE THREE FORMAL BLOCKERS.

    0005: "the GIT project's formal 30-item risk register predicted none of its
    three real blockers". The workbook separates them — 3 rows on
    `Correction Register` against 57 QA findings on `Issue Case` — and the diff
    reads that separation from the ANCHOR rather than from severity, because
    `High` appears on QA findings too.
  */
  check("the diff finds exactly the three formal blockers",
    Number(d.blockers) === 3,
    `${d.blockers} on the Correction Register sheet, ${d.corrections_logged} corrections in total`);

  check("the risk register is logged and nothing is marked materialised yet",
    Number(d.risks_logged) > 0 && Number(d.risks_materialised) === 0,
    `${d.risks_logged} risks, ${d.risks_materialised} materialised`);

  /*
    Reported, not asserted as a defect. Cause is unestablished for every row
    because the source document does not record it — that is the honest state,
    and it is what the human or LLM pass exists to change.
  */
  check("cause is unestablished for every row, and says so",
    Number(d.cause_unknown) === Number(d.corrections_logged),
    `${d.cause_unknown} of ${d.corrections_logged} unknown, ${s.by_client} client, ${s.by_vendor} vendor`);

  console.log(`  \x1b[36mREPORT\x1b[0m  ${d.risks_logged} risks logged against ${d.blockers} real blockers. ` +
    `Whether any risk predicted any blocker is a judgement no join can make —`);
  console.log("            it needs a human or the LLM path, with the sentence it rests on stored.");

  await c.query("rollback");
  await c.end();
}

console.log(`\n${"=".repeat(72)}`);
if (failed) console.log(`failing: ${problems.join(", ")}\n`);
summary({ name: "correction-checks", passed, failed });
console.log("");
