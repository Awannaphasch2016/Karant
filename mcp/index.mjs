#!/usr/bin/env node
/**
 * Karant MCP server — stdio entry.
 *
 * Everything that matters lives in server.mjs: the credential handling, the
 * twelve READ-ONLY tools and six prompts, and the doctrine header explaining
 * why no tool may open a gate. This file only picks the transport, so an AI
 * client that spawns a local process (Claude Code, Claude Desktop, Cursor)
 * keeps working exactly as before the split. remote.mjs is the same server
 * over Streamable HTTP, for clients that can only reach a URL.
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { buildServer } from './server.mjs'

const server = buildServer()
const transport = new StdioServerTransport()
await server.connect(transport)
console.error('karant mcp server ready (stdio)')
