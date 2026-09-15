/**
 * Who may do what, and who decides — `0076`, the permission table.
 *
 * BEHAVIOURAL and rolled back. Nothing here reads the TypeScript; it drives the
 * database as four different people and reports what Postgres let each of them
 * do. A checkbox is only real if RLS agrees with it, and only a session can ask
 * RLS anything.
 *
 * ---------------------------------------------------------------------------
 * THE POSITIVE CONTROL RUNS FIRST, AND THAT IS NOT STYLE
 * ---------------------------------------------------------------------------
 *
 * `s21-rework-checks` records what happens without one: every refusal below is
 * satisfied by a function that refuses everything, and a suite of NOs proves
 * nothing until one YES has proved the fixture is capable of one. So the admin
 * saves a permission before anybody is refused anything.
 *
 * Savepoints around every attempt for the same reason that file gives: the
 * first RLS refusal otherwise aborts the transaction, and "current transaction
 * is aborted" reads exactly like a refusal without being one.
 *
 * ---------------------------------------------------------------------------
 * THE CASE THE WHOLE MIGRATION EXISTS FOR
 * ---------------------------------------------------------------------------
 *
 * Project Coordinator and Business Analysis sit at the same rank. One may read
 * `usage_ledger` and the other may not, because that policy asks a CAPABILITY
 * and not a rank. If only one check in this file survives, it should be that
 * pair — it is the thing a scalar ladder could not express and the reason this
 * migration is not simply a renaming.
 *
 * Run: npm run permission-checks
 */
import { summary } from "./lib/summary.mjs";
import pg from "pg";

const c = new pg.Client({
  connectionString: process.env.DIRECT_URL,
  ssl: { rejectUnauthorized: false },
});
await c.connect();
await c.query("begin");

/* CLAUDE.md: a test on DIRECT_URL connects as `postgres`, which carries
   BYPASSRLS. The role must be set as well as the claims or the policy layer is
   never exercised and every check passes for the wrong reason. */
const beA = async (u: string, agentRun?: string) => {
  await c.query("reset role");
  const karant = agentRun ? `,"karant":{"run_id":"${agentRun}"}` : "";
  await c.query(
    `select set_config('request.jwt.claims','{"sub":"${u}","role":"authenticated"${karant}}', true)`,
  );
  await c.query("set local role authenticated");
};

const attempt = async (sql: string, params: unknown[] = []) => {
  await c.query("savepoint s");
  try {
    const r = await c.query(sql, params);
    await c.query("release savepoint s");
    return { ok: true, rows: r.rows, count: r.rowCount ?? 0, err: "" };
  } catch (e) {
    await c.query("rollback to savepoint s");
    return { ok: false, rows: [] as never[], count: 0, err: (e as { message: string }).message };
  }
};

let passed = 0;
let failed = 0;
const say = (s: string, ok: boolean, d = "") => {
  if (ok) passed++; else failed++;
  console.log(`  ${ok ? "\x1b[32mPASS\x1b[0m" : "\x1b[31mFAIL\x1b[0m"}  ${s}${d ? `  — ${d}` : ""}`);
};

// ---------------------------------------------------------------------------
// the fixture
// ---------------------------------------------------------------------------
const org = (await c.query(
  `insert into orgs (slug,name) values ('perm-probe','Perm Probe') returning id`)).rows[0].id;

const mk = async (e: string) => (await c.query(
  `insert into auth.users (id,instance_id,aud,role,email,email_confirmed_at,created_at,updated_at,
     raw_app_meta_data,raw_user_meta_data)
   values (gen_random_uuid(),'00000000-0000-0000-0000-000000000000','authenticated','authenticated',
     $1,now(),now(),now(),'{}'::jsonb,'{}'::jsonb) returning id`, [e])).rows[0].id;

const admin = await mk("perm-admin@example.test");
const coordinator = await mk("perm-coord@example.test");
const analyst = await mk("perm-ba@example.test");
const developer = await mk("perm-dev@example.test");

console.log("\nseeding — a new organisation arrives with its roles\n");

const seeded = await c.query(
  `select key, rank, builtin, min_rank from org_roles where org_id = $1 order by sort`, [org]);
say("the orgs trigger seeded the built-in roles", seeded.rows.length === 9,
  `${seeded.rows.length} role(s): ${seeded.rows.map((r) => r.key).join(", ")}`);
say("none of junior, senior or manager survives",
  !seeded.rows.some((r) => ["junior", "senior", "manager"].includes(r.key)));

const rankOf = (k: string) => Number(seeded.rows.find((r) => r.key === k)?.rank ?? -1);

say("rank is DERIVED from the boxes, not typed",
  rankOf("admin") === 40 && rankOf("developer") === 10,
  `admin=${rankOf("admin")} developer=${rankOf("developer")}`);
say("owner outranks admin, so an admin cannot hand out owner",
  rankOf("owner") > rankOf("admin"),
  `owner=${rankOf("owner")} admin=${rankOf("admin")} — min_rank is what holds this`);
say("Project Coordinator and Business Analysis share a rank",
  rankOf("project_coordinator") === rankOf("business_analysis"),
  `both ${rankOf("project_coordinator")} — which is why cost cannot be a rank question`);

await c.query(`insert into org_members (org_id,user_id,role) values
  ($1,$2,'admin'),($1,$3,'project_coordinator'),($1,$4,'business_analysis'),($1,$5,'developer')`,
  [org, admin, coordinator, analyst, developer]);

const client = (await c.query(
  `insert into clients (org_id,slug,name) values ($1,'p','P') returning id`, [org])).rows[0].id;
const project = (await c.query(
  `insert into projects (org_id,client_id,slug,name) values ($1,$2,'p','P') returning id`,
  [org, client])).rows[0].id;
/* Two fixture bugs in a row here, both caught by the database rather than by
   me: `vendor` is NOT NULL, and `kind` is a closed CHECK whose members are
   ocr_page, vision_image, embedding, generation, rerank — 'model' is not one.
   Both were read out of the live schema, not remembered. */
await c.query(
  `insert into usage_ledger (org_id, project_id, kind, vendor, model, units, usd, idempotency_key)
   values ($1,$2,'generation','anthropic','claude-probe',1,0.5,'perm-probe-1')`, [org, project]);

// ---------------------------------------------------------------------------
console.log("\nthe positive control — an admin can actually change something\n");

await beA(admin);
let r = await attempt(
  `update role_permissions set granted = true
    where org_id = $1 and role_key = 'developer' and capability = 'search_knowledge'
    returning role_key`, [org]);
say("an ADMIN may grant a capability", r.ok && r.count === 1, r.ok ? `${r.count} row(s)` : r.err);

r = await attempt(`select rank from org_roles where org_id = $1 and key = 'developer'`, [org]);
say("...and the role's rank followed the box, by trigger",
  r.ok && Number(r.rows[0]?.rank) === 10, `rank=${r.rows[0]?.rank}`);

/* A capability with a HIGHER floor must move the rank, or the derivation is
   decorative and the 65 untouched policies are reading a frozen number. */
await attempt(
  `update role_permissions set granted = true
    where org_id = $1 and role_key = 'developer' and capability = 'see_all_projects'`, [org]);
r = await attempt(`select rank from org_roles where org_id = $1 and key = 'developer'`, [org]);
say("a capability with a higher floor RAISES the rank",
  r.ok && Number(r.rows[0]?.rank) === 30,
  `rank=${r.rows[0]?.rank} — this is the number karant_clearance hands to 65 older policies`);

// put the fixture back before the cost checks read it
await attempt(
  `update role_permissions set granted = false
    where org_id = $1 and role_key = 'developer'
      and capability in ('search_knowledge','see_all_projects')`, [org]);

// ---------------------------------------------------------------------------
console.log("\nthe case a rank could not express — same rank, different money\n");

await beA(analyst);
r = await attempt(`select usd from usage_ledger where org_id = $1`, [org]);
say("BUSINESS ANALYSIS reads the cost sheet", r.ok && r.count === 1,
  r.ok ? `${r.count} row(s)` : r.err);

await beA(coordinator);
r = await attempt(`select usd from usage_ledger where org_id = $1`, [org]);
say("PROJECT COORDINATOR does not — at the very same rank", r.ok && r.count === 0,
  r.ok ? `${r.count} row(s) — RLS filters, it does not raise` : r.err);

r = await attempt(`select karant_can($1,'see_costs') as v`, [org]);
say("...and karant_can agrees with the policy", r.ok && r.rows[0]?.v === false);

// ---------------------------------------------------------------------------
console.log("\nwho may move a box\n");

await beA(developer);
r = await attempt(
  `update role_permissions set granted = true
    where org_id = $1 and role_key = 'developer' and capability = 'see_costs'
    returning role_key`, [org]);
say("a DEVELOPER cannot grant themselves anything", r.ok && r.count === 0,
  "a refused UPDATE returns success affecting ZERO rows — the count is the check, not the error");

r = await attempt(`select karant_can($1,'see_costs') as v`, [org]);
say("...and the capability did not move", r.ok && r.rows[0]?.v === false);

await beA(coordinator);
r = await attempt(
  `insert into org_roles (org_id,key,label) values ($1,'sneaky','Sneaky') returning key`, [org]);
say("a COORDINATOR cannot invent a role", !r.ok || r.count === 0);

// ---------------------------------------------------------------------------
console.log("\nthe guards\n");

await beA(admin);
/*
  FORCED TO FIRE, because the guard is DEFERRABLE INITIALLY DEFERRED and this
  suite never commits — it rolls back at the end, by design. On the first run
  the trigger therefore did not fire at all, the admin successfully stripped
  `manage_permissions` from every role in the fixture, and the two checks after
  this one failed as a CONSEQUENCE rather than on their own merits. A test whose
  failures cascade reports one bug as three.

  `set constraints all immediate` is the same instruction 0076 needs in its own
  remap, and for the same reason. In the product this is not needed: PostgREST
  commits each request, so the guard fires on its own.
*/
await c.query("savepoint lastholder");
let lastHolderErr = "";
try {
  await c.query(
    `update role_permissions set granted = false
      where org_id = $1 and capability = 'manage_permissions'`, [org]);
  await c.query("set constraints all immediate");
} catch (e) {
  lastHolderErr = (e as { message: string }).message;
}
/* Rolled back either way — the fixture must leave this block with its admin
   still able to manage permissions, or every later check is testing a crippled
   organisation. */
await c.query("rollback to savepoint lastholder");

say("nobody can leave the organisation with no permission manager",
  /manage permissions/i.test(lastHolderErr),
  lastHolderErr ? "refused, with a sentence a person can act on" : "IT WAS ALLOWED");

r = await attempt(`delete from org_roles where org_id = $1 and key = 'admin'`, [org]);
say("a built-in role cannot be deleted", !r.ok || r.count === 0);

r = await attempt(`update org_roles set key = 'renamed' where org_id = $1 and key = 'tester'`, [org]);
say("a built-in role cannot be renamed", !r.ok,
  "the FK is ON UPDATE CASCADE, so a rename would silently move every member");

r = await attempt(
  `insert into role_permissions (org_id,role_key,capability,granted)
   values ($1,'admin','invented_capability',true)`, [org]);
say("a capability nothing enforces cannot be invented", !r.ok,
  "the vocabulary is a foreign key, so a box that restricts nothing cannot exist");

/* The agent cage. 0010 and 0047: an agent is bounded by its run and its
   clearance, and must never read or widen the rules that bound it. */
const agentRun = (await c.query(
  `insert into runs (org_id,client_id,project_id,prompt,engine,mode)
   values ($1,$2,$3,'p','v2','run') returning id`, [org, client, project])).rows[0].id;
await beA(admin, agentRun);
r = await attempt(`select key from org_roles where org_id = $1`, [org]);
say("an AGENT identity cannot read the permission rules", r.ok && r.count === 0,
  "restrictive policy — it cannot be escaped by adding a permissive one later");
r = await attempt(
  `update role_permissions set granted = true
    where org_id = $1 and role_key = 'developer' and capability = 'manage_permissions'`, [org]);
say("...and cannot widen them", r.ok && r.count === 0);

// ---------------------------------------------------------------------------
console.log("\nCANARY — the checks above can fail\n");

await beA(admin);
r = await attempt(
  `update role_permissions set granted = true
    where org_id = $1 and role_key = 'project_coordinator' and capability = 'see_costs'
    returning role_key`, [org]);
const granted = r.ok && r.count === 1;
await beA(coordinator);
r = await attempt(`select usd from usage_ledger where org_id = $1`, [org]);
say("granting see_costs makes the coordinator's cost sheet appear",
  granted && r.ok && r.count === 1,
  "without this, 'coordinator sees no costs' is satisfied by a policy that shows nobody anything");

await c.query("rollback");
await c.end();

console.log("");
summary({ name: "permission-checks", passed, failed });
process.exit(failed > 0 ? 1 : 0);
