/**
 * ONE PERSON, SEVERAL ROLES — 0082, #169. BEHAVIOURAL, and rolled back.
 *
 * Nothing here is a fixture. It connects to the live schema, arranges a
 * scenario inside a transaction, ASKS THE DATABASE the same questions the app
 * asks, and rolls the whole thing back. A pure test of this would prove the
 * shape of some TypeScript; the thing that must be true is a property of
 * `karant_clearance`, `karant_can` and four policies.
 *
 * CLAUDE.md: a test on DIRECT_URL connects as `postgres`, which carries
 * BYPASSRLS. Every check that is about a POLICY sets the role AND the claims,
 * or it passes for the wrong reason.
 *
 * THE CANARIES are the last section. Each one arranges the mistake the design
 * was chosen to avoid and asserts the database refuses it — a check that has
 * never failed is not a check.
 *
 * Run: npm run member-roles-checks
 */
import { summary } from "./lib/summary.mjs";
import pg from "pg";

if (!process.env.DIRECT_URL) {
  console.error("member-roles-checks: DIRECT_URL is not set — refusing rather than reporting a pass.");
  process.exit(1);
}

const c = new pg.Client({
  connectionString: process.env.DIRECT_URL,
  ssl: { rejectUnauthorized: false },
});
await c.connect();
await c.query("begin");

const beA = async (u: string) => {
  await c.query("reset role");
  await c.query(
    `select set_config('request.jwt.claims','{"sub":"${u}","role":"authenticated"}', true)`,
  );
  await c.query("set local role authenticated");
};
const asPostgres = async () => { await c.query("reset role"); };

const attempt = async (sql: string, params: unknown[] = []) => {
  await c.query("savepoint s");
  try {
    const r = await c.query(sql, params);
    await c.query("release savepoint s");
    return { ok: true, rows: r.rows as Record<string, unknown>[], count: r.rowCount ?? 0, err: "" };
  } catch (e) {
    await c.query("rollback to savepoint s");
    return { ok: false, rows: [] as Record<string, unknown>[], count: 0, err: (e as { message: string }).message };
  }
};

let passed = 0;
let failed = 0;
const problems: string[] = [];
const say = (s: string, ok: boolean, d = "") => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${s}${d ? `  —  ${d}` : ""}`); }
  else { failed++; problems.push(s); console.log(`  \x1b[31mFAIL\x1b[0m  ${s}${d ? `  —  ${d}` : ""}`); }
};

/* ------------------------------------------------------------- the ladder */

console.log("\nthe ladder after 0082 — all three can manage, admin did not collapse\n");

await asPostgres();
const ladder = await c.query(`
  select r.key, max(r.rank) as rank,
         bool_or(rp.capability = 'manage_people' and rp.granted) as people,
         bool_or(rp.capability = 'manage_permissions' and rp.granted) as perms
    from org_roles r
    left join role_permissions rp on rp.org_id = r.org_id and rp.role_key = r.key
   where r.key in ('owner','admin','project_manager','tester')
   group by r.key`);
const rank = (k: string) => Number(ladder.rows.find((r) => r.key === k)?.rank ?? -1);
const can = (k: string, col: string) => Boolean(ladder.rows.find((r) => r.key === k)?.[col]);

say("owner outranks admin outranks project_manager",
  rank("owner") > rank("admin") && rank("admin") > rank("project_manager"),
  `${rank("owner")} > ${rank("admin")} > ${rank("project_manager")}`);
say("ADMIN IS STILL 40 — the pin held", rank("admin") === 40,
  "lowering the floors without min_rank would have derived admin to 30");
say("project_manager is 30, not 40", rank("project_manager") === 30,
  "granting a floor-40 capability would have made it an admin in every >= 40 policy");
say("owner can manage people and permissions", can("owner", "people") && can("owner", "perms"));
say("admin can manage people and permissions", can("admin", "people") && can("admin", "perms"));
say("project_manager can manage people and permissions",
  can("project_manager", "people") && can("project_manager", "perms"), "what #169 asked for");
say("tester can do NEITHER", !can("tester", "people") && !can("tester", "perms"),
  "the capability is what gates, so a low role must not hold it");

/* --------------------------------------------- a real person, a real grant */

console.log("\nholding two roles — measured on a live member\n");

await asPostgres();
const pick = await c.query(`
  select m.user_id, m.org_id, m.role
    from org_members m
    join org_roles r on r.org_id = m.org_id and r.key = 'tester'
   where m.role <> 'tester'
   limit 1`);

if (pick.rowCount === 0) {
  console.log("  \x1b[33mSKIP\x1b[0m  no member in an org that defines `tester` — nothing to measure");
} else {
  const { user_id: uid, org_id: org, role: primary } = pick.rows[0] as Record<string, string>;

  /* A capability the PRIMARY role does not hold, and the second one does. This
     is the case that discriminates: without it a union test passes whether or
     not the union exists, because the answer was already true. */
  await asPostgres();
  await c.query(
    `update role_permissions set granted = false where org_id=$1 and role_key=$2 and capability='see_costs'`,
    [org, primary]);
  await c.query(
    `update role_permissions set granted = true where org_id=$1 and role_key='tester' and capability='see_costs'`,
    [org]);

  await beA(uid);
  const before = await c.query(`select karant_can($1,'see_costs') as v, karant_clearance($1) as c`, [org]);
  say("arranged: the primary role does NOT hold see_costs", before.rows[0].v === false,
    "if this is true the next two checks prove nothing");
  const clearanceBefore = Number(before.rows[0].c);

  await asPostgres();
  await c.query(`insert into member_roles (org_id,user_id,role_key) values ($1,$2,'tester')`, [org, uid]);

  await beA(uid);
  const after = await c.query(`select karant_can($1,'see_costs') as v, karant_clearance($1) as c`, [org]);
  say("a SECOND role grants its capability", after.rows[0].v === true,
    `${primary} + tester now holds see_costs`);
  say("a LOW second role does NOT demote — clearance merges with max()",
    Number(after.rows[0].c) === clearanceBefore,
    `clearance stayed ${clearanceBefore}; tester ranks 10`);

  await asPostgres();
  await c.query(`delete from member_roles where org_id=$1 and user_id=$2 and role_key='tester'`, [org, uid]);
  await beA(uid);
  const removed = await c.query(`select karant_can($1,'see_costs') as v`, [org]);
  say("removing the role takes the capability away again", removed.rows[0].v === false,
    "a grant that cannot be undone is not a grant");

  /* ------------------------------------------------------- who may grant */

  console.log("\nwho may hand a role out\n");

  await beA(uid);
  const asMember = await attempt(
    `insert into member_roles (org_id,user_id,role_key) values ($1,$2,'tester')`, [org, uid]);
  const mayManage = await c.query(`select can_manage_permissions($1) as v`, [org]);
  if (mayManage.rows[0].v === true) {
    say("a member who MAY manage permissions can add a role", asMember.ok && asMember.count === 1,
      `${primary} holds manage_permissions`);
    await asPostgres();
    await c.query(`delete from member_roles where org_id=$1 and user_id=$2 and role_key='tester'`, [org, uid]);
  } else {
    say("a member who may NOT manage permissions is refused",
      !asMember.ok || asMember.count === 0, asMember.err.slice(0, 60));
  }

  /* --------------------------------------------------------- the canaries */

  console.log("\nthe canaries — the mistakes this design exists to refuse\n");

  await asPostgres();
  const owner = await attempt(
    `insert into member_roles (org_id,user_id,role_key) values ($1,$2,'owner')`, [org, uid]);
  say("CANARY owner is REFUSED as a secondary role",
    !owner.ok && /owner cannot be a secondary role/i.test(owner.err),
    "0004's last-owner guard counts org_members; a hidden owner would make it lie");

  const ghost = await attempt(
    `insert into member_roles (org_id,user_id,role_key)
     values ($1,'00000000-0000-4000-8000-000000000000','tester')`, [org]);
  say("CANARY a NON-MEMBER cannot hold a role in the org",
    !ghost.ok && /foreign key|violates/i.test(ghost.err),
    "an ex-member holding a capability is the worst kind of leftover");

  const unknown = await attempt(
    `insert into member_roles (org_id,user_id,role_key) values ($1,$2,'not_a_real_role')`, [org, uid]);
  say("CANARY a role the organisation has not defined is REFUSED",
    !unknown.ok && /foreign key|violates/i.test(unknown.err));

  await asPostgres();
  await c.query(`insert into member_roles (org_id,user_id,role_key) values ($1,$2,'tester')`, [org, uid]);
  const dupe = await attempt(
    `insert into member_roles (org_id,user_id,role_key) values ($1,$2,'tester')`, [org, uid]);
  say("CANARY the same role twice is REFUSED", !dupe.ok && /duplicate key/i.test(dupe.err),
    "the row IS the grant, so two would be one grant wearing two hats");

  /* THE PROPERTY THE WHOLE DESIGN RESTS ON. If a second membership row had been
     used instead of this table, visible_project_ids() — array_agg with no
     DISTINCT — would double. Assert it did not. */
  await beA(uid);
  const vis = await c.query(
    `select coalesce(array_length(visible_project_ids($1),1),0) as n,
            coalesce(array_length(array(select distinct unnest(visible_project_ids($1))),1),0) as d`,
    [org]);
  say("CANARY project visibility did NOT double",
    Number(vis.rows[0].n) === Number(vis.rows[0].d),
    `${vis.rows[0].n} projects, ${vis.rows[0].d} distinct — the reason this is not a second org_members row`);

  await asPostgres();
  await c.query(`delete from member_roles where org_id=$1 and user_id=$2`, [org, uid]);
}

/* ------------------------------------------------------------- the cage */

console.log("\nthe agent cage\n");

await asPostgres();
const pol = await c.query(
  `select polname, polpermissive from pg_policy where polrelid = 'public.member_roles'::regclass order by polname`);
const names = pol.rows.map((r) => r.polname as string);
say("member_roles carries an agent_cage policy", names.includes("agent_cage"),
  "a table added without one is a hole the cage does not cover");
say("the cage is RESTRICTIVE, not permissive",
  pol.rows.find((r) => r.polname === "agent_cage")?.polpermissive === false);
say("there is NO update policy — a role is added or removed, never edited",
  !names.includes("upd"), names.join(", "));

await c.query("rollback");
await c.end();

if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "member-roles-checks", passed, failed });
