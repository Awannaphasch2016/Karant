# RECON-PULL — the agent→human decision/approval surface on mobile

**For** Anak · **Date** 2026-09-04 · **Kind** territory scan (what the toolbox
already provides), not knowledge research. Record, not rule.

**Question.** Are we reinventing the wheel for the AGENT→HUMAN
DECISION/APPROVAL SURFACE ON MOBILE? Find what already exists so we build ON it.

**Two layers, evaluated separately** — conflating them is the trap:

- **Layer A — TRANSPORT/PROMPTING.** Reaching the human on their phone and
  capturing a decision/approval/tap.
- **Layer B — DOMAIN CONTENT.** Exposing a product's own pending-decision data
  (for us: Karant's org-scoped, RLS-filtered `asks`) to an AI client.

Our current state: (1) in-session — harness-native `AskUserQuestion` card +
plain-text options; (2) async — Karant MCP, a read-only server exposing pending
decisions (`karant_list_pending_decisions`), meant to be added as a custom
connector on Anak's phone. The phone-connector attach is still unproven
(demoted to SDK-clients-only). We also have native PushNotification, Remote
Control + Channels, `notify_when_idle`.

---

## The headline finding

**Native Claude Code Remote Control already delivers Layer A end to end — and
it carries an ACTIONABLE decision to the phone, not just a "come look" ping.**
The load-bearing sentence from the docs:

> In `/config` enable **"Push when Claude decides"** for proactive
> notifications, **"Push when actions required"** for permission prompts and
> questions, or both. … Claude Code keeps permission prompts and
> `AskUserQuestion` questions open until you answer them.

So the same `AskUserQuestion` card we use in-session, and every permission
prompt, is **forwarded to the phone and answered there** when a Remote Control
session is live. That is exactly the surface we were about to custom-build. For
transport, native is not a partial fit — it is the thing.

**Layer B is the opposite: nothing generic exists.** No tool exposes an
arbitrary app's RLS-scoped pending decisions. Domain content is inherently
per-product. Custom Karant MCP is justified — but only as a THIN, read-only,
domain-only surface. Everything about *delivery* rides native.

---

## Candidate table

| # | Candidate | Layer | Reaches mobile? | Maturity | Works w/ Claude Code? | Verdict |
|---|---|---|---|---|---|---|
| 1 | **Remote Control mobile push** ([docs](https://code.claude.com/docs/en/remote-control)) — "Push when actions required" forwards permission prompts + `AskUserQuestion` to the phone, kept open until answered | **A** | **Yes — actionable** (tap to answer/approve) | GA, Pro/Max/Team/Ent, push needs v2.1.110+ | Native — it *is* Claude Code | **ADOPT / ride it.** This is our transport. First-party, no build, carries the decision itself |
| 2 | **Channels** ([docs](https://www.atcyrus.com/stories/what-are-claude-code-channels)) — MCP servers that push *external* events (CI, error trackers, webhooks) into a running session | A | Indirectly (into a session a phone can view) | GA | Yes (native concept) | **SKIP for human-on-phone.** Channels are for non-human pushers; for a human the Remote Control path is shorter. Watch only if an external system must poke a run |
| 3 | **PushNotification hook + ntfy/pushary relays** ([coa00/claude-push](https://github.com/coa00/claude-push)) | A | Yes, but "come look" only | Community | Yes (hooks) | **SKIP.** Superseded by native push #1, which also carries the decision. A relay ping does not |
| 4 | **`notify_when_idle` / Notification hook** | A | Via a relay | Native hook | Yes | **SKIP as a surface.** It signals idle/needs-input; it does not capture a decision. Native push #1 already covers "needs a decision from you" |
| 5 | **MCP elicitation** (spec `elicitation/create`, June-2025 rev) — server pauses a tool call and requests structured input via the client | **A (spec-native)** | **No — not on claude.ai or mobile** | Spec GA; **client support Claude Code CLI only** (since v2.1.76); Desktop/claude.ai return `-32601` | CLI yes, mobile **no** | **SKIP for mobile / WATCH.** The one spec-blessed "pause and ask a human" — but it does not render on claude.ai mobile today. Confirms Karant MCP must stay read-only: elicitation would not reach the phone anyway |
| 6 | **VantaGate MCP** ([repo](https://github.com/Aderix/vantagate-mcp-server)) — HITL authorization gateway; pauses MCP workflows, routes high-risk actions to human approvers via **Slack/Email** | **A (generic transport)** | Yes, via Slack/email push | Young OSS | Any MCP client | **WATCH / SKIP for us.** A real Layer-A alternative that reaches mobile — but through Slack/email, a second inbox. For our case native #1 is shorter and needs no new service. Reference model if we ever need approvals *outside* a Claude session |
| 7 | **Framework interrupt/resume** — LangGraph `interrupt()`, OpenAI Agents SDK HITL, Cloudflare Agents, CrewAI/AutoGen HITL | A | Only if the app builds its own channel | Mature (in their frameworks) | No — different runtime | **SKIP.** These serve an agent *you* host. Our human sits in Claude Code, not in a LangGraph app. Not our stack |
| 8 | **Slack/Telegram approval bots** (Channels-style bridges) | A | Yes | Mature pattern | Via Channels/webhooks | **SKIP for the human case.** Same verdict as #2/#6 — a second inbox when native already reaches the phone |
| 9 | **Generic "expose app pending-decisions over MCP"** — a tool that does Layer B for any product | **B** | — | **Does not exist** | — | **N/A — this is why Karant MCP exists.** MCP is the *mechanism*; the *content* (which asks, RLS-scoped per org) is always custom. No product-agnostic tool can know Karant's `asks` |
| 10 | **Karant MCP** (`mcp/index.mjs`, 11 read-only tools incl. `karant_list_pending_decisions`) | **B** | Via a claude.ai connector (see mobile reality below) | Built, in-repo | Yes | **KEEP — THIN.** Read-only domain surface. Correctly does *not* try to be transport |

---

## The claude.ai mobile custom-connector reality (question 4)

Confirmed from Anthropic's own docs/help-center:

1. **You cannot add a new MCP connector from the mobile app.** It must be added
   (and authenticated) on **claude.ai web first**; iOS/Android can then *use* an
   already-added connector's tools/prompts/resources. ([help center](https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities),
   [remote-MCP getting-started](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp))
2. **Authless is allowed only for public/test data.** Anything user-scoped
   ("Claude has to act with the user's permission") needs **OAuth**, which
   hands the MCP server a user-scoped access token. Karant `asks` are org-scoped
   RLS data — so an authless connector cannot safely serve them per-user; OAuth
   is the production path.

**That is why the phone attach was unproven.** It is two facts, not a bug:
(a) add-on-web-first is mandatory, and (b) RLS-scoped content genuinely wants
OAuth, and Karant MCP authenticates with a `krnt_v1.…` bearer token, not an
OAuth flow claude.ai can drive. An authless connector on the phone would either
be refused or return the RLS-empty-result failure mode we already fear (absence
of a clause reported as absence of an obligation, through a different door).

---

## Direct answers to Anak's question

**FOR TRANSPORT — are we reinventing?** **Yes, we would be.** Native Remote
Control push already reaches the phone AND carries the decision: with "Push when
actions required" on, permission prompts and `AskUserQuestion` questions are
forwarded to the mobile app and stay open until answered. Ride it. There is no
custom transport worth building for the human-on-phone case — the relays (#3,
#4), the Slack/email gateways (#6, #8), and the framework interrupts (#7) are
all strictly more moving parts than the first-party path that ships in the CLI.

**FOR DOMAIN CONTENT — is custom Karant MCP justified?** **Yes.** No tool
covers Layer B generically (row #9). MCP is the mechanism; the content — which
asks, scoped to which org, filtered by RLS as the signed-in user — is
irreducibly per-product. Karant MCP is the right shape *provided it stays thin*:
read-only, domain-only, no attempt to be transport and (correctly) no
elicitation, which would not reach mobile anyway (#5).

**The honest one-liner:** *native covers transport; custom is right only for
domain.*

**Smallest build that keeps Karant MCP THIN while riding native for delivery.**

1. **Do not build a transport.** Delete "custom notification/approval surface"
   from the roadmap. For a human on a phone, the surface is Remote Control push
   + the forwarded `AskUserQuestion` card. When Karant's in-session agent needs
   a decision, it asks with the harness-native card — which the phone already
   receives — rather than inventing a channel.
2. **Keep Karant MCP read-only and domain-only.** `karant_list_pending_decisions`
   answers "what is waiting on me" from the org's `asks`, RLS-scoped. It is the
   Layer-B lookup, not a gate — no tool may open one (already the rule).
3. **Two honest paths to the phone, chosen by whether a session is live:**
   - **Session live (the common case):** Anak is in a Claude Code session (his
     desk), Remote Control on. Any decision Karant raises reaches his phone as a
     native actionable push. Karant MCP is not even needed for delivery here —
     it is the "let me pull the full queue" lookup.
   - **No session (the async case):** the standalone mobile connector. This is
     the path that needs work, and the work is **OAuth**, not more transport.
     Until Karant MCP speaks an OAuth flow claude.ai can register, the phone
     connector stays demoted to SDK-clients-only — which is the honest status,
     not a workaround to paper over.
4. **The one net-new item worth scoping** is OAuth on Karant MCP (so the async
   mobile connector attaches for real). That is a Layer-B/auth item, not a
   transport reinvention — and it is optional if the session-live path covers
   Anak's actual usage.

---

## Sources

- [Remote Control — Claude Code Docs](https://code.claude.com/docs/en/remote-control) (push toggles, forwarded `AskUserQuestion`/permission prompts, version reqs, mobile limits)
- [What are Claude Code channels](https://www.atcyrus.com/stories/what-are-claude-code-channels) · [Channels vs Remote Control (MindStudio)](https://www.mindstudio.ai/blog/claude-code-channels-vs-dispatch-vs-remote-control)
- [coa00/claude-push (ntfy relay)](https://github.com/coa00/claude-push)
- [VantaGate HITL MCP gateway](https://github.com/Aderix/vantagate-mcp-server) · [TrueFoundry — the human gate](https://www.truefoundry.com/blog/mcp-tool-approval-human-gate-call-path)
- [MCP elicitation client-support issue](https://github.com/anthropics/claude-code/issues/41110) · [claude-ai-mcp elicitation issue #153](https://github.com/anthropics/claude-ai-mcp/issues/153) · [MCP client-capability PR #2398](https://github.com/modelcontextprotocol/modelcontextprotocol/pull/2398)
- [Get started with custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) · [Use connectors to extend Claude](https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities)
- [The Missing MCP Playbook — deploying on claude.ai and Claude Mobile (Vetticaden)](https://medium.com/@george.vetticaden/the-missing-mcp-playbook-deploying-custom-agents-on-claude-ai-and-claude-mobile-05274f60a970)
- OpenAI Agents SDK HITL · Cloudflare Agents HITL patterns (framework interrupt/resume, out-of-stack)

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
