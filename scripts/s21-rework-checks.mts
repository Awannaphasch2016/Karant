/**
 * Who may change how much a run is allowed to spend — `0071` and `0072`.
 *
 * BEHAVIOURAL and rolled back. `v2-loop-checks` proves the lap ARITHMETIC
 * without a database; this proves the AUTHORITY, which arithmetic cannot.
 *
 * ---------------------------------------------------------------------------
 * SAVEPOINTS AROUND EVERY ATTEMPT, AND THAT IS NOT DEFENSIVE STYLE
 * ---------------------------------------------------------------------------
 *
 * The first clearance probe written this session had none. Its first RLS
 * refusal aborted the transaction, so every later statement failed with
 * "current transaction is aborted" — which reads exactly like a refusal and is
 * not one. Four of its five NOs were that, and the positive control never ran
 * at all, so nothing proved the fixture was capable of a YES.
 *
 * The owner case therefore runs FIRST here. Without it, every refusal below is
 * satisfied by a function that refuses everything.
 *
 * Run: npm run rework-checks
 */
import { summary } from "./lib/summary.mjs";
import pg from "pg";

const c = new pg.Client({ connectionString: process.env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
await c.query("begin");

const beA = async (u: string, agentRun?: string) => {
  await c.query("reset role");
  const karant = agentRun ? `,"karant":{"run_id":"${agentRun}"}` : "";
  await c.query(`select set_config('request.jwt.claims','{"sub":"${u}","role":"authenticated"${karant}}', true)`);
  await c.query("set local role authenticated");
};
const attempt = async (sql: string, params: unknown[]) => {
  await c.query("savepoint s");
  try { const r = await c.query(sql, params); await c.query("release savepoint s"); return { ok: true, rows: r.rows }; }
  catch (e) { await c.query("rollback to savepoint s"); return { ok: false, err: (e as { message: string }).message }; }
};

const org = (await c.query(
  `insert into orgs (slug,name,rework_laps) values ('setlaps-probe','SetLaps',2) returning id`)).rows[0].id;
const mk = async (e: string) => (await c.query(
  `insert into auth.users (id,instance_id,aud,role,email,email_confirmed_at,created_at,updated_at,
     raw_app_meta_data,raw_user_meta_data)
   values (gen_random_uuid(),'00000000-0000-0000-0000-000000000000','authenticated','authenticated',
     $1,now(),now(),now(),'{}'::jsonb,'{}'::jsonb) returning id`, [e])).rows[0].id;

const owner = await mk("setlaps-owner@example.test");
const manager = await mk("setlaps-manager@example.test");
const senior = await mk("setlaps-senior@example.test");
await c.query(`insert into org_members (org_id,user_id,role)
               values ($1,$2,'owner'),($1,$3,'project_manager'),($1,$4,'system_analysis')`,
  [org, owner, manager, senior]);

const client = (await c.query(`insert into clients (org_id,slug,name) values ($1,'p','P') returning id`, [org])).rows[0].id;
const project = (await c.query(`insert into projects (org_id,client_id,slug,name) values ($1,$2,'p','P') returning id`, [org, client])).rows[0].id;
const run = (await c.query(`insert into runs (org_id,client_id,project_id,prompt,engine,mode)
  values ($1,$2,$3,'p','v2','run') returning id`, [org, client, project])).rows[0].id;

let passed = 0;
let failed = 0;
const say = (s: string, ok: boolean, d = "") => {
  if (ok) passed++; else failed++;
  console.log(`  ${ok ? "\x1b[32mPASS\x1b[0m" : "\x1b[31mFAIL\x1b[0m"}  ${s}${d ? `  — ${d}` : ""}`);
};

const set = (laps: number) => attempt(`select set_rework_laps($1, $2::smallint) as v`, [org, laps]);

console.log("\n0072 — the only writer of orgs.rework_laps\n");

await beA(owner);
let r = await set(4);
say("an OWNER may set it", r.ok && r.rows?.[0].v === 4, r.ok ? "-> 4" : r.err);

/* The positive case FIRST, or every refusal below is satisfied by a function
   that refuses everything. */
await beA(manager);
r = await set(3);
say("a MANAGER may not — sees every cost line, cannot change the spend multiplier", !r.ok);

await beA(senior);
r = await set(3);
say("a SENIOR may not", !r.ok);

await beA(owner, run);
r = await set(5);
say("a CAGED AGENT may not raise its own loop's ceiling", !r.ok,
  "the loop it is inside is the thing this number bounds");

await beA(owner);
r = await set(50);
say("50 is REFUSED, not clamped to 5", !r.ok && String(r.err).includes("between 0 and 5"),
  r.ok ? "stored silently — wrong" : "a person typed it; storing 5 would report success for a number they did not choose");

r = await set(-1);
say("a negative value is refused", !r.ok);

r = await set(0);
say("ZERO is accepted — 'no rework' is a real choice", r.ok && r.rows?.[0].v === 0);

/* orgs itself must still be unwritable. */
await beA(owner);
r = await attempt(`update orgs set slug = 'hijacked' where id = $1`, [org]);
say("orgs is STILL read-only — the slug cannot be PATCHed", !r.ok || (r.rows?.length ?? 0) === 0,
  "which is why this is a function and not an UPDATE grant");

/* And the audit named the person. */
await c.query("reset role");
const audit = (await c.query(
  `select from_laps, to_laps, actor_id is not null as has_actor
     from rework_laps_audit where org_id=$1 order by id`, [org])).rows;
say("every accepted change is audited AND names the caller",
  audit.length === 2 && audit.every((a) => a.has_actor === true),
  JSON.stringify(audit));

await c.query("rollback");
console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
console.log("every probe row rolled back\n");
await c.end();
summary({ name: "rework-checks", passed, failed });
