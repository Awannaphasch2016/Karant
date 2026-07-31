#!/usr/bin/env node
/**
 * Karant — tenant isolation proof.
 *
 * Twelve invariants: the seven at the bottom of 0001_init.sql, plus five for
 * the role model in 0003 and 0004. These are not unit tests in the usual sense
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
 * DESTRUCTIVE. It inserts into auth.users and deletes orgs. Point it at a
 * DEDICATED Supabase project (`karant-test`) — never at dev, never at prod.
 * Two guards below make you say so out loud.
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
      'Point it at a dedicated karant-test project, then set:',
      '  KARANT_ALLOW_DESTRUCTIVE_TEST=1',
    ].join('\n'),
  )
  process.exit(1)
}
// Belt and braces: the connection string must identify a test project.
const ref = (URL.match(/(?:postgres\.|@db\.)([a-z0-9]{20})/) || [])[1] ?? 'unknown'
if (!/test/i.test(URL) && !process.env.KARANT_TEST_PROJECT_REF) {
  console.error(
    [
      `Refusing to run: nothing in the connection string says "test" (ref ${ref}).`,
      'Either name the Supabase project karant-test, or set',
      'KARANT_TEST_PROJECT_REF to acknowledge which project you are wiping.',
    ].join('\n'),
  )
  process.exit(1)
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

  const declaredTest = /test/i.test(URL) || Boolean(process.env.KARANT_TEST_PROJECT_REF)
  if (declaredTest) {
    console.log(`Target ${ref} holds ${orgs} org(s) and ${users} user(s), and is declared a test project.\n`)
    return
  }

  console.error(
    [
      '',
      'REFUSING TO RUN — this database is not empty and is not declared a test project.',
      '',
      `  target        ${ref}`,
      `  orgs          ${orgs}`,
      `  auth.users    ${users}`,
      '',
      'This script DELETES ORGS. Deleting an org cascades to its clients,',
      'projects, documents, chunks, runs, asks and decisions.',
      '',
      'If this really is a disposable test project, say so:',
      '',
      `  KARANT_TEST_PROJECT_REF=${ref} KARANT_ALLOW_DESTRUCTIVE_TEST=1 npm run rls-test`,
      '',
      'If it is not, point DIRECT_URL at one that is.',
      '',
    ].join('\n'),
  )
  await client.end()
  process.exit(1)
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

  // Prove it. Checks the CHILD tables too — that is where the replica-mode bug
  // hid, reporting a clean teardown over a pile of orphans.
  const { rows } = await client.query(`
    select (select count(*) from orgs)             as orgs,
           (select count(*) from clients)          as clients,
           (select count(*) from projects)         as projects,
           (select count(*) from documents)        as documents,
           (select count(*) from org_members)      as org_members,
           (select count(*) from permission_audit) as permission_audit`)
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
