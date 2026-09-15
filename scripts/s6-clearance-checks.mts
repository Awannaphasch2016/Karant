import pg from "pg";
import { summary } from "./lib/summary.mjs";

/**
 * A junior sees strictly less than a manager, for the same call.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS BOX IS REALLY ASKING
 * ---------------------------------------------------------------------------
 *
 * S6: *"A junior's token returns strictly fewer results than a manager's for an
 * identical `karant_search` call — **with no change to server code**."*
 *
 * The last clause is the whole point. Anyone can filter results in an
 * application; the claim being made is that the DATABASE does it, so an agent,
 * the MCP server and the web app cannot each get it subtly wrong. Nothing in
 * this file passes a role, a clearance or a filter to `karant_search`. The only
 * thing that differs between the two calls is WHO is asking.
 *
 * Two policies do the work, and they compose:
 *
 *   visible_project_ids()  rank >= 30 sees every project in the org;
 *                          junior and senior see only assigned ones
 *   chunks.sel             sensitivity <= karant_clearance(org_id)
 *
 * ---------------------------------------------------------------------------
 * WHY THIS WRITES NOTHING
 * ---------------------------------------------------------------------------
 *
 * The org has exactly one member — an owner — so the comparison needs two
 * identities that do not exist. They are created inside a transaction and
 * ROLLED BACK, so the suite can run against the same project development uses
 * without leaving test users behind. `rls-test` needs four interlocks because
 * it deletes orgs; this needs none, because it commits nothing.
 */

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { pass++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { fail++; console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
}

console.log("\nKarant — clearance, through the database only\n");

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();

const { rows: [org] } = await c.query<{ org_id: string }>("select org_id from org_members limit 1");
const { rows: [proj] } = await c.query<{ id: string; name: string }>(
  `select p.id, p.name from projects p
    where p.org_id = $1 and exists (select 1 from chunks k where k.project_id = p.id)
    order by (select count(*) from chunks k where k.project_id = p.id) desc limit 1`, [org.org_id]);

const { rows: [spread] } = await c.query<{ levels: string; sensitive: number }>(
  `select string_agg(distinct sensitivity::text, ',' order by sensitivity::text) as levels,
          count(*) filter (where sensitivity > 10)::int as sensitive
     from chunks where project_id = $1`, [proj.id]);

console.log(`  project   : ${proj.name}`);
console.log(`  sensitivity levels present: ${spread.levels}  ·  above junior clearance: ${spread.sensitive}\n`);

/*
  VACUITY GUARD, BEFORE ANY COMPARISON.

  "Strictly fewer" is trivially true when the sensitive rows do not exist — the
  junior would see the same as the manager and this suite would go green having
  tested nothing. It is also trivially true if the junior sees ZERO, which
  proves only that they were never assigned the project.
*/
check("the corpus contains chunks above a junior's clearance",
  spread.sensitive > 0, `${spread.sensitive} chunk(s) at sensitivity > 10`);

/** Run one identical search as a given user, and count what comes back. */
async function searchAs(userId: string, query: string): Promise<number> {
  await c.query("savepoint s");
  await c.query("set local role authenticated");
  await c.query("select set_config($1,$2,true)",
    ["request.jwt.claims", JSON.stringify({ sub: userId, role: "authenticated" })]);
  const { rows } = await c.query(
    /*
      IDENTICAL ARGUMENTS FOR BOTH CALLERS. No role, no clearance, no filter —
      if this call carried either, the box would be satisfied by the caller
      rather than by the database, which is the thing it is testing.
    */
    /*
      The ceiling must sit ABOVE the true number of matches, or both callers
      saturate it and return the same figure. The first run of this suite used
      500 and reported "junior 500 · manager 500" — the clearance was working
      perfectly and the measurement could not see it.
    */
    `select count(*)::int as n from karant_search($1::uuid[], $2, null, 5000, 20000, 500)`,
    [[proj.id], query]);
  await c.query("set local role postgres");
  await c.query("rollback to savepoint s");
  return rows[0].n as number;
}

await c.query("begin");
try {
  const junior = "11111111-1111-4111-8111-111111111111";
  const manager = "22222222-2222-4222-8222-222222222222";

  for (const [id, email] of [[junior, "junior@test.invalid"], [manager, "manager@test.invalid"]] as const) {
    await c.query(
      `insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                               email_confirmed_at, created_at, updated_at)
       values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
               $2, '', now(), now(), now())
       on conflict (id) do nothing`, [id, email]);
  }

  await c.query("insert into org_members (org_id, user_id, role) values ($1,$2,'developer') on conflict do nothing",
    [org.org_id, junior]);
  await c.query("insert into org_members (org_id, user_id, role) values ($1,$2,'project_manager') on conflict do nothing",
    [org.org_id, manager]);

  /*
    The junior is ASSIGNED to the project. Without this they would see no
    projects at all and return zero — a difference produced by assignment, not
    by clearance, and the box is about clearance.
  */
  await c.query(
    "insert into project_members (org_id, project_id, user_id) values ($1,$2,$3) on conflict do nothing",
    [org.org_id, proj.id, junior]);

  // guard-allow:no-thai-in-ui — a corpus term, so the query matches real chunks
  const QUERY = "ระบบ ข้อมูล โครงการ";

  const nJunior = await searchAs(junior, QUERY);
  const nManager = await searchAs(manager, QUERY);

  check("the junior sees something at all",
    nJunior > 0, `${nJunior} passage(s) — a zero here would mean unassigned, not restricted`);

  check("THE BOX: a junior returns STRICTLY fewer passages than a manager",
    nJunior < nManager, `junior ${nJunior} · manager ${nManager}`);

  /*
    And the reason has to be the sensitivity ladder rather than luck. Every
    passage the junior CAN see must be at or below their clearance.
  */
  await c.query("savepoint s2");
  await c.query("set local role authenticated");
  await c.query("select set_config($1,$2,true)",
    ["request.jwt.claims", JSON.stringify({ sub: junior, role: "authenticated" })]);
  const { rows: [j] } = await c.query<{ mx: number | null; n: number }>(
    "select max(sensitivity) as mx, count(*)::int as n from chunks where project_id = $1", [proj.id]);
  await c.query("set local role postgres");
  await c.query("rollback to savepoint s2");

  check("nothing above the junior's clearance is reachable at all",
    (j.mx ?? 0) <= 10, `highest sensitivity a junior can read: ${j.mx ?? "none"}`);

  /*
    CANARY: promote the junior and the gap must close. Without this, "fewer"
    could be produced by anything — a flaky query, a per-document cap — and the
    suite would never notice.
  */
  await c.query("update org_members set role = 'project_manager' where user_id = $1 and org_id = $2",
    [junior, org.org_id]);
  const nPromoted = await searchAs(junior, QUERY);
  check("CANARY: promoted to manager, the SAME user now sees the manager's count",
    nPromoted === nManager,
    `${nJunior} as junior -> ${nPromoted} as manager (manager baseline ${nManager})`);

  /* ------------------------------------------------------------------ 0063 */
  /*
    THE LADDER REACHES `clients`, WHICH 0003 NEVER APPLIED IT TO.

    Measured 2026-08-19 before the fix: a JUNIOR with an EMPTY
    visible_project_ids() deleted a client row and cascaded away the project.
    One `delete from clients` reaches projects, documents, chunks, runs and
    everything beneath them, and there is no soft delete in that graph.

    Both directions are checked. Without the two canaries every refusal below is
    satisfied by a policy that denies everything, which is a different outage.
  */
  const cOrg = (await c.query<{ id: string }>(
    `insert into orgs (slug,name) values ('clr-0063','Clearance 0063') returning id`)).rows[0].id;
  const cIds: Record<string, string> = {};
  /* `project_coordinator` joined this fixture with 0076. It is the role that
     now sits on rank 30, which is the boundary 0063 is about — Project Manager
     moved UP to 40, because "can do everything" includes managing people and
     that capability's floor is 40. Testing the 40 bar against a role that holds
     40 would assert nothing. */
  for (const role of ["developer", "system_analysis", "project_coordinator", "project_manager", "admin"]) {
    const { rows } = await c.query<{ id: string }>(
      `insert into auth.users (id,instance_id,aud,role,email,encrypted_password,
                               email_confirmed_at,created_at,updated_at)
       values (gen_random_uuid(),'00000000-0000-0000-0000-000000000000','authenticated',
               'authenticated',$1,'',now(),now(),now()) returning id`, [`clr-0063-${role}@test.invalid`]);
    cIds[role] = rows[0].id;
    await c.query(`insert into org_members (org_id,user_id,role) values ($1,$2,$3)`, [cOrg, rows[0].id, role]);
  }

  const asRole = async (role: string) => {
    await c.query("set local role postgres");
    await c.query(`select set_config('request.jwt.claims',
      '{"sub":"${cIds[role]}","role":"authenticated"}', true)`);
    await c.query("set local role authenticated");
  };
  const tryAs = async (role: string, sql: string, params: unknown[] = []) => {
    await c.query("savepoint c63");
    try { await asRole(role); const r = await c.query(sql, params);
          await c.query("set local role postgres"); await c.query("release savepoint c63");
          return { ok: true, n: r.rowCount ?? 0 }; }
    /*
      ROLLBACK FIRST, THEN THE ROLE. A refused INSERT RAISES — unlike a refused
      DELETE, which returns zero rows — and once the transaction is aborted even
      `set local role` fails with 25P02, a message about the abort and never
      about its cause.
    */
    catch { await c.query("rollback to savepoint c63"); await c.query("set local role postgres");
            return { ok: false, n: 0 }; }
  };

  const mkClient = async () => (await c.query<{ id: string }>(
    `insert into clients (org_id,slug,name) values ($1,'c'||floor(random()*100000)::text,'C')
     returning id`, [cOrg])).rows[0].id;

  const victim = await mkClient();
  check("0063: a junior cannot delete a client",
    (await tryAs("developer", `delete from clients where id=$1`, [victim])).n === 0,
    "clearance 10 < 40 — this deleted a client and its projects before 0063");
  check("0063: a senior cannot delete a client",
    (await tryAs("system_analysis", `delete from clients where id=$1`, [victim])).n === 0, "clearance 20 < 40");
  check("0063: a project coordinator cannot delete a client",
    (await tryAs("project_coordinator", `delete from clients where id=$1`, [victim])).n === 0,
    "clearance 30 < 40 — may create one, may not destroy one");
  check("0063: a senior cannot rename a client",
    (await tryAs("system_analysis", `update clients set name='renamed' where id=$1`, [victim])).n === 0,
    "clearance 20 < 30");
  check("0063: a senior cannot create a client",
    !(await tryAs("system_analysis", `insert into clients (org_id,slug,name) values ($1,'s','S')`, [cOrg])).ok,
    "the same bar `insert on projects` sets");
  check("0063 CANARY: a manager CAN create a client",
    (await tryAs("project_manager", `insert into clients (org_id,slug,name) values ($1,'m','M')`, [cOrg])).ok,
    "or every refusal above is a blanket deny");
  check("0063 CANARY: an admin CAN delete a client",
    (await tryAs("admin", `delete from clients where id=$1`, [victim])).n === 1,
    "the ladder still permits the legitimate act");

  await asRole("developer");
  const { rows: vis } = await c.query<{ n: number }>(`select count(*)::int as n from clients where org_id=$1`, [cOrg]);
  await c.query("set local role postgres");
  check("0063: a junior can still SELECT clients", vis[0].n > 0,
    "the project picker reads every client in the org — this was about destruction, not disclosure");
} finally {
  /* Nothing here is kept. The suite is read-only in effect. */
  await c.query("rollback");
}

const { rows: [left] } = await c.query<{ n: string }>(
  "select count(*) as n from org_members where user_id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222')");
check("the test identities left nothing behind", left.n === "0", `${left.n} row(s) remain`);

await c.end();
summary({ name: "clearance-checks", passed: pass, failed: fail });
