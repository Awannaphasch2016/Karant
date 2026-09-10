#!/usr/bin/env node
/**
 * Karant — tenant isolation proof.
 *
 * Twenty-three invariants: the seven at the bottom of 0001_init.sql, five for
 * the role model in 0003 and 0004, four for the agent-token route in 0010,
 * three for the chunk writer in 0014, two for the coverage gate in 0017, and
 * two for classification-as-security in 0018.
 *
 * COUNT CORRECTED 2026-08-04, AND THE SUITE RUN 2026-08-06. This header said
 * "Sixteen" for as long as there have been more than sixteen, and README.md,
 * CLAUDE.md and PHASE-1.md all copied it. `record()` is called with n = 1..23
 * and main() awaits t1..t23, so a clean run prints 23/23 — which for two days
 * it never had, because 17-23 postdated the 16/16 of 2026-07-31 and had never
 * executed once. They were run on 2026-08-06: 23/23, recorded in SPRINTS.md
 * under "Invariants 17-23 have now been run".
 *
 * Run it, and put the output somewhere, before quoting a number again — the
 * figure has since been wrong in the other direction too, left at "only 16
 * have ever been run" for a week after all 23 had.
 *
 * These are not unit tests in the usual sense
 * — they are the artifact you hand a client's procurement officer when they ask
 * how you keep one client's engineering IP away from another's. Keep them green
 * in CI, and keep the output.
 *
 *   node scripts/rls-test.mjs
 *
 * Requires DIRECT_URL — the SESSION POOLER string (port 5432). These tests
 * use SET LOCAL ROLE, which the transaction pooler (6543) rejects, and the
 * direct connection is IPv6-only on Supabase Cloud without the IPv4 add-on.
 *
 * Connects as the database owner, then simulates each principal by setting
 * `request.jwt.claims` and dropping to the `authenticated` role inside a
 * transaction that is always rolled back. That exercises the real policies
 * without needing to mint signed JWTs.
 *
 * Note what that does and does not prove. Forging `request.jwt.claims` needs a
 * superuser connection, so invariants 1–4 demonstrate a cage no HTTP caller
 * could ever switch ON. 13–16 use the mechanism production actually has — a
 * transaction-local `karant.claims` GUC, derived from a run row the caller can
 * already see — and 15 attacks it the way an attacker would.
 *
 * DESTRUCTIVE. It inserts into auth.users and deletes orgs.
 *
 * CORRECTED 2026-08-04, same reason as the count above. This said "point it at
 * a DEDICATED Supabase project (`karant-test`) — never at dev" and "two guards
 * below". Neither is true: `karant-test` was CUT on 2026-08-01, so the estate is
 * `karant-stage` and `karant-prod` and this suite necessarily runs against the
 * project development uses — which is precisely why there are now FIVE
 * interlocks below rather than two, and why interlock 3 (the production
 * refusal) has no override.
 *
 * AMENDED 2026-08-31. Only karant-stage was ever created: `supabase projects
 * list` returns ONE project. That makes KARANT_PROD_PROJECT_REF unsettable,
 * and interlock 3 therefore INACTIVE, until the day a second project appears —
 * a day nobody is scheduled to notice. Interlock 5 counts the projects on the
 * account and refuses when there is more than one while that ref is blank, so
 * the guard arms itself on the condition rather than on someone's memory.
 */

import pg from 'pg'

// Loads .env.local. Must come before any process.env read below.
import './load-env.mjs';

const URL = process.env.DIRECT_URL
if (!URL) {
  console.error('DIRECT_URL is not set. Use the SESSION POOLER string (port 5432).')
  process.exit(1)
}
if (/:6543(\/|$|\?)/.test(URL)) {
  console.error(
    [
      'That is the transaction pooler (port 6543). It rejects SET LOCAL ROLE,',
      'which every policy test here depends on.',
      'Use the SESSION pooler string (port 5432).',
    ].join('\n'),
  )
  process.exit(1)
}
if (process.env.KARANT_ALLOW_DESTRUCTIVE_TEST !== '1') {
  console.error(
    [
      'This script inserts into auth.users and deletes orgs.',
      'Point it at karant-stage — NOT prod — then set:',
      '  KARANT_ALLOW_DESTRUCTIVE_TEST=1',
      '  KARANT_TEST_PROJECT_REF=<the stage ref, which must MATCH the target>',
    ].join('\n'),
  )
  process.exit(1)
}
const ref = (URL.match(/(?:postgres\.|@db\.)([a-z0-9]{20})/) || [])[1] ?? 'unknown'

/*
  ============================================================================
  INTERLOCKS 3 AND 4 — REWRITTEN 2026-08-01, and the reason matters.

  The estate was fixed at TWO projects: karant-stage and karant-prod. No
  karant-test. That is a deliberate call, and it changes what these guards have
  to do — with a dedicated test project there was one right target and two wrong
  ones; with stage and prod there is exactly ONE thing that must never happen.

  While adapting them I measured what the old interlock 3 actually did:

      if (!/test/i.test(URL) && !process.env.KARANT_TEST_PROJECT_REF) refuse

  A Supabase session-pooler string is

      postgresql://postgres.<ref>:<pw>@aws-1-<region>.pooler.supabase.com:5432/postgres

  THE PROJECT NAME IS NOT IN IT. Only the ref and the AWS region. So `/test/i`
  could never match, and the advice it printed — "name the Supabase project
  karant-test" — could never have helped, because renaming the project does not
  change the connection string. It was a check that could not PASS, whose remedy
  did not exist, so the only way through was always the override. Everyone set
  the override, every run, and the ceremony stopped meaning anything.

  Replaced with two checks that key on the ref, which IS in the string.
  ============================================================================
*/

/*
  INTERLOCK 3 — NEVER PRODUCTION. No flag, no argument, no override.

  Deliberately has no escape hatch. Every other guard here can be satisfied by
  someone who has decided they know better; this one cannot, because there is no
  circumstance in which wiping prod is the intent.

  It is only as good as KARANT_PROD_PROJECT_REF, so when that is unset the
  script says so out loud rather than implying a protection it is not giving.
*/
const prodRef = process.env.KARANT_PROD_PROJECT_REF?.trim()

if (prodRef && ref === prodRef) {
  console.error(
    [
      '',
      'REFUSING TO RUN — this target is production.',
      '',
      `  target                   ${ref}`,
      `  KARANT_PROD_PROJECT_REF  ${prodRef}`,
      '',
      'This script inserts into auth.users and deletes orgs. No flag makes that',
      'acceptable here, and this refusal has no override on purpose.',
      'Point DIRECT_URL at karant-stage.',
      '',
    ].join('\n'),
  )
  process.exit(1)
}

if (!prodRef) {
  console.warn(
    [
      '',
      '\x1b[33m⚠ The production interlock is INACTIVE.\x1b[0m',
      '  KARANT_PROD_PROJECT_REF is not set, so this script cannot tell whether',
      '  the target is karant-prod. It was blank on 2026-08-31 because there was',
      '  nothing to name — see the census printed by interlock 5 below for what',
      '  is true on THIS run. Set it the day a second project exists: the ref is',
      '  not a secret, and it is the only thing standing between a mistyped',
      '  DIRECT_URL and a wiped production database.',
      '',
    ].join('\n'),
  )
}

/*
  INTERLOCK 4 — say WHICH project you are wiping, and be right about it.

  The acknowledgement must EQUAL the target ref. Mere presence used to be
  enough, which meant `KARANT_TEST_PROJECT_REF=1` satisfied it — an
  acknowledgement that acknowledges nothing. Requiring a match forces a look at
  the ref in the connection string, which is the moment someone notices they are
  pointed at the wrong database.
*/
const declaredRef = process.env.KARANT_TEST_PROJECT_REF?.trim()

if (declaredRef !== ref) {
  console.error(
    [
      '',
      'REFUSING TO RUN — the target is not acknowledged.',
      '',
      `  DIRECT_URL points at       ${ref}`,
      `  KARANT_TEST_PROJECT_REF    ${declaredRef || '(not set)'}`,
      '',
      'The Supabase pooler string carries the project REF, never the project',
      'NAME, so this cannot be inferred and renaming the project would not help.',
      'Name the ref you intend to wipe:',
      '',
      `  KARANT_ALLOW_DESTRUCTIVE_TEST=1 KARANT_TEST_PROJECT_REF=${ref} npm run rls-test`,
      '',
      'Keep it BLANK in .env.local and pass it per command, so it stays a',
      'decision rather than an ambient setting.',
      '',
    ].join('\n'),
  )
  process.exit(1)
}

/*
  ============================================================================
  INTERLOCK 5 — THE CONDITION INTERLOCK, added 2026-08-31.

  Interlock 3 is described in CLAUDE.md as "the only guard here that cannot be
  argued with". It is also, today, OFF: KARANT_PROD_PROJECT_REF is blank, and
  it cannot be filled, because karant-prod does not exist. Measured
  2026-08-31 — `supabase projects list` returns exactly one project,
  karant-stage. There is no ref to type.

  So interlock 3 is a guard that must be armed on a day nobody has scheduled,
  by someone who remembers a variable they have never had a reason to set. The
  warning below has been printed on every run for a month and arms nothing.

  This interlock guards the CONDITION instead of waiting for the value: it
  counts the projects on the account, and REFUSES TO RUN when there is more
  than one of them while the prod ref is blank. One project and a blank ref is
  the correct state today and says so. Two projects and a blank ref is the
  first moment a wrong database exists to point DIRECT_URL at, and it is the
  last moment at which asking is cheap.

  It REMOVES NOTHING. Interlocks 1-4 above are unchanged and still run first.

  UNKNOWN IS NOT ONE. When the census cannot be taken — no management PAT, no
  network — this does not refuse, because refusing on "I could not look" would
  make an offline laptop unable to run the suite against an empty stage
  database, and the fix (paste a PAT) is the kind of ceremony people route
  around. It says the census failed, out loud, next to the warning that
  interlock 3 is inactive. Two unknowns reported as two unknowns.

  ONE read-only GET. Nothing here writes and nothing here spends.

  scripts/env-check.mjs carries the same function and reports the same
  condition as a FAIL rather than a refusal. Kept in step by hand; each names
  the other.
  ============================================================================
*/
async function supabaseProjectCensus() {
  const pat = process.env.SUPABASE_ACCESS_TOKEN?.trim() ?? ''
  if (!pat) return { known: false, why: 'SUPABASE_ACCESS_TOKEN is blank — no credential here can list an account\'s projects' }
  if (!pat.startsWith('sbp_')) return { known: false, why: 'SUPABASE_ACCESS_TOKEN is not an sbp_ management PAT — only that kind can list projects' }
  try {
    const res = await fetch('https://api.supabase.com/v1/projects', {
      headers: { Authorization: `Bearer ${pat}` },
      cache: 'no-store',
    })
    if (!res.ok) return { known: false, why: `Management API answered HTTP ${res.status} to GET /v1/projects` }
    const body = await res.json().catch(() => null)
    if (!Array.isArray(body)) return { known: false, why: 'GET /v1/projects did not return a list' }
    return { known: true, projects: body.map(p => ({ ref: String(p?.id ?? '?'), name: String(p?.name ?? '?') })) }
  } catch (e) {
    return { known: false, why: `network: ${e.message}` }
  }
}

const census = await supabaseProjectCensus()
const censusLines = ps => ps.map(p => `    ${p.ref}  ${p.name}`).join('\n')

if (!prodRef && census.known && census.projects.length > 1) {
  console.error(
    [
      '',
      'REFUSING TO RUN — this account holds more than one project and the',
      'production interlock is blank.',
      '',
      `  projects on this account (${census.projects.length}):`,
      censusLines(census.projects),
      '',
      `  target                   ${ref}`,
      '  KARANT_PROD_PROJECT_REF  (not set)',
      '',
      'Interlock 3 refuses a target that EQUALS KARANT_PROD_PROJECT_REF. Blank',
      'equals nothing, so the one guard here with no override is switched off —',
      'and there is now a database on this account that must never be wiped.',
      '',
      'Set it in .env.local, permanently:',
      '',
      '  KARANT_PROD_PROJECT_REF=<the ref of the project that must never be wiped>',
      '',
      'The ref is not a secret. It is the subdomain of that project\'s Supabase',
      'URL, and the pooler string carries no project name to infer it from.',
      '',
    ].join('\n'),
  )
  process.exit(1)
}

if (!prodRef && census.known) {
  console.log(
    `Census: ${census.projects.length} project on this account — nothing for the production\n` +
    '  interlock to name yet. It becomes a refusal the moment there are two.\n',
  )
}

if (!prodRef && !census.known) {
  console.warn(
    [
      '\x1b[33m⚠ ...and the census that would arm it could not be taken.\x1b[0m',
      `  ${census.why}.`,
      '  So the line above reports the VARIABLE, not the CONDITION: this run',
      '  cannot tell you whether a second project has appeared. Set',
      '  SUPABASE_ACCESS_TOKEN (the sbp_ PAT db:types already uses) to make',
      '  interlock 5 able to answer.',
      '',
    ].join('\n'),
  )
}

/**
 * The guard the other three cannot give you: is there anything here to lose?
 *
 * Runs after connecting, before any write. Read-only.
 *
 * An earlier version of this check compared the target's project ref against
 * NEXT_PUBLIC_SUPABASE_URL and refused on a match. That asks the wrong
 * question. It is wrong in both directions:
 *
 *   - it BLOCKS an empty dev project, where there is nothing to destroy and
 *     running the suite is free;
 *   - it ALLOWS a second project that happens not to be the app's, even when
 *     that project is holding a client's whole corpus.
 *
 * "Does this database contain data?" is the property that actually matters, and
 * it is cheap to ask. An empty database needs no ceremony. A populated one does
 * — and then the connection string, or KARANT_TEST_PROJECT_REF, has to say
 * plainly that wiping it is intended.
 */
async function assertNothingToLose() {
  const { rows } = await client.query(`
    select (select count(*) from orgs)       as orgs,
           (select count(*) from auth.users) as users`)
  const orgs = Number(rows[0].orgs)
  const users = Number(rows[0].users)

  if (orgs === 0 && users === 0) {
    console.log(`Target ${ref} is empty (0 orgs, 0 users) — nothing to lose.\n`)
    return
  }

  /*
    REPORTS, no longer gates — and that is a downgrade made on purpose.

    Interlock 4 above now requires KARANT_TEST_PROJECT_REF to EQUAL the target
    ref, so by the time execution reaches here the operator has already named
    this exact database. Refusing a second time would be ceremony, and the
    condition below could never be false anyway — a check that cannot fail.

    What it still earns its place doing is printing what is about to be worked
    against. "holds 1 org(s) and 1 user(s)" is the line that catches a wrong
    ref that was acknowledged by copy-paste.
  */
  console.log(`Target ${ref} holds ${orgs} org(s) and ${users} user(s) — acknowledged by KARANT_TEST_PROJECT_REF.\n`)
}

const client = new pg.Client({ connectionString: URL })

// Fixture ids — fixed so a crashed run can be cleaned up by hand.
const ORG_A = '0a000000-0000-4000-8000-00000000000a'
const ORG_B = '0b000000-0000-4000-8000-00000000000b'
const USER_A = '0a000000-0000-4000-8000-0000000000a1'
const USER_B = '0b000000-0000-4000-8000-0000000000b1'
const CLI_A = '0a000000-0000-4000-8000-0000000000a2'
const CLI_B = '0b000000-0000-4000-8000-0000000000b2'
const PROJ_A1 = '0a000000-0000-4000-8000-0000000000a3'
const PROJ_A2 = '0a000000-0000-4000-8000-0000000000a4'   // same org as A1, different project
const PROJ_B1 = '0b000000-0000-4000-8000-0000000000b3'
const RUN_A1 = '0a000000-0000-4000-8000-0000000000a5'
const RUN_A2 = '0a000000-0000-4000-8000-0000000000a6'

const results = []
const record = (n, name, pass, detail) => {
  results.push({ n, name, pass, detail })
  const mark = pass ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'
  console.log(`  ${mark}  ${n}. ${name}`)
  if (detail) console.log(`        ${detail}`)
}

/** Run a query as a principal, inside a transaction that is always rolled back. */
async function asPrincipal(claims, fn) {
  await client.query('begin')
  try {
    await client.query('set local role authenticated')
    await client.query('select set_config($1, $2, true)', [
      'request.jwt.claims',
      JSON.stringify(claims),
    ])
    return await fn()
  } finally {
    await client.query('rollback')
  }
}

const human = (userId) => ({ sub: userId, role: 'authenticated' })
const agent = (org, cliId, proj, run) => ({
  sub: USER_A,
  role: 'authenticated',
  karant: { org_id: org, client_id: cliId, project_id: proj, run_id: run },
})

async function setup() {
  await client.query('begin')

  // auth.users rows are required by the org_members foreign key. Inserted
  // directly because seeding cannot go through the sign-up API.
  for (const [id, email] of [[USER_A, 'a@rls.test'], [USER_B, 'b@rls.test']]) {
    await client.query(
      `insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                               email_confirmed_at, created_at, updated_at)
       values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated',
               'authenticated', $2, '', now(), now(), now())
       on conflict (id) do nothing`,
      [id, email],
    )
  }

  await client.query(
    `insert into orgs (id, slug, name) values ($1,'rls-a','Org A'), ($2,'rls-b','Org B')
     on conflict (id) do nothing`, [ORG_A, ORG_B])
  await client.query(
    `insert into org_members (org_id, user_id, role) values ($1,$2,'owner'), ($3,$4,'owner')
     on conflict do nothing`, [ORG_A, USER_A, ORG_B, USER_B])
  await client.query(
    `insert into clients (id, org_id, slug, name) values ($1,$2,'ca','Client A'), ($3,$4,'cb','Client B')
     on conflict (id) do nothing`, [CLI_A, ORG_A, CLI_B, ORG_B])
  await client.query(
    `insert into projects (id, org_id, client_id, slug, name) values
       ($1,$2,$3,'p1','A / project one'),
       ($4,$2,$3,'p2','A / project two'),
       ($5,$6,$7,'p1','B / project one')
     on conflict (id) do nothing`,
    [PROJ_A1, ORG_A, CLI_A, PROJ_A2, PROJ_B1, ORG_B, CLI_B])

  // One document + chunk per project, so cross-tenant reads have something to
  // fail to find.
  for (const [doc, proj, org, name] of [
    ['0a000000-0000-4000-8000-0000000000d1', PROJ_A1, ORG_A, 'a1.md'],
    ['0a000000-0000-4000-8000-0000000000d2', PROJ_A2, ORG_A, 'a2.md'],
    ['0b000000-0000-4000-8000-0000000000d3', PROJ_B1, ORG_B, 'b1.md'],
  ]) {
    await client.query(
      `insert into documents (id, org_id, project_id, source_type, filename, doc_type, status)
       values ($1,$2,$3,'manual',$4,'note','embedded') on conflict (id) do nothing`,
      [doc, org, proj, name])
    await client.query(
      `insert into chunks (org_id, project_id, document_id, ordinal, text, text_seg,
                           lang, anchor_kind, char_length)
       values ($1,$2,$3,1,$4,$4,'th','manual',10)
       on conflict (document_id, ordinal) do nothing`,
      [org, proj, doc, `secret-${name}`])
  }

  await client.query(
    `insert into runs (id, org_id, client_id, project_id, mode, prompt) values
       ($1,$2,$3,$4,'run','run one'), ($5,$2,$3,$6,'run','run two')
     on conflict (id) do nothing`,
    [RUN_A1, ORG_A, CLI_A, PROJ_A1, RUN_A2, PROJ_A2])

  await client.query('commit')
}

async function teardown() {
  /*
    Two triggers make a plain cascade delete impossible, in opposite directions:

      delete orgs first    -> the cascade fires org_members' AFTER DELETE audit
                              trigger, which INSERTs into permission_audit
                              referencing the org being deleted. FK violation.
      delete members first -> guard_last_owner refuses: "org … would be left
                              with no owner".

    No ordering satisfies both, because each guard exists to stop what the other
    requires. Disabling the three triggers BY NAME is the honest resolution:
    this is fixture cleanup by a superuser, not an application path, and both
    guards are asserted by tests 11 and 12 moments earlier.

    NOT `session_replication_role = 'replica'`. That disables ALL triggers —
    including the internal ones implementing FK cascades — so it reported
    success while orphaning 3 projects, 2 clients, 4 documents, 6 org_members
    and 8 audit rows behind an empty `orgs` table. Measured 2026-07-31.

    Neither situation is reachable in production: `orgs` has only a SELECT
    policy and only `grant select`.
  */
  await client.query('begin')
  await client.query('alter table org_members     disable trigger org_members_audit')
  await client.query('alter table org_members     disable trigger org_members_keep_owner')
  await client.query('alter table project_members disable trigger project_members_audit')
  try {
    await client.query('delete from orgs where id = any($1)', [[ORG_A, ORG_B]])
    await client.query('delete from auth.users where id = any($1)',
      [[USER_A, USER_B, USER_ADM, USER_MGR, USER_SNR, USER_JNR]])
  } finally {
    await client.query('alter table org_members     enable trigger org_members_audit')
    await client.query('alter table org_members     enable trigger org_members_keep_owner')
    await client.query('alter table project_members enable trigger project_members_audit')
  }
  await client.query('commit')

  /*
    Prove it. Checks the CHILD tables too — that is where the replica-mode bug
    hid, reporting a clean teardown over a pile of orphans.

    SCOPED TO THE FIXTURE ORGS, not to the whole database. Counting every row
    was right while interlock 4 only ever allowed an empty target; it is wrong
    now that the interlock also accepts a declared one. Against a project that
    holds a real org this fired every single run — and a warning that always
    fires is a warning nobody reads.

    Orphans are still caught: a child left behind keeps the org_id of the org
    that was deleted, which is exactly what this counts.
  */
  const { rows } = await client.query(`
    select (select count(*) from orgs             where id     = any($1)) as orgs,
           (select count(*) from clients          where org_id = any($1)) as clients,
           (select count(*) from projects         where org_id = any($1)) as projects,
           (select count(*) from documents        where org_id = any($1)) as documents,
           (select count(*) from org_members      where org_id = any($1)) as org_members,
           (select count(*) from permission_audit where org_id = any($1)) as permission_audit`,
    [[ORG_A, ORG_B]])
  const debris = Object.entries(rows[0]).filter(([, v]) => Number(v) > 0)
  if (debris.length) {
    console.error(
      `\n⚠ teardown left rows behind: ${debris.map(([k, v]) => `${k}=${v}`).join(' ')}\n` +
      '  Fixture ids are fixed, so re-running is safe, but investigate.\n')
  }
}

// ---------------------------------------------------------------------------

async function t1_rlsEverywhere() {
  const { rows } = await client.query(`
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
    order by 1`)
  record(1, 'every public table has RLS enabled',
    rows.length === 0,
    rows.length ? `unprotected: ${rows.map(r => r.relname).join(', ')}` : '')
}

async function t2_orgIsolation() {
  const seen = await asPrincipal(human(USER_B), async () => {
    const out = {}
    for (const t of ['clients', 'projects', 'documents', 'chunks', 'runs', 'decisions']) {
      const { rows } = await client.query(
        `select count(*)::int as n from ${t} where org_id = $1`, [ORG_A])
      out[t] = rows[0].n
    }
    return out
  })
  const leaked = Object.entries(seen).filter(([, n]) => n > 0)
  record(2, "org A's rows are invisible to a member of org B",
    leaked.length === 0,
    leaked.length ? `LEAKED: ${leaked.map(([t, n]) => `${t}=${n}`).join(', ')}` : '')
}

async function t3_agentCagedToProject() {
  const n = await asPrincipal(agent(ORG_A, CLI_A, PROJ_A1, RUN_A1), async () => {
    const { rows } = await client.query(
      `select count(*)::int as n from chunks where project_id = $1`, [PROJ_A2])
    return rows[0].n
  })
  record(3, 'an agent scoped to project A1 cannot read chunks from A2 (same org)',
    n === 0,
    n > 0 ? `read ${n} chunk(s) it must not see` : '')
}

async function t4_agentCannotEscalate() {
  /*
    Two assertions, and the first is EXPECTED to raise 42501.

    Postgres aborts the whole transaction on any error: every later statement
    returns 25P02 "current transaction is aborted" until rollback. Without a
    savepoint the second assertion can never run, and this reported
    `ledger=42501 otherRunRowsUpdated=25P02` — a FAIL whose first half was the
    RLS refusal working exactly as designed.

    Rolling back to a savepoint leaves the surrounding transaction — and its
    `request.jwt.claims` and `SET LOCAL ROLE` — intact, which is what makes the
    second assertion meaningful: it runs as the SAME agent principal.
  */
  const r = await asPrincipal(agent(ORG_A, CLI_A, PROJ_A1, RUN_A1), async () => {
    const out = { ledger: null, otherRun: null }

    await client.query('savepoint before_ledger')
    try {
      await client.query(
        `insert into usage_ledger (org_id, kind, vendor, units, usd, idempotency_key)
         values ($1,'generation','anthropic',1,0.01,'rls-test-key')`, [ORG_A])
      out.ledger = 'INSERTED'
      await client.query('release savepoint before_ledger')
    } catch (e) {
      out.ledger = e.code                         // 42501 insufficient_privilege
      await client.query('rollback to savepoint before_ledger')
    }

    await client.query('savepoint before_other_run')
    try {
      const { rowCount } = await client.query(
        `update runs set budget_usd = 999 where id = $1`, [RUN_A2])
      out.otherRun = rowCount                     // RLS makes this a silent 0
      await client.query('release savepoint before_other_run')
    } catch (e) {
      out.otherRun = e.code
      await client.query('rollback to savepoint before_other_run')
    }

    return out
  })
  const pass = r.ledger !== 'INSERTED' && r.otherRun === 0
  record(4, 'an agent cannot write the usage ledger or another run',
    pass,
    pass
      ? `ledger refused (${r.ledger}), other run updated ${r.otherRun} rows`
      : `ledger=${r.ledger} otherRunRowsUpdated=${r.otherRun}`)
}

async function t5_thaiTsvector() {
  const raw = 'ผู้รับจ้างต้องออกแบบและเสนอให้กรมทรัพยากรทางทะเลและชายฝั่งเห็นชอบ'
  const seg = 'ผู้รับจ้าง ต้อง ออกแบบ และ เสนอ ให้ กรม ทรัพยากร ทาง ทะเล และ ชายฝั่ง เห็นชอบ'
  const { rows } = await client.query(
    `select coalesce(array_length(tsvector_to_array(to_tsvector('simple',$1)),1),0) as raw_n,
            coalesce(array_length(tsvector_to_array(to_tsvector('simple',$2)),1),0) as seg_n`,
    [raw, seg])
  const { raw_n, seg_n } = rows[0]
  record(5, 'segmented Thai produces real lexemes (unsegmented does not)',
    seg_n > 1 && raw_n === 1,
    `unsegmented=${raw_n} lexeme, segmented=${seg_n} lexemes` +
    (raw_n === 1 ? '  ← this is why text_seg exists' : ''))
}

async function t6_offsetAgreement() {
  const samples = [
    'ค่าใช้จ่าย',
    'ระบบต้องแจ้งเตือนเมื่อทุ่นลอยเลื่อนออกจากตำแหน่งเกิน ๕๐๐ เมตร',
    'สามารถรองรับ Single Sign On : SSO ของกรม',
  ]
  const bad = []
  for (const s of samples) {
    const { rows } = await client.query(
      `select char_length($1) as pg_len, octet_length($1) as pg_bytes`, [s])
    const jsCodepoints = Array.from(s).length
    const jsUtf16 = s.length
    if (jsCodepoints !== rows[0].pg_len) {
      bad.push(`${s.slice(0, 16)}… js=${jsCodepoints} pg=${rows[0].pg_len}`)
    }
    if (jsUtf16 !== jsCodepoints) {
      bad.push(`${s.slice(0, 16)}… contains non-BMP: utf16=${jsUtf16} codepoints=${jsCodepoints}`)
    }
  }
  record(6, 'JS codepoint offsets agree with Postgres char_length',
    bad.length === 0,
    bad.length ? bad.join(' | ') : 'compute offsets with Array.from(), never String.length')
}

async function t7_trigramKeepsThaiMarks() {
  /*
    REWRITTEN 2026-07-31, and the original was wrong in both its method and its
    conclusion.

    It read show_trgm's output looking for U+0E48..U+0E4E. pg_trgm packs a
    trigram into three bytes, so any trigram containing a multibyte character is
    HASHED and renders as `0x92fe68`. The regex therefore never matched, and the
    test reported "MARKS STRIPPED — ค่า / ค้า / คา collapse to the same trigram
    set" on every database, forever.

    Measured, that claim is FALSE as stated and TRUE in part:
      ค่า vs คา   ->  0.167   different. Mark PRESENCE is detected.
      ค่า vs ค้า  ->  1.0     identical. Two different TONE MARKS collide.

    So the real defect is a hash collision between mai ek (U+0E48) and mai tho
    (U+0E49), not stripping. It matters because Thai tone marks are lexical —
    ค่า is "cost", ค้า is "trade" — and it makes trigram similarity an
    over-inclusive candidate generator for Thai, never an exact discriminator.

    This test asserts the property the schema actually depends on: presence is
    detected. The collision is reported alongside so it cannot be forgotten,
    because `decisions_question_trgm` in 0004 is a fuzzy index and survives it.
  */
  const { rows } = await client.query(`
    select similarity('ค่าใช้จ่าย', 'คาใชจาย') as presence,
           similarity('ค่า', 'ค้า')             as tone_identity`)
  const presence = Number(rows[0].presence)
  const toneIdentity = Number(rows[0].tone_identity)

  const ok = presence < 0.99
  record(7, 'pg_trgm detects Thai combining marks (presence, not identity)',
    ok,
    ok
      ? `presence similarity=${presence} (marks change the trigrams) · ` +
        `tone-mark similarity=${toneIdentity}` +
        (toneIdentity >= 0.99
          ? ' — ค่า and ค้า COLLIDE. Fuzzy candidate index only; never exact Thai matching.'
          : ' — tone marks also distinguished.')
      : `MARKS IGNORED — similarity=${presence}. pg_trgm sees no difference between ` +
        'ค่าใช้จ่าย and คาใชจาย. Remove decisions_question_trgm from 0004 and plan PGroonga.')
}

// --- role tests (0003_roles.sql) -------------------------------------------

const USER_ADM = '0a000000-0000-4000-8000-0000000000c0'
const USER_MGR = '0a000000-0000-4000-8000-0000000000c1'
const USER_SNR = '0a000000-0000-4000-8000-0000000000c2'
const USER_JNR = '0a000000-0000-4000-8000-0000000000c3'
const DOC_COST = '0a000000-0000-4000-8000-0000000000c4'
const ASK_RISKY = '0a000000-0000-4000-8000-0000000000c5'

async function setupRoles() {
  await client.query('begin')
  for (const [id, email] of [
    [USER_ADM, 'adm@rls.test'], [USER_MGR, 'mgr@rls.test'],
    [USER_SNR, 'snr@rls.test'], [USER_JNR, 'jnr@rls.test'],
  ]) {
    await client.query(
      `insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                               email_confirmed_at, created_at, updated_at)
       values ($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',
               $2,'',now(),now(),now())
       on conflict (id) do nothing`, [id, email])
  }
  await client.query(
    `insert into org_members (org_id, user_id, role) values
       ($1,$2,'admin'), ($1,$3,'manager'), ($1,$4,'senior'), ($1,$5,'junior')
     on conflict (org_id, user_id) do update set role = excluded.role`,
    [ORG_A, USER_ADM, USER_MGR, USER_SNR, USER_JNR])

  // Senior and junior are assigned to project A1 only. Manager needs no
  // assignment — clearance 30 sees every project in the org.
  await client.query(
    `insert into project_members (org_id, project_id, user_id) values
       ($1,$2,$3), ($1,$2,$4)
     on conflict do nothing`, [ORG_A, PROJ_A1, USER_SNR, USER_JNR])

  // A cost sheet in the project everyone can reach. The trigger stamps
  // sensitivity = 30, so only the manager should ever see it.
  await client.query(
    `insert into documents (id, org_id, project_id, source_type, filename, doc_type, status)
     values ($1,$2,$3,'manual','cost-sheet.xlsx','cost_sheet','embedded')
     on conflict (id) do nothing`, [DOC_COST, ORG_A, PROJ_A1])
  await client.query(
    `insert into chunks (org_id, project_id, document_id, ordinal, text, text_seg,
                         lang, anchor_kind, char_length)
     values ($1,$2,$3,1,'กำไรขั้นต้น 38%','กำไร ขั้นต้น 38%','th','manual',15)
     on conflict (document_id, ordinal) do nothing`, [ORG_A, PROJ_A1, DOC_COST])

  // A high-risk ask: manager-only to answer.
  await client.query(
    `insert into asks (id, org_id, client_id, project_id, run_id, reason, risk_keys, headline)
     values ($1,$2,$3,$4,$5,'risk','{touches_auth}','เปลี่ยนวิธียืนยันตัวตน')
     on conflict (id) do nothing`,
    [ASK_RISKY, ORG_A, CLI_A, PROJ_A1, RUN_A1])
  await client.query('commit')
}

async function t8_commercialClearance() {
  const counts = {}
  for (const [label, uid] of [['manager', USER_MGR], ['senior', USER_SNR], ['junior', USER_JNR]]) {
    counts[label] = await asPrincipal(human(uid), async () => {
      const d = await client.query(
        `select count(*)::int as n from documents where doc_type = 'cost_sheet'`)
      const c = await client.query(
        `select count(*)::int as n from chunks where document_id = $1`, [DOC_COST])
      return { docs: d.rows[0].n, chunks: c.rows[0].n }
    })
  }
  const pass =
    counts.manager.docs === 1 && counts.manager.chunks === 1 &&
    counts.senior.docs === 0 && counts.senior.chunks === 0 &&
    counts.junior.docs === 0 && counts.junior.chunks === 0
  record(8, 'only a manager sees the cost sheet — and its chunks',
    pass,
    `manager=${JSON.stringify(counts.manager)} senior=${JSON.stringify(counts.senior)} ` +
    `junior=${JSON.stringify(counts.junior)}` +
    (counts.senior.chunks || counts.junior.chunks
      ? '  ← chunks leaked: the document is hidden but its text is not'
      : ''))
}

async function t9_projectAssignment() {
  const seen = {}
  for (const [label, uid] of [['manager', USER_MGR], ['senior', USER_SNR]]) {
    seen[label] = await asPrincipal(human(uid), async () => {
      const { rows } = await client.query(
        `select count(*)::int as n from projects where org_id = $1`, [ORG_A])
      return rows[0].n
    })
  }
  // Manager sees both A1 and A2; senior is assigned to A1 only.
  const pass = seen.manager === 2 && seen.senior === 1
  record(9, 'a senior sees only assigned projects; a manager sees the whole org',
    pass, `manager=${seen.manager} senior=${seen.senior} (expected 2 / 1)`)
}

async function t10_askAuthority() {
  const out = {}
  for (const [label, uid] of [['manager', USER_MGR], ['senior', USER_SNR], ['junior', USER_JNR]]) {
    out[label] = await asPrincipal(human(uid), async () => {
      const { rowCount } = await client.query(
        `update asks set state = 'answered', answer = '{"choice":"x"}'::jsonb
         where id = $1`, [ASK_RISKY])
      return rowCount
    })
  }
  const pass = out.manager === 1 && out.senior === 0 && out.junior === 0
  record(10, 'a touches_auth ask can only be answered by a manager',
    pass,
    `manager=${out.manager} senior=${out.senior} junior=${out.junior} (expected 1 / 0 / 0)`)
}

async function t11_onlyAdminGrantsPermissions() {
  const out = {}
  for (const [label, uid] of [
    ['admin', USER_ADM], ['manager', USER_MGR], ['senior', USER_SNR],
  ]) {
    out[label] = await asPrincipal(human(uid), async () => {
      // Change the junior's role, and assign them to a project they are not on.
      const role = await client.query(
        `update org_members set role = 'senior' where org_id = $1 and user_id = $2`,
        [ORG_A, USER_JNR])
      // SAVEPOINT for the same reason as t4: a manager and a senior are both
      // EXPECTED to hit 42501 here, and without it the abort poisons the
      // org_member_list() query below into 25P02 — turning a correct refusal
      // into an unreadable failure.
      let assign
      await client.query('savepoint before_assign')
      try {
        const r = await client.query(
          `insert into project_members (org_id, project_id, user_id) values ($1,$2,$3)`,
          [ORG_A, PROJ_A2, USER_JNR])
        assign = r.rowCount
        await client.query('release savepoint before_assign')
      } catch (e) {
        assign = e.code                          // 42501 insufficient_privilege
        await client.query('rollback to savepoint before_assign')
      }
      // Can they even see the member list?
      const list = await client.query(`select count(*)::int as n from org_member_list()`)
      return { role: role.rowCount, assign, listed: list.rows[0].n }
    })
  }
  const pass =
    out.admin.role === 1 && out.admin.assign === 1 && out.admin.listed > 0 &&
    out.manager.role === 0 && out.manager.assign !== 1 && out.manager.listed === 0 &&
    out.senior.role === 0 && out.senior.assign !== 1 && out.senior.listed === 0
  record(11, 'only an admin grants permissions — a manager cannot',
    pass,
    Object.entries(out).map(([k, v]) =>
      `${k}{role:${v.role} assign:${v.assign} list:${v.listed}}`).join(' ') +
    (out.manager.role === 1 ? '  ← a manager changed a role; the whole point of the admin role is gone' : ''))
}

async function t12_noSelfPromotion() {
  /*
    This assumed RLS makes both updates silent 0-row no-ops. It does not, and
    the distinction matters.

    A row failing a policy's USING clause is INVISIBLE, so an UPDATE skips it
    and reports 0 rows. A row that is visible but whose NEW value fails WITH
    CHECK RAISES 42501. Promotion to 'owner' is the second kind: the admin can
    see the row, and the policy refuses the new value. Untrapped, that aborted
    the transaction and took the whole run down before this test could report.

    Either outcome is a pass — refusing loudly and refusing silently both mean
    the promotion did not happen. Only a rowCount of 1 is a failure.
  */
  const attempt = async (label, userId) => {
    await client.query(`savepoint ${label}`)
    try {
      const r = await client.query(
        `update org_members set role = 'owner' where org_id = $1 and user_id = $2`,
        [ORG_A, userId])
      await client.query(`release savepoint ${label}`)
      return r.rowCount                          // 0 = invisible to the policy
    } catch (e) {
      await client.query(`rollback to savepoint ${label}`)
      return e.code                              // 42501 = WITH CHECK refused
    }
  }

  const r = await asPrincipal(human(USER_ADM), async () => ({
    self: await attempt('promote_self', USER_ADM),
    other: await attempt('promote_other', USER_MGR),
  }))

  const denied = (v) => v === 0 || v === '42501'
  const pass = denied(r.self) && denied(r.other)
  record(12, 'an admin cannot promote themselves — or anyone — to owner',
    pass,
    `self=${r.self} other=${r.other} (0 rows or 42501 both mean denied)` +
    (r.self === 1 ? '  ← self-promotion path open' : ''))
}

// --- the agent-token route (0010_agent_claims.sql) -------------------------
//
// 1–12 prove the cage works when claims arrive in a JWT. Nothing could mint
// such a JWT — `asPrincipal` forges `request.jwt.claims` over a superuser
// connection, which no HTTP caller can do. So invariants 1–12 proved a cage
// that production could not switch on.
//
// 13–16 exercise the route that production actually has: a transaction-local
// `karant.claims` GUC, set from a run row the caller can already see.

/** Run `fn` with a real `authenticated` session for `userId`, no forged claims. */
const asUser = (userId, fn) => asPrincipal(human(userId), fn)

async function t13_gucEngagesTheCage() {
  /*
    The before/after in ONE transaction, because that is the only place the GUC
    exists. USER_A owns org A and can see all of its projects; entering the cage
    for RUN_A1 must leave exactly one project visible — A1 — with no other
    change to the session.

    Asserted as a PROPERTY, not as two hard-coded counts. The first version of
    this test expected `2 -> 1` and failed at `3 -> 2`: setupRoles() adds a cost
    sheet to project A1, which it had no way to know. Counts that encode the
    current fixture break whenever the fixture grows, and the failure looks like
    a security regression. "How many distinct projects survive" does not.
  */
  const r = await asUser(USER_A, async () => {
    const shape = async () => (await client.query(
      `select count(*)::int chunks, count(distinct project_id)::int projects
       from chunks`)).rows[0]

    const before = await shape()
    await client.query('select karant_agent_begin($1)', [RUN_A1])
    const after = await shape()
    const cage = await client.query('select is_agent() a, agent_project()::text p')
    const stray = await client.query(
      'select count(*)::int n from chunks where project_id <> $1', [PROJ_A1])

    return {
      before, after,
      isAgent: cage.rows[0].a,
      project: cage.rows[0].p,
      stray: stray.rows[0].n,
    }
  })

  const pass =
    r.before.projects > 1 &&        // there was genuinely something to lose
    r.after.projects === 1 &&       // …and only the run's project survived
    r.after.chunks < r.before.chunks &&
    r.stray === 0 &&
    r.isAgent === true &&
    r.project === PROJ_A1

  record(13, 'a karant.claims GUC engages the cage and narrows to the run\'s project',
    pass,
    `${r.before.chunks} chunks across ${r.before.projects} projects -> ` +
    `${r.after.chunks} across ${r.after.projects}; ` +
    `rows outside the caged project: ${r.stray}; is_agent=${r.isAgent}`)
}

async function t14_cannotCageToAnotherTenantsRun() {
  /*
    karant_agent_begin() is SECURITY INVOKER on purpose: it reads `runs` under
    the caller's own SELECT policy. USER_B is an owner in org B and must not be
    able to name org A's run, even though the argument is just a uuid they could
    guess. A DEFINER version of that function would have handed it over.

    Second half: one transaction, one run. Re-entering with a different run is a
    caller bug, and silently re-scoping would hide it.
  */
  const foreign = await asUser(USER_B, async () => {
    try {
      await client.query('select karant_agent_begin($1)', [RUN_A1])
      return 'ALLOWED'
    } catch (e) { return e.code }
  })

  const reentry = await asUser(USER_A, async () => {
    await client.query('select karant_agent_begin($1)', [RUN_A1])
    await client.query('savepoint reentry')
    try {
      await client.query('select karant_agent_begin($1)', [RUN_A2])
      await client.query('release savepoint reentry')
      return 'ALLOWED'
    } catch (e) {
      await client.query('rollback to savepoint reentry')
      return e.code
    }
  })

  const pass = foreign === '42501' && reentry === '42501'
  record(14, 'you cannot cage yourself to a run you cannot already see',
    pass,
    `org B naming org A's run=${foreign}, re-entry with a second run=${reentry} ` +
    '(42501 = refused)')
}

async function t15_forgedClaimsCannotWiden() {
  /*
    THE LOAD-BEARING CLAIM of the whole design: the GUC is client-settable in
    principle, and that is safe because every is_agent() use in 0001–0007 is
    RESTRICTIVE and of the form `not is_agent() or <narrower>`. Restrictive
    policies AND with the permissive ones, so claims can only subtract.

    Forge the best claims an attacker could pick — org B, project B1, a run they
    do not own — while signed in as USER_A. If the property holds, the answer is
    fewer rows, never more. Zero is the correct result: A's permissive policies
    deny org B, and the cage now also denies A's own projects.
  */
  const r = await asUser(USER_A, async () => {
    const honest = await client.query('select count(*)::int n from chunks')
    await client.query('select set_config($1,$2,true)', [
      'karant.claims',
      JSON.stringify({ org_id: ORG_B, client_id: CLI_B, project_id: PROJ_B1, run_id: RUN_A1 }),
    ])
    const forged = await client.query('select count(*)::int n from chunks')
    const bText = await client.query(
      `select count(*)::int n from chunks where text = 'secret-b1.md'`)
    // Without this the test passes vacuously: if karant_claims() ignored the
    // GUC entirely, the forge would be a no-op, the count would not move, and
    // `forged <= honest` would hold. Assert the attack actually landed.
    const landed = await client.query('select is_agent() a')
    return {
      honest: honest.rows[0].n,
      forged: forged.rows[0].n,
      bRows: bText.rows[0].n,
      landed: landed.rows[0].a,
    }
  })

  const pass = r.landed === true && r.forged <= r.honest && r.bRows === 0
  record(15, 'forged agent claims can only narrow — never widen',
    pass,
    `forge accepted=${r.landed}; chunks ${r.honest} -> ${r.forged} with claims ` +
    `forged for org B; org B's own chunk reachable: ${r.bRows} rows`)
}

async function t16_usageLedgerIdempotency() {
  /*
    S1 item 8. usage_ledger has no INSERT policy for anyone, so record_usage()
    is SECURITY DEFINER — and `postgres` carries BYPASSRLS, so RLS does not
    apply inside it. Everything the policies would have enforced is restated in
    its body, and this is what proves the restatement is real rather than a
    comment.

    Four properties, each a separate way the ledger can be got wrong:
      a. the first call charges, and moves runs.spend_usd
      b. the same key charges nothing and moves nothing — the retry is free
      c. a clock-derived key is refused (its uniqueness would make every retry
         a new row, and the ledger would over-count with no error anywhere)
      d. a member of another org cannot bill this one
  */
  const KEY = `${RUN_A1}:ocr_page.1`

  const r = await asUser(USER_A, async () => {
    const spend = async () =>
      Number((await client.query('select spend_usd from runs where id=$1', [RUN_A1])).rows[0].spend_usd)

    const s0 = await spend()
    const first = await client.query(
      `select * from record_usage($1,'ocr_page','azure',1,0.0015,$2,$3,$4)`,
      [ORG_A, KEY, PROJ_A1, RUN_A1])
    const s1 = await spend()
    const again = await client.query(
      `select * from record_usage($1,'ocr_page','azure',1,0.0015,$2,$3,$4)`,
      [ORG_A, KEY, PROJ_A1, RUN_A1])
    const s2 = await spend()

    const clockKey = await (async () => {
      await client.query('savepoint clock_key')
      try {
        await client.query(
          `select * from record_usage($1,'ocr_page','azure',1,0.0015,$2,$3,$4)`,
          [ORG_A, '1753900000000:ocr_page', PROJ_A1, RUN_A1])
        await client.query('release savepoint clock_key')
        return 'ALLOWED'
      } catch (e) { await client.query('rollback to savepoint clock_key'); return e.code }
    })()

    return {
      charged1: first.rows[0].charged, id1: first.rows[0].ledger_id,
      charged2: again.rows[0].charged, id2: again.rows[0].ledger_id,
      delta1: +(s1 - s0).toFixed(4), delta2: +(s2 - s1).toFixed(4),
      clockKey,
    }
  })

  const crossOrg = await asUser(USER_B, async () => {
    try {
      await client.query(
        `select * from record_usage($1,'ocr_page','azure',1,0.0015,$2)`,
        [ORG_A, `${RUN_A2}:ocr_page.9`])
      return 'ALLOWED'
    } catch (e) { return e.code }
  })

  const pass =
    r.charged1 === true && r.charged2 === false && r.id1 === r.id2 &&
    r.delta1 === 0.0015 && r.delta2 === 0 &&
    r.clockKey === '22023' && crossOrg === '42501'

  record(16, 'usage_ledger is written once per idempotency_key, and only by a member',
    pass,
    `charged ${r.charged1}->${r.charged2} (same row: ${r.id1 === r.id2}), ` +
    `run spend +${r.delta1} then +${r.delta2}, ` +
    `clock-shaped key=${r.clockKey}, other org billing us=${crossOrg}`)
}

// --- the chunk writer (0014_chunk_writer.sql) ------------------------------
//
// `chunks` is SELECT-only for every user, because a chunk is what an answer
// CITES. These prove the one function that may write them enforces what the
// missing policies would have.

const DOC_A1 = '0a000000-0000-4000-8000-0000000000d1'

/** A real TOR clause. guard-allow:no-thai-in-ui — corpus fixture, not a label. */
const THAI_CLAUSE = 'ผู้รับจ้างต้องออกแบบและเสนอให้กรมทรัพยากรทางทะเลและชายฝั่งเห็นชอบ'

/** Build the jsonb argument the ingest worker sends. */
const chunkArg = (n, overrides = {}) =>
  JSON.stringify(
    Array.from({ length: n }, (_, i) => ({
      ordinal: i + 1,
      text: `chunk ${i + 1} body`,
      text_seg: `chunk ${i + 1} body`,
      lang: 'en',
      anchor_kind: 'plain',
      anchor: {},
      char_length: `chunk ${i + 1} body`.length,
      ...overrides,
    })),
  )

async function t17_chunkWriterIsIdempotent() {
  /*
    "Killing the worker mid-run loses nothing and re-pays no extraction cost"
    means a re-run must CONVERGE, not accumulate.

    The subtle half is shrinking. An upsert on (document_id, ordinal) would
    leave the surplus high ordinals of a longer previous run behind — and a
    stranded chunk is text no longer in the document, still retrievable and
    still citable. Writing 5 then 2 must leave 2.
  */
  const r = await asUser(USER_A, async () => {
    const count = async () =>
      Number((await client.query('select count(*)::int n from chunks where document_id=$1', [DOC_A1])).rows[0].n)

    await client.query(`select write_document_chunks($1,$2::jsonb,'test','v1')`, [DOC_A1, chunkArg(5)])
    const five = await count()
    await client.query(`select write_document_chunks($1,$2::jsonb,'test','v1')`, [DOC_A1, chunkArg(5)])
    const rerun = await count()
    await client.query(`select write_document_chunks($1,$2::jsonb,'test','v1')`, [DOC_A1, chunkArg(2)])
    const shrunk = await count()
    const status = (await client.query('select status from documents where id=$1', [DOC_A1])).rows[0].status
    return { five, rerun, shrunk, status }
  })

  const pass = r.five === 5 && r.rerun === 5 && r.shrunk === 2 && r.status === 'chunked'
  record(17, 'the chunk writer converges on re-run and drops surplus ordinals',
    pass,
    `write 5 -> ${r.five} · same 5 again -> ${r.rerun} · then 2 -> ${r.shrunk} (no orphans) · status=${r.status}`)
}

async function t18_chunkWriterRefusesBadInput() {
  /*
    Three refusals, each guarding a failure that is otherwise SILENT:

      a. char_length disagreement — String.length counts UTF-16 code units,
         which match codepoints for all Thai. The bug hides across this whole
         corpus until one emoji appears, then every later offset is wrong.
      b. unsegmented Thai — one lexeme, ts_rank 0, forever, with no error.
      c. an agent principal writing a citable chunk at all.
  */
  const attempt = async (label, sql, params) => {
    await client.query(`savepoint ${label}`)
    try {
      await client.query(sql, params)
      await client.query(`release savepoint ${label}`)
      return 'ALLOWED'
    } catch (e) {
      await client.query(`rollback to savepoint ${label}`)
      return e.code
    }
  }

  const r = await asUser(USER_A, async () => ({
    // char_length deliberately one too small
    badLen: await attempt('bad_len',
      `select write_document_chunks($1,$2::jsonb,'test','v1')`,
      [DOC_A1, JSON.stringify([{ ordinal: 1, text: 'abcdef', text_seg: 'abcdef',
        anchor_kind: 'plain', char_length: 5 }])]),
    // Thai text whose text_seg carries no word boundaries
    unsegmented: await attempt('unseg',
      `select write_document_chunks($1,$2::jsonb,'test','v1')`,
      [DOC_A1, JSON.stringify([{ ordinal: 1, text: THAI_CLAUSE, text_seg: THAI_CLAUSE,
        anchor_kind: 'plain', char_length: Array.from(THAI_CLAUSE).length }])]),
    // a glyph-corrupted chunk must not be citable by default
    corruptCitable: await (async () => {
      await client.query(`select write_document_chunks($1,$2::jsonb,'test','v1')`,
        [DOC_A1, JSON.stringify([{ ordinal: 1, text: 'corrupt run', text_seg: 'corrupt run',
          anchor_kind: 'pdf_text', quality_flag: 'glyph_corrupt',
          char_length: 'corrupt run'.length }])])
      return (await client.query('select citable from chunks where document_id=$1', [DOC_A1])).rows[0].citable
    })(),
  }))

  const agentBlocked = await asPrincipal(agent(ORG_A, CLI_A, PROJ_A1, RUN_A1), async () => {
    try {
      await client.query(`select write_document_chunks($1,$2::jsonb,'test','v1')`, [DOC_A1, chunkArg(1)])
      return 'ALLOWED'
    } catch (e) { return e.code }
  })

  const pass =
    r.badLen === '22023' && r.unsegmented === '22023' &&
    r.corruptCitable === false && agentBlocked === '42501'

  record(18, 'the chunk writer refuses what would corrupt a citation',
    pass,
    `char_length mismatch=${r.badLen} · unsegmented Thai=${r.unsegmented} · ` +
    `glyph_corrupt defaults citable=${r.corruptCitable} · agent write=${agentBlocked}`)
}

async function t19_chunkWriterRespectsTenancy() {
  /*
    The writer is SECURITY DEFINER, so RLS does not apply inside it and
    `postgres` carries BYPASSRLS. Everything the policies would have enforced
    is restated in its body — this is what proves the restatement is real.
  */
  const crossOrg = await asUser(USER_B, async () => {
    try {
      await client.query(`select write_document_chunks($1,$2::jsonb,'test','v1')`, [DOC_A1, chunkArg(1)])
      return 'ALLOWED'
    } catch (e) { return e.code }
  })

  const failCrossOrg = await asUser(USER_B, async () => {
    try {
      await client.query(`select fail_document_extraction($1,'nope')`, [DOC_A1])
      return 'ALLOWED'
    } catch (e) { return e.code }
  })

  const pass = crossOrg === '42501' && failCrossOrg === '42501'
  record(19, 'a member of another org cannot write or fail this org\'s documents',
    pass,
    `write=${crossOrg} · fail=${failCrossOrg} (42501 = refused)`)
}

// --- the coverage gate (0017_coverage_gate.sql) ----------------------------

async function t20_coverageGateFourStates() {
  /*
    PHASE-1 §8: "check_coverage(project_id) returns FOUR reasons, not two.
    Handle all of them."

    Built inside the rolled-back transaction so each state is exact rather than
    whatever the other fixtures happen to leave behind.

    The second state is the one this test exists for. `check_coverage()` returns
    ready = TRUE when critical_total = 0 — correctly, because every critical
    document that EXISTS is indexed, and none exist. A caller reading `ready`
    answers a contract question from meeting notes.
  */
  const gate = async (projectId, needsCommercial) => {
    const { rows } = await client.query(
      `select allowed, reason, absent_doc_types from coverage_gate($1, $2)`,
      [projectId, needsCommercial])
    return rows[0]
  }

  const r = await asUser(USER_A, async () => {
    // 1. no_documents — clear the project entirely.
    await client.query('delete from documents where project_id = $1', [PROJ_A2])
    const empty = await gate(PROJ_A2, false)

    // 2. no_commercial_documents_uploaded — a note, and nothing critical.
    await client.query(
      `insert into documents (id, org_id, project_id, source_type, filename, doc_type, status)
       values ($1,$2,$3,'manual','meeting-note.md','note','embedded')`,
      ['0a000000-0000-4000-8000-0000000000e1', ORG_A, PROJ_A2])
    const notesOnly = await gate(PROJ_A2, false)
    const notesOnlyCommercial = await gate(PROJ_A2, true)          // <- the trap
    const readyFlag = (await client.query(
      'select ready from check_coverage($1)', [PROJ_A2])).rows[0].ready

    // 3. commercial_documents_not_ready — a contract that is not indexed.
    await client.query(
      `insert into documents (id, org_id, project_id, source_type, sha256, storage_key,
                              filename, doc_type, status)
       values ($1,$2,$3,'file','a'||repeat('0',63),'k/1','contract.pdf','contract','pending')`,
      ['0a000000-0000-4000-8000-0000000000e2', ORG_A, PROJ_A2])
    const notReady = await gate(PROJ_A2, true)

    // 4. ok — index it.
    await client.query(`update documents set status='embedded' where id=$1`,
      ['0a000000-0000-4000-8000-0000000000e2'])
    const ok = await gate(PROJ_A2, true)

    return { empty, notesOnly, notesOnlyCommercial, readyFlag, notReady, ok }
  })

  const pass =
    r.empty.reason === 'no_documents' && r.empty.allowed === false &&
    r.notesOnly.reason === 'no_commercial_documents_uploaded' && r.notesOnly.allowed === true &&
    r.notesOnlyCommercial.reason === 'no_commercial_documents_uploaded' &&
    r.notesOnlyCommercial.allowed === false &&
    r.readyFlag === true &&
    r.notReady.reason === 'commercial_documents_not_ready' && r.notReady.allowed === false &&
    r.ok.reason === 'ok' && r.ok.allowed === true

  record(20, 'the coverage gate answers all four states, and closes the ready=TRUE trap',
    pass,
    [
      `1 no_documents                     -> ${r.empty.reason} allowed=${r.empty.allowed}`,
      `2 no_commercial_documents_uploaded -> allowed=${r.notesOnly.allowed} for a general question,`,
      `                                      allowed=${r.notesOnlyCommercial.allowed} for a commercial one,`,
      `                                      while check_coverage().ready = ${r.readyFlag}  <- THE TRAP`,
      `  absent types named: ${(r.notesOnlyCommercial.absent_doc_types ?? []).join(', ')}`,
      `3 commercial_documents_not_ready   -> ${r.notReady.reason} allowed=${r.notReady.allowed}`,
      `4 ok                               -> ${r.ok.reason} allowed=${r.ok.allowed}`,
    ].join('\n'))
}

async function t21_coverageGateRespectsTenancy() {
  const crossOrg = await asUser(USER_B, async () => {
    try {
      await client.query('select allowed from coverage_gate($1, true)', [PROJ_A1])
      return 'ALLOWED'
    } catch (e) { return e.code }
  })
  record(21, 'the coverage gate refuses a project the caller cannot see',
    crossOrg === '42501',
    `org B asking about org A's project = ${crossOrg} (42501 = refused; a gate that ` +
    'answered would leak the project\'s shape)')
}

// --- classification (0018_apply_classification.sql) ------------------------

async function t22_classificationIsSecurity() {
  /*
    `doc_type` feeds sensitivity_for_doc_type(), and a trigger cascades that
    onto every chunk. So this function decides WHO CAN READ the document, and
    the three properties below are all security properties, not tidiness.

    It also proves the function RUNS. `0018` applied cleanly with an illegal
    double assignment to `is_fragment` in its body, because plpgsql only
    syntax-checks at CREATE time — the same shape of failure `0001` had.
  */
  const DOC = '0a000000-0000-4000-8000-0000000000f1'

  const r = await asUser(USER_A, async () => {
    const mk = async (docType) => {
      await client.query('delete from documents where id = $1', [DOC])
      await client.query(
        `insert into documents (id, org_id, project_id, source_type, filename, doc_type, status)
         values ($1,$2,$3,'manual','x.docx',$4,'pending')`,
        [DOC, ORG_A, PROJ_A1, docType])
    }
    const read = async () =>
      (await client.query('select doc_type, sensitivity, is_fragment, fragment_note from documents where id=$1', [DOC])).rows[0]

    // 1. it runs at all, and moves the row off `unclassified`
    await mk('unclassified')
    const returned = (await client.query(
      `select apply_classification($1,'contract',false,null,false,'{}')`, [DOC])).rows[0].apply_classification
    const classified = await read()

    // 2. a human's label is never overwritten
    await mk('note')
    const kept = (await client.query(
      `select apply_classification($1,'contract',false,null,false,'{}')`, [DOC])).rows[0].apply_classification
    const stillNote = await read()

    // 3. a blank template is recorded as not-what-it-appears
    await mk('unclassified')
    await client.query(`select apply_classification($1,'tor',false,null,true,'{}')`, [DOC])
    const template = await read()

    return { returned, classified, kept, stillNote, template }
  })

  const pass =
    r.returned === 'contract' &&
    r.classified.doc_type === 'contract' && r.classified.sensitivity === 30 &&
    r.kept === 'note' && r.stillNote.doc_type === 'note' && r.stillNote.sensitivity === 0 &&
    r.template.doc_type === 'tor' && r.template.sensitivity === 20 &&
    r.template.is_fragment === true && /template/i.test(r.template.fragment_note ?? '')

  record(22, 'classification sets sensitivity, and never overwrites a human label',
    pass,
    [
      `unclassified -> contract : doc_type=${r.classified.doc_type} sensitivity=${r.classified.sensitivity} (manager+)`,
      `note + "contract"        : kept ${r.kept}, sensitivity=${r.stillNote.sensitivity} — a human's label wins`,
      `blank template -> tor    : sensitivity=${r.template.sensitivity}, is_fragment=${r.template.is_fragment}`,
      `                           note: ${r.template.fragment_note}`,
    ].join('\n'))
}

async function t23_classificationRespectsTenancy() {
  const crossOrg = await asUser(USER_B, async () => {
    try {
      await client.query(
        `select apply_classification($1,'contract',false,null,false,'{}')`,
        ['0a000000-0000-4000-8000-0000000000d1'])
      return 'ALLOWED'
    } catch (e) { return e.code }
  })
  record(23, 'a member of another org cannot reclassify this org\'s documents',
    crossOrg === '42501',
    `org B classifying org A's document = ${crossOrg} — and reclassifying is a ` +
    'sensitivity change, so this is a read-access decision (42501 = refused)')
}

// ---------------------------------------------------------------------------

async function main() {
  await client.connect()
  console.log('\nKarant — tenant isolation proof\n')
  await assertNothingToLose()
  try {
    await setup()
    await t1_rlsEverywhere()
    await t2_orgIsolation()
    await t3_agentCagedToProject()
    await t4_agentCannotEscalate()
    await t5_thaiTsvector()
    await t6_offsetAgreement()
    await t7_trigramKeepsThaiMarks()

    console.log('\n  roles (0003_roles.sql)\n')
    await setupRoles()
    await t8_commercialClearance()
    await t9_projectAssignment()
    await t10_askAuthority()
    await t11_onlyAdminGrantsPermissions()
    await t12_noSelfPromotion()

    console.log('\n  the agent-token route (0010_agent_claims.sql)\n')
    await t13_gucEngagesTheCage()
    await t14_cannotCageToAnotherTenantsRun()
    await t15_forgedClaimsCannotWiden()
    await t16_usageLedgerIdempotency()

    console.log('\n  the chunk writer (0014_chunk_writer.sql)\n')
    await t17_chunkWriterIsIdempotent()
    await t18_chunkWriterRefusesBadInput()
    await t19_chunkWriterRespectsTenancy()

    console.log('\n  the coverage gate (0017_coverage_gate.sql)\n')
    await t20_coverageGateFourStates()
    await t21_coverageGateRespectsTenancy()

    console.log('\n  classification (0018_apply_classification.sql)\n')
    await t22_classificationIsSecurity()
    await t23_classificationRespectsTenancy()
  } finally {
    await teardown().catch(e => console.error('teardown failed:', e.message))
    await client.end()
  }

  const failed = results.filter(r => !r.pass)
  console.log(`\n${results.length - failed.length}/${results.length} passed\n`)
  if (failed.length) {
    console.log('Isolation invariants 1–4 are not style preferences. A failure there')
    console.log('means one client can read another client\'s engineering IP.\n')
    process.exit(1)
  }
}

main().catch(e => { console.error(e); process.exit(1) })
