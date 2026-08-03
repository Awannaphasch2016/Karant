import pg from "pg";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Move documents to the project they actually belong to.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS NOT AN `UPDATE documents SET project_id`
 * ---------------------------------------------------------------------------
 *
 * `project_id` is carried by 18 tables, not one. A document whose row moves
 * while its chunks, typed rows and ledger lines stay behind is worse than one
 * that never moved: the document appears in the new project, its content is
 * still scoped to the old one, and every coverage count in both projects is now
 * wrong in opposite directions.
 *
 * So the move is per DOCUMENT, across every table that scopes by project and
 * references the document, in ONE transaction.
 *
 * ---------------------------------------------------------------------------
 * THIS CAN CROSS A CLIENT BOUNDARY, AND SAYS SO
 * ---------------------------------------------------------------------------
 *
 * `Disney Cruise` belongs to client Disney; the buoy project belongs to Gov.
 * Moving between them changes which CLIENT owns the content, which is the
 * boundary S5's cross-client isolation box is about. That is a real decision,
 * so it is printed and requires `--apply` rather than being done quietly.
 *
 * ---------------------------------------------------------------------------
 * THE SOURCE FOLDERS DECIDE, NOT THE FILENAME
 * ---------------------------------------------------------------------------
 *
 * Which project a document belongs to is answered by which folder it was
 * delivered in. Guessing from the filename would have put
 * `การพัฒนาระบบต้นแบบ (Prototype model).docx` in the wrong place — it reads like
 * a standalone Thai document and is part of the GIT delivery.
 */

const APPLY = process.argv.includes("--apply");
const ONLY = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] ?? null;

const FOLDERS: Record<string, string> = {
  // guard-allow:no-thai-in-ui — real folder paths on the operator's disk
  buoy: "C:/Users/solex/Downloads/Project_ ทุ่นทะเล-20260726T014725Z-1-001",
  dmcr: "C:/Users/solex/Downloads/Project_ DMCR MOU-20260726T014722Z-1-001",
  git: "C:/Users/solex/Downloads/Project_ GIT Conference-20260726T014723Z-1-001",
};

/**
 * Target project per bucket, BY NAME.
 *
 * Resolved against `projects` at run time rather than pinned to ids: the ids
 * did not exist when this script was written, and a hard-coded uuid is a value
 * that silently stops matching the moment a project is recreated. A name that
 * matches nothing is reported and the bucket is left alone, which is the safe
 * direction — an unmoved document is visible in the wrong project, a document
 * moved to a guess is not visible at all.
 */
const TARGET_NAME: Record<string, string> = {
  // guard-allow:no-thai-in-ui — a project NAME as stored in the database
  buoy: "ทุ่นทะเล",
  dmcr: "DMCR MOU",
  git: "GIT Conf",
};

function walk(dir: string, out = new Set<string>()): Set<string> {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out); else out.add(e);
  }
  return out;
}

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();

/*
  Every table that scopes by project AND references a document. Discovered from
  the catalogue rather than listed by hand: a table added later would otherwise
  be silently left behind, and this is exactly the kind of list that rots.
*/
const { rows: scoped } = await c.query(`
  select c1.table_name
    from information_schema.columns c1
    join information_schema.columns c2
      on c2.table_name = c1.table_name and c2.table_schema = c1.table_schema
   where c1.table_schema = 'public'
     and c1.column_name = 'project_id' and c2.column_name = 'document_id'
   order by c1.table_name`);
const tables = scoped.map((r) => r.table_name as string);

const sets: Record<string, Set<string>> = {};
for (const [k, dir] of Object.entries(FOLDERS)) {
  try { sets[k] = walk(dir); } catch { sets[k] = new Set(); }
}

const { rows: projects } = await c.query(
  `select p.id, p.name, p.client_id, cl.name as client from projects p
     left join clients cl on cl.id = p.client_id`);
const projById = new Map(projects.map((p) => [p.id, p]));

const TARGET_PROJECT: Record<string, string | null> = Object.fromEntries(
  Object.entries(TARGET_NAME).map(([bucket, name]) => {
    const hit = projects.find((p) => p.name === name);
    if (!hit) console.log(`  ! no project named "${name}" — the ${bucket} bucket will not be moved`);
    return [bucket, hit?.id ?? null];
  }),
);

const { rows: docs } = await c.query(
  "select id, filename, project_id, org_id from documents order by filename");

console.log(`\nKarant — split the corpus by delivered project\n`);
console.log(`  tables carrying project_id AND document_id: ${tables.join(", ")}\n`);

const moves: { id: string; filename: string; from: string; to: string }[] = [];
const report: Record<string, number> = {};

for (const d of docs) {
  const hits = Object.keys(sets).filter((k) => sets[k].has(d.filename));
  const bucket = hits.length === 1 ? hits[0] : hits.length ? "AMBIGUOUS" : "unmatched";
  report[bucket] = (report[bucket] ?? 0) + 1;
  if (bucket === "AMBIGUOUS" || bucket === "unmatched") continue;
  if (ONLY && bucket !== ONLY) continue;

  const target = TARGET_PROJECT[bucket];
  if (!target || target === d.project_id) continue;
  moves.push({ id: d.id, filename: d.filename, from: d.project_id, to: target });
}

for (const [k, n] of Object.entries(report)) {
  const t = TARGET_PROJECT[k];
  console.log(`  ${k.padEnd(10)} ${String(n).padStart(3)} document(s)` +
    (t ? ` -> ${projById.get(t)?.name ?? t}` : "  (no target project — not moved)"));
}

if (!moves.length) {
  console.log(`\n  Nothing to move.`);
  await c.end();
  process.exit(0);
}

console.log(`\n  ${moves.length} document(s) to move:`);
for (const m of moves) {
  const from = projById.get(m.from), to = projById.get(m.to);
  const crosses = from?.client_id !== to?.client_id;
  console.log(`    ${m.filename.slice(0, 40)}`);
  console.log(`      ${from?.name} (${from?.client}) -> ${to?.name} (${to?.client})` +
    (crosses ? `   \x1b[33mCROSSES A CLIENT BOUNDARY\x1b[0m` : ""));
}

if (!APPLY) {
  console.log(`\n  DRY RUN — nothing written. Re-run with --apply.`);
  await c.end();
  process.exit(0);
}

await c.query("begin");
try {
  for (const m of moves) {
    for (const t of tables) {
      await c.query(`update ${t} set project_id = $1 where document_id = $2`, [m.to, m.id]);
    }
    // The document last, so a failure mid-way leaves it findable in its old home
    // rather than pointing at a project whose content did not follow.
    await c.query("update documents set project_id = $1 where id = $2", [m.to, m.id]);
    console.log(`  moved ${m.filename.slice(0, 44)}`);
  }
  await c.query("commit");
  console.log(`\n  ${moves.length} document(s) moved.`);
} catch (e) {
  await c.query("rollback");
  console.error(`\n  ROLLED BACK: ${(e as Error).message}`);
  process.exitCode = 1;
}

const { rows: after } = await c.query(
  `select p.name, count(d.id) docs from projects p
     left join documents d on d.project_id = p.id group by p.name order by p.name`);
console.log("");
for (const r of after) console.log(`  ${String(r.name).padEnd(18)} ${r.docs} document(s)`);
await c.end();
