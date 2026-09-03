#!/usr/bin/env node
/**
 * Karant MCP server — remote entry (Streamable HTTP), port 3003.
 *
 * WHY THIS EXISTS. The Claude mobile app (and any "custom connector" client)
 * speaks only REMOTE MCP — a URL it POSTs to. It cannot spawn `node index.mjs`
 * the way Claude Code does. This file is the same server — buildServer() in
 * server.mjs, twelve READ-ONLY tools, six prompts, the same doctrine — behind
 * the SDK's StreamableHTTPServerTransport instead of stdio. No tool gains any
 * capability by arriving over HTTP: the credential is still KARANT_MCP_TOKEN
 * in this process's env, RLS still scopes every row, and nothing here can
 * open a gate or answer an ask.
 *
 * THE PATH IS THE ONLY LOCK, AND THAT IS A LOW RUNG — SAID OUT LOUD.
 * A Codespaces public port is world-reachable, so the MCP endpoint sits under
 * /mcp/<32 hex chars> — unguessable, printed once at startup (or pinned via
 * KARANT_MCP_HTTP_PATH so restarts keep the URL). Every other path answers
 * 404 with nothing in the body. URL-as-secret is a capability-test control,
 * not an auth system: whoever holds the URL holds the connection's read
 * access. Rotate by restarting without KARANT_MCP_HTTP_PATH (new random
 * path), revoke entirely by killing the process or revoking the connection
 * on /mcp in Karant — the heartbeat fails closed within one refresh.
 *
 * SESSIONS. One McpServer per MCP session (the transport is stateful; the
 * session id rides the mcp-session-id header). All sessions share the ONE
 * module-level credential in server.mjs — this server represents one Karant
 * connection, not many users.
 */

import { createServer } from 'node:http'
import { randomBytes, randomUUID } from 'node:crypto'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js'
import { buildServer } from './server.mjs'

const PORT = Number(process.env.KARANT_MCP_HTTP_PORT ?? 3003)

/* The secret segment. 32 hex chars = 128 bits; env pin wins so a restart can
   keep a URL a phone already holds. */
const SECRET = (process.env.KARANT_MCP_HTTP_PATH ?? '').trim().replace(/^\/?(mcp\/)?/, '') ||
  randomBytes(16).toString('hex')
const ENDPOINT = `/mcp/${SECRET}`

/** Live sessions: mcp-session-id → transport. */
const sessions = new Map()

async function readBody(req) {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw) return undefined
  try {
    return JSON.parse(raw)
  } catch {
    return raw // let the transport reject it with a proper JSON-RPC error
  }
}

const httpServer = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`)

  /* Anything that is not the secret endpoint answers a bare 404 — the same
     answer for a wrong path and a near-miss, so probing learns nothing. */
  if (url.pathname !== ENDPOINT) {
    res.writeHead(404).end()
    return
  }

  try {
    const sid = req.headers['mcp-session-id']

    if (typeof sid === 'string' && sessions.has(sid)) {
      await sessions.get(sid).handleRequest(req, res)
      return
    }

    /* A person checking the URL in a BROWSER lands here: GET, no session,
       Accept says text/html and not SSE. Answer a plain 200 so "is it up?"
       is answerable by eye. ONLY for browsers — the streamable-HTTP spec says
       a GET MUST get an SSE stream or a 405, and claude.ai's add-connector
       flow "checks the URL" programmatically; a 200 text page to that checker
       is a spec violation that can fail the check. A non-browser GET falls
       through to the transport, which answers per spec. */
    const accept = String(req.headers.accept ?? '')
    if (req.method === 'GET' && !sid && accept.includes('text/html') && !accept.includes('text/event-stream')) {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end(
        'Karant MCP endpoint (Streamable HTTP) is up.\n' +
        'This URL is for an MCP client — add it as a custom connector, not a web page.\n',
      )
      return
    }

    if (req.method === 'POST') {
      const body = await readBody(req)
      if (isInitializeRequest(body)) {
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (id) => sessions.set(id, transport),
        })
        transport.onclose = () => {
          if (transport.sessionId) sessions.delete(transport.sessionId)
        }
        const server = buildServer()
        await server.connect(transport)
        await transport.handleRequest(req, res, body)
        return
      }
    }

    res.writeHead(400, { 'Content-Type': 'application/json' }).end(
      JSON.stringify({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'Bad Request: no valid session. Initialize first.' },
        id: null,
      }),
    )
  } catch (err) {
    console.error('karant mcp remote: request failed:', err)
    if (!res.headersSent) res.writeHead(500).end()
  }
})

httpServer.listen(PORT, () => {
  console.error(`karant mcp server ready (streamable http)`)
  console.error(`  endpoint: http://localhost:${PORT}${ENDPOINT}`)
  console.error(
    process.env.KARANT_MCP_HTTP_PATH
      ? '  path pinned via KARANT_MCP_HTTP_PATH'
      : '  path is RANDOM this start — pin it with KARANT_MCP_HTTP_PATH to survive restarts',
  )
  console.error('  every other path answers 404. The path is the only lock — treat the URL as a secret.')
})
