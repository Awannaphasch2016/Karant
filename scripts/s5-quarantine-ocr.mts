import pg from "pg";
import { looksLikeNonTranscription, NO_TRANSCRIPTION } from "../src/lib/ingest/ocr/transcription-guard.ts";

/**
 * Quarantine OCR chunks that are the model describing a page rather than
 * transcribing it.
 *
 * The predicate is IMPORTED, not restated — `looksLikeNonTranscription` is the
 * same function the OCR writer uses, so a backfill cannot decide differently
 * from ingest. The same discipline as `s5-reflag-glyph.mts`, for the same
 * reason: two copies of a rule are two rules.
 *
 * Sets `quality_flag = 'ocr_no_transcription'` (0037) and `citable = false`.
 * `search_chunks` excludes that flag (0036), so the row stays as evidence that
 * OCR ran and failed on these pages — which is the fact that should drive any
 * decision to re-run it — while no longer reaching an answer.
 *
 * Dry run by default. `--apply` writes.
 */

const APPLY = process.argv.includes("--apply");

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();

const { rows } = await c.query<{
  id: string; document_id: string; page_index: number | null;
  citable: boolean; quality_flag: string | null; text: string; filename: string;
}>(`select k.id, k.document_id, k.page_index, k.citable, k.quality_flag, k.text, d.filename
      from chunks k join documents d on d.id = k.document_id
     where k.anchor_kind = 'pdf_ocr'`);

const hits = rows.filter((r) => looksLikeNonTranscription(r.text ?? ""));
const toChange = hits.filter((r) => r.quality_flag !== NO_TRANSCRIPTION);

const byFile = new Map<string, { n: number; pages: number[] }>();
for (const r of hits) {
  const cur = byFile.get(r.filename) ?? { n: 0, pages: [] };
  cur.n++;
  if (r.page_index !== null) cur.pages.push(r.page_index + 1);
  byFile.set(r.filename, cur);
}

console.log(`\nKarant — quarantine OCR non-transcriptions${APPLY ? "" : "   (DRY RUN — pass --apply to write)"}\n`);
console.log(`  pdf_ocr chunks scanned : ${rows.length}`);
console.log(`  not a transcription    : ${hits.length}`);
console.log(`  to change              : ${toChange.length}`);
console.log(`  documents affected     : ${byFile.size}\n`);

for (const [f, v] of byFile) {
  console.log(`    ${String(v.n).padStart(3)}  ${f.slice(0, 56)}`);
  console.log(`         pages ${v.pages.slice(0, 16).join(", ")}${v.pages.length > 16 ? " …" : ""}`);
}

/*
  What SURVIVES matters as much as what goes. A quarantine that took every OCR
  chunk would leave the corpus with no scanned content at all and no sign that
  anything was wrong.
*/
const survivors = rows.length - hits.length;
console.log(`\n  OCR chunks that remain retrievable: ${survivors}`);
if (survivors === 0) {
  console.error("  REFUSING: that would quarantine every OCR chunk in the corpus.");
  await c.end();
  process.exit(1);
}

if (!APPLY) {
  console.log("\n  Nothing written. Re-run with --apply.\n");
  await c.end();
  process.exit(0);
}

await c.query("begin");
try {
  const upd = await c.query(
    `update chunks set quality_flag = $2, citable = false
      where id = any($1::bigint[])
      returning id`, [toChange.map((r) => r.id), NO_TRANSCRIPTION]);
  await c.query("commit");
  console.log(`\n  chunks quarantined : ${upd.rowCount}`);
} catch (e) {
  await c.query("rollback");
  console.error("\n  rolled back:", (e as Error).message);
  await c.end();
  process.exit(1);
}

/*
  Verified through `search_chunks` itself, not by re-reading the column we just
  wrote. The claim being made is "these can no longer reach an answer", and only
  the retrieval function can settle that.
*/
const { rows: [me] } = await c.query<{ user_id: string }>(
  "select user_id from org_members order by role_rank(role) desc limit 1");
await c.query("begin");
await c.query("set local role authenticated");
await c.query("select set_config($1,$2,true)",
  ["request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);

const { rows: projects } = await c.query<{ id: string }>("select id from projects");
const { rows: found } = await c.query<{ n: string }>(
  `select count(*) as n from search_chunks(
      p_project_ids => $1::uuid[],
      p_query_seg   => 'transcribe image blank logo watermark resolution',
      p_limit       => 50,
      p_candidates  => 200)
    where quality_flag = $2`, [projects.map((p) => p.id), NO_TRANSCRIPTION]);
await c.query("rollback");

console.log(`  quarantined chunks still returned by search_chunks (must be 0): ${found[0].n}`);
await c.end();
process.exit(Number(found[0].n) === 0 ? 0 : 1);
