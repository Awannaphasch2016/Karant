import pg from "pg";

/**
 * Measured cost per project, read from `usage_ledger`.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS A COMMAND AND NOT A TABLE IN SPRINTS.md
 * ---------------------------------------------------------------------------
 *
 * S4's box asks that the measured cost per project be RECORDED. It was — by
 * hand, in a markdown table — and by 2026-08-02 two of its four lines disagreed
 * with the ledger:
 *
 *   - captioning was written as **$0.00** with the note "no figures to caption
 *     without Azure". It had already spent **$0.1807** on 126 embedded images.
 *     OOXML media needs no Azure; only PDF figures do
 *   - transcription was written as **$0.2585 across 92 pages**. The ledger held
 *     **$0.2176 across 71** — and the page figure was never true
 *
 * Neither was a typo. A number copied out of a terminal is correct exactly once,
 * and every run afterwards moves the truth without moving the document. So the
 * cost is reported by reading the ledger, and SPRINTS quotes this command rather
 * than restating its output.
 *
 * The same rule is applied to the kind vocabulary below: it is read from the
 * CHECK constraint rather than listed here, so a new billable kind cannot be
 * added to the schema and silently omitted from the invoice.
 *
 * Read-only.
 */

const TARGET_USD = 1.92; // PHASE-1 §7's modelled cost for one project ingest.

const URL_ = process.env.DIRECT_URL;
if (!URL_) { console.error("DIRECT_URL is not set."); process.exit(1); }

const c = new pg.Client({ connectionString: URL_ });
await c.connect();
const q = async <T = any>(sql: string, p: any[] = []): Promise<T[]> => (await c.query(sql, p)).rows as T[];

/*
  THE VOCABULARY COMES FROM THE DATABASE.

  `kind text not null check (kind in (...))` in 0001 is the only place the set of
  billable kinds is defined. Parsing it here means a kind added to the schema
  shows up in this report as "never executed" instead of not showing up at all —
  which is how a paid line goes unreported rather than merely unpaid.
*/
const [con] = await q<{ d: string }>(
  `select pg_get_constraintdef(oid) d from pg_constraint
    where conrelid = 'usage_ledger'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%kind%'`);
const KINDS = [...con.d.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]);
if (!KINDS.length) { console.error("Could not read the kind vocabulary from the CHECK constraint."); process.exit(1); }

const rows = await q(`
  select coalesce(p.name, '(no project)') as project,
         u.kind,
         count(*)                   as events,
         coalesce(sum(u.usd), 0)::float8 as usd
    from usage_ledger u
    left join projects p on p.id = u.project_id
   group by 1, 2
   order by 1, 2`);

const projects = [...new Set(rows.map((r) => r.project as string))];

console.log("\nKarant — measured cost, from usage_ledger\n");
console.log(`  billable kinds, per 0001's CHECK constraint: ${KINDS.join(" · ")}\n`);

let grand = 0;
for (const project of projects) {
  const mine = rows.filter((r) => r.project === project);
  const total = mine.reduce((n, r) => n + Number(r.usd), 0);
  grand += total;

  console.log(`  ${project}`);
  for (const kind of KINDS) {
    const r = mine.find((x) => x.kind === kind);
    const events = r ? Number(r.events) : 0;
    const usd = r ? Number(r.usd) : 0;
    /*
      A kind with no rows is printed, not skipped. "It is not in the table"
      and "it cost nothing" look identical in a report that omits empties, and
      they are opposite facts: one is work outstanding, the other is work done
      for free.
    */
    console.log(`    ${kind.padEnd(14)} ${String(events).padStart(6)} event(s)  ` +
      `$${usd.toFixed(4).padStart(9)}${events === 0 ? "   (never executed)" : ""}`);
  }
  console.log(`    ${"TOTAL".padEnd(14)} ${" ".repeat(6)}            $${total.toFixed(4).padStart(9)}` +
    `   against a ~$${TARGET_USD.toFixed(2)} target\n`);
}

console.log(`  all projects: $${grand.toFixed(4)}`);

/*
  The honest reading of the total, printed with it rather than left to the
  reader. A low number here is ambiguous — it means either the gate worked or
  the work has not happened — and only the second is a reason to distrust it.
*/
const never = KINDS.filter((k) => !rows.some((r) => r.kind === k && Number(r.events) > 0));
if (never.length) {
  console.log("");
  console.log(`  ! ${never.length} billable kind(s) have NEVER executed: ${never.join(", ")}.`);
  console.log(`    The total above is therefore not a project's full cost. It is low`);
  console.log(`    partly because work is outstanding, not only because the gate works.`);
}
console.log("");
console.log("  ! Every figure here is what Karant RECORDED. The invoice is what");
console.log("    settles it, and the two can differ — a vendor call whose ledger");
console.log("    write is refused as a duplicate key spends money this cannot see.");

await c.end();
