/**
 * SEVERAL REQUESTS IN FLIGHT, AND REMOVING A PERSON — 0087.
 * BEHAVIOURAL against the live schema, and rolled back.
 *
 * -----------------------------------------------------------------------------
 * WHY THE REMOVAL HALF IS CHECKED AGAINST BOTH DOORS
 * -----------------------------------------------------------------------------
 *
 * 0004's `del` policy on `org_members` has permitted an owner to remove another
 * owner since August, and nothing in the product ever offered it. 0087 adds
 * `org_remove_member`, which is `security definer` — so it runs as `postgres`,
 * which carries BYPASSRLS, and that policy DOES NOT RUN for it. The function's own
 * three checks are the enforcement.
 *
 * That means the ladder now exists in two places and they can drift. Every case
 * below is therefore arranged TWICE: once against the raw DELETE (where the policy
 * decides) and once against the function (where its own checks decide). A case
 * that passes one and fails the other is the drift, and it is the whole reason
 * this suite exists rather than a shorter one.
 *
 * Sets the ROLE as well as the claims: on DIRECT_URL a test connects as
 * `postgres`, which carries BYPASSRLS, and a policy check that forgets passes for
 * the wrong reason.
 *
 * Run: npm run removal-checks
 */
import { summary } from "./lib/summary.mjs";
import pg from "pg";

const conn = process.env.DIRECT_URL;
if (!conn) {
  console.error("removal-checks: DIRECT_URL is not set — refusing rather than reporting a pass.");
  process.exit(3);
}

const c = new pg.Client({ connectionString: conn, ssl: { rejectUnauthorized: false } });
await c.connect();
await c.query("begin");

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (n: string, ok: boolean, d = "") => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${n}${d ? `  —  ${d}` : ""}`); }
  else { failed++; problems.push(n); console.log(`  \x1b[31mFAIL\x1b[0m  ${n}${d ? `  —  ${d}` : ""}`); }
};

const asPostgres = async () => { await c.query("reset role"); };
const beA = async (u: string) => {
  await c.query("reset role");
  await c.query(`select set_config('request.jwt.claims','{"sub":"${u}","role":"authenticated"}', true)`);
  await c.query("set local role authenticated");
};
const one = async (sql: string, p: unknown[] = []) =>
  (await c.query(sql, p)).rows[0] as Record<string, unknown>;

/** Row count from a raw DELETE — the number the POLICY produced. */
async function deleteRows(org: string, user: string): Promise<number> {
  await c.query("savepoint probe");
  try {
    const r = await c.query(`delete from org_members where org_id = $1 and user_id = $2`, [org, user]);
    await c.query("rollback to savepoint probe");   // never keep it; we only want the count
    return r.rowCount ?? 0;
  } catch {
    await c.query("rollback to savepoint probe");
    return -1;
  }
}

try {
  /* =================================================== PART 1 — requests = */

  console.log("\nseveral requests in flight — 0087 part 1\n");

  await asPostgres();
  const idx = await one(`select indexdef from pg_indexes where indexname = 'org_join_requests_one_pending'`);
  const def = String(idx?.indexdef ?? "");
  check("the index is per (person, organisation)", /user_id/.test(def) && /org_id/.test(def),
    "0045's shape was (user_id) alone, which made asking a second organisation impossible");
  check("and it COALESCES the null org", /coalesce/i.test(def),
    "org_id is NULL for an unmatched slug, and NULL never equals NULL in a unique index — " +
    "(user_id, org_id) would let a determined typist accumulate hundreds, which is the bug 0045 closed");

  const asker = await one(`
    select m.user_id,
           (select o2.slug from orgs o2
             where o2.id not in (select org_id from org_members where user_id = m.user_id)
             limit 1) as other,
           (select o3.slug from orgs o3
             where o3.id not in (select org_id from org_members where user_id = m.user_id)
               and o3.slug <> (select o2.slug from orgs o2
                                where o2.id not in (select org_id from org_members where user_id = m.user_id)
                                limit 1)
             limit 1) as third
      from org_members m limit 1`);

  if (!asker?.other || !asker?.third) {
    console.log("  \x1b[33mSKIP\x1b[0m  fewer than two other organisations to ask");
  } else {
    await asPostgres();
    await c.query(`delete from org_join_requests where user_id = $1`, [asker.user_id]);
    await beA(asker.user_id as string);

    check("a first organisation is asked",
      (await one(`select status from org_request_join($1,null,'tester')`, [asker.other])).status === "sent");
    check("a SECOND organisation is asked too — this is the change",
      (await one(`select status from org_request_join($1,null,'tester')`, [asker.third])).status === "sent",
      "under 0045's index the second insert hit org_join_requests_one_pending and answered 'sent' having written nothing");

    await asPostgres();
    check("and BOTH rows exist",
      Number((await one(
        `select count(*) as n from org_join_requests where user_id=$1 and state='pending'`,
        [asker.user_id])).n) === 2,
      "the pre-0087 answer was indistinguishable from this one — same word, one row");

    await beA(asker.user_id as string);
    check("pressing Join twice on the SAME organisation is still one row",
      (await one(`select status from org_request_join($1,null,null)`, [asker.other])).status === "sent");
    await asPostgres();
    check("still two, not three",
      Number((await one(
        `select count(*) as n from org_join_requests where user_id=$1 and state='pending'`,
        [asker.user_id])).n) === 2);

    /* The half 0045 cared about: a nonsense slug leaves org_id NULL. */
    await beA(asker.user_id as string);
    await one(`select status from org_request_join('no-such-aaa',null,null)`);
    await one(`select status from org_request_join('no-such-bbb',null,null)`);
    await asPostgres();
    check("CANARY unresolved requests are still capped at ONE",
      Number((await one(
        `select count(*) as n from org_join_requests
          where user_id=$1 and state='pending' and org_id is null`, [asker.user_id])).n) === 1,
      "without the coalesce this is 2, and a typist could reach hundreds — 0045's accumulation bug");

    await beA(asker.user_id as string);
    const mine = await c.query(`select * from org_my_join_requests()`);
    check("org_my_join_requests returns every one of them", mine.rows.length === 3,
      `${mine.rows.length} rows — the singular org_my_join_request() returns 1 and drops the rest`);
    check("and it does NOT hand back org_id",
      !Object.keys(mine.rows[0] ?? {}).includes("org_id"),
      "0045's one-step oracle: a real slug resolves to a uuid and a nonsense one to null");
  }

  /* ==================================================== PART 2 — removal = */

  console.log("\nremoving a person — 0087 part 2, both doors\n");

  await asPostgres();
  const org = await one(`select id from orgs where (select count(*) from org_members m where m.org_id = orgs.id) >= 2 limit 1`);

  if (!org) {
    console.log("  \x1b[33mSKIP\x1b[0m  no organisation with two members");
  } else {
    const owner = await one(
      `select user_id from org_members where org_id=$1 and role='owner' limit 1`, [org.id]);
    const other = await one(
      `select user_id, role from org_members where org_id=$1 and role<>'owner' limit 1`, [org.id]);

    if (!owner || !other) {
      console.log("  \x1b[33mSKIP\x1b[0m  no owner/non-owner pair in that organisation");
    } else {

    /* ---- nobody removes themselves, by either door ---- */

    await beA(owner.user_id as string);
    check("POLICY: an owner cannot delete their own membership",
      (await deleteRows(org.id as string, owner.user_id as string)) === 0,
      "0004's second clause — user_id <> auth.uid() — and it applies to everybody, not only owners");
    check("FUNCTION: and says which rule it was",
      (await one(`select status from org_remove_member($1,$2)`, [org.id, owner.user_id])).status === "not_yourself",
      "a zero-row DELETE cannot tell a person whether they were refused or were already gone");

    /* ---- an owner removes a lesser member ---- */

    check("POLICY: an owner may remove a lesser member",
      (await deleteRows(org.id as string, other.user_id as string)) === 1);

    /* ---- an owner removes ANOTHER OWNER: the question that was asked ---- */

    await asPostgres();
    const second = await one(
      `insert into org_members (org_id, user_id, role)
       select $1, u.id, 'owner' from auth.users u
        where not exists (select 1 from org_members m where m.user_id = u.id)
        limit 1
       returning user_id`, [org.id]);

    if (!second) {
      console.log("  \x1b[33mSKIP\x1b[0m  no unaffiliated user to make a second owner with");
    } else {
      await beA(owner.user_id as string);
      check("POLICY: an OWNER may remove another OWNER — 50 <= 50",
        (await deleteRows(org.id as string, second.user_id as string)) === 1,
        "this was already true in 0004 and no surface ever offered it");

      /* the same case through the function, for real this time */
      const removed = await one(`select status from org_remove_member($1,$2)`, [org.id, second.user_id]);
      check("FUNCTION: the same case, and it reports ok", removed.status === "ok", String(removed.status));

      await asPostgres();
      check("the membership is really gone",
        Number((await one(`select count(*) as n from org_members where org_id=$1 and user_id=$2`,
          [org.id, second.user_id])).n) === 0);

      /* ---- an admin may NOT remove an owner ---- */

      const admin = await one(
        `insert into org_members (org_id, user_id, role)
         select $1, u.id, 'admin' from auth.users u
          where not exists (select 1 from org_members m where m.user_id = u.id)
          limit 1
         returning user_id`, [org.id]);

      if (admin) {
        await beA(admin.user_id as string);
        check("POLICY: an ADMIN may not remove an owner — 50 <= 40 is false",
          (await deleteRows(org.id as string, owner.user_id as string)) === 0);
        check("FUNCTION: and names the reason",
          (await one(`select status from org_remove_member($1,$2)`, [org.id, owner.user_id])).status === "outranks_you",
          "a rule, not a bug — and the word says which");
      }

      /* ---- a stranger may not remove anybody ---- */

      /* BACK TO postgres FIRST. `auth.users` is unreadable by `authenticated`, and
         the previous check left the role set — a fixture read that forgets this
         crashes the suite rather than failing one line. */
      await asPostgres();
      const stranger = await one(
        `select u.id from auth.users u
          where not exists (select 1 from org_members m where m.user_id = u.id) limit 1`);
      if (stranger) {
        await beA(stranger.id as string);
        check("POLICY: a stranger removes nobody",
          (await deleteRows(org.id as string, owner.user_id as string)) === 0);
        check("FUNCTION: and is told so",
          (await one(`select status from org_remove_member($1,$2)`, [org.id, owner.user_id])).status === "not_allowed");
      }

      /* ---- the last owner cannot be reached at all ---- */

      await asPostgres();
      const owners = Number((await one(
        `select count(*) as n from org_members where org_id=$1 and role='owner'`, [org.id])).n);
      check("no guard is needed for the last owner, and here is why",
        owners === 1,
        "removing an owner requires BEING one (50 <= 50) and not being yourself — so it takes two owners " +
        "and leaves one. There is no reachable state where this empties the last owner, which is why " +
        "org_leave needs a last_owner check and this does not");
    }

    /* ---- what a bare DELETE would leave behind ---- */

    console.log("\nwhat the function cleans up that a DELETE would not\n");

    await asPostgres();
    const victim = await one(
      `insert into org_members (org_id, user_id, role)
       select $1, u.id, 'tester' from auth.users u
        where not exists (select 1 from org_members m where m.user_id = u.id)
        limit 1
       returning user_id`, [org.id]);

    if (victim) {
      await c.query(
        `insert into org_join_requests (org_id, user_id, requested_slug, state)
         values ($1, $2, 'probe-slug', 'pending')`, [org.id, victim.user_id]);

      await beA(owner.user_id as string);
      check("the removal succeeds",
        (await one(`select status from org_remove_member($1,$2)`, [org.id, victim.user_id])).status === "ok");

      await asPostgres();
      check("and the pending request is no longer pending",
        Number((await one(
          `select count(*) as n from org_join_requests
            where user_id=$1 and org_id=$2 and state='pending'`, [victim.user_id, org.id])).n) === 0,
        "org_join_requests does not cascade from org_members — it cannot, since a request exists " +
        "precisely when a membership does not — so a bare DELETE puts the removed person straight " +
        "back in the approver's queue looking like a new applicant");
    }

    /* ---- removing somebody who is not there ---- */

    await beA(owner.user_id as string);
    check("removing a non-member is named, not silently ok",
      (await one(`select status from org_remove_member($1,'00000000-0000-4000-8000-000000000000')`,
        [org.id])).status === "not_a_member");
    }
  }
} catch (e) {
  check("the fixture and probes ran", false, (e as Error).message.slice(0, 220));
} finally {
  await c.query("rollback");
  await asPostgres();
  const left = Number((await one(
    `select count(*) as n from org_join_requests where requested_slug in ('probe-slug','no-such-aaa','no-such-bbb')`)).n);
  check("every probe row was rolled back", left === 0, `${left} left behind`);
  await c.end();
}

console.log("");
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "removal-checks", passed, failed });
