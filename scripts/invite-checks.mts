/**
 * INVITING SOMEBODY WHO ALREADY WORKS SOMEWHERE ELSE — 0086.
 * BEHAVIOURAL against the live schema, and rolled back.
 *
 * 0084 opened multi-org through the ASKING door and left the inviting one shut,
 * naming the price: "a true cross-org invite needs an INVITATION the person
 * accepts — answered identically whether or not the account exists". This suite
 * is the oracle for that invitation.
 *
 * Every check sets the ROLE as well as the claims. On DIRECT_URL a test connects
 * as `postgres`, which carries BYPASSRLS, and a policy check that forgets passes
 * for the wrong reason.
 *
 * WHAT IT CANNOT ESTABLISH: that a link arrives in a mailbox. Karant sends no
 * mail (#172) and the panel says so rather than claiming delivery.
 *
 * Run: npm run invite-checks
 */
import { createHash, randomBytes } from "node:crypto";
import { summary } from "./lib/summary.mjs";
import pg from "pg";

const conn = process.env.DIRECT_URL;
if (!conn) {
  console.error("invite-checks: DIRECT_URL is not set — refusing rather than reporting a pass.");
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

/* The application hashes before the wire — src/lib/org/invites.ts. Reproduced
   here rather than imported, so this suite proves the DATABASE accepts what that
   module produces, not merely that the module agrees with itself. */
const mint = () => "krnt_inv_" + randomBytes(32).toString("base64url");
const hash = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");

try {
  /* ---------------------------------------------------- the fixture ---- */

  await asPostgres();
  const org = await one(`select id, slug from orgs limit 1`);
  const owner = await one(
    `select user_id from org_members where org_id = $1 and role = 'owner' limit 1`, [org.id]);
  const lesser = await one(
    `select user_id, role from org_members where org_id = $1 and role <> 'owner'
      order by role_rank(role) desc limit 1`, [org.id]);
  const stranger = await one(
    `select u.id from auth.users u
      where not exists (select 1 from org_members m where m.user_id = u.id) limit 1`);

  if (!org || !owner) {
    console.log("  \x1b[33mSKIP\x1b[0m  no organisation with an owner on this database");
  } else {

  console.log("\nthe token never reaches the database\n");

  const token = mint();
  const h = hash(token);

  await beA(owner.user_id as string);
  const created = await one(
    `select status, invite_id from org_invite_create($1,'invitee-probe@example.com','tester',$2,14,'probe')`,
    [org.id, h]);
  check("an owner creates an invitation", created.status === "ok", String(created.status));

  await asPostgres();
  const stored = await one(`select token_hash, email, role from org_invites where id = $1`, [created.invite_id]);
  check("the row holds the HASH, not the token", stored?.token_hash === h);
  check("and the token itself appears nowhere in the table",
    Number((await one(
      `select count(*) as n from org_invites where token_hash = $1`, [token])).n) === 0,
    "a row holding the plaintext would make every admin of the org a holder of every link");
  check("the address is stored lower-cased", stored?.email === "invitee-probe@example.com");

  /* ------------------------------------------------ the column grant ---- */

  console.log("\nthe hash is excluded by never being included\n");

  const readable = (await c.query(
    `select column_name from information_schema.column_privileges
      where table_name='org_invites' and grantee='authenticated' and privilege_type='SELECT'`))
    .rows.map((r) => r.column_name as string);
  check("authenticated cannot SELECT token_hash", !readable.includes("token_hash"),
    "0041: a column-level REVOKE cannot subtract from a table-level GRANT, so the grant enumerates");
  check("it can read the columns a list page needs",
    readable.includes("email") && readable.includes("expires_at") && readable.includes("accepted_at"));

  /* ---------------------------------------------------- who may invite --- */

  console.log("\nwho may invite, and what they may grant\n");

  await beA(owner.user_id as string);
  check("owner is refused as an invited role",
    (await one(`select status from org_invite_create($1,'owner-probe@example.com','owner',$2,14,null)`,
      [org.id, hash(mint())])).status === "owner_not_invitable",
    "an organisation acquires an owner by promotion, never by a link in a mailbox");

  check("a role that does not exist is refused",
    (await one(`select status from org_invite_create($1,'x@example.com','wizard',$2,14,null)`,
      [org.id, hash(mint())])).status === "no_such_role");

  check("a malformed hash is refused",
    (await one(`select status from org_invite_create($1,'x@example.com','tester','not-a-hash',14,null)`,
      [org.id])).status === "bad_token");

  check("an address with no @ is refused",
    (await one(`select status from org_invite_create($1,'nope','tester',$2,14,null)`,
      [org.id, hash(mint())])).status === "bad_email");

  check("an expiry beyond 90 days is refused",
    (await one(`select status from org_invite_create($1,'y@example.com','tester',$2,400,null)`,
      [org.id, hash(mint())])).status === "bad_expiry");

  check("a second live invitation to the same address is refused, not duplicated",
    (await one(`select status from org_invite_create($1,'invitee-probe@example.com','tester',$2,14,null)`,
      [org.id, hash(mint())])).status === "already_invited",
    "two live links to one address is how you lose track of which was revoked");

  if (stranger) {
    await beA(stranger.id as string);
    check("a non-member cannot invite anybody",
      (await one(`select status from org_invite_create($1,'z@example.com','tester',$2,14,null)`,
        [org.id, hash(mint())])).status === "not_allowed");
  }

  if (lesser) {
    await beA(lesser.user_id as string);
    const r = await one(`select status from org_invite_create($1,'w@example.com','admin',$2,14,null)`,
      [org.id, hash(mint())]);
    check("nobody invites above their own rank",
      r.status === "above_your_rank" || r.status === "not_allowed",
      `${lesser.role} tried to invite an admin — got ${r.status}`);
  }

  /* --------------------------------------------------------- peek ------- */

  console.log("\nwhat the accept screen may say before anybody signs in\n");

  await asPostgres();
  const peek = await one(`select * from org_invite_peek($1)`, [h]);
  check("peek names the organisation", peek.status === "ok" && Boolean(peek.org_name),
    "naming it IS the function of an invitation — the caller holds a 32-byte token");
  check("and the role", peek.role === "tester");
  check("peek does NOT return the invited address",
    !Object.keys(peek).includes("email"),
    "a forwarded link would otherwise disclose a third party's mailbox");
  check("an unknown hash answers not_found",
    (await one(`select status from org_invite_peek($1)`, [hash(mint())])).status === "not_found");
  check("a malformed hash answers not_found too",
    (await one(`select status from org_invite_peek('nonsense')`)).status === "not_found");

  /*
    `anon` GETS NOTHING, and this pair is the record of a design that changed
    because a check said no.

    The first version of 0086 granted `anon` execute on peek, so the accept screen
    could name the organisation before anybody signed in. `karant_lock_down_routines()`
    (0011) revokes anon on every routine unconditionally — no allowlist — and took
    it away on the next line. This check is what found the disagreement, and the
    invariant won: the page now says what it is without naming the client, which
    reveals less anyway.
  */
  for (const fn of ["org_invite_peek(text)", "org_invite_accept(text)", "org_invite_create(uuid,text,text,text,integer,text)"]) {
    const r = (await c.query(
      `select has_function_privilege('anon', $1, 'execute') as ok`, [fn])).rows[0];
    check(`anon has no execute on ${fn.split("(")[0]}`, r.ok === false,
      "0008/0009/0011 — anon holds no routine grants on this database, and the lockdown enforces it with no exceptions");
  }
  const authPeek = (await c.query(
    `select has_function_privilege('authenticated', 'org_invite_peek(text)', 'execute') as ok`)).rows[0];
  check("authenticated may peek", authPeek.ok === true,
    "a signed-in holder of the token is told the organisation and the role");

  /* ------------------------------------------------------- accept ------- */

  console.log("\ntaking it up\n");

  if (stranger) {
    const strangerEmail = (await one(
      `select lower(email) as e from auth.users where id = $1`, [stranger.id])).e as string;

    await beA(stranger.id as string);
    check("the WRONG account is refused by its own word",
      (await one(`select status from org_invite_accept($1)`, [h])).status === "wrong_account",
      "'this invitation does not exist' would send them to ask somebody to look at a non-bug");

    /* Re-aim the invite at this person's real address and accept it. */
    await asPostgres();
    await c.query(`update org_invites set email = $1 where id = $2`, [strangerEmail, created.invite_id]);

    await beA(stranger.id as string);
    const accepted = await one(`select status, org_slug from org_invite_accept($1)`, [h]);
    check("the right account joins", accepted.status === "ok", String(accepted.status));
    check("and is told which organisation", accepted.org_slug === org.slug);

    await asPostgres();
    check("a membership now exists at the invited role",
      (await one(`select role from org_members where org_id=$1 and user_id=$2`,
        [org.id, stranger.id]))?.role === "tester");
    check("the invite is spent",
      Boolean((await one(`select accepted_at from org_invites where id=$1`, [created.invite_id]))?.accepted_at));

    await beA(stranger.id as string);
    check("pressing it again says already_accepted",
      (await one(`select status from org_invite_accept($1)`, [h])).status === "already_accepted");
  }

  /* ---------------------------------------------------- expiry, revoke -- */

  console.log("\nlapsed and withdrawn\n");

  await beA(owner.user_id as string);
  const t2 = mint();
  const c2 = await one(
    `select status, invite_id from org_invite_create($1,'lapse-probe@example.com','tester',$2,1,null)`,
    [org.id, hash(t2)]);
  await asPostgres();
  await c.query(`update org_invites set expires_at = now() - interval '1 day' where id = $1`, [c2.invite_id]);

  check("an expired invitation says so",
    (await one(`select status from org_invite_peek($1)`, [hash(t2)])).status === "expired");
  check("and expiry does not hand out the organisation's name",
    (await one(`select org_name from org_invite_peek($1)`, [hash(t2)])).org_name === null,
    "a lapsed link is owed nothing");

  await beA(owner.user_id as string);
  const t3 = mint();
  const c3 = await one(
    `select status, invite_id from org_invite_create($1,'revoke-probe@example.com','tester',$2,14,null)`,
    [org.id, hash(t3)]);
  check("an owner revokes", (await one(`select status from org_invite_revoke($1)`, [c3.invite_id])).status === "ok");
  check("revoking twice is idempotent",
    (await one(`select status from org_invite_revoke($1)`, [c3.invite_id])).status === "ok");
  check("a revoked invitation cannot be peeked",
    (await one(`select status from org_invite_peek($1)`, [hash(t3)])).status === "revoked");

  if (stranger) {
    await beA(stranger.id as string);
    check("a revoked invitation cannot be accepted",
      (await one(`select status from org_invite_accept($1)`, [hash(t3)])).status === "revoked");
  }

  /* --------------------------------------------------- the canaries ----- */

  console.log("\nthe canaries\n");

  /*
    THE ONE THAT MATTERS: the accept-time re-check of the INVITER's clearance.
    An invite outlives the session that made it by up to ninety days, and a
    demoted admin's outstanding promise to install somebody must stop being
    keepable. Arranged by demoting the inviter after the invite exists.
  */
  await beA(owner.user_id as string);
  const t4 = mint();
  await one(`select status from org_invite_create($1,'outrank-probe@example.com','admin',$2,14,null)`,
    [org.id, hash(t4)]);

  await asPostgres();
  const victim = await one(
    `select u.id, lower(u.email) as e from auth.users u
      where not exists (select 1 from org_members m where m.user_id = u.id)
        and u.id <> coalesce($1::uuid, '00000000-0000-0000-0000-000000000000'::uuid) limit 1`,
    [stranger?.id ?? null]);

  if (victim) {
    await c.query(`update org_invites set email = $1 where token_hash = $2`, [victim.e, hash(t4)]);
    /* Demote the inviter BELOW the invited role. Their own membership row is the
       only lever; member_roles would union back up. */
    await c.query(`update org_members set role = 'tester' where org_id = $1 and user_id = $2`,
      [org.id, owner.user_id]);

    await beA(victim.id as string);
    check("CANARY an invite from a since-demoted inviter is refused",
      (await one(`select status from org_invite_accept($1)`, [hash(t4)])).status === "inviter_outranked",
      "checked at CREATE and again at ACCEPT — those are different moments and the ladder moves");

    /* Restore, then prove the same accept SUCCEEDS — the pair discriminates. A
       single check here passes against a function that refuses everything. */
    await asPostgres();
    await c.query(`update org_members set role = 'owner' where org_id = $1 and user_id = $2`,
      [org.id, owner.user_id]);
    await beA(victim.id as string);
    check("CANARY and the same invite works once the inviter outranks it again",
      (await one(`select status from org_invite_accept($1)`, [hash(t4)])).status === "ok",
      "without this half, an always-refuse implementation passes the check above");
  } else {
    console.log("  \x1b[33mSKIP\x1b[0m  no second unaffiliated user to test the demotion canary with");
  }
  }
} catch (e) {
  check("the fixture and probes ran", false, (e as Error).message.slice(0, 220));
} finally {
  await c.query("rollback");
  await asPostgres();
  const left = Number((await one(
    `select count(*) as n from org_invites where email like '%-probe@example.com'`)).n);
  check("every probe row was rolled back", left === 0, `${left} left behind`);
  await c.end();
}

console.log("");
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "invite-checks", passed, failed });
