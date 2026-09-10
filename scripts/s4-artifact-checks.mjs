#!/usr/bin/env node
/**
 * S4 — persisted extractor artifacts.
 *
 *   npm run artifact-checks
 *
 * The mechanism behind "re-chunking re-pays NEITHER extraction NOR captioning".
 * Every case runs as the signed-in user inside a transaction that is ALWAYS
 * rolled back — no artifact row survives this file.
 *
 * What is asserted is the money: that a second look-up finds the first one's
 * output, that a parser-version change does NOT, and that one tenant can never
 * be served another's paid extraction.
 */
import pg from "pg";
import "./load-env.mjs";
import { summary } from "./lib/summary.mjs";

const URL_ = process.env.DIRECT_URL;
if (!URL_) { console.error("DIRECT_URL is not set."); process.exit(1); }

let passed = 0, failed = 0;
const problems = [];
const check = (name, ok, detail) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const c = new pg.Client({ connectionString: URL_ });
await c.connect();

const { rows: who } = await c.query(
  "select m.user_id, m.org_id, m.role from org_members m order by role_rank(m.role) desc limit 1");
if (!who.length) { console.error("No org member found."); await c.end(); process.exit(1); }
const me = who[0];

console.log("\nKarant — S4 artifact persistence checks");
console.log(`acting as ${me.role}\n`);

async function asUser(fn) {
  await c.query("begin");
  try {
    await c.query("set local role authenticated");
    await c.query("select set_config($1,$2,true)", [
      "request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);
    return await fn((sql, params) => c.query(sql, params).then((r) => r.rows));
  } finally {
    await c.query("rollback");
  }
}

/** Expect a refusal, inside a savepoint so it does not abort the transaction. */
async function expectRefused(q, sql, params) {
  await q("savepoint s");
  try { await q(sql, params); await q("release savepoint s"); return null; }
  catch (e) { await q("rollback to savepoint s"); return e.message; }
}

const SHA = "b".repeat(64);
const V1 = "azure-prebuilt-layout-2024-11-30";
const V2 = "azure-prebuilt-layout-2025-06-01";

// ---------------------------------------------------------------------------
console.log("The cache saves the second call");
// ---------------------------------------------------------------------------

await asUser(async (q) => {
  const [{ record_extraction_artifact: first }] = await q(
    "select record_extraction_artifact($1,$2,$3,$4,$5,$6)",
    [me.org_id, SHA, V1, `${me.org_id}/${SHA}`, 10, 4096]);
  check("recording a new artifact reports it was CREATED", first === true, `-> ${first}`);

  const found = await q("select * from find_extraction_artifact($1,$2,$3)", [me.org_id, SHA, V1]);
  check("a later look-up finds it — the second extraction is not paid for",
    found.length === 1 && found[0].r2_key === `${me.org_id}/${SHA}`,
    `${found[0]?.r2_key?.slice(-12)} · ${found[0]?.page_count} page(s)`);

  /*
    IDEMPOTENT. Two drains can claim different documents holding identical
    bytes — the corpus already has 61 files that dedupe to 56, so this is the
    normal case. The second writer finding a row is success, and it must say so
    rather than raising, because only a TRUE return should write a ledger line.
  */
  const [{ record_extraction_artifact: second }] = await q(
    "select record_extraction_artifact($1,$2,$3,$4,$5,$6)",
    [me.org_id, SHA, V1, `${me.org_id}/${SHA}`, 10, 4096]);
  check("recording the same artifact again reports NOT created, and does not raise",
    second === false, `-> ${second}`);

  const [{ n }] = await q(
    "select count(*)::int n from extraction_artifacts where sha256 = $1", [SHA]);
  check("and it did not write a second row", Number(n) === 1, `${n} row(s)`);
});

// ---------------------------------------------------------------------------
console.log("\nThe version is half the key");
// ---------------------------------------------------------------------------

/*
  A parser change must NOT be served stale output. `extractor_version` exists so
  a fix can be replayed against retained bytes — and so a caller asking under a
  new version correctly finds nothing and re-parses.
*/
await asUser(async (q) => {
  await q("select record_extraction_artifact($1,$2,$3,$4)", [me.org_id, SHA, V1, `${me.org_id}/${SHA}`]);

  const sameVersion = await q("select * from find_extraction_artifact($1,$2,$3)", [me.org_id, SHA, V1]);
  const newVersion = await q("select * from find_extraction_artifact($1,$2,$3)", [me.org_id, SHA, V2]);

  check("the same extractor version hits the cache", sameVersion.length === 1);
  check("a NEW extractor version misses it — no stale output is served",
    newVersion.length === 0, `${newVersion.length} row(s) for ${V2.slice(-10)}`);

  const [{ record_extraction_artifact: created }] = await q(
    "select record_extraction_artifact($1,$2,$3,$4)", [me.org_id, SHA, V2, `${me.org_id}/${SHA}.v2`]);
  check("both versions coexist for the same bytes", created === true);
});

// ---------------------------------------------------------------------------
console.log("\nOne tenant is never served another's paid extraction");
// ---------------------------------------------------------------------------

/*
  THE REASON 0024 CHANGED THE PRIMARY KEY.

  Before it, this scenario hit a key violation on a row the second org could not
  see — after paying. Now both orgs hold their own entry, and neither can read
  the other's.
*/
/*
  The second org is created BEFORE dropping to `authenticated`, because that
  role cannot insert into `orgs` — correctly, and the first version of this test
  discovered it the hard way. Still inside the same rolled-back transaction.
*/
await c.query("begin");
try {
  const [{ id: other }] = (await c.query(
    "insert into orgs (name, slug) values ('artifact-canary','artifact-canary') returning id")).rows;

  await c.query("set local role authenticated");
  await c.query("select set_config($1,$2,true)", [
    "request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);
  const q = (sql, params) => c.query(sql, params).then((r) => r.rows);

  await q("select record_extraction_artifact($1,$2,$3,$4)", [me.org_id, SHA, V1, `${me.org_id}/${SHA}`]);

  const refused = await expectRefused(q,
    "select * from find_extraction_artifact($1,$2,$3)", [other, SHA, V1]);
  check("a member of org A cannot look up org B's artifacts at all",
    refused !== null && /not a member/i.test(refused),
    (refused ?? "ALLOWED — cross-tenant read").slice(0, 52));

  const writeRefused = await expectRefused(q,
    "select record_extraction_artifact($1,$2,$3,$4)", [other, SHA, V1, "x/y"]);
  check("nor write one into it",
    writeRefused !== null, (writeRefused ?? "ALLOWED").slice(0, 52));
} finally {
  await c.query("rollback");
}

// ---------------------------------------------------------------------------
console.log("\nThe refusals");
// ---------------------------------------------------------------------------

await asUser(async (q) => {
  const bad = await expectRefused(q, "select record_extraction_artifact($1,$2,$3,$4)",
    [me.org_id, "not-a-hash", V1, "k"]);
  check("a malformed sha256 is refused", bad !== null, (bad ?? "ACCEPTED").slice(0, 56));

  /*
    A blank version would collapse every parser version into one entry and serve
    stale output after a change — the exact failure the key exists to prevent.
  */
  const blank = await expectRefused(q, "select record_extraction_artifact($1,$2,$3,$4)",
    [me.org_id, SHA, "   ", "k"]);
  check("a blank extractor_version is refused", blank !== null, (blank ?? "ACCEPTED").slice(0, 56));
});

// ---------------------------------------------------------------------------
console.log("\nThe boundary");
// ---------------------------------------------------------------------------

const { rows: acl } = await c.query(`
  select proname, coalesce(array_to_string(proacl, ' '), '(default)') acl
    from pg_proc
   where proname in ('record_extraction_artifact','find_extraction_artifact')
   order by proname`);
for (const f of acl) {
  const others = f.acl
    .replace(/postgres=X\/postgres|service_role=X\/postgres|authenticated=X\/postgres/g, "").trim();
  check(`${f.proname} carries no anon or PUBLIC EXECUTE`, others === "", f.acl);
}

const { rows: grants } = await c.query(`
  select privilege_type from information_schema.role_table_grants
   where table_name = 'extraction_artifacts' and grantee = 'authenticated'`);
check("authenticated still holds SELECT only — writes go through the function",
  grants.length === 1 && grants[0].privilege_type === "SELECT",
  grants.map((g) => g.privilege_type).join(", ") || "(none)");

const { rows: [{ n: leftovers }] } = await c.query(
  "select count(*)::int n from extraction_artifacts");
check("nothing this suite wrote survived — every case rolled back",
  Number(leftovers) === 0, `${leftovers} row(s) in the table`);

await c.end();
console.log(`\n${"=".repeat(72)}`);
if (failed) console.log(`failing: ${problems.join(", ")}\n`);
summary({ name: "artifact-checks", passed, failed });
console.log("");
