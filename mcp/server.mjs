/**
 * Karant MCP server — the SHARED half: config, credential handling, and the
 * server builder (12 read-only tools + 6 prompts). Transports live in the two
 * thin entries: index.mjs (stdio) and remote.mjs (Streamable HTTP).
 *
 * buildServer() returns a FRESH McpServer per call, because one McpServer
 * connects to one transport: stdio needs exactly one, and the HTTP transport
 * needs one per session.
 *
 * Exposes a software house's own engineering corpus to any MCP-capable AI
 * client (Claude Code, Claude Desktop, Cursor, Windsurf, Cline, VS Code).
 *
 * DESIGN NOTES THAT MATTER:
 *
 *  - No authorisation logic lives here. The server talks to Supabase with the
 *    caller's own token, so every RLS policy in 0001_init.sql applies. If this
 *    file had a bug that asked for another client's rows, the database would
 *    still refuse. That is the point of pushing isolation into RLS.
 *
 *  - Thai queries are segmented HERE, with the same Intl.Segmenter the ingest
 *    worker uses. Postgres has no Thai text-search configuration; an unsegmented
 *    Thai query matches nothing and raises no error.
 *
 *  - karant_check_coverage is described so the calling model is pushed to run it
 *    before commercial questions. That is a nudge, not a guarantee — the real
 *    enforcement is that karant_search returns a coverage warning alongside
 *    every result set, so an answer built on an incomplete corpus carries the
 *    caveat into the model's context whether it asked or not.
 *
 *  - v0 is lexical-only retrieval. It works the day you run `supabase db reset`,
 *    with no embedding provider wired up. Dense search arrives by passing an
 *    embedding into search_chunks(); the SQL already accepts it.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'

/*
  ONE SOURCE OF TRUTH FOR THE PROJECT, TWO NAMES FOR IT.

  NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY exist because this server is
  launched by an AI client (Claude Desktop and friends) from its own config
  block, which has no reason to know the web app's variable names.

  They were also, for a while, a second copy of two facts that already live in
  NEXT_PUBLIC_SUPABASE_URL and the publishable key — and copies drift. Measured
  2026-08-01: the canonical variables had been blanked for a project migration
  while these two still held the OLD project's values, so the only populated
  copy was the stale one. `npm run env-check` caught it, which is the only
  reason it did not become a confusing bug in a running MCP session.

  So: KARANT_* still WINS when set — an AI client must be able to point this at
  a different project than the local web app — but it is now an OVERRIDE rather
  than a requirement, and .env.local needs the values in one place only.

  SUPABASE_ACCESS_TOKEN has no fallback and must not get one. It is a signed-in user's
  access token, which is what makes every RLS policy apply to this server. There
  is no app-wide equivalent because there is no app-wide user.
*/
const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()

const ANON =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  // Same precedence as src/lib/supabase/public-env.ts: Supabase is mid-migration
  // from the legacy anon JWT to sb_publishable_…, and both are accepted.
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()

/*
 * KARANT_MCP_ACCESS_TOKEN, and NOT `SUPABASE_ACCESS_TOKEN`.
 *
 * ---------------------------------------------------------------------------
 * THE COLLISION, MEASURED 2026-08-04
 * ---------------------------------------------------------------------------
 *
 * This server read `SUPABASE_ACCESS_TOKEN`, and so does the Supabase CLI — but
 * they mean different things by it:
 *
 *   CLI          a MANAGEMENT API personal access token, `sbp_…`.
 *                `npm run db:types` and `db:push` need it. CLAUDE.md documents
 *                type generation as going through exactly this variable.
 *   this server  a signed-in USER's `access_token`, a JWT. It is the reason
 *                every RLS policy applies here.
 *
 * One `.env.local` cannot hold both, and the one in this repo holds the CLI's.
 * So every tool failed identically — `Expected 3 parts in JWT; got 1`, PostgREST
 * refusing a token that is not a JWT — and the failure looked like a broken
 * server rather than a name clash. Three S6 acceptance boxes sat unticked for
 * weeks with "needs a human at a keyboard" written against them.
 *
 * A distinct name is the fix. There is still NO FALLBACK: if the new variable is
 * unset, this refuses to start rather than quietly reaching for the CLI's token
 * and failing six times downstream. The check below detects that exact mistake
 * and says what to do, because a config error that names itself costs minutes
 * and one that does not costs weeks.
 */
/*
 * KARANT_MCP_TOKEN — the self-service credential, and the one to use.
 *
 * `krnt_v1.<base64url>` wrapping a refresh token and the connection id it was
 * issued against. Unlike an access token it does not expire: this server mints
 * a fresh JWT from it about once an hour and reports back to Karant each time,
 * which is what makes "Revoke" on the MCP Integration page reach a machine
 * nobody can walk over to. 0039.
 *
 * KARANT_MCP_ACCESS_TOKEN remains for the hand-pasted route. It still works and
 * it still dies after an hour — see the warning printed at startup.
 */
const PACKED = process.env.KARANT_MCP_TOKEN?.trim()
const TOKEN = process.env.KARANT_MCP_ACCESS_TOKEN?.trim()
const CLI_TOKEN = process.env.SUPABASE_ACCESS_TOKEN?.trim()

/** Unwrap `krnt_v1.<base64url({r,c})>`. Never throws; the caller reports. */
function unpackKarantToken(raw) {
  if (!raw?.startsWith('krnt_v1.')) return { error: 'it does not start with krnt_v1.' }
  try {
    const json = Buffer.from(raw.slice('krnt_v1.'.length), 'base64url').toString('utf8')
    const { r, c } = JSON.parse(json)
    if (typeof r !== 'string' || typeof c !== 'string' || !r || !c) {
      return { error: 'the decoded token is missing its refresh token or connection id' }
    }
    return { refreshToken: r, connectionId: c }
  } catch {
    return { error: 'the value after krnt_v1. is not valid base64url JSON — a truncated copy looks exactly like this' }
  }
}

if (!SUPABASE_URL || (!TOKEN && !PACKED) || !ANON) {
  const missing = [
    !SUPABASE_URL && 'NEXT_PUBLIC_SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL)',
    !ANON && 'NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)',
    !TOKEN && !PACKED &&
      'KARANT_MCP_TOKEN — issue one on the MCP Integration page in Karant.\n' +
      '    (KARANT_MCP_ACCESS_TOKEN, a raw user access token, is still accepted and still expires hourly.)',
  ].filter(Boolean)

  const hint = !TOKEN && CLI_TOKEN
    ? `\n\nSUPABASE_ACCESS_TOKEN is set${CLI_TOKEN.startsWith('sbp_') ? ' to an sbp_… MANAGEMENT token' : ''}.` +
      `\nThat variable belongs to the Supabase CLI and is NOT a user token — PostgREST` +
      `\nrejects it with "Expected 3 parts in JWT". Set KARANT_MCP_ACCESS_TOKEN to a` +
      `\nsigned-in user's access_token instead. mcp/README.md section 3.`
    : ''

  console.error(
    `Missing config:\n  ${missing.join('\n  ')}\nSee mcp/README.md.${hint}`,
  )
  process.exit(1)
}

/*
 * THE COOKIE FORM IS ACCEPTED, because it is what people actually copy.
 *
 * `@supabase/ssr` stores the session as `base64-<json>` in
 * `sb-<ref>-auth-token`, and the obvious thing to paste is that whole value
 * rather than the `access_token` field buried inside it. Measured 2026-08-04:
 * that is exactly what happened on the first attempt. Rejecting it would be
 * correct and unhelpful; decoding it is unambiguous and cannot be confused with
 * accepting a weaker credential, because the JWT below is still the only thing
 * that reaches PostgREST.
 *
 * A truncated paste is caught here too. The value is long and DevTools clips it
 * in the cookie table, so a half-copied blob is a likely mistake and produces a
 * JSON parse error rather than a confusing 401 later.
 */
function extractUserJwt(raw) {
  if (raw.split('.').length === 3 && !raw.startsWith('base64-')) return { jwt: raw }

  const body = raw.startsWith('base64-') ? raw.slice(7) : raw
  let json
  try {
    json = raw.trimStart().startsWith('{')
      ? raw
      : Buffer.from(decodeURIComponent(body), 'base64').toString('utf8')
  } catch {
    return { error: 'the value is not valid base64' }
  }

  let parsed
  try {
    parsed = JSON.parse(json)
  } catch (err) {
    return {
      error:
        `the value decodes to JSON that does not parse (${err.message}).\n` +
        `  This is what a TRUNCATED copy looks like — the cookie is long and\n` +
        `  DevTools clips it in the table. Copy the whole value, or better, take\n` +
        `  just the access_token (see below).`,
    }
  }

  const jwt = parsed?.access_token
  if (typeof jwt !== 'string') return { error: 'the decoded session has no access_token field' }
  return { jwt }
}

/*
 * Two credentials, one of which is a JWT and one of which is not.
 *
 * The packed token is unwrapped and NOT validated as a JWT — it does not
 * contain one. Validating it as though it did is how the old code path would
 * have rejected the new credential with a message about dot-separated parts.
 */
const extracted = PACKED ? unpackKarantToken(PACKED) : extractUserJwt(TOKEN)

if (PACKED && extracted.error) {
  console.error(
    `KARANT_MCP_TOKEN is not a Karant connection token.
  ${extracted.error}

` +
    `Issue one on the MCP Integration page in Karant and copy the whole value.`,
  )
  process.exit(1)
}

if (!PACKED) {
  /*
    The old credential still works and is still a trap: when it expires every
    tool answers with NO ROWS rather than an error, which reads as an empty
    corpus rather than a dead token. Measured 2026-08-06 — 2,485 minutes dead,
    six of ten checks failing, and nothing anywhere saying why.
  */
  console.error(
    'Karant MCP: using KARANT_MCP_ACCESS_TOKEN, which expires in about an hour. ' +
    'When it does, every tool answers with NO ROWS rather than an error, which ' +
    'reads as an empty corpus. Issue a KARANT_MCP_TOKEN on the MCP Integration page.',
  )
}

if (!PACKED && (extracted.error || !extracted.jwt || extracted.jwt.startsWith('sbp_') || extracted.jwt.split('.').length !== 3)) {
  const why = extracted.error
    ? extracted.error
    : extracted.jwt.startsWith('sbp_')
      ? 'sbp_… — a Supabase MANAGEMENT API token'
      : `${extracted.jwt.split('.').length} dot-separated part(s), a JWT has 3`

  console.error(
    `KARANT_MCP_ACCESS_TOKEN is not a user access token.\n` +
    `  ${why}\n\n` +
    `A signed-in user's access_token is required: RLS is the boundary, and a\n` +
    `token that is not a user grants no rows.\n\n` +
    `In the browser console on the running app:\n` +
    `  JSON.parse(atob(decodeURIComponent(\n` +
    `    document.cookie.match(/sb-[a-z]+-auth-token=([^;]+)/)[1]\n` +
    `  ).replace(/^base64-/, ''))).access_token\n\n` +
    `See mcp/README.md section 3.`,
  )
  process.exit(1)
}

/** The user JWT, however it was supplied. Everything downstream sees only this. */
const USER_JWT = extracted.jwt

/*
 * This block REFUSES a secret key; it does not use one. The `no-service-role`
 * guard greps src/ and mcp/ for the string and cannot tell a use from a
 * refusal, so the exemption is declared with its reason — which is what the
 * marker exists for, not a way around the rule.
 *
 * The two spellings are Supabase's two eras: `sb_secret_…` is the current
 * secret key, and a legacy service key is a JWT whose role claim says so.
 * Either carries BYPASSRLS, which would switch off every policy this server
 * depends on — tenant isolation AND the agent cage — while the server kept
 * working and quietly answered with another client's documents.
 *
 * guard-allow:no-service-role
 */
if (/^sb_secret_/.test(ANON) || /"role"\s*:\s*"service_role"/.test(decodeRole(ANON))) {
  console.error(
    'Refusing to start: that key grants BYPASSRLS.\n' +
    'This server must use the publishable/anon key plus a user token, so that\n' +
    'every RLS policy applies. See CLAUDE.md.',
  )
  process.exit(1)
}

/** Decode a JWT payload far enough to read its claims. Returns '' for non-JWTs. */
function decodeRole(key) {
  const part = String(key).split('.')[1]
  if (!part) return ''
  try {
    return Buffer.from(part, 'base64url').toString('utf8')
  } catch {
    return ''
  }
}

/*
 * THE SESSION, AND WHY IT REPORTS IN.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS SERVER TALKS TO KARANT AND NOT ONLY TO SUPABASE
 * ---------------------------------------------------------------------------
 *
 * A refresh token can mint access tokens against Supabase forever, with no
 * involvement from Karant at all. That is convenient and it is exactly why the
 * heartbeat exists: a credential nobody can call back is a credential nobody
 * can revoke. So every refresh is followed by `mcp_heartbeat()`, which
 *
 *   · returns `revoked` and a `reason` — and this process exits when it sees
 *     true, so "Revoke" on the MCP Integration page, or an expiry the owner
 *     chose when they created the connection (0054), reaches a laptop in
 *     another country within one refresh interval. The reason decides which
 *     sentence is printed, because "revoked" is the wrong word for a timer;
 *   · carries the ROTATED refresh token back, because Supabase issues a new one
 *     on every grant and a stale stored copy would leave the owner unable to
 *     end the session they are looking at;
 *   · stamps `last_used_at`, which is how an unrecognised session becomes
 *     visible to the person who owns it.
 *
 * It FAILS CLOSED. A heartbeat that cannot be delivered stops the server rather
 * than letting it run unsupervised on a token that may already be revoked —
 * the opposite of the old behaviour, where an expired token produced a server
 * that answered every question with silence.
 *
 * ---------------------------------------------------------------------------
 * WHY `accessToken` AND NOT A STATIC HEADER
 * ---------------------------------------------------------------------------
 *
 * `global.headers` is captured once at construction. supabase-js calls
 * `accessToken()` per request instead, so a token that rotates mid-session is
 * picked up without rebuilding the client or restarting anything.
 */
const REFRESH_MARGIN_MS = 120_000

let session = PACKED
  ? { jwt: null, expiresAt: 0, refreshToken: extracted.refreshToken, connectionId: extracted.connectionId }
  : { jwt: USER_JWT, expiresAt: Number.POSITIVE_INFINITY, refreshToken: null, connectionId: null }

function stop(reason) {
  console.error(`Karant MCP stopping: ${reason}`)
  process.exit(1)
}

async function heartbeat(jwt, connectionId, refreshToken) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/mcp_heartbeat`, {
    method: 'POST',
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${jwt}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_connection_id: connectionId, p_refresh_token: refreshToken }),
  })
  if (!res.ok) throw new Error(`heartbeat returned ${res.status}`)
  const rows = await res.json()
  const row = rows?.[0]

  /*
    An unknown or deleted connection reports stopped — see 0039. `reason`
    arrived in 0054 and an older database will not send it; defaulting to
    'revoked' keeps the previous wording rather than printing `undefined` at
    somebody, and only the wording is at stake because `stopped` is what acts.
  */
  return { stopped: row?.revoked !== false, reason: row?.reason ?? 'revoked' }
}

/*
  WHY A REASON AND NOT ONE SENTENCE.

  This used to print "this connection has been revoked" for every stop. Told to
  somebody whose 90 days ran out, that sends them to an administrator to ask
  what they did wrong — about a connection that behaved exactly as they set it
  up to. A stop is not an accusation, and the three causes are genuinely
  different actions for the reader to take.
*/
const STOP_REASON = {
  revoked: 'this connection has been revoked. Issue a new one on the MCP Integration page.',
  expired:
    'this connection has reached the expiry it was created with. Nothing is wrong with it — ' +
    'issue a new one on the MCP Integration page, and choose a longer period if you want.',
  unknown:
    'Karant does not recognise this connection. It may have been deleted, or the credential ' +
    'may belong to a different Karant deployment. Issue a new one on the MCP Integration page.',
}

async function currentJwt() {
  if (session.jwt && Date.now() < session.expiresAt - REFRESH_MARGIN_MS) return session.jwt
  if (!session.refreshToken) return session.jwt

  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: session.refreshToken }),
  })
  if (!res.ok) {
    stop(
      `the connection could not be refreshed (${res.status}). It may have been revoked, ` +
      `or the token may belong to a different Supabase project. Issue a new one on the ` +
      `MCP Integration page.`,
    )
  }
  const data = await res.json()
  if (!data.access_token || !data.refresh_token) stop('the refresh response carried no session')

  session = {
    ...session,
    jwt: data.access_token,
    /* `expires_in` is seconds and Supabase currently sends 3600. */
    expiresAt: Date.now() + Number(data.expires_in ?? 3600) * 1000,
    refreshToken: data.refresh_token,
  }

  let beat
  try {
    beat = await heartbeat(session.jwt, session.connectionId, session.refreshToken)
  } catch (err) {
    stop(`Karant could not be reached to confirm this connection is still allowed (${err.message}).`)
  }
  if (beat.stopped) stop(STOP_REASON[beat.reason] ?? STOP_REASON.revoked)

  return session.jwt
}

const db = createClient(SUPABASE_URL, ANON, {
  /*
    A rotating token needs a callback; a pasted one does not move, so it is
    returned as-is and the server behaves exactly as it did before.
  */
  accessToken: () => currentJwt(),
  auth: { persistSession: false, autoRefreshToken: false },
})

// ---------------------------------------------------------------------------
// Thai handling. Both of these must match the ingest worker exactly or lexical
// retrieval silently degrades to nothing.
// ---------------------------------------------------------------------------

const hasThai = (s) => /[฀-๿]/.test(s)

/** NFC exactly once. Never NFKC: it decomposes ำ (U+0E33) and shifts every
 *  downstream character offset, which presents as "the highlighter is slightly
 *  off on some documents" and drifts further with each ำ. */
const nfc = (s) => s.normalize('NFC')

function segment(query) {
  const q = nfc(query)
  if (!hasThai(q)) return q
  const seg = new Intl.Segmenter('th', { granularity: 'word' })
  return Array.from(seg.segment(q))
    .map((x) => x.segment)
    .filter((x) => x.trim().length > 0)
    .join(' ')
}

const text = (s) => ({ content: [{ type: 'text', text: s }] })
const fail = (s) => ({ content: [{ type: 'text', text: s }], isError: true })

// ---------------------------------------------------------------------------

/** Build a fresh Karant MCP server. One per transport/session — see header. */
export function buildServer() {
const server = new McpServer({ name: 'karant', version: '0.1.0' })

// --- identity --------------------------------------------------------------

server.registerTool(
  'karant_whoami',
  {
    title: 'Who is this user and what may they see',
    description:
      'Report the current user\'s organisation, role and permissions. Call this when a ' +
      'search returns less than the user expected, or before telling them something is ' +
      'not in the corpus — it may be present but above their clearance. A refusal that ' +
      'says "the cost sheet is restricted to managers" is honest; one that implies the ' +
      'document does not exist is not. This tool reports permissions, it does not grant ' +
      'them: the database enforces them regardless of what you do with this answer.',
    inputSchema: {},
  },
  async () => {
    const { data, error } = await db.rpc('karant_whoami')
    if (error) return fail(`Query failed: ${error.message}`)
    const me = data?.[0]
    if (!me) return fail('This token is not attached to any organisation.')

    return text(
      [
        `Organisation: ${me.org_name}`,
        `Role: ${me.role} (clearance ${me.clearance})`,
        `Projects you can reach: ${me.visible_projects}`,
        '',
        `${me.can_see_commercial ? '✅' : '⛔'} see contracts and cost sheets`,
        `${me.can_answer_asks ? '✅' : '⛔'} answer questions an agent sends back`,
        `${me.can_approve_risky ? '✅' : '⛔'} approve high-risk items (auth · production · PII)`,
        `${me.can_see_costs ? '✅' : '⛔'} see spend`,
      ].join('\n'),
    )
  },
)

// --- projects --------------------------------------------------------------

server.registerTool(
  'karant_list_projects',
  {
    title: 'List projects',
    description:
      'List every client project this user can access, with its status and how much of ' +
      'its corpus is indexed. Call this first when the user names a project loosely — ' +
      'project names are Thai and rarely typed exactly.',
    inputSchema: {},
  },
  async () => {
    const { data, error } = await db
      .from('projects')
      .select('id, slug, name, status, contract_value_thb, clients(name)')
      .order('name')
    if (error) return fail(`Query failed: ${error.message}`)
    if (!data?.length) return text('No projects visible to this token.')

    const lines = data.map(
      (p) =>
        `- ${p.name}  [${p.slug}]\n  id: ${p.id}\n  client: ${p.clients?.name ?? '—'}` +
        `  ·  status: ${p.status}` +
        (p.contract_value_thb ? `  ·  ฿${Number(p.contract_value_thb).toLocaleString()}` : ''),
    )
    return text(`${data.length} project(s):\n\n${lines.join('\n\n')}`)
  },
)

// --- coverage --------------------------------------------------------------

server.registerTool(
  'karant_check_coverage',
  {
    title: 'Check what the corpus is missing',
    description:
      'REQUIRED before answering any question about money, contract terms, deadlines, ' +
      'penalties, acceptance criteria, warranty or scope. Reports which commercially ' +
      'critical documents (SOW, contract, TOR, cost sheet) are absent or still ' +
      'processing, and which uploaded documents are only fragments of a larger file. ' +
      'If this reports ready=false you must refuse the question and name the missing ' +
      'file — never answer from what happens to be indexed. Reporting absence of a ' +
      'clause as absence of an obligation is the worst possible output.',
    inputSchema: {
      project_id: z.string().uuid(),
      /*
        The model must state what KIND of question it is about to answer. There
        is no safe default for both, so the gate refuses to be consulted without
        this — see the note below on why `ready` alone was the wrong thing to
        read.
      */
      needs_commercial: z.boolean().describe(
        'True if the question touches money, contract terms, deadlines, penalties, ' +
        'acceptance criteria, warranty or scope. When true, the gate refuses unless a ' +
        'contract, SOW, TOR or cost sheet is actually present and indexed.',
      ),
    },
  },
  async ({ project_id, needs_commercial }) => {
    /*
      `coverage_gate()`, NOT `check_coverage()`.

      This tool used to render `c.ready ? 'READY' : 'NOT READY'`, and that was a
      live instance of the trap PHASE-1 documents. `check_coverage()` returns
      ready = TRUE when critical_total = 0 — correctly, because every critical
      document that exists is indexed, and none exist. A project holding twenty
      meeting notes and no contract therefore reported READY, and the calling
      model would answer a contract question from whatever happened to be
      indexed.

      Reporting absence of a clause as absence of an obligation is the worst
      output this product can produce. 0017 moves the decision into the database
      so it cannot be re-derived wrongly by the next caller.
    */
    const { data, error } = await db.rpc('coverage_gate', {
      p_project_id: project_id,
      p_needs_commercial: needs_commercial,
    })
    if (error) return fail(`Coverage check failed: ${error.message}`)
    const c = data?.[0]
    if (!c) return fail('No coverage row returned — project id may not be visible to this token.')

    const out = [
      c.allowed
        ? '✅ ALLOWED — you may answer this question from this corpus'
        : '⛔ REFUSE — do not answer from what happens to be indexed',
      c.message,
      '',
      `reason: ${c.reason}`,
      `documents: ${c.docs_embedded}/${c.docs_total} indexed`,
      `commercially critical: ${c.critical_embedded}/${c.critical_total} indexed`,
    ]
    if (c.absent_doc_types?.length) {
      out.push('', 'NEVER UPLOADED — name these types back to the user:',
        ...c.absent_doc_types.map((t) => `  · ${t}`))
    }
    if (c.missing_files?.length) {
      out.push('', 'PRESENT BUT NOT INDEXED — name these files back to the user:',
        ...c.missing_files.map((f) => `  · ${f}`))
    }
    if (c.fragments?.length) {
      out.push('', 'FRAGMENTS — these are partial documents, not whole ones:',
        ...c.fragments.map((f) => `  · ${f}`))
    }
    return text(out.join('\n'))
  },
)

// --- search ----------------------------------------------------------------

server.registerTool(
  'karant_search',
  {
    title: 'Search project documents',
    description:
      'Search one or more client projects and return passages with citation anchors. ' +
      'Pass several project ids to answer cross-project questions such as "what does ' +
      'this agency always require of us?". Queries may be Thai or English — the server ' +
      'segments Thai itself. Every result carries a citable flag: passages marked ' +
      'citable=false came from a vision caption or a document with a corrupt font map, ' +
      'so they may inform an answer but must never be quoted verbatim.',
    inputSchema: {
      project_ids: z.array(z.string().uuid()).min(1).max(5),
      query: z.string().min(1),
      limit: z.number().int().min(1).max(20).default(8),
    },
  },
  async ({ project_ids, query, limit }) => {
    const seg = segment(query)

    /*
      `karant_search`, NOT `search_chunks` directly.

      They return the same columns, and the difference is the whole point: 0032
      asserts that every project id in one call resolves to a SINGLE client, and
      that the number resolved equals the number asked for. Calling
      `search_chunks` skipped both.

      RLS still scoped results to projects this token may see, so nothing leaked
      — but a token that can see two clients could search across them in one
      call, and an id it could NOT see was silently dropped rather than refused,
      so the caller got a narrower answer than it asked for and no way to know.
      The web app went through `karant_search` from the day it was written; this
      server did not, which is exactly the kind of gap a second code path opens.
    */
    const { data, error } = await db.rpc('karant_search', {
      p_project_ids: project_ids,
      p_query_seg: seg,
      p_embedding: null, // v0: lexical only
      p_limit: limit,
    })
    if (error) return fail(`Search failed: ${error.message}`)

    // Coverage travels with every result set, so an answer built on a partial
    // corpus carries the caveat even when the model skipped the gate.
    const warnings = []
    for (const pid of project_ids) {
      const { data: cov } = await db.rpc('check_coverage', { p_project_id: pid })
      const c = cov?.[0]
      // Warn on ANY reason other than 'ok' — not just !ready.
      // check_coverage() returns ready=TRUE when critical_total = 0, i.e. when
      // nothing that could answer a contract question was ever uploaded. That
      // is the exact case the gate exists to catch, and testing !ready alone
      // sails straight past it.
      if (c && c.reason !== 'ok') {
        const detail =
          c.reason === 'no_commercial_documents_uploaded'
            ? ' — no SOW, contract, TOR or cost sheet has been uploaded at all. ' +
              'Refuse commercial questions and say which types are absent.'
            : c.missing_files?.length
              ? ` — missing: ${c.missing_files.join(', ')}`
              : ''
        warnings.push(`⚠ project ${pid}: ${c.reason}${detail}`)
      }
      if (c?.fragments?.length) {
        warnings.push(`⚠ project ${pid}: partial documents — ${c.fragments.join(' · ')}`)
      }
    }

    if (!data?.length) {
      return text(
        [
          `No passages matched "${query}".`,
          `(segmented as: ${seg})`,
          '',
          'This means the corpus does not contain it — NOT that the answer is "no".',
          ...warnings,
        ].join('\n'),
      )
    }

    const blocks = data.map((r, i) => {
      const a = r.anchor ?? {}
      let where
      switch (r.anchor_kind) {
        case 'pdf_ocr':
        case 'pdf_text':
          where = `p. ${a.page_label ?? r.page_index}` +
            (r.anchor_kind === 'pdf_ocr' ? ' (OCR)' : '')
          break
        case 'ooxml_docx':
          where = `para ${a.paragraph_index}` + (a.clause ? ` · clause ${a.clause}` : '')
          break
        case 'xlsx':
          where = `${a.sheet_name} ${a.cell_range}`
          break
        case 'manual':
          where = `noted by ${a.author ?? 'unknown'} · ${a.written_at ?? ''}`
          break
        default:
          where = r.anchor_kind
      }
      const flag = r.citable
        ? ''
        : `\n  ⚠ NOT QUOTABLE (${r.quality_flag ?? 'derived'}) — use for context only`
      return (
        `[S${i + 1}] ${r.filename} · ${where}${flag}\n` +
        `${r.text}\n` +
        `  ↳ chunk_id=${r.chunk_id} doc=${r.document_id} type=${r.doc_type}`
      )
    })

    return text([...warnings, warnings.length ? '' : null, ...blocks].filter(Boolean).join('\n\n'))
  },
)

// --- decisions -------------------------------------------------------------

server.registerTool(
  'karant_get_decisions',
  {
    title: 'Past architecture decisions',
    description:
      'Return accepted decision records (ADRs) for a project, newest first. Use before ' +
      'proposing an architectural approach: these are constraints the team already ' +
      'settled, with the reasoning. Do not re-litigate one without saying you are doing ' +
      'so. A decision with superseded_by set is history, not current guidance.',
    inputSchema: {
      project_id: z.string().uuid(),
      search: z.string().optional(),
    },
  },
  async ({ project_id, search }) => {
    let q = db
      .from('decisions')
      .select('display_no, slug, question, outcome, rationale, status, valid_from, resolved_at')
      .eq('project_id', project_id)
      .eq('status', 'accepted')
      .is('superseded_by', null)
      .order('resolved_at', { ascending: false })
      .limit(20)
    if (search) q = q.ilike('question', `%${nfc(search)}%`)

    const { data, error } = await q
    if (error) return fail(`Query failed: ${error.message}`)
    if (!data?.length) return text('No accepted decisions recorded for this project yet.')

    return text(
      data
        .map(
          (d) =>
            `ADR-${String(d.display_no).padStart(4, '0')} — ${d.slug}` +
            `  (decided ${d.resolved_at?.slice(0, 10) ?? '—'})\n` +
            `  Question: ${d.question}\n` +
            `  Outcome: ${d.outcome}\n` +
            `  Rationale: ${d.rationale}`,
        )
        .join('\n\n'),
    )
  },
)

// --- document detail -------------------------------------------------------

server.registerTool(
  'karant_get_document',
  {
    title: 'Read a document',
    description:
      'Return a document\'s metadata and its passages in order. Use after karant_search ' +
      'when you need surrounding context rather than isolated matches. Check ' +
      'is_fragment: a fragment is part of a larger file, so anything absent from it may ' +
      'exist in the part that was never uploaded.',
    inputSchema: {
      document_id: z.string().uuid(),
      from_ordinal: z.number().int().min(1).default(1),
      limit: z.number().int().min(1).max(50).default(20),
    },
  },
  async ({ document_id, from_ordinal, limit }) => {
    const { data: doc, error: de } = await db
      .from('documents')
      .select('filename, doc_type, status, page_count, is_fragment, fragment_note, ' +
              'extraction_confidence, thai_glyph_corrupt, source_type')
      .eq('id', document_id)
      .single()
    if (de) return fail(`Document not found or not visible: ${de.message}`)

    const { data: chunks, error: ce } = await db
      .from('chunks')
      .select('ordinal, text, page_index, citable, quality_flag')
      .eq('document_id', document_id)
      .gte('ordinal', from_ordinal)
      .order('ordinal')
      .limit(limit)
    if (ce) return fail(`Query failed: ${ce.message}`)

    const head = [
      `${doc.filename}  ·  ${doc.doc_type}  ·  ${doc.status}`,
      doc.page_count ? `${doc.page_count} pages` : null,
      doc.extraction_confidence != null
        ? `Extraction confidence: ${(doc.extraction_confidence * 100).toFixed(0)}%`
        : null,
      doc.is_fragment ? `⚠ FRAGMENT — ${doc.fragment_note ?? 'partial document'}` : null,
      doc.thai_glyph_corrupt
        ? '⚠ The Thai font in this file is corrupt — some text is readable but MUST NOT be quoted verbatim'
        : null,
    ].filter(Boolean)

    const body = (chunks ?? []).map(
      (c) =>
        `[${c.ordinal}]${c.page_index ? ` p. ${c.page_index}` : ''}` +
        `${c.citable ? '' : ' ⚠ do not quote'}\n${c.text}`,
    )

    return text([head.join('\n'), '', ...body].join('\n\n'))
  },
)

// --- write back ------------------------------------------------------------

server.registerTool(
  'karant_add_note',
  {
    title: 'Save a note to the project',
    description:
      'Record something learned that is not written in any delivered document — a client ' +
      'habit, a gotcha, why an approach was abandoned. This is the highest-value and ' +
      'cheapest input the system takes: no extraction, no OCR, perfect provenance. ' +
      'Ask the user before saving; do not record notes unprompted.',
    inputSchema: {
      project_id: z.string().uuid(),
      subject: z.string().min(3).max(200),
      body: z.string().min(10),
      tags: z.array(z.string()).max(10).default([]),
    },
  },
  async ({ project_id, subject, body, tags }) => {
    const { data: proj, error: pe } = await db
      .from('projects').select('org_id, name').eq('id', project_id).single()
    if (pe) return fail(`Project not visible: ${pe.message}`)

    const { data: doc, error } = await db
      .from('documents')
      .insert({
        org_id: proj.org_id,
        project_id,
        source_type: 'manual',
        filename: nfc(subject),
        title: nfc(subject),
        doc_type: 'note',
        tags,
        // 'chunked', not 'pending': a manual note has no bytes to fetch and
        // nothing to extract, so it enters the pipeline at the embed step.
        status: 'chunked',
      })
      .select('id')
      .single()
    if (error) return fail(`Save failed: ${error.message}`)

    // The note text IS the content. It has to be persisted here — there is no
    // R2 object and no extractor pass that would ever supply it later.
    const noteText = nfc(body)

    /*
      THROUGH `write_document_chunks`, NOT `from('chunks').insert(...)`.

      ---------------------------------------------------------------------------
      MEASURED 2026-08-04: THIS TOOL HAD NEVER ONCE WORKED
      ---------------------------------------------------------------------------

      The direct insert failed with `permission denied for table chunks`, and it
      always would have: `0008_least_privilege` leaves `authenticated` with
      SELECT and nothing else on that table. Postgres refuses at the GRANT, before
      any policy is consulted, so no amount of being the right user helps.

      That is the design, not a gap. Writes go through SECURITY DEFINER routines
      that restate what the policies would enforce — `write_document_chunks` is
      the one the ingest path and `recalibrate` already use, so a note now lands
      by exactly the route every other chunk does.

      It brings checks a hand-rolled insert did not have, and both matter here:
      it REJECTS a chunk whose declared `char_length` disagrees with Postgres's
      own count, and it REJECTS Thai text whose `text_seg` carries no word
      boundaries — the failure that otherwise yields one lexeme and `ts_rank` 0
      forever, silently.
    */
    const { error: ce } = await db.rpc('write_document_chunks', {
      p_document_id: doc.id,
      p_chunks: [
        {
          ordinal: 1,
          text: noteText,
          // Same segmenter as ingest. Without it the lexical leg is dead for
          // this chunk alone — the worst kind of partial failure, because
          // everything else keeps working.
          text_seg: segment(noteText),
          lang: hasThai(noteText) ? 'th' : 'en',
          anchor_kind: 'manual',
          anchor: { kind: 'manual', written_at: new Date().toISOString().slice(0, 10) },
          citable: true,
          quality_flag: 'clean',
          // Codepoints, not UTF-16 units — must agree with Postgres char_length().
          char_length: Array.from(noteText).length,
        },
      ],
      p_extractor: 'manual-note',
      p_extractor_version: 'mcp-v0',
      /*
        `chunked`, not `embedded`: the note is findable lexically the moment it
        lands, and joins dense search when the embedder reaches it. Claiming
        `embedded` would tell the coverage gate a vector exists when none does.
      */
      p_status: 'chunked',
    })

    if (ce) {
      // Never leave a documents row whose content was silently dropped: it would
      // count towards coverage and answer as an empty source.
      await db.from('documents').delete().eq('id', doc.id)
      return fail(`Save failed while writing the note body: ${ce.message}`)
    }

    return text(
      `Saved to project ${proj.name}\n` +
      `document_id: ${doc.id}\n` +
      `Subject: ${subject}\n` +
      `Length: ${Array.from(noteText).length} characters\n\n` +
      `Findable immediately by lexical search · it joins dense search once the worker embeds it`,
    )
  },
)


// --- the factory -----------------------------------------------------------
//
// Four READ-ONLY tools. Nothing here starts a run, opens a gate, or spends a
// penny, and that is a decision rather than an omission: gates exist so a
// person presses them, and an assistant that could press them would route
// around the one property the Software Factory is built on.
//
// They inherit RLS and the agent cage untouched, so a junior's client sees a
// junior's runs — the same narrowing every other tool here gets for free.

server.registerTool(
  'karant_list_runs',
  {
    title: 'What is on the factory floor',
    description:
      'List Software Factory runs and the gate each one is waiting at. Call this when the ' +
      'user asks what is in progress, what is waiting on them, or what a project has ' +
      'produced. NOTHING ADVANCES ON ITS OWN — a run sits at its gate until a person ' +
      'presses Continue in Karant, and this tool cannot press it.',
    inputSchema: {
      state: z
        .enum(['live', 'finished', 'all'])
        .optional()
        .describe('Default `live` — queued, running or waiting. `finished` is done/failed.'),
    },
  },
  async ({ state }) => {
    const wanted = state ?? 'live'
    const live = ['queued', 'running', 'blocked_ask']

    let q = db
      .from('runs')
      .select('id, status, workflow_row, prompt, spend_usd, budget_usd, created_at, projects(name)')
      .order('last_event_at', { ascending: false })
      .limit(40)
    if (wanted === 'live') q = q.in('status', live)
    if (wanted === 'finished') q = q.not('status', 'in', `(${live.join(',')})`)

    const { data, error } = await q
    if (error) return fail(`Query failed: ${error.message}`)
    if (!data?.length) {
      return text(
        wanted === 'live'
          ? 'Nothing is on the floor. That is an absence of RUNS, not an absence of work — ' +
            'a run starts from a project in Karant.'
          : 'No finished runs.',
      )
    }

    /* The gate is the LATEST row, never max(stage): a run sent back from a
       failed Validate is at 3, not still at the furthest gate it reached. */
    const ids = data.map((r) => r.id)
    const { data: gates } = await db
      .from('run_gates')
      .select('run_id, stage')
      .in('run_id', ids)
      .order('id', { ascending: false })
    const gateOf = new Map()
    for (const g of gates ?? []) if (!gateOf.has(g.run_id)) gateOf.set(g.run_id, g.stage)

    const NAMES = ['draft', 'review', 'prebuild', 'build', 'validate', 'release', 'document', 'monitor']
    const lines = data.map((r) => {
      const stage = gateOf.get(r.id) ?? 1
      return (
        `${r.id}\n` +
        `  ${r.projects?.name ?? '—'} · ${r.workflow_row ?? 'no line'} · ${r.status}\n` +
        `  gate ${stage}/8 ${NAMES[stage - 1] ?? '?'} · $${Number(r.spend_usd ?? 0).toFixed(4)} of $${Number(r.budget_usd ?? 0).toFixed(2)}\n` +
        `  ${nfc(String(r.prompt ?? '')).slice(0, 160)}`
      )
    })
    return text(`${data.length} run(s)\n\n${lines.join('\n\n')}`)
  },
)

server.registerTool(
  'karant_list_requirements',
  {
    title: 'Clause to requirement to test, for one run',
    description:
      'For a Software Factory run: what the client documents OBLIGE, quoted verbatim with ' +
      'the file each quote came from, and the acceptance test written for each. This is the ' +
      'chain an acceptance review asks for. A requirement with no test is a GAP and is ' +
      'reported as one — never omit those when summarising.',
    inputSchema: {
      run_id: z.string().uuid().describe('From karant_list_runs.'),
    },
  },
  async ({ run_id }) => {
    const { data: reqs, error } = await db
      .from('run_requirements')
      .select('id, ref, title, quote, area, citations')
      .eq('run_id', run_id)
      .order('id')
    if (error) return fail(`Query failed: ${error.message}`)
    if (!reqs?.length) {
      return text(
        'No requirements were traced for this run. That is an absence of EVIDENCE, not an ' +
          'absence of obligation — the documents that would state them may not be indexed.',
      )
    }

    const { data: tests } = await db
      .from('run_tests')
      .select('requirement_id, ref, title, expected, result')
      .eq('run_id', run_id)
      .order('id')
    const forReq = new Map()
    for (const t of tests ?? []) {
      forReq.set(t.requirement_id, [...(forReq.get(t.requirement_id) ?? []), t])
    }

    let uncovered = 0
    const blocks = reqs.map((r) => {
      const mine = forReq.get(r.id) ?? []
      if (!mine.length) uncovered++
      const src = Array.isArray(r.citations) ? r.citations[0] : null
      return (
        `${r.ref} — ${r.title}${r.area ? ` [${r.area}]` : ''}\n` +
        `  source: ${src?.filename ?? 'unknown'}${typeof src?.page === 'number' ? `, page ${src.page + 1}` : ''}\n` +
        /* Verbatim, in its own language. A translated quote cannot be matched
           against the file on disk, and cite.ts would drop it anyway. */
        `  quote: ${nfc(String(r.quote))}\n` +
        (mine.length
          ? mine.map((t) => `  ${t.ref} [${t.result}] ${t.title}\n    expected: ${t.expected ?? ''}`).join('\n')
          : '  NO TEST — nobody has proposed a way to demonstrate this obligation')
      )
    })

    return text(
      `${reqs.length} requirement(s), ${tests?.length ?? 0} test(s), ${uncovered} with no test.\n\n` +
        `${blocks.join('\n\n')}\n\n` +
        'Every quote above is verbatim from a file the client supplied. Reproduce it exactly ' +
        'and never translate it.',
    )
  },
)

server.registerTool(
  'karant_get_test_results',
  {
    title: 'Which tests have actually been run, and by what',
    description:
      'Verdicts for a run\'s acceptance tests, naming the machine that reported each one. ' +
      'KARANT DOES NOT EXECUTE ANYTHING: a verdict of `not_run` means nothing has run it, and ' +
      'a pass means a runner outside Karant reported a pass. Never describe a passing suite ' +
      'as proof the software is correct, or that a contract clause is satisfied.',
    inputSchema: {
      run_id: z.string().uuid().describe('From karant_list_runs.'),
    },
  },
  async ({ run_id }) => {
    const { data, error } = await db
      .from('run_tests')
      .select('ref, title, result, ran_at, ran_by, output_excerpt')
      .eq('run_id', run_id)
      .order('id')
    if (error) return fail(`Query failed: ${error.message}`)
    if (!data?.length) return text('This run has no acceptance tests.')

    const counts = data.reduce((acc, t) => ({ ...acc, [t.result]: (acc[t.result] ?? 0) + 1 }), {})
    const summary = Object.entries(counts)
      .map(([k, n]) => `${n} ${k}`)
      .join(' · ')

    const lines = data.map(
      (t) =>
        `${t.ref} [${t.result}] ${t.title}` +
        (t.ran_by ? `\n  reported by ${t.ran_by}${t.ran_at ? ` at ${t.ran_at}` : ''}` : '') +
        (t.output_excerpt ? `\n  ${String(t.output_excerpt).slice(0, 200)}` : ''),
    )

    const nothingRan = data.every((t) => t.result === 'not_run')
    return text(
      `${data.length} test(s): ${summary}\n\n${lines.join('\n')}\n\n` +
        (nothingRan
          ? 'NONE of these have been run. Karant wrote them and cannot execute them — a person ' +
            'or a runner outside Karant has to. Do not report them as evidence of anything working.'
          : 'A verdict above was reported by the machine named beside it. Karant did not run it ' +
            'and cannot verify what that machine reported.'),
    )
  },
)

server.registerTool(
  'karant_find_precedent',
  {
    title: 'Has this question been decided before',
    description:
      'Search past decisions across this client for one already made about a similar question. ' +
      'Call this BEFORE proposing an approach: a decision the team already took, and the reason ' +
      'they took it, outranks a fresh suggestion. Returns nothing when there is no precedent, ' +
      'which is an answer — not a reason to invent one.',
    inputSchema: {
      question: z.string().min(3).describe('The decision being faced, in plain words.'),
      limit: z.number().int().min(1).max(20).optional(),
    },
  },
  async ({ question, limit }) => {
    /* `decisions_question_trgm` is a FUZZY CANDIDATE index and nothing more:
       pg_trgm cannot tell Thai tone marks apart — similarity('ค่า','ค้า') is
       1.0, and those are different words. So this proposes candidates for a
       person to read; it never claims a match. */
    const { data, error } = await db
      .from('decisions')
      .select('id, question, decision, rationale, decided_at, project_id')
      .ilike('question', `%${nfc(question).slice(0, 60)}%`)
      .order('decided_at', { ascending: false })
      .limit(limit ?? 5)

    if (error) return fail(`Query failed: ${error.message}`)
    if (!data?.length) {
      return text(
        `No past decision matches "${question}".\n\n` +
          'That is an absence of PRECEDENT, not permission to invent one. Say plainly that the ' +
          'team has not decided this before, and put the choice to a person.',
      )
    }

    const lines = data.map(
      (d) =>
        `${d.decided_at ?? 'undated'}\n` +
        `  Q: ${nfc(String(d.question))}\n` +
        `  A: ${nfc(String(d.decision ?? ''))}\n` +
        (d.rationale ? `  why: ${nfc(String(d.rationale)).slice(0, 300)}` : ''),
    )
    return text(
      `${data.length} possible precedent(s), newest first.\n\n${lines.join('\n\n')}\n\n` +
        'Matched by text similarity, which cannot tell Thai tone marks apart — read them before ' +
        'relying on one.',
    )
  },
)

// --- the decision surface --------------------------------------------------
//
// SPIKE (2026-09-03, branch change/mcp-asks-surface) — DRAFTED, NOT REVIEWED.
//
// The READ half only. This tool reports what is waiting on the caller and
// where to go to answer it. It cannot answer, approve, or decide anything —
// that would be a posture change to the read-only doctrine above, and it is
// laid out for a ruling in docs/spec/MCP-ANSWER-SURFACE.md rather than built.
//
// SCOPE, stated so nobody mistakes this for attention.ts: the ONE definition
// of "waiting on you" is `src/lib/workflow/attention.ts`, which derives three
// waiting reasons — ask, gate, decision. The last two need the station/decision
// vocabulary in `src/lib/factory/v2-model.ts`, TypeScript this plain-Node
// server cannot import, and a copy here would drift (a CHECK constraint with
// no prose behind it, in reverse). So this tool reports the ASK reason —
// the one attention.ts says "wins" because it is the one thing only a person
// can clear — from the `asks` table directly, plus the runs sitting in
// `blocked_ask`. Decision- and gate-waits are named as NOT COVERED in the
// output, never silently omitted: an empty list that means "no asks" must not
// read as "nothing is waiting".

/*
  The URL a person opens to answer. The MCP server has no idea where the web
  app is deployed — Supabase's URL is not it — so the base is an optional env
  var and the fallback is the app-relative path, labelled as such.
*/
const APP_BASE = (process.env.KARANT_APP_URL ?? '').trim().replace(/\/$/, '')
const appUrl = (path) => (APP_BASE ? `${APP_BASE}${path}` : `${path}  (path in Karant — set KARANT_APP_URL for a full link)`)

server.registerTool(
  'karant_list_pending_decisions',
  {
    title: 'What is waiting on you',
    description:
      'List the open asks — questions a running workflow stopped to put to a person — ' +
      'visible to this user: what each run is asking, why it stopped, since when, the ' +
      'deadline it expires at, and the URL in Karant where a person answers it. ' +
      'THIS TOOL CANNOT ANSWER AN ASK, and no tool here can: an ask is cleared by a ' +
      'person in Karant, on purpose. When the user asks "what is waiting on me", call ' +
      'this; when they want to answer one, give them the URL. An empty result means no ' +
      'OPEN ASKS — a run can also wait at a gate or a station decision, which this ' +
      'tool does not see; the workflow pages in Karant show those.',
    inputSchema: {},
  },
  async () => {
    /*
      RLS scopes this to the caller's org (`sel on asks … is_org_member`), and
      `karant_whoami` reports whether they may ANSWER (`can_answer_asks`) —
      seeing an ask and being permitted to answer it are different facts, and
      this tool reports the first without implying the second.
    */
    const { data: asks, error } = await db
      .from('asks')
      .select('id, run_id, project_id, reason, decision_point, headline, options, recommended_option_id, deadline, created_at')
      .eq('state', 'open')
      .order('created_at', { ascending: true }) // waiting longest first
      .limit(40)
    if (error) return fail(`Query failed: ${error.message}`)

    if (!asks?.length) {
      return text(
        'No open asks. That means no run has a QUESTION waiting on a person — a run can ' +
        'still be waiting at a gate or a station decision, which this tool does not see. ' +
        'karant_list_runs shows what is live; the workflow pages in Karant show where ' +
        'each run actually stands.',
      )
    }

    /* Names for the ids, so the reader is not handed bare UUIDs. Both reads
       are best-effort: an ask whose run or project cannot be resolved still
       lists, with the id, rather than being dropped. */
    const runIds = [...new Set(asks.map((a) => a.run_id))]
    const projIds = [...new Set(asks.map((a) => a.project_id))]
    const [{ data: runs }, { data: projs }] = await Promise.all([
      db.from('runs').select('id, workflow_row, output_name, status, prompt').in('id', runIds),
      db.from('projects').select('id, name').in('id', projIds),
    ])
    const runOf = new Map((runs ?? []).map((r) => [r.id, r]))
    const projOf = new Map((projs ?? []).map((p) => [p.id, p]))

    const blocks = asks.map((a) => {
      const r = runOf.get(a.run_id)
      const p = projOf.get(a.project_id)
      const opts = Array.isArray(a.options) ? a.options : []
      const optLines = opts.map((o) => {
        const id = o?.id ?? o?.option_id ?? '?'
        const label = o?.label ?? o?.title ?? JSON.stringify(o).slice(0, 80)
        const rec = a.recommended_option_id && id === a.recommended_option_id ? '  ← recommended' : ''
        return `    · [${id}] ${nfc(String(label))}${rec}`
      })
      return (
        `⏳ ${nfc(String(a.headline))}\n` +
        `  project: ${p?.name ?? a.project_id}` +
        ` · run: ${r?.output_name ?? r?.workflow_row ?? a.run_id}${r?.status ? ` (${r.status})` : ''}\n` +
        `  reason: ${a.reason}` +
        (a.decision_point ? ` · decision point: ${a.decision_point}` : '') + '\n' +
        `  waiting since: ${a.created_at} · expires: ${a.deadline}` +
        ' — on expiry the run is ABANDONED, never auto-answered\n' +
        (optLines.length ? `  options:\n${optLines.join('\n')}\n` : '') +
        `  answer it here: ${appUrl(`/projects/${a.project_id}/workflows/${a.run_id}`)}`
      )
    })

    return text(
      `${asks.length} open ask(s), waiting longest first. Each one has STOPPED its run ` +
      `until a person answers in Karant — nothing here can answer for them.\n\n` +
      blocks.join('\n\n'),
    )
  },
)

// ===========================================================================
// PROMPTS
// ===========================================================================
//
// A prompt is a message TEMPLATE the client offers a person — `/karant:name` in
// Claude Code. It is not a tool: it executes nothing, reaches no database, and
// can do nothing the eleven tools above cannot already do.
//
// ---------------------------------------------------------------------------
// SO WHY HAVE THEM
// ---------------------------------------------------------------------------
//
// Because the ORDER the tools are called in is the product, and nothing in the
// tool surface enforces it. `karant_check_coverage` runs before retrieval on
// purpose — a system that searches first and checks second will always find a
// reason to answer — but a client is free to skip straight to `karant_search`,
// find three plausible passages, and write a confident paragraph. Every tool
// behaved. The answer is still the failure this product exists to prevent.
//
// A prompt is where that order is written down, once, in the place a person
// actually starts from.
//
// ---------------------------------------------------------------------------
// NONE OF THEM CAN OPEN A GATE
// ---------------------------------------------------------------------------
//
// Same rule as the tools, for the same reason: gates exist so that a PERSON
// presses them, and a slash command that opened one would route around the only
// property the Software Factory is built on. There is no tool to start a run,
// so there is nothing for a prompt to ask for — but `mcp-checks` asserts the
// prompt surface as a SET anyway, so adding one becomes a decision somebody
// argues rather than a line somebody slips in.
//
// Each body carries the honesty rules with it. A person reading an answer in
// Claude Desktop cannot see CLAUDE.md, and the model producing it will not have
// read this file.

const PROJECT_ARG =
  'Optional. A project name or fragment. Names are Thai and rarely typed ' +
  'exactly, so anything close is fine — the model resolves it first.'

server.registerPrompt(
  'answer_from_corpus',
  {
    title: 'Answer from the documents, or say what is missing',
    description:
      'Ask a question and get an answer that resolves to a clause in a real file — or a ' +
      'plain statement that no document in scope says it. Runs the coverage gate first.',
    argsSchema: { question: z.string().min(1), project: z.string().optional() },
  },
  ({ question, project }) => ({
    messages: [
      {
        role: 'user',
        content: {
          type: 'text',
          text:
            `Answer this question from our client's documents:\n\n${question}\n\n` +
            (project ? `Limit it to the project matching: ${project}\n\n` : '') +
            'Work in this order, and do not skip step 1.\n\n' +
            '1. karant_check_coverage. The gate runs BEFORE retrieval on purpose: a system\n' +
            '   that searches first and checks second will always find a reason to answer.\n' +
            '2. karant_search for the passages. If the project was named loosely, resolve it\n' +
            '   with karant_list_projects first.\n' +
            '3. karant_get_document when a snippet is ambiguous and you need it in order.\n\n' +
            'Then give exactly one of three answers, never a fourth:\n\n' +
            '  ANSWERED  The documents state it. Quote the clause VERBATIM, in the language\n' +
            '            of the document, and name the file and page.\n' +
            '  SILENT    Relevant documents are indexed and do not address it. Say so.\n' +
            '  ABSENT    What would answer this was never uploaded. NAME the file missing.\n\n' +
            'Never translate a quotation. A translated quote cannot be matched against the\n' +
            'file it came from, so it stops being evidence. Translate your own prose if the\n' +
            'reader wants that; reproduce the clause exactly.\n\n' +
            'Reporting absence of a CLAUSE as absence of an OBLIGATION is the worst output\n' +
            'this product can produce. If the documents impose no duty, say the documents\n' +
            'are silent — not that there is no duty.',
        },
      },
    ],
  }),
)

server.registerPrompt(
  'what_is_missing',
  {
    title: 'What would we need before we could answer this?',
    description:
      'Run the coverage gate and report which documents are absent, without answering the ' +
      'question. Use before promising a client an answer.',
    argsSchema: { question: z.string().min(1), project: z.string().optional() },
  },
  ({ question, project }) => ({
    messages: [
      {
        role: 'user',
        content: {
          type: 'text',
          text:
            `Do NOT answer this question. Find out whether it CAN be answered:\n\n${question}\n\n` +
            (project ? `Project: ${project}\n\n` : '') +
            'Call karant_check_coverage, and report:\n\n' +
            '  · what the gate found, and what it did not\n' +
            '  · the specific files that would answer this and are not in the corpus —\n' +
            '    by name, so somebody can go and look for them\n' +
            '  · whether the corpus is silent (indexed and says nothing) or absent\n' +
            '    (nothing relevant was ever uploaded). Those are different problems with\n' +
            '    different owners.\n\n' +
            'If the gate says the question is answerable, say so and stop. Someone asked what\n' +
            'is missing, not for the answer.',
        },
      },
    ],
  }),
)

server.registerPrompt(
  'prior_decision',
  {
    title: 'Has the team already decided this?',
    description:
      'Search recorded decisions and precedent before re-deciding something. Reports the ' +
      'reason given at the time, not just the outcome.',
    argsSchema: { question: z.string().min(1) },
  },
  ({ question }) => ({
    messages: [
      {
        role: 'user',
        content: {
          type: 'text',
          text:
            `Before anyone decides this again, find out whether it was already decided:\n\n${question}\n\n` +
            'Call karant_find_precedent, then karant_get_decisions if you need the fuller\n' +
            'record. Report the decision AND the reason given at the time — a decision\n' +
            'without its rationale cannot be reconsidered, only obeyed or ignored.\n\n' +
            'Precedent is matched by text similarity, and trigram similarity CANNOT tell\n' +
            'Thai tone marks apart: `ค่า` (cost) and `ค้า` (trade) score identically. Read\n' +
            'each candidate before relying on it.\n\n' +
            'If nothing matches, say the team has not decided this before and put the choice\n' +
            'to a person. An absence of precedent is not permission to invent one.',
        },
      },
    ],
  }),
)

server.registerPrompt(
  'trace_requirement',
  {
    title: 'Clause to requirement to test, for one run',
    description:
      'Show what a factory run claims to build, traced back to the clause each requirement ' +
      'came from, with every quotation verbatim.',
    argsSchema: { run: z.string().min(1) },
  },
  ({ run }) => ({
    messages: [
      {
        role: 'user',
        content: {
          type: 'text',
          text:
            `Trace the requirements for this run: ${run}\n\n` +
            'Use karant_list_runs to resolve it if that is not an id, then\n' +
            'karant_list_requirements.\n\n' +
            'For each requirement, show the chain: the clause it came from (quoted exactly,\n' +
            'with its file), the requirement derived from it, and the tests attached.\n\n' +
            'Then say plainly which requirements are traced to a clause and which are\n' +
            'PROPOSED — a requirement nobody can point to a clause for is our suggestion,\n' +
            'not the client\'s obligation, and typesetting the two the same way is how a\n' +
            'suggestion becomes something somebody invoices for.',
        },
      },
    ],
  }),
)

server.registerPrompt(
  'test_status',
  {
    title: 'Which tests have actually run, and where',
    description:
      'Report test results for a run, naming the machine and commit behind each verdict, ' +
      'and stating plainly what a pass does and does not prove.',
    argsSchema: { run: z.string().min(1) },
  },
  ({ run }) => ({
    messages: [
      {
        role: 'user',
        content: {
          type: 'text',
          text:
            `Report the test results for this run: ${run}\n\n` +
            'Call karant_get_test_results.\n\n' +
            'Karant executes nothing. Anything that ran, ran on a runner Karant does not\n' +
            'control and cannot audit, so every verdict is a REPORT and must be attributed:\n' +
            'name the machine, the commit and the time.\n\n' +
            'Say "not_run" as what it is — nobody has run it — never as a neutral state.\n\n' +
            'And be exact about what a pass proves. It proves THOSE TESTS PASSED. It does\n' +
            'not prove the software is correct, and it does not prove the TOR is satisfied.\n' +
            'Whether a test faithfully tests the clause it was derived from is a human\n' +
            'judgement nobody has made yet.\n\n' +
            /*
              The banned phrase appears below as the thing NOT to write — the same
              construction CLAUDE.md uses in its own table. Removing it would leave
              the instruction without the counter-example that makes it land.
            */
            'Write "14 of 14 passed on runner hq-01, commit a3f2c91" — never "all tests pass".', // guard-allow:no-overclaim
        },
      },
    ],
  }),
)

server.registerPrompt(
  'orient_project',
  {
    title: 'Bring me up to speed on a project',
    description:
      'What this project is, what is indexed, what is missing, and what has already been ' +
      'decided. For picking up work somebody else started.',
    argsSchema: { project: z.string().optional() },
  },
  ({ project }) => ({
    messages: [
      {
        role: 'user',
        content: {
          type: 'text',
          text:
            (project
              ? `Bring me up to speed on the project matching: ${project}\n\n`
              : 'Bring me up to speed on what I can reach here.\n\n') +
            'Call karant_whoami and karant_list_projects first. What you can see is narrowed\n' +
            'by role and clearance, so an empty result may mean "not permitted" rather than\n' +
            '"not there" — and saying the second when the first is true is a lie a person\n' +
            'will act on. Report which it is.\n\n' +
            'Then cover: how much of the corpus is indexed, what karant_get_decisions already\n' +
            'records, and what is on the factory floor via karant_list_runs.\n\n' +
            'Finish with what you could NOT establish. A briefing that only contains what was\n' +
            'easy to find reads exactly like a complete one.',
        },
      },
    ],
  }),
)

return server
}
