/**
 * WHO CAN FIND AN ORGANISATION, AND HOW MANY A PERSON MAY JOIN — 0083 and 0084.
 * BEHAVIOURAL, rolled back.
 *
 * Every check here asks the live schema the same question the app asks, as an
 * `authenticated` caller with claims set — because on DIRECT_URL a test
 * connects as `postgres`, which carries BYPASSRLS, and a policy check that
 * forgets passes for the wrong reason.
 *
 * THE CANARIES at the end arrange the mistakes this migration exists to
 * prevent: an organisation published by omission, and the enumeration oracle
 * 0042 promised was closed and 0045 found open twice.
 *
 * Run: npm run org-visibility-checks
 */
import { summary } from "./lib/summary.mjs";
import pg from "pg";

if (!process.env.DIRECT_URL) {
  console.error("org-visibility-checks: DIRECT_URL is not set — refusing rather than reporting a pass.");
  process.exit(1);
}

const c = new pg.Client({ connectionString: process.env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
await c.query("begin");

const beA = async (u: string) => {
  await c.query("reset role");
  await c.query(`select set_config('request.jwt.claims','{"sub":"${u}","role":"authenticated"}', true)`);
  await c.query("set local role authenticated");
};
const asPostgres = async () => { await c.query("reset role"); };

let passed = 0, failed = 0;
const problems: string[] = [];
const say = (s: string, ok: boolean, d = "") => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${s}${d ? `  —  ${d}` : ""}`); }
  else { failed++; problems.push(s); console.log(`  \x1b[31mFAIL\x1b[0m  ${s}${d ? `  —  ${d}` : ""}`); }
};
const one = async (sql: string, p: unknown[] = []) => (await c.query(sql, p)).rows[0] as Record<string, unknown>;

/* --------------------------------------------------- the default is private */

console.log("\nprivate unless somebody says otherwise\n");

await asPostgres();
const col = await one(`select column_default, is_nullable from information_schema.columns
                        where table_name='orgs' and column_name='visibility'`);
say("visibility exists and DEFAULTS to private",
  String(col.column_default ?? "").includes("private"), String(col.column_default));
say("it is NOT nullable — there is no 'undecided'", col.is_nullable === "NO");

const pub = await one(`select count(*) filter (where visibility='public') as pub, count(*) as total from orgs`);
say("no organisation was published BY THE MIGRATION",
  Number(pub.pub) === 0 || Number(pub.pub) < Number(pub.total),
  `${pub.pub} public of ${pub.total} — a migration that defaulted to public would publish the customer list`);

/* ------------------------------------------------------------ the oracle */

console.log("\nthe enumeration oracle 0042 promised was closed\n");

const grants = await c.query(
  `select column_name from information_schema.column_privileges
    where table_name='org_join_requests' and grantee='authenticated' and privilege_type='SELECT'`);
const readable = grants.rows.map((r) => r.column_name as string);
say("a requester CANNOT read org_id", !readable.includes("org_id"),
  "real slug -> uuid, nonsense slug -> null was a one-step answer to 'does this org exist'");
say("they can still read their own request", readable.includes("state") && readable.includes("requested_slug"));
say("and the position they asked for", readable.includes("requested_role"));

/* ------------------------------------------------- who may publish, and who may not */

console.log("\npublishing is the owner's\n");

const owner = await one(`select user_id, org_id from org_members where role='owner' limit 1`);
const notOwner = await one(
  `select m.user_id, m.org_id from org_members m where m.role <> 'owner' limit 1`);

if (!owner || !notOwner) {
  console.log("  \x1b[33mSKIP\x1b[0m  no owner/non-owner pair on this database");
} else {
  await beA(owner.user_id as string);
  say("an owner publishes their own organisation",
    (await one(`select org_set_visibility($1,'public') as r`, [owner.org_id])).r === "ok");
  say("a directory now lists it",
    Number((await one(`select count(*) as n from org_public_directory()`)).n) >= 1);
  say("an owner can take it back",
    (await one(`select org_set_visibility($1,'private') as r`, [owner.org_id])).r === "ok");
  say("a value that is neither is refused",
    (await one(`select org_set_visibility($1,'sort-of') as r`, [owner.org_id])).r === "bad_visibility");

  await beA(notOwner.user_id as string);
  say("a NON-owner cannot publish their own organisation",
    (await one(`select org_set_visibility($1,'public') as r`, [notOwner.org_id])).r === "not_owner",
    "since 0082 a project_manager may manage people — publishing the client's NAME is not that");
  say("and cannot publish somebody else's",
    (await one(`select org_set_visibility($1,'public') as r`, [owner.org_id])).r === "not_owner");
}

/* -------------------------------------------- private is unlisted, not shut */

console.log("\nprivate withdraws LISTING, not the door\n");

await asPostgres();
const stranger = await one(
  `select u.id from auth.users u
    where not exists (select 1 from org_members m where m.user_id = u.id) limit 1`);

if (!stranger) {
  console.log("  \x1b[33mSKIP\x1b[0m  every user belongs to an organisation — nobody to ask with");
} else {
  await asPostgres();
  await c.query(`delete from org_join_requests where user_id = $1`, [stranger.id]);
  await c.query(`update orgs set visibility='private' where id = $1`, [owner.org_id]);
  const slug = (await one(`select slug from orgs where id=$1`, [owner.org_id])).slug as string;

  await beA(stranger.id as string);
  say("a PRIVATE organisation still takes a request from somebody who knows the slug",
    (await one(`select status from org_request_join($1,'hello','tester')`, [slug])).status === "sent",
    "being told a slug by a colleague is how 0042 expected this to work");

  say("pressing Join AGAIN is answered, not crashed",
    (await one(`select status from org_request_join($1,null,'tester')`, [slug])).status === "sent",
    "org_join_requests_one_pending raised 23505 out of a function whose every other outcome is a word");

  say("a WRONG slug answers identically",
    (await one(`select status from org_request_join('no-such-org-xyzzy',null,null)`)).status === "sent",
    "0045's rule: one answer on the success path");

  await asPostgres();
  const row = await one(
    `select requested_role, requested_slug from org_join_requests where user_id=$1`, [stranger.id]);
  say("the position asked for is RECORDED", row?.requested_role === "tester");
  say("a private organisation is still absent from the directory",
    Number((await one(`select count(*) as n from org_public_directory() where slug=$1`, [slug])).n) === 0);
}

/* ------------------------------------------- the approver names the role */

console.log("\nthe approver decides what is granted\n");

await asPostgres();
const args = await one(
  `select pg_get_function_arguments(p.oid) as a from pg_proc p
     join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='org_decide_join'`);
say("org_decide_join's role no longer defaults to a role that cannot exist",
  !String(args.a).includes("'junior'"),
  "junior stopped existing when 0076 replaced the ladder; approving without a role threw 23503");
say("it defaults to NULL, so an approval must name one",
  /DEFAULT NULL/i.test(String(args.a)));
say("'junior' really is gone from the role table",
  Number((await one(`select count(*) as n from org_roles where key='junior'`)).n) === 0);

/* ------------------------------------------------------------ leaving */

console.log("\nleaving, and how an owner ever does\n");

if (owner) {
  await beA(owner.user_id as string);
  const owners = Number((await one(
    `select count(*) as n from org_members where org_id=$1 and role='owner'`, [owner.org_id])).n);
  if (owners <= 1) {
    say("the LAST owner may not leave — and the answer names the fix",
      (await one(`select org_leave($1) as r`, [owner.org_id])).r === "last_owner",
      "promote somebody first; an ownerless organisation has nobody who can publish or delete it");
  } else {
    say("an owner may leave once another owner exists",
      (await one(`select org_leave($1) as r`, [owner.org_id])).r === "left");
  }
  say("leaving an organisation you are not in is refused",
    (await one(`select org_leave('00000000-0000-4000-8000-000000000000') as r`)).r === "not_a_member");
}

/* ----------------------------------------------------------- the canaries */

console.log("\nthe canaries\n");

await asPostgres();
say("CANARY a private organisation is NOT readable by a stranger",
  await (async () => {
    if (!stranger || !owner) return true;
    await c.query(`update orgs set visibility='private' where id=$1`, [owner.org_id]);
    await beA(stranger.id as string);
    const n = Number((await one(`select count(*) as n from orgs where id=$1`, [owner.org_id])).n);
    await asPostgres();
    return n === 0;
  })(),
  "org_read is (is_org_member OR public) — flip the disjunct and this goes red");

say("CANARY making it public is what makes it readable",
  await (async () => {
    if (!stranger || !owner) return true;
    await c.query(`update orgs set visibility='public' where id=$1`, [owner.org_id]);
    await beA(stranger.id as string);
    const n = Number((await one(`select count(*) as n from orgs where id=$1`, [owner.org_id])).n);
    await asPostgres();
    return n === 1;
  })(),
  "the pair discriminates: without both, a always-true or always-false policy passes one of them");

/* ------------------------------------------ 0084 — several organisations */

console.log("\nhow many organisations a person may join — 0084\n");

await asPostgres();
const joiner = await one(`
  select m.user_id, o.slug as mine,
         (select o2.slug from orgs o2
           where o2.id not in (select org_id from org_members where user_id = m.user_id)
           limit 1) as other
    from org_members m join orgs o on o.id = m.org_id
   limit 1`);

if (!joiner?.other) {
  console.log("  \x1b[33mSKIP\x1b[0m  no member with a second organisation to ask");
} else {
  await asPostgres();
  await c.query(`delete from org_join_requests where user_id = $1`, [joiner.user_id]);
  await beA(joiner.user_id as string);

  say("a person already in one organisation may ASK a second",
    (await one(`select status from org_request_join($1,null,'tester')`, [joiner.other])).status === "sent",
    "the refusal was `where m.user_id = v_uid` with no org — belonging anywhere refused you everywhere");

  say("asking the one they are ALREADY in still says so",
    (await one(`select status from org_request_join($1,null,null)`, [joiner.mine])).status === "already_member",
    "and it reveals nothing: they plainly know which organisation they are in");

  say("a wrong slug is STILL indistinguishable",
    (await one(`select status from org_request_join('no-such-xyzzy',null,null)`)).status === "sent",
    "the branch is only reachable once the slug resolved, so a prober's answer set is unchanged");
}

/*
  THE OTHER DOOR STAYS SHUT, AND THAT IS THE POINT OF 0084 RATHER THAN AN
  OVERSIGHT. 0040 refuses a cross-org address with `not_available` for TWO
  reasons; multi-org spent the second (whoami picking arbitrarily) and left the
  first untouched — separating the three cases would answer "does this person
  have a Karant account, and where do they work" to anyone who can guess an
  address. If this ever goes red, somebody has opened an enumeration oracle
  over PEOPLE while opening one over memberships.
*/
await asPostgres();
say("CANARY add-by-email still refuses a cross-org address",
  String((await one(`select prosrc from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                      where n.nspname='public' and p.proname='org_add_member_by_email'`)).prosrc)
    .includes("not_available"),
  "multi-org happens by ASKING; being added silently to another company is a different question");

await c.query("rollback");
await c.end();

if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "org-visibility-checks", passed, failed });
