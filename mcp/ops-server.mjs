#!/usr/bin/env node
/*
  OPERATOR MCP — the routes-table doors, wire-reachable for ANY engine.

  NOT the product server. mcp/index.mjs is client-facing and read-only by
  covenant ("no tool may open a gate"); this one is the OPERATOR's — it
  wraps the CLIs in docs/agents/routes.md so a Codex/Cursor/body session
  gets the same forced doors this repo's own agent uses, instead of
  improvising its own Telegram or DB call. Selection determinism for every
  engine: the tool IS the route, and each result names it.

  Credentials come from the ENVIRONMENT (run under doppler):
    OPS_LOG_DB_URL or OPS_REST_URL+OPS_REST_KEY  -> the record
    TELEGRAM_BOT_TOKEN + TELEGRAM_ANAK_CHAT_ID   -> asks/notify
  A tool whose credentials are absent REFUSES with the variable name —
  never a silent empty success.
*/
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { execFileSync } from 'node:child_process'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const run = (script, args) => {
  try {
    const out = execFileSync('node', [resolve(REPO, script), ...args],
      { cwd: REPO, encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'pipe'] })
    return { ok: true, out: out.trim() }
  } catch (e) {
    return { ok: false, out: `${(e.stdout ?? '').toString().trim()}\n${(e.stderr ?? '').toString().trim()}`.trim() || e.message }
  }
}
const text = (route, r) => ({ content: [{ type: 'text', text: `[route: ${route}] ${r.ok ? '' : 'REFUSED/FAILED — '}${r.out}` }], isError: !r.ok })

const server = new McpServer({ name: 'karant-ops', version: '0.1.0' })

server.registerTool('ops_record_read', {
  title: 'Read the shared record',
  description: 'THE door for reading the ops record (routes.md). Returns rows after a sequence number.',
  inputSchema: { after: z.number().int().default(0), limit: z.number().int().max(500).default(50) },
}, async ({ after, limit }) => text('scripts/record.mjs read', run('scripts/record.mjs', ['read', '--after', String(after), '--limit', String(limit)])))

server.registerTool('ops_record_append', {
  title: 'Append to the shared record',
  description: 'THE door for writing the ops record. Append-only; idempotent by event id.',
  inputSchema: {
    kind: z.string(), channel: z.string(), actor: z.string(), trust: z.string(),
    recorded_body: z.string(), ref: z.string().optional(), payload: z.string().default('{}'),
  },
}, async (a) => text('scripts/record.mjs append', run('scripts/record.mjs',
  ['append', '--kind', a.kind, '--channel', a.channel, '--actor', a.actor, '--trust', a.trust,
   '--recorded-body', a.recorded_body, ...(a.ref ? ['--ref', a.ref] : []), '--payload', a.payload])))

server.registerTool('ops_ask_anak', {
  title: 'Put a decision card on Anak\'s phone',
  description: 'THE door for decisions (routes.md): a CSW card with tappable options + write-in. Returns the qid; the answer lands on the record as csw:<qid>. Format for the channel: short question, ≤4 short options.',
  inputSchema: { question: z.string().max(900), options: z.array(z.string().max(30)).min(2).max(4) },
}, async ({ question, options }) => text('scripts/tg-ask.mjs', run('scripts/tg-ask.mjs', [question, ...options])))

server.registerTool('ops_notify_anak', {
  title: 'Send Anak a message (no decision)',
  description: 'THE door for notifications. One message, no card. Use ops_ask_anak when an answer is needed.',
  inputSchema: { message: z.string().max(3500) },
}, async ({ message }) => text('scripts/tg-send.mjs', run('scripts/tg-send.mjs', [message])))

server.registerTool('ops_gap', {
  title: 'File a gap',
  description: 'THE door for capturing an absence (routes.md). kind=judged for a human\'s noticing, derived for structural findings.',
  inputSchema: { kind: z.enum(['judged', 'derived']), finding: z.string(), source: z.string().optional() },
}, async ({ kind, finding, source }) => text('scripts/gap.mjs', run('scripts/gap.mjs', [kind, finding, ...(source ? ['--source', source] : [])])))

server.registerTool('ops_exp_check', {
  title: 'Validate an experiment declaration',
  description: 'THE gate before any capability experiment runs: refuses an incomplete declaration (exit 1). Pass a repo-relative path under docs/experiments/.',
  inputSchema: { file: z.string().regex(/^docs\/experiments\/[\w.-]+\.md$/) },
}, async ({ file }) => text('scripts/exp-check.mjs', run('scripts/exp-check.mjs', [file])))

await server.connect(new StdioServerTransport())
console.error('karant-ops MCP up — 6 operator doors, results name their route')
