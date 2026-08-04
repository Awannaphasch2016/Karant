import pg from "pg";
import { runLooksCorrupt } from "../src/lib/ingest/pdf.ts";

/**
 * Re-flag chunks whose Thai carries substituted glyphs.
 *
 * ---------------------------------------------------------------------------
 * WHY A SCRIPT AND NOT A MIGRATION
 * ---------------------------------------------------------------------------
 *
 * The decision "is this text corrupt" belongs to ONE function, and it is
 * `runLooksCorrupt` in `src/lib/ingest/pdf.ts` — the same one the ingest path
 * calls. A migration would have to restate its character class in Postgres
 * regex, which is a different dialect (bracket expressions treat `]`, `\` and
 * `[` differently), and a backfill that disagreed with ingest by one character
 * would flag a different set of rows than the code would — silently, and only
 * on the rows where it matters.
 *
 * So the function is imported and asked directly. There is no second copy to
 * drift.
 *
 * ---------------------------------------------------------------------------
 * WHAT IT DOES, AND WHAT IT CANNOT DO
 * ---------------------------------------------------------------------------
 *
 * `citable = false`, `quality_flag = 'glyph_corrupt'` — the chunk stays in the
 * index, still retrieves, still informs an answer, and can never be quoted.
 *
 * It does NOT repair the text. The corruption is in the source PDF's font
 * mapping; the correct characters were never extracted and are not recoverable
 * from what is stored. Recovering them means re-reading those pages with vision
 * OCR, which is a paid step and a separate decision.
 *
 * Dry run by default. `--apply` writes.
 */

const APPLY = process.argv.includes("--apply");

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();

const { rows } = await c.query<{
  id: string; document_id: string; text: string; citable: boolean; quality_flag: string | null; filename: string;
}>(`select k.id, k.document_id, k.text, k.citable, k.quality_flag, d.filename
      from chunks k join documents d on d.id = k.document_id`);

const hits = rows.filter((r) => r.text && runLooksCorrupt(r.text));
/*
  Only ever tightens. A chunk already marked uncitable stays uncitable, and this
  script has no path that makes anything MORE quotable than it was — a backfill
  that could grant citability would be a way to undo a deliberate refusal.
*/
const toChange = hits.filter((r) => r.citable);
const docs = new Set(hits.map((r) => r.document_id));

const byFile = new Map<string, number>();
for (const r of toChange) byFile.set(r.filename, (byFile.get(r.filename) ?? 0) + 1);

console.log(`\nKarant — re-flag glyph-substituted chunks${APPLY ? "" : "   (DRY RUN — pass --apply to write)"}\n`);
console.log(`  chunks scanned            : ${rows.length}`);
console.log(`  detected as corrupt       : ${hits.length}`);
console.log(`  currently citable, to flip: ${toChange.length}`);
console.log(`  documents affected        : ${docs.size}\n`);

for (const [f, n] of [...byFile.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`    ${String(n).padStart(4)}  ${f.slice(0, 60)}`);
}

if (!APPLY) {
  console.log("\n  Nothing written. Re-run with --apply to make these chunks non-quotable.\n");
  await c.end();
  process.exit(0);
}

await c.query("begin");
try {
  const ids = toChange.map((r) => r.id);
  const upd = await c.query(
    `update chunks set citable = false, quality_flag = 'glyph_corrupt'
      where id = any($1::bigint[]) and citable
      returning id`, [ids]);

  /*
    `documents.thai_glyph_corrupt` means "any run on any page looked corrupt",
    so it follows the chunks. The viewer reads it to warn before a reader
    assumes the text on screen is verbatim.
  */
  const docUpd = await c.query(
    `update documents set thai_glyph_corrupt = true
      where id = any($1::uuid[]) and thai_glyph_corrupt is distinct from true
      returning id`, [[...docs]]);

  await c.query("commit");
  console.log(`\n  chunks re-flagged   : ${upd.rowCount}`);
  console.log(`  documents flagged   : ${docUpd.rowCount}`);
} catch (e) {
  await c.query("rollback");
  console.error("\n  rolled back:", (e as Error).message);
  await c.end();
  process.exit(1);
}

/* Verify from the database rather than trusting the row counts above. */
const { rows: [after] } = await c.query<{ citable_corrupt: string }>(
  `select count(*) as citable_corrupt from chunks
    where citable and quality_flag = 'glyph_corrupt'`);
console.log(`  still citable AND glyph_corrupt (must be 0): ${after.citable_corrupt}\n`);

await c.end();
process.exit(Number(after.citable_corrupt) === 0 ? 0 : 1);
