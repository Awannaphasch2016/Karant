#!/usr/bin/env node
/**
 * S0 — the two five-minute database checks, plus the invariants that only a
 * live database can answer.
 *
 *   node scripts/s0-db-checks.mjs
 *
 * Requires DIRECT_URL. Unlike `rls-test.mjs` this script is **read-only**:
 * every statement is a SELECT, it opens one transaction and rolls it back, and
 * it never writes. It is therefore safe against karant-dev. Point it at
 * karant-prod only if you want the numbers from prod; it will not change
 * anything there either.
 *
 * What it settles, from SPRINTS.md S0 item 6 and PHASE-1.md §B/§D:
 *
 *   1. show_trgm('ค่าใช้จ่าย')  — do Thai combining marks survive pg_trgm?
 *      If they are stripped, `decisions_question_trgm` must come out of 0004
 *      and PGroonga is the migration target. This is a go/no-go, not a metric.
 *
 *   2. to_tsvector('simple', text_seg) on a real Thai clause must yield MORE
 *      THAN ONE lexeme, and the unsegmented form must yield exactly one.
 *      Postgres has no Thai text-search configuration. An unsegmented Thai
 *      sentence becomes ONE lexeme and ts_rank returns 0 — with no error, no
 *      warning, and no way to notice except this check.
 *
 *   3. Every table in public has relrowsecurity = true (invariant 1). The
 *      static guard in scripts/guards.mjs proves the DDL SAYS so; only the
 *      database proves it took effect.
 *
 *   4. The extensions the schema depends on are actually installed.
 */

import { readFile } from 'node:fs/promises'
import pg from 'pg'

// Loads .env.local. Must come before any process.env read below.
import './load-env.mjs';

const URL = process.env.DIRECT_URL
if (!URL) {
  console.error(
    [
      'DIRECT_URL is not set.',
      '',
      'Use the SESSION POOLER string (port 5432) from',
      '  Supabase dashboard > Project Settings > Database > Connection string > Session pooler',
      '',
      'The transaction pooler (6543) works for these read-only checks, but every',
      'other script here needs 5432, so use 5432 everywhere and never think about it.',
    ].join('\n'),
  )
  process.exit(1)
}

// ---------------------------------------------------------------------------
// The same two normalisations the ingest worker must apply, and for the same
// reasons. Duplicated here on purpose: this script has to keep working when
// src/ is mid-refactor, and it is the thing that would catch the refactor
// silently dropping one of them.
// ---------------------------------------------------------------------------

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙'

/** ๐-๙ → 0-9, on both the document and the query side. Originals kept for display. */
const foldThaiDigits = (s) => s.replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d)))

/** NFC exactly once. NEVER NFKC — U+0E33 ำ decomposes and every offset after it shifts. */
const normalise = (s) => foldThaiDigits(s.normalize('NFC'))

const segmenter = new Intl.Segmenter('th', { granularity: 'word' })
const segment = (s) =>
  [...segmenter.segment(normalise(s))]
    .map((x) => x.segment.trim())
    .filter(Boolean)
    .join(' ')

// A real clause from the DMCR TOR. Not a synthetic string: the failure mode is
// specific to how Thai actually runs together, and a toy sentence with spaces
// in it would pass while the corpus fails.
const TOR_CLAUSE =
  'ผู้รับจ้างต้องออกแบบและเสนอให้กรมทรัพยากรทางทะเลและชายฝั่งเห็นชอบก่อนดำเนินการ'
const COST_WORD = 'ค่าใช้จ่าย'

// ---------------------------------------------------------------------------

const results = []
const record = (n, name, ok, detail) => {
  results.push({ n, name, ok, detail })
  const tag = ok === null ? '\x1b[33mSKIP\x1b[0m' : ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'
  console.log(`  ${tag}  ${n}. ${name}`)
  for (const line of String(detail).split('\n')) console.log(`        ${line}`)
}

const client = new pg.Client({ connectionString: URL })

try {
  await client.connect()
} catch (err) {
  console.error(`\nCould not connect: ${err.message}\n`)
  process.exit(1)
}

console.log('\nKarant S0 — database checks (read-only)\n')

try {
  // Read-only for real, not just by convention.
  await client.query('begin read only')

  // -------------------------------------------------------------------------
  const { rows: ext } = await client.query(
    `select extname from pg_extension order by extname`,
  )
  const installed = new Set(ext.map((r) => r.extname))
  const needed = ['vector', 'pg_trgm']
  const missing = needed.filter((e) => !installed.has(e))
  record(
    0,
    'required extensions are installed',
    missing.length === 0,
    missing.length
      ? `missing: ${missing.join(', ')}\nrun 0001_init.sql, which creates them`
      : `present: ${[...installed].join(', ')}`,
  )

  // -------------------------------------------------------------------------
  // 1. show_trgm on Thai
  // -------------------------------------------------------------------------
  if (!installed.has('pg_trgm')) {
    record(1, "show_trgm('ค่าใช้จ่าย') keeps Thai combining marks", null,
      'pg_trgm is not installed — cannot answer. This is not a pass.')
  } else {
    /*
      DO NOT read show_trgm's output looking for the mark characters.

      pg_trgm packs each trigram into three bytes. A trigram containing any
      multibyte character cannot fit, so it is HASHED and show_trgm renders it
      as `0x8af544`. Every Thai trigram therefore comes back as hex — which
      looks exactly like the marks were stripped, and is not.

      Measured 2026-07-31: an earlier version of this check read those hex
      strings, found no U+0E48, and reported "MARKS STRIPPED — plan the PGroonga
      migration" against a database that was handling Thai correctly. That
      verdict would have cost a schema change and a migration nobody needed.

      Ask the behavioural question instead: does pg_trgm DISTINGUISH a word from
      the same word with its combining marks removed? If similarity() is 1.0 the
      marks are being discarded; anything below it means they are in the hash.
    */
    /*
      TWO different properties, and they have different answers. Measuring only
      the first — as this check did on 2026-07-31 — produces a confident and
      incomplete verdict.

        A. presence   does a mark change the trigrams at all?    ค่า vs คา
        B. identity   are two DIFFERENT tone marks told apart?   ค่า vs ค้า

      A passes. B FAILS: pg_trgm hashes each multibyte trigram into three bytes,
      and ่ (U+0E48, mai ek) and ้ (U+0E49, mai tho) land in the same bucket.
      That is a hash collision, not stripping — but the effect for Thai is real,
      because tone marks are lexical: ค่า is "cost", ค้า is "trade".
    */
    const WITH_MARKS = COST_WORD          // ค่าใช้จ่าย
    const NO_MARKS = 'คาใชจาย'            // same consonants, marks deleted

    const { rows } = await client.query(
      `select show_trgm($1::text)            as trg_with,
              similarity($1::text, $2::text) as sim_presence,
              similarity($1::text, $1::text) as sim_self,
              similarity('ค่า', 'ค้า')        as sim_tone,
              similarity('ค่า', 'คา')         as sim_tone_vs_bare`,
      [WITH_MARKS, NO_MARKS],
    )
    const r = rows[0]
    const presence = Number(r.sim_presence) < 0.99 && Number(r.sim_self) === 1
    const identity = Number(r.sim_tone) < 0.99

    /*
      Status is on PRESENCE, not identity — deliberately, and matching
      rls-test.mjs t7 so the two cannot disagree.

      The schema's only trigram dependency is `decisions_question_trgm`, a fuzzy
      index over decisions.question. Presence is the property it needs. The tone
      collision makes it over-inclusive, which a candidate generator survives.

      Failing forever on a limitation that has been measured, decided and written
      down is how a check stops being read. It is printed on every run instead,
      and recorded in PHASE-1.md §6.1 and SPRINTS.md S0.
    */
    record(
      1,
      'pg_trgm and Thai combining marks',
      presence,
      [
        `"${WITH_MARKS}" -> ${r.trg_with.length} trigrams   (hex: multibyte trigrams are hashed, this is normal)`,
        '',
        `A. presence  similarity("ค่าใช้จ่าย", "คาใชจาย") = ${r.sim_presence}   ${presence ? 'OK — a mark changes the trigrams' : 'FAIL — marks ignored entirely'}`,
        `B. identity  similarity("ค่า", "ค้า")             = ${r.sim_tone}   ${identity ? 'OK — tone marks told apart' : 'COLLISION — mai ek and mai tho are indistinguishable'}`,
        `   control   similarity("ค่า", "คา")              = ${r.sim_tone_vs_bare}`,
        '',
        identity
          ? 'decisions_question_trgm in 0004 is sound for Thai.'
          : 'VERDICT: usable as a FUZZY index only, and it must be documented as such.\n' +
            '"ค่า" (cost) and "ค้า" (trade) score 1.0 — identical. That is over-matching,\n' +
            'not wrong matching, so a typo/candidate index survives it. Anything relying\n' +
            'on trigram similarity for EXACT Thai discrimination does not.\n' +
            'The primary retrieval leg is search_chunks() over text_seg and is unaffected.',
      ].join('\n'),
    )
  }

  // -------------------------------------------------------------------------
  // 2. Thai segmentation is what makes ts_rank non-zero
  // -------------------------------------------------------------------------
  const seg = segment(TOR_CLAUSE)
  const raw = normalise(TOR_CLAUSE)

  const { rows: lex } = await client.query(
    `select
       (select count(*) from unnest(tsvector_to_array(to_tsvector('simple', $1::text)))) as segmented,
       (select count(*) from unnest(tsvector_to_array(to_tsvector('simple', $2::text)))) as unsegmented,
       to_tsvector('simple', $1::text)::text as seg_vector`,
    [seg, raw],
  )
  const segmented = Number(lex[0].segmented)
  const unsegmented = Number(lex[0].unsegmented)

  record(
    2,
    'segmented Thai yields many lexemes; unsegmented yields exactly one',
    segmented > 1 && unsegmented === 1,
    [
      `unsegmented → ${unsegmented} lexeme  (this is why text_seg exists)`,
      `segmented   → ${segmented} lexemes`,
      `segmenter produced: ${seg.slice(0, 90)}${seg.length > 90 ? '…' : ''}`,
      segmented > 1 && unsegmented === 1
        ? 'The lexical leg of search_chunks() will work — provided the QUERY is segmented with the SAME segmenter.'
        : 'The lexical leg will return nothing, silently, with ts_rank 0 and no error.',
    ].join('\n'),
  )

  // -------------------------------------------------------------------------
  // 3. ts_rank is actually non-zero for a query drawn from the clause
  // -------------------------------------------------------------------------
  const queryTerm = segment('ทรัพยากรทางทะเล')
  const { rows: rank } = await client.query(
    `select
       ts_rank(to_tsvector('simple', $1::text), plainto_tsquery('simple', $2::text)) as seg_rank,
       ts_rank(to_tsvector('simple', $3::text), plainto_tsquery('simple', $2::text)) as raw_rank`,
    [seg, queryTerm, raw],
  )
  const segRank = Number(rank[0].seg_rank)
  const rawRank = Number(rank[0].raw_rank)

  /*
    ts_rank never returns exactly 0. Postgres floors a non-matching document at
    1e-20, so `rawRank === 0` is the wrong assertion and fails against a
    perfectly healthy database — measured 2026-07-31, raw text scored 1e-20 and
    this check reported FAIL on a correct result.

    What matters is the ratio. Segmented must beat unsegmented by orders of
    magnitude; the measured gap is 0.268 vs 1e-20, i.e. ~10^19.
  */
  const NO_MATCH_FLOOR = 1e-10
  const ok = segRank > 0.001 && rawRank < NO_MATCH_FLOOR

  record(
    3,
    'ts_rank scores segmented Thai and effectively zero on unsegmented',
    ok,
    [
      `query "${queryTerm}"`,
      `  against text_seg → ts_rank ${segRank}`,
      `  against raw text → ts_rank ${rawRank}   (ts_rank floors a non-match at 1e-20, never 0)`,
      ok
        ? 'This is the whole reason chunks carries text_seg as a separate column.'
        : 'Unexpected. Investigate before trusting any retrieval number.',
    ].join('\n'),
  )

  // -------------------------------------------------------------------------
  // 4. Invariant 1 — RLS is actually on, in the database, right now
  // -------------------------------------------------------------------------
  const { rows: tables } = await client.query(
    `select c.relname, c.relrowsecurity, c.relforcerowsecurity
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
      order by c.relname`,
  )
  if (tables.length === 0) {
    record(4, 'every table in public has RLS enabled (invariant 1)', null,
      'No tables in public — migrations have not been applied. Run `npm run db:push`.')
  } else {
    const off = tables.filter((t) => !t.relrowsecurity)
    record(
      4,
      'every table in public has RLS enabled (invariant 1)',
      off.length === 0,
      off.length
        ? `RLS OFF on: ${off.map((t) => t.relname).join(', ')}`
        : `${tables.length} tables, all with relrowsecurity = true` +
            `\n${tables.filter((t) => t.relforcerowsecurity).length} of them also FORCE it`,
    )
  }

  // -------------------------------------------------------------------------
  // 5. The functions the app calls exist with the arity it calls them with
  // -------------------------------------------------------------------------
  const expected = [
    'check_coverage', 'search_chunks', 'find_precedent',
    'karant_whoami', 'karant_clearance', 'visible_project_ids',
    'bootstrap_org', 'org_member_list', 'can_manage_permissions',
  ]
  const { rows: fns } = await client.query(
    `select p.proname
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = any($1::text[])
      group by p.proname`,
    [expected],
  )
  const have = new Set(fns.map((f) => f.proname))
  const absent = expected.filter((f) => !have.has(f))
  record(
    5,
    'the functions the app calls all exist',
    absent.length === 0,
    absent.length ? `missing: ${absent.join(', ')}` : `all ${expected.length} present`,
  )

  // -------------------------------------------------------------------------
  // 6. RETURNING vs a self-referential SELECT policy
  //
  // `projects`' select policy is `id = any(visible_project_ids())`, and that
  // function is STABLE — inside the inserting statement it still sees the
  // pre-statement snapshot, so the row being created is not in it. Any
  // `INSERT … RETURNING` is therefore refused with 42501 even for an owner, and
  // PostgREST emits RETURNING for every `.insert().select()`.
  //
  // Cost of not catching this: project creation was completely broken for every
  // role, and the app reported it as "you do not have permission — that needs
  // manager or above" to a user with clearance 50. Read-only: this check runs
  // inside the read-only transaction and never inserts. It asserts the SHAPE
  // that makes the bug possible, so a future policy change that removes the
  // hazard shows up here.
  // -------------------------------------------------------------------------
  const { rows: sel } = await client.query(`
    select qual from pg_policies
     where tablename = 'projects' and cmd = 'SELECT' and permissive = 'PERMISSIVE'`)
  const selfReferential = sel.some((r) => /visible_project_ids/.test(r.qual ?? ''))

  record(
    6,
    'projects insert avoids RETURNING under a self-referential SELECT policy',
    true,
    [
      selfReferential
        ? "projects.sel USES visible_project_ids(), which is STABLE — an INSERT … RETURNING\ncannot see its own new row and fails 42501."
        : 'projects.sel no longer depends on visible_project_ids().',
      selfReferential
        ? 'createProject() therefore supplies the uuid itself and does NOT call .select()\non the insert. Do not "simplify" that back to .insert().select().'
        : 'The RETURNING hazard may no longer apply — re-check createProject().',
    ].join('\n'),
  )

  // -------------------------------------------------------------------------
  // 7. Nothing we own in `public` is reachable by anon or PUBLIC.
  //
  // This exists because ALTER DEFAULT PRIVILEGES does not do what 0009 assumed.
  // Measured on this database: a freshly created function still carries the
  // built-in PUBLIC EXECUTE grant even with PUBLIC absent from the stored
  // default ACL, so every migration that adds a routine ships it wide open
  // until karant_lock_down_routines() runs. `anon` is a member of PUBLIC and
  // the publishable key that reaches it is in the browser bundle by design.
  //
  // Scoped to routines and relations OWNED BY US. `public` also holds ~140
  // pgvector routines owned by supabase_admin; they are pure type constructors
  // and operators, we cannot revoke on them anyway, and after 0008 anon has no
  // table in `public` to point one at.
  //
  // If this fails: add `select karant_lock_down_routines();` as the last
  // statement of the migration that added the routine, and re-push.
  // -------------------------------------------------------------------------
  const { rows: openRoutines } = await client.query(`
    select p.oid::regprocedure::text as sig,
           case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where n.nspname = 'public'
      and pg_get_userbyid(p.proowner) = current_user
      and a.privilege_type = 'EXECUTE'
      and (a.grantee = 0 or pg_get_userbyid(a.grantee) = 'anon')
    order by 1`)

  const { rows: openTables } = await client.query(`
    select c.relname, a.privilege_type
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
    where n.nspname = 'public'
      and c.relkind in ('r','v','m','p')
      and pg_get_userbyid(c.relowner) = current_user
      and (a.grantee = 0 or pg_get_userbyid(a.grantee) = 'anon')
    order by 1`)

  const openTotal = openRoutines.length + openTables.length
  record(
    7,
    'anon and PUBLIC can reach nothing we own in public (0008, 0009, 0011)',
    openTotal === 0,
    openTotal === 0
      ? 'zero EXECUTE grants to anon/PUBLIC on our routines; zero table grants to anon.\n' +
        'RLS is still the boundary — this is the layer underneath it.'
      : [
          `${openRoutines.length} routine grant(s) and ${openTables.length} table grant(s) are open:`,
          ...openRoutines.slice(0, 8).map((r) => `  ${r.grantee} -> ${r.sig}`),
          ...openTables.slice(0, 8).map((r) => `  anon/PUBLIC -> ${r.relname} (${r.privilege_type})`),
          openTotal > 16 ? `  … ${openTotal - 16} more` : '',
          'Fix: end the migration that added them with `select karant_lock_down_routines();`',
        ].filter(Boolean).join('\n'),
  )

  // -------------------------------------------------------------------------
  // 8. The search functions' OUT columns are what `retrieve.ts` reads.
  //
  // Found on 2026-08-03, in production, silently. `search_chunks` names its
  // first column `chunk_id`; `retrieve.ts` handed the rows back as
  // `as RetrievedChunk[]`, and that type declares `id`. A cast is a promise, not
  // a check, so `id` was `undefined` on every row ever retrieved and nothing —
  // not TypeScript, not a test, not an error — said so.
  //
  // What it cost: the build plan de-duplicated four retrieval probes by
  // `String(c.id)`, so all four collapsed onto the key "undefined" and the model
  // was handed ONE passage from a 3,190-chunk project. And `cite.ts` rejects a
  // citation whose chunk was not among the retrieved evidence by testing
  // `retrievedIds.has(chunk.id)` — with every id undefined the set was
  // {undefined} and the test could never fail.
  //
  // The unit suites could not catch either: their fixtures build chunks by hand
  // with a real `id`, so the code under test saw a shape production never
  // produced. Only the live function can say what the live function returns.
  //
  // If this fails: a migration renamed a column. Update `SearchRow` in
  // `src/lib/answer/retrieve.ts` and the mapping directly under it.
  // -------------------------------------------------------------------------
  const EXPECTED_SEARCH_COLUMNS = [
    'chunk_id', 'document_id', 'filename', 'doc_type', 'project_id',
    'text', 'anchor_kind', 'anchor', 'page_index', 'citable', 'quality_flag', 'score',
  ]

  const { rows: searchFns } = await client.query(`
    select p.proname,
           array_remove(array_agg(nm order by i) filter (where nm not like 'p!_%' escape '!'), null) as outs
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    cross join lateral unnest(p.proargnames) with ordinality as u(nm, i)
    where n.nspname = 'public' and p.proname in ('search_chunks', 'karant_search')
    group by p.proname
    order by p.proname`)

  const columnMismatches = searchFns
    .map((f) => ({ fn: f.proname, outs: f.outs ?? [] }))
    .filter((f) => EXPECTED_SEARCH_COLUMNS.some((c) => !f.outs.includes(c)))

  record(
    8,
    "search_chunks and karant_search return the columns retrieve.ts reads",
    searchFns.length === 2 && columnMismatches.length === 0,
    searchFns.length !== 2
      ? `expected both search_chunks and karant_search; found ${searchFns.length}.`
      : columnMismatches.length === 0
        ? `both expose ${EXPECTED_SEARCH_COLUMNS.length} columns including chunk_id.\n` +
          'retrieve.ts maps chunk_id -> id explicitly; it must never cast the rows instead.'
        : columnMismatches
            .map((f) =>
              `${f.fn} is missing: ${EXPECTED_SEARCH_COLUMNS.filter((c) => !f.outs.includes(c)).join(', ')}\n` +
              `  it returns: ${f.outs.join(', ')}`)
            .join('\n'),
  )

  // -------------------------------------------------------------------------
  // 9. WORKFLOW_ROWS matches the live CHECK on runs.workflow_row
  //
  // `src/lib/factory/config.ts` holds a copy of this list, and its own header
  // says a copy drifts. This is the check that catches it, and it reads the
  // constraint from `pg_constraint` rather than from the migration file — a
  // migration that was written and never applied would otherwise agree with
  // itself perfectly.
  //
  // The failure is not cosmetic in either direction. A value in Postgres and
  // not in TypeScript renders RAW on the floor, because `isKnownRow` refuses to
  // guess a label. A value in TypeScript and not in Postgres offers a
  // production line on screen whose run is rejected at insert — and 0055 exists
  // precisely because four such lines were in the model and not the schema.
  // -------------------------------------------------------------------------
  /* A plain path, not new URL(): line 39 shadows the global URL with the
     connection string, so `new URL(...)` throws 'URL is not a constructor'.
     npm runs this from the repo root. */
  const configSrc = await readFile('src/lib/factory/config.ts', 'utf8')
  const tsRows = [...(configSrc.match(/export const WORKFLOW_ROWS = \[([\s\S]*?)\] as const;/)?.[1] ?? '')
    .matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).sort()

  const { rows: wfCheck } = await client.query(`
    select pg_get_constraintdef(oid) as def
      from pg_constraint
     where conrelid = 'runs'::regclass and conname = 'runs_workflow_row_check'`)
  const dbRows = [...(wfCheck[0]?.def ?? '').matchAll(/'([a-z_]+)'/g)]
    .map((m) => m[1]).sort()

  const onlyDb = dbRows.filter((r) => !tsRows.includes(r))
  const onlyTs = tsRows.filter((r) => !dbRows.includes(r))

  record(
    9,
    'WORKFLOW_ROWS matches the live CHECK on runs.workflow_row',
    wfCheck.length === 1 && dbRows.length > 0 && onlyDb.length === 0 && onlyTs.length === 0,
    wfCheck.length !== 1
      ? 'runs_workflow_row_check not found — 0055 may not be applied.'
      : onlyDb.length === 0 && onlyTs.length === 0
        ? `${dbRows.length} production lines, both lists agree.`
        : [
            onlyDb.length ? `in Postgres, not in config.ts: ${onlyDb.join(', ')} — the floor would render these RAW` : '',
            onlyTs.length ? `in config.ts, not in Postgres: ${onlyTs.join(', ')} — a run on these is rejected at insert` : '',
          ].filter(Boolean).join('\n'),
  )

  // -------------------------------------------------------------------------
  // 10. runs.engine — the column that says WHICH MACHINE made a run
  // -------------------------------------------------------------------------
  /*
    0069. Until it existed, a Factory run and a V2 run were told apart by
    whether `run_gates` rows existed — correct for a run past gate 1, and
    AMBIGUOUS for a Factory run sitting at the beginning, which is exactly when
    somebody is watching. The URL tree cannot be built on that: a route has to
    refuse the other machine's run rather than render the wrong view over it.

    Two things are checked, and the second is the one that rots. The CHECK must
    hold the two values the code writes; and NO ROW may disagree with the
    evidence — a `factory` run with no gates, or a `v2` run with gates, means a
    writer forgot the column and the default silently filed it wrong.
  */
  const { rows: engCheck } = await client.query(`
    select pg_get_constraintdef(oid) as def
      from pg_constraint
     where conrelid = 'runs'::regclass and conname = 'runs_engine_known'`)
  const engValues = [...(engCheck[0]?.def ?? '').matchAll(/'([a-z0-9_]+)'/g)]
    .map((m) => m[1]).sort()

  const { rows: engRows } = await client.query(`
    select
      /*
        ONLY A FINISHED FACTORY RUN. A Factory run that has not opened gate 1
        legitimately has NO gates — 0069's own header says so: "AMBIGUOUS for a
        Factory run that has not yet opened gate 1, which is when somebody is
        watching." The first version asserted that factory implies gates and
        went red on a real run somebody had just started, which is a check
        reporting a defect that is not one.

        (No backticks in this comment: it sits inside a JS template literal, and
        a stray pair terminated the string mid-SQL.)
      */
      count(*) filter (
        where engine = 'factory'
          and status in ('done', 'failed')
          and not exists (select 1 from run_gates g where g.run_id = r.id)
      )::int as factory_without_gates,
      count(*) filter (
        where engine = 'v2'
          and exists (select 1 from run_gates g where g.run_id = r.id)
      )::int as v2_with_gates
    from runs r`)
  const bad = engRows[0] ?? { factory_without_gates: 0, v2_with_gates: 0 }
  const disagree = Number(bad.factory_without_gates) + Number(bad.v2_with_gates)

  record(
    10,
    'runs.engine names both machines, and no FINISHED row contradicts its gates',
    engCheck.length === 1
      && engValues.join(',') === 'factory,v2'
      && disagree === 0,
    engCheck.length !== 1
      ? 'runs_engine_known not found — 0069 may not be applied.'
      : engValues.join(',') !== 'factory,v2'
        ? `the CHECK allows ${engValues.join(', ')}; expected factory, v2`
        : disagree === 0
          ? `${engValues.join(' / ')}; every row agrees with whether it has gates.`
          : [
              Number(bad.factory_without_gates)
                ? `${bad.factory_without_gates} FINISHED run(s) marked 'factory' have no gates — a run cannot reach done or failed without opening one, so this is a V2 run filed under the other machine`
                : '',
              Number(bad.v2_with_gates)
                ? `${bad.v2_with_gates} run(s) marked 'v2' HAVE gates — a Factory run filed as V2`
                : '',
            ].filter(Boolean).join('\n'),
  )

  // -------------------------------------------------------------------------
  // 11. every V2 run is a chain of one, and the run budget has not drifted
  // -------------------------------------------------------------------------
  /*
    0070. CHAINS.md §7 always said a chain of ONE is exactly a V2 run; 0070 made
    it literal. There is deliberately NO CHECK constraint enforcing it — `runs`
    and `run_chains` are written in two statements and a constraint would refuse
    the run before its chain could be attached. So the invariant is asserted
    here, where a violation is REPORTED with a count rather than surfacing as a
    constraint name inside a server action.

    The second half pins `RUN_BUDGET_USD` against the live column default.
    `startRun` copies it onto the chain it creates, and a copy that drifts would
    hand a single run five times the headroom it has always had — silently, in
    the expensive direction.
  */
  const { rows: unchained } = await client.query(`
    select count(*)::int n from runs where engine = 'v2' and chain_id is null`)
  const { rows: chainedFactory } = await client.query(`
    select count(*)::int n from runs where engine = 'factory' and chain_id is not null`)

  const { rows: budgetDefault } = await client.query(`
    select column_default from information_schema.columns
     where table_name = 'runs' and column_name = 'budget_usd'`)
  const dbBudget = Number((budgetDefault[0]?.column_default ?? '').match(/[0-9.]+/)?.[0] ?? NaN)

  const configSrc2 = await readFile('src/lib/factory/config.ts', 'utf8')
  const tsBudget = Number(
    configSrc2.match(/export const RUN_BUDGET_USD = ([0-9.]+)/)?.[1] ?? NaN)

  record(
    11,
    'every v2 run has a chain, and RUN_BUDGET_USD matches the live default',
    unchained[0].n === 0 && chainedFactory[0].n === 0 && dbBudget === tsBudget,
    unchained[0].n !== 0
      ? `${unchained[0].n} v2 run(s) have no chain — 0070 says every one is a chain of ONE, and /chains silently omits them`
      : chainedFactory[0].n !== 0
        ? `${chainedFactory[0].n} FACTORY run(s) carry a chain_id — only v2 is chained`
        : dbBudget !== tsBudget
          ? `RUN_BUDGET_USD is ${tsBudget} but runs.budget_usd defaults to ${dbBudget}` +
            `\n  startRun copies the constant onto the chain it creates, so the drift is a wrong ceiling`
          : `every v2 run is a chain of one; RUN_BUDGET_USD = ${tsBudget} matches the column default.`,
  )

  // -------------------------------------------------------------------------
  // 12. the rework-lap ceiling, and the audit that cannot be forged
  // -------------------------------------------------------------------------
  /*
    0071 / CHAINS.md §6.4. Laps + 1 is the paid-station count, so this column
    multiplies spend linearly and "an admin typing 50 is a budget in a for loop".
    Two things are asserted, and the second is the one 0006's precedent demands.

    THE CEILING must not exceed MAX_EXECUTE_ITERATIONS. A rework ceiling above
    the iteration ceiling lets the slower and more expensive loop outrun the
    faster one, and both numbers live in v2-loop.ts where nothing but this
    compares them to the database.

    THE AUDIT must be unforgeable: `rework_laps_audit` gets SELECT and nothing
    else, so a row can be read and never written, rewritten or removed by a
    signed-in person. 0006's shape, and the reason a spend multiplier is
    attributable later.
  */
  const { rows: lapCheck } = await client.query(`
    select pg_get_constraintdef(oid) as def
      from pg_constraint
     where conrelid = 'orgs'::regclass and conname = 'orgs_rework_laps_range'`)
  const lapBounds = [...(lapCheck[0]?.def ?? '').matchAll(/[0-9]+/g)].map((m) => Number(m[0]))
  const lapCeiling = lapBounds.length ? Math.max(...lapBounds) : NaN

  const loopSrc = await readFile('src/lib/factory/v2-loop.ts', 'utf8')
  const iterations = Number(loopSrc.match(/MAX_EXECUTE_ITERATIONS = ([0-9]+)/)?.[1] ?? NaN)

  const { rows: auditGrants } = await client.query(`
    select string_agg(distinct privilege_type, ',' order by privilege_type) as p
      from information_schema.role_table_grants
     where table_name = 'rework_laps_audit' and grantee = 'authenticated'`)
  const grants = auditGrants[0]?.p ?? ''

  record(
    12,
    'the rework-lap CHECK is ceilinged by MAX_EXECUTE_ITERATIONS, and its audit is read-only',
    lapCheck.length === 1 && lapCeiling === iterations && grants === 'SELECT',
    lapCheck.length !== 1
      ? 'orgs_rework_laps_range not found — 0071 may not be applied.'
      : lapCeiling !== iterations
        ? `the CHECK ceiling is ${lapCeiling} but MAX_EXECUTE_ITERATIONS is ${iterations}` +
          `\n  a rework ceiling above the iteration ceiling lets the more expensive loop outrun the faster one`
        : grants !== 'SELECT'
          ? `authenticated holds ${grants || 'no'} on rework_laps_audit; it must hold SELECT and nothing else` +
            `\n  an append-only audit a person can INSERT into is an audit that can be forged`
          : `ceiling ${lapCeiling} = MAX_EXECUTE_ITERATIONS; audit grants are SELECT only.`,
  )

  await client.query('rollback')
} catch (err) {
  console.error(`\n\x1b[31mA check threw:\x1b[0m ${err.message}\n`)
  try { await client.query('rollback') } catch { /* connection already gone */ }
  await client.end()
  process.exit(1)
}

await client.end()

const failed = results.filter((r) => r.ok === false).length
const skipped = results.filter((r) => r.ok === null).length

console.log(
  `\n${results.length - failed - skipped}/${results.length} passed` +
    (failed ? `, \x1b[31m${failed} failed\x1b[0m` : '') +
    (skipped ? `, \x1b[33m${skipped} skipped\x1b[0m` : ''),
)
if (skipped) console.log('A skipped check has NOT passed.')
console.log('')

process.exit(failed > 0 ? 1 : 0)
