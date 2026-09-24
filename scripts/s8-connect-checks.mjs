/**
 * Prove 0039's column-level revoke actually took effect.
 *
 * The migration's own comment calls `revoke select (refresh_token)` the
 * load-bearing line: without it the owner's SELECT policy returns a live
 * credential to the browser, and any XSS anywhere becomes a permanent account
 * takeover. A migration that "applied cleanly" is not evidence that it did — a
 * revoke on a column that does not exist is a no-op, and so is one aimed at the
 * wrong role.
 */
import { readFileSync } from "node:fs";
import pg from "pg";
import { summary } from "./lib/summary.mjs";

/* .env.local when it exists; otherwise the process env — so
   `doppler run -- npm run <suite>` works with no file on disk. Same
   precedence as node's --env-file-if-exists: an existing file wins. */
const env = (() => {
  try {
    return Object.fromEntries(
      readFileSync(".env.local", "utf8")
        .split(/\r?\n/)
        .filter((l) => l && !l.startsWith("#") && l.includes("="))
        .map((l) => {
          const i = l.indexOf("=");
          return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, "")];
        }),
    );
  } catch {
    return { ...process.env };
  }
})();

const client = new pg.Client({ connectionString: env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
await client.connect();

let failed = 0;
let passed = 0;
const check = (name, ok, detail) => {
  if (ok) passed++; else failed++;
  console.log(`  ${ok ? "\x1b[32mPASS\x1b[0m" : "\x1b[31mFAIL\x1b[0m"}  ${name}${detail ? `  —  ${detail}` : ""}`);
};

console.log("\n0039 / 0040 — applied schema, verified against the live database\n");

/* 1. The column grant. `has_column_privilege` is the authority, not the DDL. */
const cols = await client.query(`
  select
    has_column_privilege('authenticated','public.mcp_connections','refresh_token','SELECT') as auth_refresh,
    has_column_privilege('anon','public.mcp_connections','refresh_token','SELECT')          as anon_refresh,
    has_column_privilege('authenticated','public.mcp_connections','label','SELECT')         as auth_label
`);
const c = cols.rows[0];
check("authenticated CANNOT select refresh_token", c.auth_refresh === false, `has_column_privilege = ${c.auth_refresh}`);
check("anon CANNOT select refresh_token", c.anon_refresh === false, `has_column_privilege = ${c.anon_refresh}`);
check("CANARY: authenticated CAN still select label", c.auth_label === true,
  "if this were false the revoke hit the whole table, not one column");

/* 1b. UPDATE is narrowed too, so a client cannot clobber its own credential. */
const upd = await client.query(`
  select
    has_column_privilege('authenticated','public.mcp_connections','refresh_token','UPDATE') as can_write_token,
    has_column_privilege('authenticated','public.mcp_connections','label','UPDATE')         as can_rename
`);
check("authenticated CANNOT update refresh_token", upd.rows[0].can_write_token === false,
  `has_column_privilege = ${upd.rows[0].can_write_token}`);
check("CANARY: authenticated CAN still update label", upd.rows[0].can_rename === true,
  "renaming a connection must keep working");

/* 2. RLS is on and forced. */
const rls = await client.query(`
  select relrowsecurity, relforcerowsecurity
  from pg_class where oid = 'public.mcp_connections'::regclass
`);
check("RLS enabled and FORCEd on mcp_connections",
  rls.rows[0].relrowsecurity && rls.rows[0].relforcerowsecurity,
  `enabled=${rls.rows[0].relrowsecurity} forced=${rls.rows[0].relforcerowsecurity}`);

/* 3. The agent restrictive policy exists and is restrictive. */
const pol = await client.query(`
  select polname, polpermissive from pg_policy
  where polrelid = 'public.mcp_connections'::regclass order by polname
`);
const agent = pol.rows.find((p) => p.polname === "mcp_connections_not_agent");
check("the agent cage policy is RESTRICTIVE, not permissive",
  Boolean(agent) && agent.polpermissive === false,
  pol.rows.map((p) => `${p.polname}${p.polpermissive ? "" : " (restrictive)"}`).join(", "));

/* 4. No anon EXECUTE survived karant_lock_down_routines(). */
const ex = await client.query(`
  select p.proname,
         has_function_privilege('anon', p.oid, 'EXECUTE')          as anon_can,
         has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_can
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname='public' and p.proname in ('mcp_heartbeat','mcp_revoke','org_add_member_by_email')
  order by p.proname
`);
check("the three new functions exist", ex.rows.length === 3, ex.rows.map((r) => r.proname).join(", "));
check("none of them is executable by anon", ex.rows.every((r) => r.anon_can === false),
  ex.rows.map((r) => `${r.proname}: anon=${r.anon_can}`).join(" · "));
check("all of them ARE executable by authenticated", ex.rows.every((r) => r.auth_can === true),
  ex.rows.map((r) => `${r.proname}: auth=${r.auth_can}`).join(" · "));

/* 5. SECURITY DEFINER with a pinned search_path — the shape 0011 requires. */
const def = await client.query(`
  select p.proname, p.prosecdef, p.proconfig
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname='public' and p.proname in ('mcp_heartbeat','mcp_revoke','org_add_member_by_email')
`);
check("all three are SECURITY DEFINER with search_path pinned",
  def.rows.every((r) => r.prosecdef && (r.proconfig || []).some((s) => s.startsWith("search_path="))),
  def.rows.map((r) => `${r.proname}: ${(r.proconfig || []).join(",") || "NO search_path"}`).join(" · "));

/* ------------------------------------------------------------------------
   mcp_heartbeat() behaviour, against forged claims, in a rolled-back
   transaction.

   These branches are what revocation rests on. Asserting the function EXISTS
   proves nothing about them: a heartbeat that returned revoked=false for
   somebody else's connection would leave every client running forever, and the
   schema would still look perfectly correct.
   ------------------------------------------------------------------------ */
const member = (await client.query(
  `select user_id, org_id from public.org_members limit 1`)).rows[0];

if (!member) {
  check("heartbeat behaviour", false, "no org member exists to test against");
} else {
  await client.query("begin");
  const conn = (await client.query(
    `insert into public.mcp_connections (user_id, org_id, label, refresh_token)
     values ($1, $2, 'connect-checks probe', 'refresh-original') returning id`,
    [member.user_id, member.org_id])).rows[0];

  /*
    ASSUMES THE ROLE, not just the claims.
  
    Corrected 2026-08-06 after checking. `DIRECT_URL` connects as `postgres`,
    which carries BYPASSRLS — so setting `request.jwt.claims` alone impersonates
    a user for `auth.uid()` and leaves every POLICY switched off. The SECURITY
    DEFINER functions were still tested honestly, because they enforce with an
    explicit predicate rather than relying on RLS. The policies were not tested
    at all.
  
    Measured at the time: a stranger could read another user's mcp_connections
    row with claims alone, and could not once the role was assumed. The policies
    were right; the test was weaker than its own labels claimed.
  */
  const asUser = async (uid, sql, params) => {
    await client.query("select set_config('request.jwt.claims', $1, true)",
      [JSON.stringify({ sub: uid, role: "authenticated" })]);
    await client.query("select set_config('role', 'authenticated', true)");
    try {
      return await client.query(sql, params);
    } finally {
      await client.query("select set_config('role', 'postgres', true)");
    }
  };

  const live = await asUser(member.user_id,
    `select * from public.mcp_heartbeat($1,$2)`, [conn.id, "refresh-rotated"]);
  check("heartbeat on a live connection reports NOT revoked",
    live.rows[0]?.revoked === false, `revoked=${live.rows[0]?.revoked}`);

  const after = (await client.query(
    `select refresh_token, last_used_at from public.mcp_connections where id=$1`,
    [conn.id])).rows[0];
  check("heartbeat persists the ROTATED refresh token",
    after.refresh_token === "refresh-rotated",
    "without this the stored copy goes stale and Revoke cannot end the session");
  check("heartbeat stamps last_used_at", after.last_used_at !== null);

  const other = await asUser("00000000-0000-0000-0000-0000000000ff",
    `select * from public.mcp_heartbeat($1,$2)`, [conn.id, "attacker-token"]);
  check("CANARY: another user's heartbeat is reported REVOKED, not honoured",
    other.rows[0]?.revoked === true, `revoked=${other.rows[0]?.revoked}`);
  const untouched = (await client.query(
    `select refresh_token from public.mcp_connections where id=$1`, [conn.id])).rows[0];
  check("CANARY: and it did NOT overwrite the stored token",
    untouched.refresh_token === "refresh-rotated", `still ${untouched.refresh_token}`);

  const unknown = await asUser(member.user_id,
    `select * from public.mcp_heartbeat($1,$2)`,
    ["00000000-0000-0000-0000-00000000beef", "x"]);
  check("an unknown connection id reports revoked", unknown.rows[0]?.revoked === true);
  check("...and names the reason 'unknown', not 'revoked'",
    unknown.rows[0]?.reason === "unknown",
    `reason=${unknown.rows[0]?.reason} — 0054. A deleted connection and a revoked one ` +
    `are the same stop and different sentences`);

  /* ----------------------------------------------------------------------
     0054 — expiry.

     The property under test is not "is there a column". It is that the
     DATABASE refuses an expired connection, because the client is the thing
     being restrained and a restraint the client evaluates is a request.
     ---------------------------------------------------------------------- */
  check("heartbeat returns a reason at all (0054)",
    Object.prototype.hasOwnProperty.call(live.rows[0] ?? {}, "reason"),
    "the server prints a different sentence per reason; without the column it prints the revoked one");
  check("a live connection has a NULL reason",
    live.rows[0]?.reason === null, `reason=${live.rows[0]?.reason}`);

  const beforeExpiry = (await client.query(
    `select last_used_at from public.mcp_connections where id=$1`, [conn.id])).rows[0];

  await client.query(
    /* created_at moves too: the CHECK is expires_at > created_at, so a row born
       a moment ago cannot be given a past expiry. A connection that ran out was
       made before it ran out — the probe has to be shaped like a real one. */
    `update public.mcp_connections
        set created_at = now() - interval '10 days',
            expires_at = now() - interval '1 day'
      where id=$1`,
    [conn.id]);
  const expired = await asUser(member.user_id,
    `select * from public.mcp_heartbeat($1,$2)`, [conn.id, "token-after-expiry"]);
  check("an EXPIRED connection is refused",
    expired.rows[0]?.revoked === true, `revoked=${expired.rows[0]?.revoked}`);
  check("...and the reason is 'expired', not 'revoked'",
    expired.rows[0]?.reason === "expired",
    `reason=${expired.rows[0]?.reason} — telling somebody whose time ran out that they ` +
    `were REVOKED sends them to an admin to ask what they did wrong`);

  const afterExpiry = (await client.query(
    `select last_used_at, refresh_token from public.mcp_connections where id=$1`,
    [conn.id])).rows[0];
  check("an expired heartbeat does NOT stamp last_used_at",
    String(afterExpiry.last_used_at) === String(beforeExpiry.last_used_at),
    "it must return before the update, or a dead connection reads as recently used");
  check("an expired heartbeat does NOT rotate the stored token",
    afterExpiry.refresh_token === "refresh-rotated",
    `stored ${afterExpiry.refresh_token}`);

  /* CANARY. Move the same row's expiry into the future and it must come back
     to life — otherwise "expired" is just "revoked" spelled differently and
     the check above would pass on a function that refuses everything. */
  await client.query(
    `update public.mcp_connections set expires_at = now() + interval '30 days' where id=$1`,
    [conn.id]);
  const revived = await asUser(member.user_id,
    `select * from public.mcp_heartbeat($1,$2)`, [conn.id, "refresh-rotated"]);
  check("CANARY: a FUTURE expiry is not refused",
    revived.rows[0]?.revoked === false, `revoked=${revived.rows[0]?.revoked}`);

  /* And a NULL expiry is never, which is what every pre-0054 row carries. */
  await client.query(
    `update public.mcp_connections set expires_at = null where id=$1`, [conn.id]);
  const forever = await asUser(member.user_id,
    `select * from public.mcp_heartbeat($1,$2)`, [conn.id, "refresh-rotated"]);
  check("a NULL expiry means never, so pre-0054 rows keep working",
    forever.rows[0]?.revoked === false, `revoked=${forever.rows[0]?.revoked}`);

  /* Precedence. Both true, and the deliberate act is the one worth reporting —
     it is the one a person will remember taking. The sweep marks an expired row
     revoked, so after one runs BOTH are true on every expired connection. */
  await client.query(
    `update public.mcp_connections
        set created_at = now() - interval '10 days',
            expires_at = now() - interval '1 day',
            revoked_at = now()
      where id=$1`, [conn.id]);
  const both = await asUser(member.user_id,
    `select * from public.mcp_heartbeat($1,$2)`, [conn.id, "z"]);
  check("revoked AND expired reports 'revoked'",
    both.rows[0]?.reason === "revoked", `reason=${both.rows[0]?.reason}`);
  await client.query(
    `update public.mcp_connections set expires_at = null, revoked_at = null where id=$1`,
    [conn.id]);

  await client.query(`update public.mcp_connections set revoked_at=now() where id=$1`, [conn.id]);
  const dead = await asUser(member.user_id,
    `select * from public.mcp_heartbeat($1,$2)`, [conn.id, "y"]);
  check("a revoked connection reports revoked", dead.rows[0]?.revoked === true);

  await client.query("rollback");
  const gone = await client.query(
    `select count(*)::int as n from public.mcp_connections where id=$1`, [conn.id]);
  check("the probe row was rolled back", gone.rows[0].n === 0);
}

/* ------------------------------------------------------------------------
   0054 — the column grants.

   0041 established that this table's grants are ENUMERATED PER COLUMN, because
   a column-level REVOKE cannot subtract from a table-level GRANT. The
   consequence is the thing that gets forgotten: a NEW column is reachable by
   nobody until it is named, and `expires_at` deliberately stops at INSERT.

   Immutable after issue. Not because changing it would be an escalation — it
   would not, since anyone may issue themselves a fresh connection — but because
   the date on the card should be the date that was chosen.
   ------------------------------------------------------------------------ */
const expiryGrants = await client.query(`
  select
    has_column_privilege('authenticated','public.mcp_connections','expires_at','select') as sel,
    has_column_privilege('authenticated','public.mcp_connections','expires_at','insert') as ins,
    has_column_privilege('authenticated','public.mcp_connections','expires_at','update') as upd,
    has_column_privilege('authenticated','public.mcp_connections','refresh_token','select') as secret
`);
check("expires_at is SELECTable — the page shows the date",
  expiryGrants.rows[0].sel === true);
check("expires_at is INSERTable — it is chosen at issue",
  expiryGrants.rows[0].ins === true);
check("expires_at is NOT UPDATEable — immutable after issue",
  expiryGrants.rows[0].upd === false,
  "granted, a connection could extend itself and the chosen date would be a suggestion");
check("CANARY: refresh_token is still unreadable (0041 holds)",
  expiryGrants.rows[0].secret === false,
  "if this ever passes, the enumerated grant was replaced by a table-level one");

/* The CHECK is a backstop under the whitelist in src/lib/mcp/ttl.ts, not a
   substitute for it: it stops a row being born already dead, and has nothing to
   say about one born in 2400. */
await client.query("begin");
let bornDead = false;
try {
  await client.query(
    `insert into public.mcp_connections (user_id, org_id, label, refresh_token, expires_at)
     select user_id, org_id, 'born dead', 'x', now() - interval '1 day'
       from public.org_members limit 1`);
} catch {
  bornDead = true;
}
await client.query("rollback");
check("a connection cannot be created already expired", bornDead,
  "mcp_connections_expires_after_created");

/* ------------------------------------------------------------------------
   0042 — join requests.

   The property under test is NOT "does a request get created". It is that a
   correct slug and a guessed one are INDISTINGUISHABLE to the caller, because
   one Supabase project holds every client of this product and a probe that
   answers differently is a customer list.
   ------------------------------------------------------------------------ */
{
  /*
    ONE QUERY, ORDERED, PICKING AN ORG *AND* SOMEBODY WHO CAN APPROVE IN IT.

    This was two independent `limit 1` queries with no ORDER BY — one for the
    org, one for a member — so nothing made them the same organisation. It
    passed on heap order and stopped passing the moment 0076's role remap
    UPDATEd rows, which rewrites tuples and moves them to the end of the heap.
    Four checks failed with `status=not_admin`, which reads as a permission
    regression and was a fixture picking a stranger.

    0046 records the same failure in the product: "row zero was whatever
    Postgres returned and could differ between two requests in one session".
  */
  const approver = (await client.query(
    `select m.user_id, o.id as org_id, o.slug
       from public.org_members m
       join public.orgs o on o.id = m.org_id
       join public.role_permissions rp
         on rp.org_id = m.org_id and rp.role_key = m.role
        and rp.capability = 'manage_permissions'
      where rp.granted
      order by o.slug, m.user_id
      limit 1`)).rows[0];
  const org = approver ? { id: approver.org_id, slug: approver.slug } : undefined;
  const existing = approver ? { user_id: approver.user_id } : undefined;

  if (!org) {
    check("join requests", false, "no org exists to test against");
  } else {
    await client.query("begin");

    /* A newcomer: a real auth.users row, rolled back with everything else. */
    let stranger = null;
    try {
      stranger = (await client.query(
        `insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                                 email_confirmed_at, created_at, updated_at)
         values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated',
                 'authenticated', 'connect-checks-stranger@example.test', '', now(), now(), now())
         returning id`)).rows[0].id;
    } catch (err) {
      check("could create a throwaway user to test with", false, err.message);
    }

    if (stranger) {
      /* Assumes the role, not just the claims — see the note above. */
      const asUser = async (uid, sql, params) => {
        await client.query("select set_config('request.jwt.claims', $1, true)",
          [JSON.stringify({ sub: uid, role: "authenticated" })]);
        await client.query("select set_config('role', 'authenticated', true)");
        try {
          return await client.query(sql, params);
        } finally {
          await client.query("select set_config('role', 'postgres', true)");
        }
      };

      /* --- the indistinguishability property --------------------------- */
      const real = await asUser(stranger,
        `select * from public.org_request_join($1, $2)`, [org.slug, "I am the new QA lead"]);
      check("a REAL slug answers 'sent'", real.rows[0]?.status === "sent",
        `status=${real.rows[0]?.status}`);

      const created = (await client.query(
        `select count(*)::int n from public.org_join_requests
          where user_id=$1 and org_id=$2 and state='pending'`, [stranger, org.id])).rows[0].n;
      check("...and a pending row exists", created === 1, `${created} row(s)`);

      /* Clear it so the second probe is not merely deduplicated. */
      await client.query(`delete from public.org_join_requests where user_id=$1`, [stranger]);

      const fake = await asUser(stranger,
        `select * from public.org_request_join($1, $2)`, ["definitely-not-an-org-slug-9f2c", null]);
      check("CANARY: a NONEXISTENT slug answers 'sent' too — no enumeration",
        fake.rows[0]?.status === "sent", `status=${fake.rows[0]?.status}`);

      /*
        THE RESPONSE BEING IDENTICAL IS NOT ENOUGH, and 0042 shipped believing
        it was. A correct slug used to create a row the requester could see, so
        revisiting /onboarding answered the question the response refused: guess,
        look, repeat. 0045 records the ask either way. The check that matters is
        therefore on the resulting STATE, not the return value.
      */
      const afterFake = (await client.query(
        `select org_id, requested_slug from public.org_join_requests where user_id=$1`,
        [stranger])).rows;
      check("CANARY: an unresolved slug still leaves a pending row",
        afterFake.length === 1, `${afterFake.length} row(s) — the waiting screen must look the same`);
      check("CANARY: ...with org_id NULL, so no approver ever sees it",
        afterFake[0]?.org_id === null, `org_id=${afterFake[0]?.org_id}`);

      const mine = await asUser(stranger, `select * from public.org_my_join_request()`, []);
      check("the waiting screen shows the slug typed, and never whether it resolved",
        mine.rows.length === 1 && mine.rows[0].requested_slug === "definitely-not-an-org-slug-9f2c"
          && !("org_id" in mine.rows[0]),
        Object.keys(mine.rows[0] ?? {}).join(", "));

      /* An unresolved request must be invisible to the approver's queue. */
      const queueWithFake = existing
        ? await asUser(existing.user_id, `select * from public.org_pending_join_requests($1)`, [org.id])
        : { rows: [] };
      check("CANARY: the unresolved request does NOT appear in any approver's queue",
        queueWithFake.rows.every((r) => r.email !== "connect-checks-stranger@example.test"),
        `${queueWithFake.rows.length} row(s) in queue`);

      await client.query(`delete from public.org_join_requests where user_id=$1`, [stranger]);

      /* --- facts about yourself ARE distinguished ---------------------- */
      if (existing) {
        const member = await asUser(existing.user_id,
          `select * from public.org_request_join($1, $2)`, [org.slug, null]);
        check("someone already in an org is told so", member.rows[0]?.status === "already_member",
          `status=${member.rows[0]?.status}`);
      }

      /* --- the approver's queue ---------------------------------------- */
      await asUser(stranger, `select * from public.org_request_join($1, $2)`, [org.slug, "please"]);

      const strangerSees = await asUser(stranger,
        `select * from public.org_pending_join_requests($1)`, [org.id]);
      check("CANARY: a non-admin sees an EMPTY queue, not an error",
        strangerSees.rows.length === 0, `${strangerSees.rows.length} row(s) — must be 0`);

      const adminSees = existing
        ? await asUser(existing.user_id, `select * from public.org_pending_join_requests($1)`, [org.id])
        : { rows: [] };
      check("an approver sees the request WITH an email to recognise it by",
        adminSees.rows.length >= 1 && Boolean(adminSees.rows[0].email),
        adminSees.rows[0]?.email ?? "none");

      /* --- deciding ---------------------------------------------------- */
      const req = (await client.query(
        `select id from public.org_join_requests where user_id=$1 and state='pending'`,
        [stranger])).rows[0];

      const strangerDecides = await asUser(stranger,
        `select * from public.org_decide_join($1, true, 'admin')`, [req.id]);
      check("CANARY: a non-admin cannot approve their own request",
        strangerDecides.rows[0]?.status === "not_admin",
        `status=${strangerDecides.rows[0]?.status}`);
      const sneaked = (await client.query(
        `select count(*)::int n from public.org_members where user_id=$1`, [stranger])).rows[0].n;
      check("CANARY: ...and no membership was created", sneaked === 0, `${sneaked} membership(s)`);

      if (existing) {
        const approved = await asUser(existing.user_id,
          `select * from public.org_decide_join($1, true, 'developer')`, [req.id]);
        check("an approver approves", approved.rows[0]?.status === "approved",
          `status=${approved.rows[0]?.status}`);
        const joined = (await client.query(
          `select role from public.org_members where user_id=$1`, [stranger])).rows[0];
        check("...and the membership exists at the role chosen",
          joined?.role === "developer", `role=${joined?.role}`);
        const state = (await client.query(
          `select state from public.org_join_requests where id=$1`, [req.id])).rows[0];
        check("...and the request is marked approved", state?.state === "approved", `state=${state?.state}`);
      }
    }

    await client.query("rollback");
    const leftovers = (await client.query(
      `select count(*)::int n from public.org_join_requests
        where note in ('I am the new QA lead','please')`)).rows[0].n;
    check("every probe row was rolled back", leftovers === 0, `${leftovers} left`);
  }
}

/* ------------------------------------------------------------------------
   0044 — is_agent() carries its own search_path.

   Two things to prove, and the second is the whole reason for the change.
   The first is the one that would be catastrophic to get wrong: `is_agent()`
   is the agent cage, referenced 66 times in RESTRICTIVE policies. A version
   that always returned false would switch the cage off silently, and every
   policy would still be present and still look correct.
   ------------------------------------------------------------------------ */
{
  const cfg = (await client.query(
    `select proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname='is_agent'`)).rows[0].proconfig;
  check("is_agent() carries a search_path, so it is never inlined",
    (cfg || []).some((s) => s.startsWith("search_path=")), (cfg || []).join(",") || "(none)");

  await client.query("begin");

  /* --- the cage still answers correctly ------------------------------- */
  await client.query("select set_config('request.jwt.claims', $1, true)",
    [JSON.stringify({ sub: "00000000-0000-0000-0000-0000000000aa", role: "authenticated" })]);
  const human = (await client.query(`select public.is_agent() as v`)).rows[0].v;
  check("CANARY: a plain user is NOT an agent", human === false, `is_agent()=${human}`);

  await client.query("select set_config('request.jwt.claims', $1, true)",
    [JSON.stringify({
      sub: "00000000-0000-0000-0000-0000000000aa",
      role: "authenticated",
      karant: { run_id: "11111111-1111-1111-1111-111111111111" },
    })]);
  const agent = (await client.query(`select public.is_agent() as v`)).rows[0].v;
  check("CANARY: a principal carrying a run_id IS an agent", agent === true, `is_agent()=${agent}`);

  /* --- and the thing 0044 exists for ---------------------------------- */
  await client.query(`
    create or replace function pg_temp.probe_is_agent_from_empty_path()
    returns boolean language plpgsql security definer set search_path = '' as $probe$
    begin
      return public.is_agent();
    end $probe$`);
  let reached = null;
  try {
    reached = (await client.query(`select pg_temp.probe_is_agent_from_empty_path() as v`)).rows[0].v;
    check("a search_path='' function can now call is_agent() — 0043's bug is fixed",
      typeof reached === "boolean", `returned ${reached}`);
  } catch (err) {
    check("a search_path='' function can now call is_agent() — 0043's bug is fixed",
      false, err.message.slice(0, 90));
  }

  await client.query("rollback");
}

/* ------------------------------------------------------------------------
   THE POLICIES THEMSELVES, under the authenticated role.

   Everything above tests SECURITY DEFINER functions, which enforce with an
   explicit predicate and would pass even with RLS switched off. These are the
   RLS policies on the two new tables — the layer that holds when somebody
   reaches PostgREST directly instead of through a function.

   Savepoints, because two of these EXPECT a permission error and an aborted
   transaction would poison every check after it. Same reason `rls-test.mjs`
   uses them.
   ------------------------------------------------------------------------ */
{
  const owner = (await client.query(
    `select user_id, org_id from public.org_members limit 1`)).rows[0];
  const STRANGER = "00000000-0000-0000-0000-0000000000fe";

  if (!owner) {
    check("RLS policies on the new tables", false, "no org member to test against");
  } else {
    await client.query("begin");
    const row = (await client.query(
      `insert into public.mcp_connections (user_id, org_id, label, refresh_token)
       values ($1, $2, 'policy probe', 'secret-value') returning id`,
      [owner.user_id, owner.org_id])).rows[0];

    const asRole = async (uid, sql, params) => {
      await client.query("savepoint p");
      await client.query("select set_config('request.jwt.claims', $1, true)",
        [JSON.stringify({ sub: uid, role: "authenticated" })]);
      await client.query("select set_config('role', 'authenticated', true)");
      try {
        return { rows: (await client.query(sql, params)).rows, error: null };
      } catch (err) {
        await client.query("rollback to savepoint p");
        return { rows: [], error: err.message };
      } finally {
        await client.query("select set_config('role', 'postgres', true)");
      }
    };

    /* --- mcp_connections ------------------------------------------------ */
    const mine = await asRole(owner.user_id,
      `select id, label from public.mcp_connections where id = $1`, [row.id]);
    check("mcp_connections: the owner reads their own connection",
      mine.rows.length === 1, mine.error ?? `${mine.rows.length} row(s)`);

    const theirs = await asRole(STRANGER,
      `select id from public.mcp_connections where id = $1`, [row.id]);
    check("CANARY: mcp_connections: a stranger reads NOTHING",
      theirs.rows.length === 0, theirs.error ?? `${theirs.rows.length} row(s) — must be 0`);

    const grab = await asRole(owner.user_id,
      `select refresh_token from public.mcp_connections where id = $1`, [row.id]);
    check("CANARY: not even the OWNER can select refresh_token",
      grab.rows.length === 0 && /permission denied/i.test(grab.error ?? ""),
      grab.error ? grab.error.split("\n")[0] : `returned ${grab.rows.length} row(s) — LEAK`);

    const clobber = await asRole(owner.user_id,
      `update public.mcp_connections set refresh_token = 'hijack' where id = $1`, [row.id]);
    check("CANARY: the owner cannot overwrite their own refresh_token either",
      /permission denied/i.test(clobber.error ?? ""),
      clobber.error ? clobber.error.split("\n")[0] : "the UPDATE was allowed — LEAK");

    /* --- org_join_requests ---------------------------------------------- */
    const org = (await client.query(`select id, slug from public.orgs where id = $1`,
      [owner.org_id])).rows[0];
    const applicant = (await client.query(
      `insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                               email_confirmed_at, created_at, updated_at)
       values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated',
               'authenticated', 'policy-probe@example.test', '', now(), now(), now())
       returning id`)).rows[0].id;
    await client.query(
      `insert into public.org_join_requests (org_id, user_id, requested_slug, note)
       values ($1, $2, $3, 'policy probe')`, [org.id, applicant, org.slug]);

    const own = await asRole(applicant,
      `select id from public.org_join_requests where user_id = $1`, [applicant]);
    check("org_join_requests: the requester reads their own request",
      own.rows.length === 1, own.error ?? `${own.rows.length} row(s)`);

    /*
      0083 CLOSED THE ORACLE, AND THIS CHECK WAS THE THING THAT NOTICED.

      It used to read the table with `where org_id = $1`, and that is now
      `permission denied` — deliberately. `org_id` left `authenticated`'s column
      grant, because a requester could otherwise read it back and learn whether
      the slug they typed resolved to anything: real slug -> a uuid, nonsense slug
      -> null. That is the one-step enumeration oracle 0042 promised was shut and
      0045 twice found open.

      So the capability is checked through the door that still exists, and the
      closed one is asserted closed. The check got STRONGER, not laxer: the
      original only proved an approver could see the queue, and this proves that
      AND that the column nobody should read is unreadable.
    */
    const admin = await asRole(owner.user_id,
      `select id from public.org_pending_join_requests($1)`, [org.id]);
    check("org_join_requests: an approver reads their org's queue",
      admin.rows.length >= 1, admin.error ?? `${admin.rows.length} row(s)`);

    const viaColumn = await asRole(owner.user_id,
      `select id from public.org_join_requests where org_id = $1`, [org.id]);
    check("CANARY: org_id is unreadable even by an approver — 0083",
      viaColumn.rows.length === 0 && /permission denied/i.test(viaColumn.error ?? ""),
      viaColumn.error
        ? `refused: ${String(viaColumn.error).slice(0, 60)}`
        : `READ ${viaColumn.rows.length} row(s) — the 0045 oracle is open again`);

    const nosy = await asRole(STRANGER,
      `select id from public.org_join_requests`, []);
    check("CANARY: org_join_requests: an unrelated user reads NOTHING",
      nosy.rows.length === 0, nosy.error ?? `${nosy.rows.length} row(s) — must be 0`);

    await client.query("rollback");
  }
}

/* ------------------------------------------------------------------------
   CROSS-TENANT ISOLATION for the two new tables.

   The checks above use a stranger who belongs to no organisation, which is the
   easy case: they hold no permission anywhere, so almost any policy refuses
   them. The case this product is SOLD on is different — an ADMIN of another
   software house, who legitimately holds `can_manage_permissions` for their own
   organisation and must hold nothing for yours.

   A whole second tenant is built here and rolled back: its own org, its own
   owner, its own admin. Everything is then attempted from inside it.
   ------------------------------------------------------------------------ */
{
  const home = (await client.query(
    `select user_id, org_id from public.org_members limit 1`)).rows[0];

  if (!home) {
    check("cross-tenant isolation", false, "no existing org to isolate from");
  } else {
    await client.query("begin");

    const mkUser = async (email) => (await client.query(
      `insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                               email_confirmed_at, created_at, updated_at)
       values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated',
               'authenticated', $1, '', now(), now(), now())
       returning id`, [email])).rows[0].id;

    /* --- a rival software house, fully formed --------------------------- */
    const rivalOrg = (await client.query(
      `insert into public.orgs (slug, name) values ('rival-co-probe', 'Rival Co')
       returning id`)).rows[0].id;
    const rivalAdmin = await mkUser("rival-admin@example.test");
    await client.query(
      `insert into public.org_members (org_id, user_id, role) values ($1, $2, 'owner')`,
      [rivalOrg, rivalAdmin]);

    /* --- and something of ours for them to reach for -------------------- */
    const ourConn = (await client.query(
      `insert into public.mcp_connections (user_id, org_id, label, refresh_token)
       values ($1, $2, 'our laptop', 'our-secret') returning id`,
      [home.user_id, home.org_id])).rows[0].id;

    const applicant = await mkUser("applicant-probe@example.test");
    const homeSlug = (await client.query(`select slug from public.orgs where id = $1`,
      [home.org_id])).rows[0].slug;
    const ourRequest = (await client.query(
      `insert into public.org_join_requests (org_id, user_id, requested_slug, note)
       values ($1, $2, $3, 'let me in') returning id`,
      [home.org_id, applicant, homeSlug])).rows[0].id;

    const asRole = async (uid, sql, params) => {
      await client.query("savepoint t");
      await client.query("select set_config('request.jwt.claims', $1, true)",
        [JSON.stringify({ sub: uid, role: "authenticated" })]);
      await client.query("select set_config('role', 'authenticated', true)");
      try {
        return { rows: (await client.query(sql, params)).rows, error: null };
      } catch (err) {
        await client.query("rollback to savepoint t");
        return { rows: [], error: err.message };
      } finally {
        await client.query("select set_config('role', 'postgres', true)");
      }
    };

    /* Sanity: the rival really does hold power in their OWN org. Without this
       the checks below could pass because the fixture is inert. */
    const rivalOwns = await asRole(rivalAdmin,
      `select public.can_manage_permissions($1) as v`, [rivalOrg]);
    check("the rival admin genuinely holds can_manage_permissions in their OWN org",
      rivalOwns.rows[0]?.v === true,
      rivalOwns.error ?? `= ${rivalOwns.rows[0]?.v} — the fixture must not be inert`);

    const rivalOnUs = await asRole(rivalAdmin,
      `select public.can_manage_permissions($1) as v`, [home.org_id]);
    check("CANARY: and holds NONE in ours", rivalOnUs.rows[0]?.v === false,
      rivalOnUs.error ?? `= ${rivalOnUs.rows[0]?.v}`);

    /* --- mcp_connections ------------------------------------------------ */
    const seesConn = await asRole(rivalAdmin,
      `select id from public.mcp_connections where id = $1`, [ourConn]);
    check("CANARY: a rival admin cannot see our MCP connections",
      seesConn.rows.length === 0, seesConn.error ?? `${seesConn.rows.length} row(s) — must be 0`);

    /* --- org_join_requests, read ---------------------------------------- */
    const seesQueue = await asRole(rivalAdmin,
      `select id from public.org_join_requests where org_id = $1`, [home.org_id]);
    check("CANARY: a rival admin cannot read our join queue",
      seesQueue.rows.length === 0, seesQueue.error ?? `${seesQueue.rows.length} row(s) — must be 0`);

    const viaFn = await asRole(rivalAdmin,
      `select * from public.org_pending_join_requests($1)`, [home.org_id]);
    check("CANARY: ...nor through org_pending_join_requests()",
      viaFn.rows.length === 0, viaFn.error ?? `${viaFn.rows.length} row(s) — must be 0`);

    /* --- org_join_requests, WRITE. The one that would be worst ---------- */
    const approves = await asRole(rivalAdmin,
      `select * from public.org_decide_join($1, true, 'owner')`, [ourRequest]);
    check("CANARY: a rival admin cannot approve someone into OUR organisation",
      approves.rows[0]?.status === "not_admin",
      approves.error ?? `status=${approves.rows[0]?.status} — must be not_admin`);

    const landed = (await client.query(
      `select count(*)::int n from public.org_members where user_id = $1 and org_id = $2`,
      [applicant, home.org_id])).rows[0].n;
    check("CANARY: ...and nobody was added to our organisation",
      landed === 0, `${landed} membership(s) — must be 0`);

    /* --- add-by-email, the other door into a tenant --------------------- */
    const adds = await asRole(rivalAdmin,
      `select * from public.org_add_member_by_email($1, $2, $3)`,
      [home.org_id, "rival-admin@example.test", "owner"]);
    check("CANARY: a rival admin cannot add themselves to our organisation",
      adds.rows[0]?.status === "not_admin",
      adds.error ?? `status=${adds.rows[0]?.status} — must be not_admin`);

    await client.query("rollback");
    const leftover = (await client.query(
      `select count(*)::int n from public.orgs where slug = 'rival-co-probe'`)).rows[0].n;
    check("the whole rival tenant was rolled back", leftover === 0, `${leftover} left`);
  }
}

console.log("");
await client.end();
summary({ name: "connect-checks", passed, failed });
