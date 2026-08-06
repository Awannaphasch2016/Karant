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

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, "")];
    }),
);

const client = new pg.Client({ connectionString: env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
await client.connect();

let failed = 0;
const check = (name, ok, detail) => {
  if (!ok) failed++;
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

  const asUser = async (uid, sql, params) => {
    await client.query("select set_config('request.jwt.claims', $1, true)",
      [JSON.stringify({ sub: uid, role: "authenticated" })]);
    return client.query(sql, params);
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
   0042 — join requests.

   The property under test is NOT "does a request get created". It is that a
   correct slug and a guessed one are INDISTINGUISHABLE to the caller, because
   one Supabase project holds every client of this product and a probe that
   answers differently is a customer list.
   ------------------------------------------------------------------------ */
{
  const org = (await client.query(`select id, slug from public.orgs limit 1`)).rows[0];
  const existing = (await client.query(`select user_id from public.org_members limit 1`)).rows[0];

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
      const asUser = async (uid, sql, params) => {
        await client.query("select set_config('request.jwt.claims', $1, true)",
          [JSON.stringify({ sub: uid, role: "authenticated" })]);
        return client.query(sql, params);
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

      const none = (await client.query(
        `select count(*)::int n from public.org_join_requests where user_id=$1`, [stranger])).rows[0].n;
      check("...and created nothing", none === 0, `${none} row(s)`);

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
          `select * from public.org_decide_join($1, true, 'junior')`, [req.id]);
        check("an approver approves", approved.rows[0]?.status === "approved",
          `status=${approved.rows[0]?.status}`);
        const joined = (await client.query(
          `select role from public.org_members where user_id=$1`, [stranger])).rows[0];
        check("...and the membership exists at the role chosen",
          joined?.role === "junior", `role=${joined?.role}`);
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

console.log(`\n${failed === 0 ? "\x1b[32mall verified\x1b[0m" : `\x1b[31m${failed} failed\x1b[0m`}\n`);
await client.end();
process.exit(failed ? 1 : 0);
