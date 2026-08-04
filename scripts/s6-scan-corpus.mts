import pg from "pg";
import { scanDocument } from "../src/lib/ingest/scan.ts";

/**
 * Run the pre-upload gates over documents that were ingested before they
 * existed, and record what they find.
 *
 * The drain now scans every document as it extracts it. This corpus was
 * ingested first, so nothing in it carries findings — including the case S6
 * names by hand: another client's requirement ids inside a GIT deliverable.
 * Without a backfill the feature would be true only of documents uploaded from
 * today, which is the kind of "done" that is discovered during a demo.
 *
 * Dry run by default. `--apply` writes.
 */

const APPLY = process.argv.includes("--apply");

let pass = 0;
const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();

const { rows: [me] } = await c.query<{ user_id: string }>(
  "select user_id from org_members order by role_rank(role) desc limit 1");
if (!me) { console.error("No org member to act as."); process.exit(1); }

const { rows: docs } = await c.query<{ id: string; filename: string; project_id: string; text: string }>(
  `select d.id, d.filename, d.project_id, coalesce(string_agg(k.text, ' '), '') as text
     from documents d left join chunks k on k.document_id = d.id
    group by d.id, d.filename, d.project_id
    order by d.filename`);

const { rows: files } = await c.query<{ project_id: string; filename: string }>(
  "select project_id, filename from documents");
const byProject = new Map<string, string[]>();
for (const f of files) byProject.set(f.project_id, [...(byProject.get(f.project_id) ?? []), f.filename]);

console.log(`\nKarant — pre-upload gates over the existing corpus${APPLY ? "" : "   (DRY RUN — pass --apply to write)"}\n`);

let flagged = 0, findingsTotal = 0;

for (const d of docs) {
  const findings = scanDocument({
    text: d.text ?? "",
    filenames: byProject.get(d.project_id) ?? [],
  });
  if (!findings.length) continue;
  flagged++;
  findingsTotal += findings.length;
  console.log(`  ${d.filename.slice(0, 50).padEnd(52)} ${findings.map((f) => `${f.kind}:${f.sample.slice(0, 22)}×${f.occurrences}`).join("  ")}`);

  if (!APPLY) continue;

  await c.query("begin");
  try {
    await c.query("set local role authenticated");
    await c.query("select set_config($1,$2,true)",
      ["request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);
    await c.query("select record_document_findings($1::uuid, $2::jsonb)", [d.id, JSON.stringify(findings)]);
    await c.query("commit");
    pass++;
  } catch (e) {
    await c.query("rollback");
    console.log(`      ! not recorded: ${(e as Error).message.slice(0, 70)}`);
  }
}

console.log(`\n  documents scanned : ${docs.length}`);
console.log(`  documents flagged : ${flagged}`);
console.log(`  findings          : ${findingsTotal}`);
if (APPLY) {
  console.log(`  recorded          : ${pass} document(s)`);
  const { rows: [n] } = await c.query<{ n: string }>("select count(*) as n from document_findings");
  console.log(`  rows in document_findings: ${n.n}`);
} else {
  console.log("\n  Nothing written. Re-run with --apply.\n");
}

await c.end();
