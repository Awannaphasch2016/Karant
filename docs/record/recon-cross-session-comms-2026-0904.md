# Recon-pull — cross-session / agent-to-agent comms (2026-09-04)

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

**For:** Anak. **Kind:** territory scan (what exists to ADOPT), not knowledge research.
**Question:** does any existing tool/protocol/MCP beat continuing to mature our
own rail — Claude Code's native `SendMessage`/`ListAgents` over unix sockets,
plus our hand-rolled human-addressed **POKE** convention (sent / delivered-to-
attention / acknowledged-by-the-person) — running across 4+ concurrent seats?

**Headline finding:** *Nothing here beats what you already stand on.* The native
rail has grown a great deal since we started hand-rolling on it and already
covers most of what "we lack." The right move is to **use more of the native
surface** and **hand-build a thin durable POKE ledger on top of it**, not to
adopt a protocol or a third-party mailbox. Details and the one exception (a
durable/threaded mailbox, if we ever want one) below.

---

## Candidate table

| Candidate | What it is | Maturity | Works WITH Claude Code sessions? | Verdict |
|---|---|---|---|---|
| **Claude Code native cross-session messaging** — `SendMessage` + `ListAgents`/`/list-agents` ([docs](https://code.claude.com/docs/en/cross-session-messaging)) | The rail we're already on: name-addressed text between your own sessions over a per-session unix socket (`uds:`, `/tmp/cc-socks-<uid>`), never through Anthropic servers on-machine. | **Production**, GA on this surface (v2.1.224+; cross-machine v2.1.225+; `@`-mention v2.1.232+; idle-notice v2.1.236+). Actively shipping. | Native — it *is* the harness. | **Adopt more of it.** We are underusing it (see "Native surface we're leaving on the table"). |
| **Claude Code Agent Teams** ([docs](https://code.claude.com/docs/en/agent-teams)) | Lead + teammates in one session/team: shared task list with file-locked claiming, per-agent JSON **mailbox** (`~/.claude/teams/…/inboxes/`), structured protocol messages (plan-approval, shutdown), idle notifications. | **Experimental**, opt-in (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`); no session resumption, one team per session, no nested teams. | Native, but **scoped to a single session/team** — not a rail between the independent seats we run. | **Watch.** Its mailbox + task-list model is the reference design to copy; don't adopt as our cross-seat rail (wrong scope, ephemeral). |
| **Remote Control + Channels** ([RC docs](https://code.claude.com/docs/en/remote-control)) | The native path to sessions on **other machines** and **Claude Code on the web**, addressed by name just like local; `channels` push external events (CI, chat) into a session. | Production (part of the messaging rail above). | Native. This *is* the "cross-device delivery" we said we lack. | **Adopt.** Closes our cross-device gap with zero new dependencies. |
| **`mcp-dispatch`** (sophia-labs) ([repo](https://github.com/sophia-labs/mcp-dispatch)) | Local inter-agent MCP mailbox: `dispatch`/`peek`/`ack`/`who`, threading (`thread_id`, `reply_to`), structured payloads, **delivery receipts**, TTL, `must_read`, crash-survivable JSON inboxes. Explicitly targets Claude Code (`~/.claude.json`). | **Early** (≈5 commits, 2 stars, MIT). Functional, unproven. | Yes — MCP server, Claude-Code-targeted. | **Watch.** Closest match to our POKE feature-wish-list (receipts + threads + states as protocol), but it re-implements what native now largely does, and it's immature. Mine it for design, don't depend on it. |
| **`mcp-agent-mail`** (Dicklesworthstone; Rust, Python predecessor) ([repo](https://github.com/Dicklesworthstone/mcp_agent_mail_rust)) | The heavyweight: **45 MCP tools / 25 resources**, Git-backed archive, SQLite index + full-text/semantic search, semi-persistent identities, ack/read-status receipts, threading, **advisory file reservations** with a pre-commit guard, TUI + web UI. Auto-detects Claude Code (HTTP MCP at `127.0.0.1:8765`). | **Most mature of the MCP mailboxes** — v0.3.x, minisign-verified releases, ~158 stars (Python predecessor ~1,700), very active. Still 0.x. | Yes — installer writes Claude Code MCP config. | **Watch / candidate-if-we-want-durability.** Only option that adds a *durable, searchable, git-archived* mailbox + file-conflict avoidance native lacks. Heavy (45 tools, a daemon, a UI); adopt only if durable+searchable history becomes a real need. |
| **`postal-mcp`** (tkellogg) ([repo](https://github.com/tkellogg/postal-mcp)) | Minimal SQLite mailbox: `send_message` + `check_mailbox` (blocking). | **Early** (≈6 commits, 4 stars). Author notes Claude Code "doesn't return to the mailbox easily — takes a lot of prompting." | Nominally, but poor Claude-Code ergonomics by author's own admission. | **Skip.** Strictly worse than native + strictly worse than `mcp-dispatch`. |
| Other MCP "mail" servers (AgentTrust, AgentMail, Shipmail, Junior/email-agent) | Give an agent a **real email address** (SMTP/IMAP/webhooks) to talk to the outside world. | Various, mostly SaaS. | Yes, as tools. | **Skip for this purpose.** They solve agent↔*human-email*, not seat↔seat coordination. Orthogonal to POKE. |
| **Google A2A** (Agent2Agent) ([spec](https://a2a-protocol.org/latest/specification/), [announce](https://developers.googleblog.com/en/a2a-a-new-era-of-agent-interoperability/)) | Cross-**vendor** agent interop: agent cards at `/.well-known/agent.json`, JSON-RPC + SSE, OAuth2 mutual auth, task-based actor model. Linux Foundation; v1.0 (early 2026), 150+ orgs. | **Production-ish but young**, enterprise-targeted. | **No** — requires standing up HTTP agent servers with agent cards; leaves the harness entirely. | **Skip (watch the space).** Wrong altitude: built for independent orgs' agents to find and hire each other, not for one person's Claude Code seats. Enormous overhead for intra-account coordination. |
| **IBM/BeeAI ACP** (Agent Communication Protocol) ([IBM](https://www.ibm.com/think/topics/agent-communication-protocol)) | REST + MIME-typed multipart agent messaging, capability-routing via a central router. | **Winding down** — merged into A2A under the Linux Foundation; repos point at A2A migration. | No (HTTP servers). | **Skip.** Effectively deprecated into A2A. |
| **ANP** (Agent Network Protocol) | Decentralized/trustless cross-org: W3C DIDs + JSON-LD. | Experimental, niche. | No. | **Skip.** Solves trustless *inter-org* identity we don't have as a problem. |
| **AGNTCY / SLIM** (Linux Foundation "Internet of Agents"; Cisco-origin) ([SLIM repo](https://github.com/agntcy/slim), [IETF draft](https://datatracker.ietf.org/doc/draft-mpsb-agntcy-slim/01/)) | A **transport layer** for agent protocols: gRPC/HTTP2-3, group messaging, e2e encryption, registration-based reachability without open ports. | **Experimental / IETF-draft** (Feb 2026 drafts). | No — infrastructure you'd run under A2A/MCP, not a Claude Code plug-in. | **Skip (watch).** Interesting as future substrate if agent messaging ever goes cross-network at scale; irrelevant to same-machine seats today. |

### The "JCI" question

No agent-comms tool or protocol named **JCI** exists in this space — I searched
it directly and against the survey literature and found nothing. It is almost
certainly a garbled recall of one of the four-letter interop protocols that
dominate the search results: **A2A, ACP, ANP** (or possibly **AGNTCY**,
pronounced "agency"). All four are covered above, and the verdict is the same
for each: they are **cross-vendor / cross-org enterprise interop standards**,
built for agents from *different organizations* to discover and delegate to each
other over HTTP. None of them fits "coordinate my own Claude Code seats," and
adopting one would mean leaving the harness to run agent servers. If Anak had a
specific "JCI" in mind that isn't one of these, it isn't a recognized standard —
worth a one-line confirm from him.

---

## Native surface we're leaving on the table

The task framed what "we lack" as: richer addressing, presence, delivery
receipts as a protocol, threaded/structured intents, cross-device delivery, a
real mailbox. The native rail already answers most of these — we've been
hand-rolling around capabilities that shipped:

- **Richer addressing** — `@`-mention typeahead (`@api-worker`) picks a named
  session directly; `/rename` / `--name` gives stable addresses; same-name
  collisions are disambiguated by a short identifier. We can stop tracking seat
  identity by hand.
- **Presence / enumeration** — `ListAgents` / `/list-agents` (alias `/peers`)
  enumerates reachable sessions with status, including `offline` for dropped
  Remote Control links and `cloud`/`Remote Control` labels. This is the presence
  layer we said we lacked.
- **Delivery receipts as protocol (partial)** — `SendMessage`'s
  **`notify_when_idle`** subscribes to a one-shot "that session went idle/exited"
  notice *without spending tokens in the watched session*, with a 12-hour expiry.
  Inbound controls give the sender a **notice when the receiver held / delivered /
  denied / expired** a message. That is a real delivery/attention signal — the
  "delivered-to-attention" half of POKE, native.
- **Cross-device delivery** — Remote Control reaches sessions on other machines
  and on the web, addressed by name identically. This is the cross-device gap,
  already closed by the harness (needs a claude.ai sign-in + RC).
- **A programmable inbox** — each session binds an inbox socket
  (`CLAUDE_CODE_MESSAGING_SOCKET` + `CLAUDE_CODE_MESSAGING_TOKEN`, exported to
  hooks/Bash). A **hook or script can post into a session's own conversation**
  by writing one JSON line to the socket — the mechanism to turn POKE state
  changes into real deliveries instead of manual relays.

What native genuinely does **not** offer, and where hand-building still earns its keep:

1. **Durability / persistence.** Native messages are transient (in-memory queue,
   caps of 50/100, drop-oldest, throttled loops). POKE's whole point is a
   *tracked* human-addressed state that survives across turns, restarts and days.
   Native has no ledger.
2. **Structured/threaded intents between independent seats.** Structured protocol
   messages (plan-approval, shutdown) and the shared task list exist **only
   inside an Agent Team**; between independent sessions the channel is **plain
   text only**. Threading, typed intents and the three POKE states have to live
   in our own layer.
3. **The human-acknowledgement state.** `notify_when_idle` tells you a *session*
   went idle; nothing native models "the *person* saw and acknowledged it." That
   third POKE state is ours to keep.

---

## Recommendation

**Keep the native rail + POKE convention as the base — it is the right one — and
invest in three hand-built pieces, in this order. Do not adopt a protocol; do
not take on an MCP mailbox dependency yet.**

Rationale: the enterprise protocols (A2A/ACP/ANP/AGNTCY) are the wrong altitude
(cross-org interop, leave-the-harness). The MCP mailboxes (`mcp-dispatch`,
`mcp-agent-mail`, `postal-mcp`) mostly re-implement what native now does, and the
capable one (`mcp-agent-mail`) is a heavy 0.x daemon+UI. The native surface is
production, zero-dependency, and already covers addressing, presence, cross-
device, and a partial receipt — we just aren't using it.

**Smallest adoption step (native, this week):**
- Switch seat addressing to `--name`/`/rename` + `@`-mention, and enumerate seats
  with `/list-agents` instead of tracking them by hand.
- Turn cross-device delivery on via Remote Control so POKEs reach phone/web seats.

**Three features worth hand-building next (in priority order):**
1. **A durable POKE ledger** — an append-only `jsonl` (the shape we already use
   for `docs/record/*.jsonl`) holding `{poke_id, from_seat, to_person, intent,
   state, ts}` with the three states. This is the single thing nothing native or
   third-party gives us cleanly, and it's small.
2. **Receipt automation on top of `notify_when_idle` + the inbox socket** — let a
   POKE subscribe to the target session's idle-notice and have a hook write the
   `delivered-to-attention` transition back to the ledger, so "delivered" stops
   being manual. Keep `acknowledged-by-the-person` as the one explicit human act.
3. **Typed intents + threading in the ledger** — since the cross-seat channel is
   plain-text-only, carry the intent type and a `thread_id` in the POKE payload/
   ledger ourselves (borrowing `mcp-dispatch`'s `thread_id`/`reply_to` shape and
   Agent Teams' structured-message model as the design references).

**One thing to keep watching, not adopt:** `mcp-agent-mail`. If we ever need a
*durable, searchable, git-archived* history of inter-seat messages plus
file-conflict reservations across worktrees, it is the only mature option that
provides it — but that's a bigger need than POKE has today, and it's a daemon +
45 tools + UI. Revisit only if the jsonl ledger stops being enough.

---

## Sources

- Claude Code — Cross-session messaging: https://code.claude.com/docs/en/cross-session-messaging
- Claude Code — Agent teams: https://code.claude.com/docs/en/agent-teams
- Claude Code — Remote Control: https://code.claude.com/docs/en/remote-control
- mcp-dispatch: https://github.com/sophia-labs/mcp-dispatch
- mcp-agent-mail (Rust): https://github.com/Dicklesworthstone/mcp_agent_mail_rust
- postal-mcp: https://github.com/tkellogg/postal-mcp
- Google A2A spec: https://a2a-protocol.org/latest/specification/ · announce: https://developers.googleblog.com/en/a2a-a-new-era-of-agent-interoperability/
- IBM ACP: https://www.ibm.com/think/topics/agent-communication-protocol
- AGNTCY / SLIM: https://github.com/agntcy/slim · IETF draft: https://datatracker.ietf.org/doc/draft-mpsb-agntcy-slim/01/
- Survey (MCP/ACP/A2A/ANP): https://arxiv.org/html/2505.02279v1
</content>
</invoke>
