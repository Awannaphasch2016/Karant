# MCP-UI recon — servers that serve INTERACTIVE UI, and whether Karant should (#135 delta)

**Record**, dated 2026-09-05. Reconnaissance pull, web + repo read-only:
specs, blogs and repo files were fetched and read; **nothing was RUN** — no host
was driven, no UI resource served, no SDK installed. Every behavioural claim is
from the projects' own documents and is **UNVERIFIED-WITHOUT-RUNNING** where it
depends on execution. Delta over `harness-chat-ui-recon-2026-0905.md` (chat
surface on Vercel AI SDK over own tables; decision-gate-as-message is the core
primitive) and `room-ui-recon-2026-0905.md` — this asks the question neither
did: **should Karant's MCP server SERVE UI into other people's hosts?**

## (a) Convergence read: CONVERGED, not thrashing

The two-months-ago "talk of the town" was the churn phase; it is over, and it
ended in the official spec:

- **SEP-1865 "MCP Apps" is FINAL** — stable **2026-01-26**, shipped as the
  first official MCP extension (`io.modelcontextprotocol/ui`, repo
  `modelcontextprotocol/ext-apps`), governed by the MCP steering process under
  the SEP-1724 extensions framework. The **2026-07-28 spec release candidate**
  carries it forward as a headline feature beside the stateless core — it is in
  the protocol's mainline story, not a side experiment.
- **The community SDK converged INTO the official path rather than competing.**
  idosal (mcp-ui's author) co-authored SEP-1865; `idosal/mcp-ui` is alive
  (v5.12.0) and its `@mcp-ui/*` packages target **both** MCP Apps hosts and
  legacy mcp-ui hosts. One spec, one migration direction, no fork.
- **Cadence evidence:** community field logs through Aug 2026 report **no
  breaking changes since the January spec**; adoption grew from 4 launch hosts
  to ~11. The thrash risk named two months ago did not materialise.

**Anak's timing heuristic: this IS the convergence moment** — spec final seven
months, zero breaking changes since, adopter count still climbing, and the big
consumer hosts (Claude, ChatGPT) both render it. Early enough to matter: almost
no B2B/vertical servers ship UI yet; the notable ones are consumer (Shopify).

## (b) Hosts that render it, near Karant's world

Community support matrix as of Aug 2026 (~11 hosts): **Claude (web + desktop)**,
**ChatGPT**, **VS Code (Copilot)**, **Microsoft 365 Copilot**, **Goose**,
**Postman**, **Cursor**, MCPJam, Archestra.AI, PostHog Code. Not landed despite
"exploring": JetBrains, Kiro, Antigravity.

The ones that matter for Karant's seats:

- **Claude Desktop** — renders MCP Apps AND runs local stdio servers, i.e. the
  exact way `mcp/index.mjs` is installed today (clone + config block). This is
  the only host where Karant's CURRENT server could serve UI with zero
  transport change.
- **Claude web/mobile custom connectors need a REMOTE (HTTP) MCP server** —
  Karant's server is stdio-only and unpublished on purpose. Mobile can USE
  connectors added via claude.ai; whether mobile RENDERS MCP Apps UI is
  **unconfirmed** (support pages confirm connector sync, not app rendering —
  the support matrix lists web + desktop only).
- **Claude Code** — connectors work, but a terminal has nowhere to render an
  iframe; no evidence of UI rendering. Not a target.
- Server side: **Shopify** is the flagship UI-serving server (merchant
  connector for Claude/ChatGPT, May 2026); otherwise the installable-server
  catalogue is thin — mostly demos. Nothing a Karant user (Thai gov-delivery
  software house) would already have installed speaks MCP-UI today.

## (c) Security model — what the spec actually gives, and what it does not

- Sandboxed iframe, **deny-by-default CSP** built by the HOST from declared
  `_meta.ui.csp`; no parent DOM, cookies or storage; UI resources predeclared
  (`ui://` scheme, `text/html;profile=mcp-app`) so hosts can prefetch and review.
- UI ↔ host is JSON-RPC over postMessage; the iframe acts as an MCP client.
- **The load-bearing feature for Karant: tool `visibility`.** A tool may
  declare `visibility: ["app"]` — callable by the UI, and the host **MUST NOT**
  list it to the model. That is the spec's answer to "the UI acts, the agent
  may not."
- **The honest caveat: that enforcement lives in the HOST, not the server.**
  UI-initiated and model-initiated `tools/call` are structurally identical at
  the JSON-RPC layer; no attribution field is mandated; consent prompts are
  MAY, not MUST; prompt-injection via `ui/update-model-context` is unaddressed.
  Security researchers (Backslash) already call the new surfaces out. By
  Karant's own doctrine — **security is in the database, not the UI** — an
  app-only tool is a nav-link hidden, not a policy enforced.

## (5) The Karant question, answered honestly

Could `mcp/index.mjs` serve a pending ASK as a UI resource, answered in place,
the answer flowing back through the one door as an `asks` write?

- **(i) Fits the spec's interaction model? Yes, cleanly.** An ask (typed
  reason, options jsonb, recommended option) is exactly the "visual card with
  action buttons" shape MCP Apps was built for; an app-only tool could carry
  the answer.
- **(ii) Respects 0047? NO — not at the standard Karant holds.** The gate is
  non-delegable and the cage is in RLS. An answer-writing MCP tool would be the
  first WRITE tool on a server that is read-only BY DESIGN ("no tool may open a
  gate, and no prompt may ask for one either"), and the only thing keeping the
  AGENT from calling it is host-side `visibility` honour — presentation-layer
  security. Server-side, the model and the human arrive on the SAME connection
  token; RLS cannot tell a click from a completion. **Serving the answer
  through MCP is out** until either the spec mandates attributable, signed
  UI-origin calls or Karant issues a separate human-only credential the UI
  alone holds — both speculative.
- **What DOES fit: a read-only decision surface with a walk-across.** Serve
  the pending-asks card as UI (pure read, RLS-scoped, no new write tool); its
  "Answer" button is a **link out to karant.app**'s own ask page (host link-out
  is a consented `ui/open-link`), where the signed-in web session answers
  through the real one door. The human answers; the agent cannot; nothing in
  the database changed shape.
- **(iii) vs #135's Vercel-AI-SDK surface: COMPLEMENT, not competitor.** #135
  is the surface Karant OWNS — server-authoritative thread, streaming, the ask
  answered in place through the one door, on Karant's infra. MCP-UI is
  distribution INTO surfaces Karant does not own (a sponsor already living in
  Claude Desktop/ChatGPT sees the card without opening karant.app). For the
  mobile/away sponsor specifically it is weaker than it looks: mobile rendering
  is unconfirmed, and reaching Claude web/mobile at all requires standing up a
  remote HTTP MCP endpoint the stdio server does not have. The pane arc's
  mobile answer remains Karant's own responsive surface (#96/#97/#135);
  MCP-UI is a reach-extender for desktop-host dwellers.

## Ranked recommendation

1. **PILOT — one flagged, read-only UI resource from `mcp/index.mjs`.** The
   cheapest first move: declare `ui://karant/pending-asks` (single bundled HTML,
   default CSP), attach it via `_meta.ui.resourceUri` to the existing
   attention/asks read tool, behind `KARANT_MCP_UI=1`. No new tool, no write, no
   transport change; renders in Claude Desktop today for anyone already running
   the cloned server. Extends — does not touch — the read-only tool surface, so
   `mcp-checks`' "no tool may open a gate" set assertion stays true; add the
   flag-off canary. Answering stays a link-out to karant.app.
2. **DO NOT serve the answer through MCP** (the (ii) verdict above). Revisit
   only if the spec grows mandated UI-origin attribution.
3. **#135's plan does not change.** Build the owned chat surface as recorded;
   MCP-UI is an additional projection of the same `asks` rows, not an
   alternative surface. If anything it strengthens the #134/#135 doctrine: the
   ask-as-row is the portable primitive — the same row can now render in
   Karant's UI, Slack (notify projection), and a foreign MCP host.
4. **WATCH:** mobile rendering in Claude apps; remote-MCP transport for the
   server (a licensing + tenancy decision, since remote means hosting an
   endpoint); Shopify-style vertical servers as the pattern for "installable
   app a client would use."

## Sources

Repo (read 2026-09-05): `mcp/index.mjs` header + env block;
`docs/record/harness-chat-ui-recon-2026-0905.md`; `room-ui-recon-2026-0905.md`.
Web (fetched 2026-09-05): modelcontextprotocol.io/seps/1865 + PR #1865 (Final,
stable 2026-01-26); blog.modelcontextprotocol.io 2026-01-26 (MCP Apps launch:
Claude, ChatGPT, Goose, VS Code) and 2026-07-28 (release candidate);
github.com/modelcontextprotocol/ext-apps spec 2026-01-26 (`ui://`,
postMessage JSON-RPC, `visibility: ["app"]`, CSP defaults, MAY-consent);
devmoment.dev MCP Apps field log 2026 (11-host matrix, no breaking changes,
JetBrains/Kiro/Antigravity absent, paid-plan connector gate); idosal/mcp-ui
releases (v5.12.0, dual-target packages); support.claude.com connector articles
(mobile uses web-added remote servers; rendering unlisted); Shopify
connector/AI-toolkit coverage (Dec 2025 dev MCP, May 2026 merchant connectors);
backslash.security on the new attack surfaces.

---
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
