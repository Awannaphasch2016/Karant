/**
 * 0074 — the spend gate leaves a receipt, asked of the live database.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS SUITE EXISTS AT ALL
 * ---------------------------------------------------------------------------
 *
 * Until 2026-08-31 the whole of the ordering guarantee — that Karant asks the
 * database for budget BEFORE it pays a vendor — was `scripts/s10-factory-checks.mts`
 * running `indexOf` over one source file. That check was stale for ten days
 * (repaired in ca5dd91) while reporting a missing safeguard that was never
 * missing, because a grep over an EXPECTED ORDERING has a false negative the
 * moment a module moves.
 *
 * 0074 replaces it with two things that cannot go stale that way: a required,
 * branded `authorizationId` on `CallRequest`, which makes `tsc` the enforcer in
 * `src/`; and a reservation row, which makes an unauthorised dollar a fact in
 * the database. This suite tests the second. Nordize/karant#93.
 *
 * ---------------------------------------------------------------------------
 * BEHAVIOURAL, AND ROLLED BACK
 * ---------------------------------------------------------------------------
 *
 * 0039 shipped a column-level REVOKE its own comment called load-bearing, and
 * it did nothing. Reading SQL proves what someone intended; only the database
 * says what is true. So every claim below is made by trying it.
 *
 * A connection through DIRECT_URL is `postgres`, which carries BYPASSRLS, and
 * setting `request.jwt.claims` alone leaves every policy switched OFF while the
 * labels claim otherwise. `set local role authenticated` is what makes this a
 * test of RLS rather than a test of nothing.
 *
 * Every fixture row is created inside ONE transaction that is always rolled
 * back. Nothing survives this script, including on failure. It is not
 * destructive and has no interlock; `npm run rls-test` is not involved.
 *
 * Run: npm run spend-authorize-checks
 */
import pg from "pg";
import { readFileSync } from "node:fs";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
let skipped = 0;
const problems: string[] = [];
/*
  A check that could not be RUN is neither a pass (that would claim an untested
  invariant holds) nor a fail (that is the conflation the ten-day false red was
  made of). summary() counts skips outside the denominator.
*/
const skip = (name: string, why: string) => {
  skipped++; console.log(`  \x1b[33mSKIP\x1b[0m  ${name}  —  ${why}`);
};
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

/* .env.local when it exists; otherwise the process env — so
   `doppler run -- npm run spend-authorize-checks` works with no file on disk. */
const env = (() => {
  try {
    return Object.fromEntries(
      readFileSync(".env.local", "utf8").split(/\r?\n/)
        .filter((l) => l && !l.startsWith("#") && l.includes("="))
        .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, "")]; }),
    );
  } catch {
    return { ...process.env };
  }
})();

if (!env.DIRECT_URL) {
  /* A refusal is not a result and must not print a SUMMARY line. */
  console.error("DIRECT_URL is not set — this suite asks the live database.");
  process.exit(1);
}

const c = new pg.Client({ connectionString: env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
await c.connect();

/** Run a statement inside a savepoint so an expected refusal does not abort. */
async function attempt(sql: string, params: unknown[] = []): Promise<{ ok: boolean; error?: string; rows?: any[] }> {
  await c.query("savepoint probe");
  try {
    const r = await c.query(sql, params);
    await c.query("release savepoint probe");
    return { ok: true, rows: r.rows };
  } catch (e) {
    await c.query("rollback to savepoint probe");
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * How many rows a statement actually touched.
 *
 * CLAUDE.md: PostgREST reports a write RLS refused as a SUCCESS affecting zero
 * rows, and a refused INSERT raises while a refused DELETE returns zero. Asking
 * only "did it throw?" passes a delete that deleted nothing.
 */
async function affected(sql: string, params: unknown[] = []): Promise<number> {
  await c.query("savepoint probe");
  try {
    const r = await c.query(sql, params);
    await c.query("release savepoint probe");
    return r.rowCount ?? 0;
  } catch {
    await c.query("rollback to savepoint probe");
    return -1;
  }
}

/** Become a signed-in user. Claims alone are not enough — the ROLE is the test. */
async function beA(userId: string, agentRunId?: string) {
  await c.query("reset role");
  const karant = agentRunId ? `,"karant":{"run_id":"${agentRunId}"}` : "";
  await c.query(
    `select set_config('request.jwt.claims',
       '{"sub":"${userId}","role":"authenticated"${karant}}', true)`);
  await c.query("set local role authenticated");
}

type Verdict = {
  allowed: boolean; reason: string; authorization_id: string | null;
  cap_usd: string | null; spent_usd: string | null; reserved_usd: string | null;
  headroom: string | null; estimated: string;
};

const authorize = async (
  org: string, kind: string, usd: number, key: string, project: string | null,
): Promise<{ ok: true; v: Verdict } | { ok: false; error: string }> => {
  const r = await attempt(
    `select * from spend_authorize($1,$2,$3,$4,$5)`, [org, kind, usd, key, project]);
  return r.ok ? { ok: true, v: r.rows![0] as Verdict } : { ok: false, error: r.error! };
};

console.log("\n0074 — the gate writes something down\n");

await c.query("begin");
try {
  /* ------------------------------------------------------------------ shape */
  console.log("  the table, and who may touch it\n");

  const { rows: rls } = await c.query(
    `select relrowsecurity, relforcerowsecurity from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname='public' and c.relname='spend_authorizations'`);
  check("spend_authorizations exists with RLS enabled AND forced",
    rls.length === 1 && rls[0].relrowsecurity && rls[0].relforcerowsecurity,
    rls.length ? `enabled=${rls[0].relrowsecurity} forced=${rls[0].relforcerowsecurity}` : "table missing");

  const { rows: grants } = await c.query(
    `select has_table_privilege('authenticated','public.spend_authorizations','select') as sel,
            has_table_privilege('authenticated','public.spend_authorizations','insert') as ins,
            has_table_privilege('authenticated','public.spend_authorizations','update') as upd,
            has_table_privilege('authenticated','public.spend_authorizations','delete') as del`);
  check("authenticated may READ reservations and write NONE",
    grants[0].sel === true && grants[0].ins === false
      && grants[0].upd === false && grants[0].del === false,
    `select=${grants[0].sel} insert=${grants[0].ins} update=${grants[0].upd} delete=${grants[0].del}`);

  const { rows: anon } = await c.query(
    `select has_function_privilege('anon','public.spend_authorize(uuid,text,numeric,text,uuid)','execute') as a,
            has_function_privilege('public','public.spend_authorize(uuid,text,numeric,text,uuid)','execute') as p`);
  check("neither anon nor PUBLIC may execute spend_authorize",
    anon[0].a === false && anon[0].p === false, `anon=${anon[0].a} public=${anon[0].p}`);

  const { rows: overloads } = await c.query(
    `select count(*)::int as n from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace
      where ns.nspname='public' and p.proname='record_usage'`);
  check("record_usage has exactly ONE signature",
    overloads[0].n === 1,
    `${overloads[0].n} — an overload means PostgREST keeps calling the old one (0066)`);

  /* --------------------------------------------------------------- fixture */
  const org = (await c.query(
    `insert into orgs (slug,name) values ('spend-auth-probe','Spend Auth Probe') returning id`)).rows[0].id;
  const other = (await c.query(
    `insert into orgs (slug,name) values ('spend-auth-other','Spend Auth Other') returning id`)).rows[0].id;

  const mkUser = async (email: string) => (await c.query(
    `insert into auth.users (id,instance_id,aud,role,email,email_confirmed_at,
                             created_at,updated_at,raw_app_meta_data,raw_user_meta_data)
     values (gen_random_uuid(),'00000000-0000-0000-0000-000000000000','authenticated',
             'authenticated',$1,now(),now(),now(),'{}'::jsonb,'{}'::jsonb) returning id`,
    [email])).rows[0].id;

  const owner = await mkUser("spend-auth-probe-owner@example.test");
  const junior = await mkUser("spend-auth-probe-junior@example.test");
  const stranger = await mkUser("spend-auth-probe-stranger@example.test");
  await c.query(
    `insert into org_members (org_id,user_id,role) values ($1,$2,'owner'),($1,$3,'junior')`,
    [org, owner, junior]);
  await c.query(`insert into org_members (org_id,user_id,role) values ($1,$2,'owner')`,
    [other, stranger]);

  const client = (await c.query(
    `insert into clients (org_id,slug,name) values ($1,'probe','Probe') returning id`, [org])).rows[0].id;
  const project = (await c.query(
    `insert into projects (org_id,client_id,slug,name) values ($1,$2,'probe','Probe') returning id`,
    [org, client])).rows[0].id;
  await c.query(`insert into project_members (org_id,project_id,user_id) values ($1,$2,$3)`,
    [org, project, owner]);
  const run = (await c.query(
    `insert into runs (org_id,client_id,project_id,prompt) values ($1,$2,$3,'probe run') returning id`,
    [org, client, project])).rows[0].id;

  /* ------------------------------------------------------- no cap is not a cap */
  console.log("\n  no cap configured — reported, not silently unlimited\n");

  await beA(owner);
  const noCap = await authorize(org, "generation", 0.2, `${run}:nocap`, project);
  check("with no cap, spend_authorize ALLOWS and says which",
    noCap.ok && noCap.v.allowed === true && noCap.v.reason === "no_cap_configured",
    noCap.ok ? `${noCap.v.reason}` : noCap.error);
  check("...and still writes a reservation, so unmetered traffic is visible",
    noCap.ok && Boolean(noCap.v.authorization_id),
    noCap.ok ? String(noCap.v.authorization_id) : "");

  /* ----------------------------------------------------------- the arithmetic */
  console.log("\n  the reservation term is real\n");

  await c.query("reset role");
  await c.query(
    `insert into spend_caps (org_id,project_id,kind,cap_usd,updated_by)
     values ($1,$2,'ocr_page',1.00,$3)`, [org, project, owner]);
  await beA(owner);

  const first = await authorize(org, "ocr_page", 0.9, `${run}:page.0`, project);
  check("a request inside the cap is allowed",
    first.ok && first.v.allowed && first.v.reason === "within_cap",
    first.ok ? `${first.v.reason}, headroom ${first.v.headroom}` : first.error);

  const second = await authorize(org, "ocr_page", 0.2, `${run}:page.1`, project);
  check("a LIVE reservation reduces headroom for the next caller",
    second.ok && second.v.allowed === false && second.v.reason === "would_exceed_cap",
    second.ok ? `${second.v.reason}, reserved ${second.v.reserved_usd}` : second.error);

  /*
    THE CANARY THE REFUSAL ABOVE IS WORTHLESS WITHOUT. A blanket deny would
    satisfy it. Consume the reservation — as record_usage would — and the SAME
    request must now be allowed.
  */
  await c.query("reset role");
  await c.query(`update spend_authorizations set consumed_at = now() where id = $1`,
    [first.ok ? first.v.authorization_id : null]);
  await beA(owner);
  const afterConsume = await authorize(org, "ocr_page", 0.2, `${run}:page.2`, project);
  check("CANARY: once consumed, the same request is allowed again",
    afterConsume.ok && afterConsume.v.allowed === true,
    afterConsume.ok ? `${afterConsume.v.reason} — so the refusal above was the RESERVATION, not a blanket deny`
                    : afterConsume.error);

  /*
    AND THE EXPIRY TERM, SEPARATELY. `consumed_at is null AND expires_at > now()`
    is two conditions, and a suite that only ever consumes proves one of them.
  */
  await c.query("reset role");
  await c.query(`update spend_authorizations set consumed_at = null where id = $1`,
    [first.ok ? first.v.authorization_id : null]);
  await beA(owner);
  const reBlocked = await authorize(org, "ocr_page", 0.2, `${run}:page.3`, project);
  check("un-consuming it blocks again — the reservation is what is being read",
    reBlocked.ok && reBlocked.v.allowed === false, reBlocked.ok ? reBlocked.v.reason : reBlocked.error);

  await c.query("reset role");
  await c.query(`update spend_authorizations set expires_at = now() - interval '1 minute' where id = $1`,
    [first.ok ? first.v.authorization_id : null]);
  await beA(owner);
  const afterExpiry = await authorize(org, "ocr_page", 0.2, `${run}:page.4`, project);
  check("an EXPIRED reservation does not hold headroom",
    afterExpiry.ok && afterExpiry.v.allowed === true,
    afterExpiry.ok ? `${afterExpiry.v.reason} — expires_at is honoured, not merely stored`
                   : afterExpiry.error);

  /* ------------------------------------------------------------- the replay */
  console.log("\n  a replay reuses its reservation\n");

  const before = Number((await c.query(
    `select count(*)::int as n from spend_authorizations where idempotency_key = $1`,
    [`${run}:page.0`])).rows[0].n);
  const replay = await authorize(org, "ocr_page", 0.9, `${run}:page.0`, project);
  const after = Number((await c.query(
    `select count(*)::int as n from spend_authorizations where idempotency_key = $1`,
    [`${run}:page.0`])).rows[0].n);
  check("replaying an idempotency key returns already_authorized",
    replay.ok && replay.v.allowed === true && replay.v.reason === "already_authorized",
    replay.ok ? replay.v.reason : replay.error);
  check("...and writes NO second row, counted rather than assumed",
    before === 1 && after === 1, `${before} before, ${after} after`);

  /* ------------------------------------------------------------- the ledger */
  console.log("\n  the ledger records; it never refuses\n");

  const auth3 = await authorize(org, "generation", 0.01, `${run}:station_1`, project);
  const recorded = await attempt(
    `select * from record_usage(p_org_id => $1, p_kind => 'generation', p_vendor => 'anthropic',
       p_units => 10, p_usd => 0.01, p_idempotency_key => $2, p_project_id => $3,
       p_run_id => $4, p_authorization_id => $5)`,
    [org, `${run}:station_1`, project, run, auth3.ok ? auth3.v.authorization_id : null]);
  const consumed = (await c.query(
    `select a.consumed_at, a.consumed_ledger_id, l.authorization_id
       from spend_authorizations a
       left join usage_ledger l on l.authorization_id = a.id
      where a.id = $1`, [auth3.ok ? auth3.v.authorization_id : null])).rows[0];
  check("record_usage stamps the ledger row with its authorisation",
    recorded.ok && consumed?.authorization_id === (auth3.ok ? auth3.v.authorization_id : null),
    recorded.ok ? `ledger.authorization_id = ${consumed?.authorization_id}` : recorded.error!);
  check("...and marks the reservation consumed, naming the row that paid",
    Boolean(consumed?.consumed_at) && consumed?.consumed_ledger_id != null,
    `consumed_at=${consumed?.consumed_at} ledger=${consumed?.consumed_ledger_id}`);

  /*
    A FOREIGN AUTHORISATION IS DROPPED, NOT RAISED ON. The temptation to refuse
    is strongest here and 0020's argument is unchanged: the vendor has already
    been paid, so the row must land. It lands with a NULL, which is the alarm.
  */
  await c.query("reset role");
  const foreign = (await c.query(
    `insert into spend_authorizations (org_id,kind,estimated_usd,idempotency_key,authorized_by)
     values ($1,'generation',0.5,'foreign-org:probe',$2) returning id`, [other, stranger])).rows[0].id;
  await beA(owner);
  const withForeign = await attempt(
    `select * from record_usage(p_org_id => $1, p_kind => 'generation', p_vendor => 'anthropic',
       p_units => 10, p_usd => 0.02, p_idempotency_key => $2, p_project_id => $3,
       p_run_id => $4, p_authorization_id => $5)`,
    [org, `${run}:station_2`, project, run, foreign]);
  const foreignRow = (await c.query(
    `select authorization_id, usd from usage_ledger where idempotency_key = $1`,
    [`${run}:station_2`])).rows[0];
  check("a FOREIGN authorisation does not stop the ledger row",
    withForeign.ok && foreignRow != null, withForeign.ok ? "written" : withForeign.error!);
  check("...and the row carries NULL, which is the alarm rather than a refusal",
    foreignRow?.authorization_id === null, `authorization_id = ${foreignRow?.authorization_id}`);

  /*
    THE 0020 INVARIANT, TESTED AS AN INVARIANT. A null authorisation still
    writes, and still increments runs.spend_usd — the line 0066's header records
    a retyped body silently dropping, after which every budget check in the
    product would have passed forever with nothing saying so.
  */
  const spendBefore = Number((await c.query(`select spend_usd from runs where id=$1`, [run])).rows[0].spend_usd);
  const unauth = await attempt(
    `select * from record_usage(p_org_id => $1, p_kind => 'generation', p_vendor => 'anthropic',
       p_units => 10, p_usd => 0.03, p_idempotency_key => $2, p_project_id => $3, p_run_id => $4)`,
    [org, `${run}:station_3`, project, run]);
  const spendAfter = Number((await c.query(`select spend_usd from runs where id=$1`, [run])).rows[0].spend_usd);
  const unauthRows = await affected(
    `select 1 from usage_ledger where idempotency_key = $1`, [`${run}:station_3`]);
  check("record_usage with NO authorisation still writes its row",
    unauth.ok && unauthRows === 1, unauth.ok ? `${unauthRows} row(s)` : unauth.error!);
  check("...and still increments runs.spend_usd",
    Math.abs(spendAfter - spendBefore - 0.03) < 1e-9, `${spendBefore} -> ${spendAfter}`);

  /* --------------------------------------------- the fact that replaces the grep */
  console.log("\n  an ungated dollar is a ROW, not a silence\n");

  const unauthorised = async () => Number((await c.query(
    `select count(*)::int as n from usage_ledger
      where org_id = $1 and usd > 0 and authorization_id is null`, [org])).rows[0].n);

  /*
    TWO, and naming both is the point: the row whose authorisation belonged to
    another org (dropped to NULL by record_usage) and the row that never had
    one. Both are "a dollar spent without a live reservation of this org's" and
    the query does not distinguish them, because the alarm is the same.
  */
  const ungated = await unauthorised();
  check("the unauthorised-spend query finds every ungated dollar and no others",
    ungated === 2,
    `${ungated} row(s) — the foreign-authorisation row and the no-authorisation row. `
    + "A fact about DATA, which cannot go stale because a module moved");

  await c.query("reset role");
  await c.query(`delete from usage_ledger where idempotency_key = $1`, [`${run}:station_3`]);
  await c.query(`update usage_ledger set authorization_id = $2 where idempotency_key = $1`,
    [`${run}:station_2`, auth3.ok ? auth3.v.authorization_id : null]);
  await beA(owner);
  check("CANARY: with every paid row authorised, the same query returns ZERO",
    (await unauthorised()) === 0,
    "so the check above was counting the unauthorised row and not merely counting rows");

  /* ---------------------------------------------------------- who may ask */
  console.log("\n  who may ask, and about whom\n");

  await beA(stranger);
  const foreignAsk = await authorize(org, "generation", 0.01, `${run}:stranger`, project);
  check("a non-member cannot authorise spend for another org",
    !foreignAsk.ok && /not a member/.test(foreignAsk.error ?? ""),
    foreignAsk.ok ? "ALLOWED — membership is not restated in the definer" : "refused");

  await beA(owner, run);
  const cagedForeign = await authorize(other, "generation", 0.01, `${run}:caged`, null);
  check("a caged AGENT cannot authorise spend for a foreign org",
    !cagedForeign.ok, cagedForeign.ok ? "ALLOWED — the cage has an escape clause" : "refused");

  await beA(owner);
  const badKey = await authorize(org, "generation", 0.01, "1735689600:station", project);
  check("a clock-derived idempotency key is refused BEFORE the vendor is called",
    !badKey.ok && /not a stable key/.test(badKey.error ?? ""),
    badKey.ok ? "ACCEPTED — the ledger's key rule is not applied at the gate" : "refused, 22023");

  const negative = await authorize(org, "generation", -1, `${run}:negative`, project);
  check("a negative estimate is refused", !negative.ok,
    negative.ok ? "ACCEPTED" : "refused, 22023");

  /* ------------------------------------------------------------ reading them */
  console.log("\n  who may read a reservation\n");

  await beA(stranger);
  const strangerSees = Number((await c.query(
    `select count(*)::int as n from spend_authorizations where org_id = $1`, [org])).rows[0].n);
  check("a member of ANOTHER org sees none of this org's reservations",
    strangerSees === 0, `${strangerSees} row(s)`);

  await beA(junior);
  const juniorSees = Number((await c.query(
    `select count(*)::int as n from spend_authorizations where org_id = $1`, [org])).rows[0].n);
  check("a junior — clearance below 30 — sees none either",
    juniorSees === 0, `${juniorSees} row(s); usage_ledger's own floor, restated`);

  await beA(owner);
  const ownerSees = Number((await c.query(
    `select count(*)::int as n from spend_authorizations where org_id = $1`, [org])).rows[0].n);
  check("CANARY: the owner DOES see them",
    ownerSees > 0, `${ownerSees} row(s) — so the two refusals above are the policy, not an empty table`);

  const ins = await attempt(
    `insert into spend_authorizations (org_id,kind,estimated_usd,idempotency_key,authorized_by)
     values ($1,'generation',99,'forged:row',$2)`, [org, owner]);
  check("a signed-in user cannot forge a reservation", !ins.ok,
    ins.ok ? "INSERTED — a user can grant themselves headroom" : "refused, no grant and no policy");

  const upd = await affected(
    `update spend_authorizations set estimated_usd = 0 where org_id = $1`, [org]);
  check("...nor shrink one to free up headroom", upd <= 0,
    upd > 0 ? `${upd} row(s) UPDATED` : "0 rows — counted, not inferred from the absence of an error");

  await c.query("reset role");
  const asPostgres = await attempt(
    `insert into spend_authorizations (org_id,kind,estimated_usd,idempotency_key,authorized_by)
     values ($1,'generation',99,'postgres:row',$2)`, [org, owner]);
  check("CANARY: the same INSERT succeeds as postgres",
    asPostgres.ok, asPostgres.ok ? "so the refusal above was RLS, not a malformed statement"
                                 : asPostgres.error!);

  /* ------------------------------------------------------------- the lock */
  console.log("\n  the arithmetic is serialised\n");

  /*
    WHAT THIS PROVES AND WHAT IT DOES NOT.

    A second session cannot take the same advisory lock while this transaction
    holds it — which is exactly what makes two concurrent stations of one org
    unable to read the same headroom and both spend it. It does NOT prove the
    second session's spend_authorize blocks end-to-end: that call needs to SEE
    this transaction's fixture org, and this transaction is never committed.
    Stated rather than overclaimed.
  */
  await beA(owner);
  await authorize(org, "vision_image", 0.01, `${run}:lockprobe`, project);
  const key = Number((await c.query(`select hashtext($1 || ':' || 'vision_image') as k`, [org])).rows[0].k);

  const other2 = new pg.Client({ connectionString: env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
  await other2.connect();
  try {
    await other2.query("begin");
    const held = (await other2.query(`select pg_try_advisory_xact_lock($1) as got`, [key])).rows[0].got;
    check("a second session CANNOT take the (org, kind) lock while this one holds it",
      held === false,
      held === false ? "so a concurrent authorisation for the same org and kind serialises behind it"
                     : "GOT THE LOCK — the arithmetic is not serialised");

    const free = (await other2.query(
      `select pg_try_advisory_xact_lock($1) as got`, [key + 1])).rows[0].got;
    check("CANARY: a DIFFERENT key is free in the same session",
      free === true,
      "so the refusal above is this lock, and not a session that cannot take any lock");
    await other2.query("rollback");
  } finally {
    await other2.end();
  }

} catch (e) {
  /*
    An aborted transaction turns every later statement into 25P02, which is a
    message about the abort and never about its cause. Reporting the original
    here is the difference between "something failed" and a fixable line.
  */
  check("the fixture and probes ran", false, (e as Error).message.slice(0, 200));
} finally {
  try { await c.query("rollback"); await c.query("reset role"); } catch { /* already gone */ }
  const left = (await c.query(
    `select (select count(*) from orgs where slug like 'spend-auth-%')
          + (select count(*) from auth.users where email like 'spend-auth-probe-%')
          + (select count(*) from spend_authorizations where idempotency_key like '%:page.%') as n`)).rows[0].n;
  check("every probe row was rolled back", Number(left) === 0, `${left} left behind`);
  await c.end();
}

if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "spend-authorize-checks", passed, failed, skipped });
