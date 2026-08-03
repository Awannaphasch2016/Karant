import pg from "pg";
import { readFileSync, writeFileSync } from "node:fs";
import { nfc } from "../src/lib/ingest/normalise.ts";

/**
 * Re-point `verifiable_by` on typed candidates from an AGGREGATE to a ROW.
 *
 * ---------------------------------------------------------------------------
 * WHAT WAS WRONG
 * ---------------------------------------------------------------------------
 *
 * 13 of the 16 typed candidates carried `select * from defect_summary()`,
 * `risk_summary()`, `test_case_summary()` or `register_versus_reality()`. Those
 * return ONE ROW OF COUNTS. The candidate's answer is a row-level thing — a
 * defect description, a risk, a blocker — so neither the answer nor the quote
 * could ever appear in the result, and `golden:lint` flagged all 13.
 *
 * The fix is mechanical and this script does it: find the typed row that
 * actually contains the candidate's quote, and point `verifiable_by` at that row.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS DOES NOT DO
 * ---------------------------------------------------------------------------
 *
 * It does not touch `reviewed`. Every entry stays `reviewed: false` and the
 * harness keeps ignoring them. Re-pointing a verification query is a mechanical
 * repair; deciding that a question is worth measuring is not, and S0's box is
 * explicit that the second is a human act.
 *
 * It also does not touch the question, the answer or the quote — except for the
 * one genuinely aggregate candidate, see below.
 *
 * ---------------------------------------------------------------------------
 * `ref` IS NOT A KEY
 * ---------------------------------------------------------------------------
 *
 * Measured: `DEF-001` appears twice because the same register is filed as both a
 * test report and a UAT report, and `risks.ref` is a PER-DOCUMENT ORDINAL — ref
 * `3` carries two different descriptions in two documents, and ref `4` in one
 * document holds the same text as ref `3` in another.
 *
 * So rows are located by the QUOTE, never by the candidate's id, and EVERY
 * matching ref is kept rather than the first one scanned. Where a quote resolves
 * to more than one ref the query becomes `ref in (...)` and the entry gains a
 * note saying so, because picking one of two equally valid rows would bury the
 * fact that the register was filed twice.
 */

const flat = (t: string) => nfc(t).replace(/\s+/g, " ").trim();
const APPLY = process.argv.includes("--apply");

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();
const { rows: [me] } = await c.query(
  `select m.user_id from org_members m order by role_rank(m.role) desc limit 1`);
await c.query("begin");
await c.query("set local role authenticated");
await c.query("select set_config($1,$2,true)",
  ["request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);

/** Where a row-level answer can live, and the column that would hold the quote. */
const SOURCES: { table: string; cols: string[] }[] = [
  { table: "defects", cols: ["summary"] },
  { table: "risks", cols: ["description", "mitigation"] },
  { table: "corrections", cols: ["summary", "fix_method"] },
  { table: "test_cases", cols: ["title", "expected", "actual"] },
];

type Candidate = {
  id: string; family: string; answer?: string; verifiable_by?: string;
  expected_source: { filename: string; quote?: string };
  reviewed?: boolean; repoint_note?: string;
};

const file = "eval/golden-candidates.json";
const all: Candidate[] = JSON.parse(readFileSync(file, "utf-8"));

/*
  An aggregate query is the RIGHT answer for a question about a total. The
  problem there is the opposite one: a computed answer has no verbatim source,
  so carrying a passage quote asks the citation leg to prove something the
  answer never claimed.
*/
const AGGREGATE_IS_CORRECT = new Set(["how-many-tests-failed"]);

let repointed = 0, quoteCleared = 0, untouched = 0;
const report: string[] = [];

for (const k of all) {
  if (k.family !== "typed") continue;
  const quote = (k.expected_source?.quote ?? "").trim();
  const sql = k.verifiable_by ?? "";
  const isSummary = /_summary\(\)|register_versus_reality\(\)/.test(sql);
  if (!isSummary) { untouched++; continue; }

  if (AGGREGATE_IS_CORRECT.has(k.id)) {
    if (quote) {
      k.expected_source.quote = "";
      k.repoint_note =
        "Quote removed 2026-08-02: this answer is COMPUTED from a summary, not " +
        "quoted from a passage. Carrying a verbatim quote asked the citation leg " +
        "to prove a claim the answer never made. verifiable_by is correct as an aggregate.";
      quoteCleared++;
      report.push(`  ${k.id.padEnd(30)} quote cleared (answer is a computed total)`);
    } else untouched++;
    continue;
  }

  if (!quote) { untouched++; report.push(`  ${k.id.padEnd(30)} SKIPPED — no quote to locate the row by`); continue; }
  const needle = flat(quote).slice(0, 40);

  /*
    EVERY matching ref, not the first.

    `risk-4-economic-factors` matched ref `3` on the first pass simply because
    that document was scanned first — the same description exists under ref `4`
    in the other document, since these refs are per-document ordinals. Taking
    the first hit silently picks one of two equally valid rows and buries the
    fact that the register was filed twice.
  */
  let found: { table: string; refs: string[] } | null = null;
  for (const s of SOURCES) {
    const refs = new Set<string>();
    for (const col of s.cols) {
      const { rows } = await c.query(
        `select ref, ${col} as v from ${s.table} where ${col} is not null`);
      for (const r of rows) if (flat(r.v as string).includes(needle)) refs.add(String(r.ref));
    }
    if (refs.size) { found = { table: s.table, refs: [...refs].sort() }; break; }
  }

  if (!found) {
    untouched++;
    report.push(`  ${k.id.padEnd(30)} NOT FOUND — left alone rather than guessed`);
    continue;
  }

  /*
    Parameterless and self-contained, because `verifiable_by` is executed
    verbatim by `golden:lint`. The ref is quoted as a literal string: refs here
    are text, and `DEF-001` is not a number.
  */
  const quoted = found.refs.map((r) => `'${r.replace(/'/g, "''")}'`);
  const next = quoted.length === 1
    ? `select * from ${found.table} where ref = ${quoted[0]}`
    : `select * from ${found.table} where ref in (${quoted.join(", ")})`;

  if (found.refs.length > 1) {
    k.repoint_note =
      `This text appears under ${found.table}.ref ${found.refs.join(" and ")}. ` +
      `Those refs are per-document ordinals, not keys — the same register is filed ` +
      `in two documents — so the query returns every row that could support the answer. ` +
      `A reviewer should decide which document the question is really about.`;
  }

  if (k.verifiable_by !== next) {
    report.push(`  ${k.id.padEnd(30)} ${sql.slice(14, 44).padEnd(32)} -> ${found.table}.ref ${found.refs.join(",")}`);
    k.verifiable_by = next;
    repointed++;
  } else untouched++;
}

console.log("\nKarant — re-point typed verifiable_by\n");
console.log(report.join("\n") || "  nothing to do");
console.log(`\n  ${repointed} re-pointed · ${quoteCleared} quote(s) cleared · ${untouched} untouched`);
console.log(`  reviewed flags changed: 0 — promotion stays a human act.`);

if (APPLY) {
  writeFileSync(file, JSON.stringify(all, null, 2) + "\n", "utf-8");
  console.log(`\n  written to ${file}`);
} else {
  console.log(`\n  DRY RUN — nothing written. Re-run with --apply.`);
}

await c.query("rollback");
await c.end();
