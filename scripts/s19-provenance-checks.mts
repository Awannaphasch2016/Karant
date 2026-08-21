/**
 * Karant's own output may inform an answer. It may never be quoted.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS IS PROVING, AND WHY READING THE MIGRATION IS NOT ENOUGH
 * ---------------------------------------------------------------------------
 *
 * `docs/spec/FACTORY.md` §9 called this the sharpest risk in that document: a
 * factory artifact is a document, documents get uploaded, and once ingested
 * `cite.ts` will quote it back as a source indistinguishable from a clause in a
 * client's TOR. `0061` closes it with a statement trigger on `chunks`.
 *
 * A trigger is exactly the kind of thing that reads correctly and does nothing.
 * `chunks_flag_generated` could be missing, disabled, scoped to the wrong
 * event, or firing on a transition table that is empty, and every one of those
 * looks the same from the outside: an INSERT that succeeds. So every check here
 * INSERTS real rows and reads back what the database decided.
 *
 * ---------------------------------------------------------------------------
 * AND IT ALL ROLLS BACK
 * ---------------------------------------------------------------------------
 *
 * One transaction, rolled back at the end, so this can run against the stage
 * database without leaving an org behind. `rls-test` is the destructive suite
 * and has four interlocks; this one has none because it needs none.
 *
 * Connects through DIRECT_URL, so it runs as `postgres`, which carries
 * BYPASSRLS — that is honest here because the trigger is not an RLS policy.
 * It fires for every writer regardless of role, and that is the claim.
 *
 * Run: npm run provenance-checks
 */
import pg from "pg";
import "./load-env.mjs";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const url = process.env.DIRECT_URL;
if (!url) {
  console.error("DIRECT_URL is not set. This suite reads the live schema.");
  process.exit(2);
}

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();
await client.query("begin");

/* The exact marker every Karant-composed `.md` opens with. Written here as the
   suite's own copy ON PURPOSE: if `draft-banner.ts` ever changes its first
   characters, this goes red and names the migration that depends on them. */
const MARKER = "⚠ AI draft";

try {
  console.log("\nThe trigger exists, and on the right event\n");

  const trig = await client.query(
    `select t.tgname, t.tgenabled, t.tgtype,
            (select count(*) from pg_trigger x where x.tgrelid = t.tgrelid and x.tgname = t.tgname) as n
       from pg_trigger t
      where t.tgrelid = 'public.chunks'::regclass and t.tgname = 'chunks_flag_generated'`,
  );
  check("chunks_flag_generated is on chunks", trig.rowCount === 1);
  check("it is enabled", trig.rows[0]?.tgenabled === "O",
    `tgenabled = ${trig.rows[0]?.tgenabled}`);
  /* Bit 0 of tgtype is ROW; a statement trigger has it clear. A per-row
     version would decide before it had seen the banner unless chunk 0 happened
     to be inserted first, which is a property of a loop, not of the schema. */
  check("it is a STATEMENT trigger, not per-row",
    (Number(trig.rows[0]?.tgtype ?? 0) & 1) === 0,
    "per-row would depend on chunk 0 arriving first");

  const col = await client.query(
    `select column_name, is_nullable, column_default
       from information_schema.columns
      where table_name = 'documents' and column_name = 'origin'`,
  );
  check("documents.origin exists and defaults to uploaded",
    col.rowCount === 1 && String(col.rows[0].column_default).includes("uploaded"));

  console.log("\nA fixture org, project and two documents\n");

  const org = await client.query(
    "insert into orgs (name, slug) values ('prov-check', 'prov-check-" +
    Math.abs(Date.now() % 100000) + "') returning id",
  );
  const orgId = org.rows[0].id;
  const cli = await client.query(
    "insert into clients (org_id, slug, name) values ($1, 'c', 'c') returning id",
    [orgId],
  );
  const proj = await client.query(
    "insert into projects (org_id, client_id, name, slug) values ($1, $2, 'p', 'p') returning id",
    [orgId, cli.rows[0].id],
  );
  const projectId = proj.rows[0].id;

  const mkDoc = async (filename: string, sha: string) => {
    const r = await client.query(
      `insert into documents (org_id, project_id, source_type, sha256, storage_key, filename)
       values ($1, $2, 'file', $3, $4, $5) returning id`,
      [orgId, projectId, sha, `k/${sha}`, filename],
    );
    return r.rows[0].id as string;
  };

  const insertChunks = async (docId: string, texts: string[]) => {
    for (let i = 0; i < texts.length; i++) {
      await client.query(
        `insert into chunks (org_id, project_id, document_id, ordinal, text, text_seg,
                             lang, anchor_kind, anchor, char_length, citable)
         values ($1, $2, $3, $4, $5, $5, 'en', 'plain', '{}'::jsonb, $6, true)`,
        [orgId, projectId, docId, i, texts[i], [...texts[i]].length],
      );
    }
  };
  const citablesOf = async (docId: string) => {
    const r = await client.query(
      "select ordinal, citable from chunks where document_id = $1 order by ordinal",
      [docId],
    );
    return r.rows as { ordinal: number; citable: boolean }[];
  };

  console.log("\nA Karant-generated document is never quotable\n");

  const gen = await mkDoc("06-decide.md", "a".repeat(64));
  await insertChunks(gen, [
    `${MARKER} · not tested · not reviewed\nKarant ran a build for this.`,
    "The decision was to ship one file.",
    "Rejected: scaffolding a whole framework for one heading.",
  ]);

  const genRows = await citablesOf(gen);
  check("every chunk of it is citable = false",
    genRows.length === 3 && genRows.every((r) => !r.citable),
    JSON.stringify(genRows));
  check("...INCLUDING the ones that do not carry the banner",
    genRows.filter((r) => r.ordinal > 0).every((r) => !r.citable),
    "the banner appears once; every paragraph below it is equally a draft");
  const originRow = await client.query("select origin from documents where id = $1", [gen]);
  check("the document itself is marked karant_generated",
    originRow.rows[0].origin === "karant_generated");

  console.log("\nCANARY: a real client document is untouched\n");

  const real = await mkDoc("tor-clause-4.pdf", "b".repeat(64));
  await insertChunks(real, [
    "ผู้รับจ้างต้องส่งมอบรายงานภายใน 30 วัน",                  // guard-allow:no-thai-in-ui
    "The contractor shall deliver the report within 30 days.",
  ]);
  const realRows = await citablesOf(real);
  check("a client's own document stays citable",
    realRows.length === 2 && realRows.every((r) => r.citable),
    JSON.stringify(realRows));
  check("...and is not marked as generated",
    (await client.query("select origin from documents where id = $1", [real])).rows[0].origin
      === "uploaded",
    "a rule that flags everything protects nothing");

  console.log("\nOrder does not decide it\n");

  /*
    THE BUG A PER-ROW TRIGGER WOULD HAVE. If the banner arrives in the LAST
    chunk rather than the first, a row-level trigger would already have written
    every earlier chunk as citable. The statement trigger sees them together.
  */
  const late = await mkDoc("late-banner.md", "c".repeat(64));
  await insertChunks(late, [
    "Some prose that arrives first.",
    "More prose.",
    `${MARKER} · not run · not tested · not reviewed`,
  ]);
  const lateRows = await citablesOf(late);
  check("a banner in the LAST chunk still un-quotes the whole document",
    lateRows.every((r) => !r.citable),
    JSON.stringify(lateRows));

  console.log("\nThe hash rule, for a raw artifact ingested directly\n");

  const sha = "d".repeat(64);
  const run = await client.query(
    `insert into runs (org_id, client_id, project_id, workflow_row, status, prompt)
     values ($1, $2, $3, 'feature_development', 'done', 'a provenance fixture') returning id`,
    [orgId, cli.rows[0].id, projectId],
  );
  await client.query(
    `insert into workflow_artifacts (org_id, run_id, stage, filename, media_type,
                                     byte_size, sha256, r2_key)
     values ($1, $2, 2, 'station-03-interpret.md', 'text/markdown', 10, $3, 'k/x')`,
    [orgId, run.rows[0].id, sha],
  );
  const byHash = await mkDoc("station-03-interpret.md", sha);
  /* No banner anywhere in the text — the stored artifact does not carry one,
     which is precisely why the hash rule exists beside the marker rule. */
  await insertChunks(byHash, ["What the request is asking for, in plain words."]);
  const hashRows = await citablesOf(byHash);
  check("a document whose hash matches a workflow artifact is un-quoted",
    hashRows.every((r) => !r.citable),
    "no banner in this text at all");

  console.log("\nCANARY: the same hash in ANOTHER org proves nothing\n");

  const other = await client.query(
    "insert into orgs (name, slug) values ('prov-other', 'prov-other-" +
    Math.abs((Date.now() + 7) % 100000) + "') returning id",
  );
  const otherOrg = other.rows[0].id;
  const otherCli = await client.query(
    "insert into clients (org_id, slug, name) values ($1, 'c', 'c') returning id",
    [otherOrg],
  );
  const otherProj = await client.query(
    "insert into projects (org_id, client_id, name, slug) values ($1, $2, 'p', 'p') returning id",
    [otherOrg, otherCli.rows[0].id],
  );
  const strangerDoc = await client.query(
    `insert into documents (org_id, project_id, source_type, sha256, storage_key, filename)
     values ($1, $2, 'file', $3, 'k/z', 'their-own-file.md') returning id`,
    [otherOrg, otherProj.rows[0].id, sha],
  );
  await client.query(
    `insert into chunks (org_id, project_id, document_id, ordinal, text, text_seg,
                         lang, anchor_kind, anchor, char_length, citable)
     values ($1, $2, $3, 0, 'A real clause that happens to collide.',
             'A real clause that happens to collide.', 'en', 'plain', '{}'::jsonb, 38, true)`,
    [otherOrg, otherProj.rows[0].id, strangerDoc.rows[0].id],
  );
  const strangerRows = await client.query(
    "select citable from chunks where document_id = $1", [strangerDoc.rows[0].id],
  );
  check("another org's document with the same hash stays citable",
    strangerRows.rows.every((r) => r.citable),
    "the hash rule is scoped by org_id, or it leaks one tenant's provenance into another");

  console.log("\nCANARY: the trigger can fail\n");

  /*
    A CHECK THAT CANNOT FAIL IS NOT A CHECK. `0060`'s constraint was once
    canaried with an UPDATE that matched no rows and reported six values as
    accepted. Here the trigger is disabled, the same insert is made, and the
    result must come back QUOTABLE — proving the passes above were the trigger
    working rather than a default.
  */
  await client.query("alter table chunks disable trigger chunks_flag_generated");
  const naked = await mkDoc("banner-but-no-trigger.md", "e".repeat(64));
  await insertChunks(naked, [`${MARKER} · not run · not tested · not reviewed`]);
  const nakedRows = await citablesOf(naked);
  check("with the trigger OFF the same document IS quotable",
    nakedRows.every((r) => r.citable),
    "so every PASS above was the trigger, not a column default");
  await client.query("alter table chunks enable trigger chunks_flag_generated");

  const again = await mkDoc("banner-trigger-back.md", "f".repeat(64));
  await insertChunks(again, [`${MARKER} · not run · not tested · not reviewed`]);
  check("...and un-quotable again once it is switched back on",
    (await citablesOf(again)).every((r) => !r.citable));

  console.log("\nThe routine is locked down, as 0011 requires\n");

  const acl = await client.query(
    `select has_function_privilege('public', p.oid, 'execute') as public_exec
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'karant_flag_generated_chunks'`,
  );
  check("PUBLIC cannot execute karant_flag_generated_chunks",
    acl.rowCount === 1 && acl.rows[0].public_exec === false,
    "0011 — a new function carries the built-in PUBLIC EXECUTE grant on this database");

  const sp = await client.query(
    `select p.proconfig
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'karant_flag_generated_chunks'`,
  );
  /* Postgres stores an EMPTY search_path as `search_path=""` — the quotes are
     how it represents the empty string, not part of the value. Asserting
     `search_path=` failed against a function that was pinned correctly. */
  check("it pins an empty search_path",
    (sp.rows[0]?.proconfig ?? []).some(
      (c: string) => c === 'search_path=""' || c === "search_path=",
    ),
    JSON.stringify(sp.rows[0]?.proconfig));
} finally {
  await client.query("rollback");
  await client.end();
}

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
console.log();
process.exit(failed ? 1 : 0);
