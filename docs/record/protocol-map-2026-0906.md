# Protocol-adoption map — 2026-09-06

⚠ AI draft · not run · not tested · not reviewed

Web recon for the capability/execution-spec doctrine: capabilities (abstract) bound to
champion implementations (swappable). This map records which protocols the candidate
tools speak today, so the gap between tool capability and protocol coverage can be read
as a prediction of where capability jumps next. Every claim carries its source inline;
web sources are secondary evidence — verify against the primary spec before binding a
champion.

---

## 1. Protocol landscape (as of Sept 2026)

| Protocol | State | Version / date | Notes | Source |
|---|---|---|---|---|
| MCP (Model Context Protocol) | Operational standard, agent↔tool | Spec **2026-07-28** | Stateless core (sessions + `Mcp-Session-Id` removed; no initialize handshake), Multi Round-Trip Requests, header-based routing, cacheable list results, auth hardening (issuer validation, CIMD client registration), formal extensions framework | https://blog.modelcontextprotocol.io/posts/2026-07-28/ · https://modelcontextprotocol.io/specification/2026-07-28/changelog |
| MCP registries | Canonical registry + marketplace layer | mid-2026 | Official registry ~2,000 servers; Smithery 14,000+ (Aug 2026, hosts remote servers); mcp.so ~20,000 listed; Glama/PulseMCP for breadth/freshness; marketplaces increasingly consume official-registry data underneath | https://www.truefoundry.com/blog/best-mcp-registries · https://www.digitalapplied.com/blog/mcp-ecosystem-h1-2026-retrospective-adoption-data-points |
| A2A (Agent2Agent) | Production open standard, agent↔agent | **v1.0.1**, May 2026 (extension mechanism) | Linux Foundation since Jun 2025; 150+ orgs by Apr 2026; native in Azure AI Foundry, Amazon Bedrock AgentCore, Google ADK | https://www.linuxfoundation.org/press/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year |
| ACP (IBM, BeeAI) | **Merged into A2A**, Aug 2025; repo archived | — | One of several things named "ACP"; treat the name as ambiguous | https://medium.com/@mertbasar30/acp-is-not-one-protocol-a-chronological-guide-to-four-different-acps-and-where-acp-net-fits-41952bfef80e |
| AGNTCY ACP (Cisco) | **Archived 2026-04-11**; OASF marks ACP fields deprecated, recommends A2A | — | AGNTCY itself continues as infra around A2A/MCP: OASF (agent description), Agent Directory (discovery), SLIM (transport), identity/observability | https://dev.to/kanywst/mapping-mcp-a2a-and-acp-telling-ai-agent-protocols-apart-in-2026-1hha |

Reading: the protocol war ended in a division of labour — MCP for agent→tool, A2A for
agent→agent — and both competing ACPs folded into A2A within a year. New entrants now
position as layers around these two, not alternatives.

---

## 2. Capability classes → champion candidates

Protocols column: what the tool itself speaks. "REST only" means the capability exists
but sits below the protocol layer — the extrapolation surface of section 3.

### (a) Telegram bot control

| Candidate | What it is | Protocols | Source |
|---|---|---|---|
| grammY | The dominant TS Bot-API framework; long-polling or webhook | Telegram Bot API (REST); no MCP of its own | https://grammy.dev |
| Telegraf-based MCP servers (e.g. IQAIcom/mcp-telegram) | MCP server wrapping bot send/manage/forward | **MCP** over Bot API | https://glama.ai/mcp/servers/IQAIcom/mcp-telegram |
| grammY-based Telegram-bot MCP (yarikyar) | Messaging, files, chat management via grammY | **MCP** | https://www.pulsemcp.com/servers/yarikyar-telegram |
| sparfenyuk/mcp-telegram | MTProto (user-account) access, not bot | **MCP** over MTProto | https://github.com/sparfenyuk/mcp-telegram |

No official Telegram MCP server exists; all candidates are community wrappers. The
send-side is well covered; the *receive loop* (webhook → agent wake-up) is not an MCP
concern and needs a host (class f).

### (b) LINE Official Account messaging

| Candidate | What it is | Protocols | Source |
|---|---|---|---|
| **line/line-bot-mcp-server** | LINE's own MCP server: push text/flex, broadcast, get profile, quota, rich menus. "Preview / experimental" per README | **MCP** (official, first-party) | https://github.com/line/line-bot-mcp-server |
| LINE Messaging API SDKs (line-bot-sdk-nodejs etc.) | Full API incl. webhooks/replies the MCP server lacks | REST + webhooks only | https://developers.line.biz/en/docs/messaging-api/ |

LINE is the rare platform whose *vendor* published the MCP server — strongest
first-party signal in this whole map, and directly relevant to a Thai client base.

### (c) WhatsApp Cloud API service messaging

| Candidate | What it is | Protocols | Source |
|---|---|---|---|
| Meta WhatsApp Cloud API | The only supported path since On-Premises API deprecation (Oct 2025); 24-h service window, template messages outside it, per-message fees | Graph API (REST) + webhooks; **no official MCP** | https://developers.facebook.com/documentation/business-messaging/whatsapp/about-the-platform |
| marco2901/whatsapp-mcp-server | Open-source: webhook receiver + Graph client + FastMCP tools | **MCP** over Cloud API | https://github.com/marco2901/whatsapp-mcp-server |
| AnythingMCP WhatsApp | Hosted MCP, 14 tools (text, templates, media, interactive buttons, profile) | **MCP** (hosted) | https://anythingmcp.com/guides/whatsapp-business-to-mcp |
| Meta Business Agent | Meta's own hosted AI agent on WhatsApp, custom connectors to external APIs | Meta-proprietary, not MCP/A2A | https://www.messagecentral.com/blog/whatsapp-business-api-complete-guide |

Meta is building its *own* agent product rather than exposing MCP — the one large
platform in this map betting against the open protocol layer.

### (d) Email

| Candidate | What it is | Protocols | Source |
|---|---|---|---|
| Gmail MCP (Anthropic connector) | **Already held.** Read/search/send/label as the signed-in user | **MCP** (remote, OAuth) | https://claude.ai (connector directory) |
| **Resend** | Official MCP Apr 2026; hosted remote MCP at mcp.resend.com/mcp with OAuth since Jul 2026; 10 tool groups incl. inbound email + attachments, broadcasts, scheduling; adopted Agent Plugins Standard Aug 2026 | **MCP** (local + hosted remote, OAuth 2.1) | https://resend.com/changelog/remote-mcp-server · https://github.com/resend/resend-mcp |
| SMTP/IMAP direct | Universal fallback, no identity/deliverability story | SMTP/IMAP only | — |

Gmail = a person's mailbox; Resend = the *product's* transactional/broadcast sender.
Different capabilities; both protocol-covered. Email is the most protocol-mature class here.

### (e) Cloud file storage pull

| Candidate | What it is | Protocols | Source |
|---|---|---|---|
| Google Drive MCP (Anthropic connector) | **Already held.** Search/read/create/share | **MCP** (remote, OAuth) | https://claude.ai (connector directory) |
| Cloudflare R2 (already in-product) | Karant's own object store; presigned GETs (see CLAUDE.md R2 lesson) | S3 API only, no MCP | https://developers.cloudflare.com/r2/ |
| Dropbox / OneDrive community MCPs | Community wrappers on the official registry / Smithery | **MCP** (unofficial) | https://registry.modelcontextprotocol.io |

### (f) Persistent host / cron substrate

Not a tool-protocol class at all — no substrate speaks MCP *as the control surface*;
this is the largest structural gap (section 3).

| Candidate | Cron/persistence story | Protocols | Source |
|---|---|---|---|
| Fly.io Machines | Cheapest credible always-on worker floor; scheduled Machines; multi-region | REST Machines API; no MCP control plane | https://northflank.com/blog/railway-vs-flyio |
| Railway | One managed place for API + worker + cron (Hobby tier fits) | REST/GraphQL API; no official MCP | https://northflank.com/blog/railway-vs-flyio |
| VPS + systemd timers | Exact-time cron, full control, no platform risk; all ops manual | SSH only | — |
| GitHub Actions cron | Free but UTC-cron with 5-min floor, **5–30 min silent delays at peak, jobs dropped under load**; 2026: IANA-timezone schedules added | GitHub API/webhooks | https://github.com/orgs/community/discussions/156282 · https://cronbuilder.dev/blog/github-actions-cron-schedule.html |

GH Actions cron is fine for "roughly hourly", disqualifying for "message a person at
09:00" — the delay is silent, and silent is the failure mode this repo already names.

### (g) Agent-tool benchmarks

| Candidate | What it measures | MCP-native? | Source |
|---|---|---|---|
| BFCL v4 (Apr 2026) | Holistic agentic eval: Agentic 40%, Multi-Turn 30%, Live 10%, Non-Live 10%, Hallucination 10% | No (abstract function calls) | https://www.spheron.network/blog/tool-calling-benchmarks-bfcl-tau-bench-latency-optimization/ |
| τ-bench / τ²-bench | Customer-service agents: user simulator, per-domain policies, stateful consequences | No | https://benchmarkingagents.com/tau-bench/ |
| MCP-Bench | 28 live MCP servers, 250 tools, multi-step tasks | **Yes** | https://arxiv.org/abs/2508.20453 |
| MCP-Universe | 6 domains, 11 real MCP servers (navigation, repos, finance, 3D, browser, search) | **Yes** | https://arxiv.org/abs/2508.14704 |
| Validity audit (2026) | 18.5% evaluator–human misalignment across BFCL v4, τ²-Bench, LiveMCPBench, MCP-Atlas (92/496 tasks) | — | https://arxiv.org/abs/2607.02577 |

The audit result is the load-bearing fact: benchmark scores carry a measured ~1-in-5
evaluator error rate — a green leaderboard number is evidence about the *evaluator* as
much as the model. Same lesson as "a check that cannot fail is not a check".

---

## 3. GAP table — best tool today vs what protocol adoption would unlock

| Capability | Best today | Protocol gap | If closed, then |
|---|---|---|---|
| (a) Telegram | Community MCP wrappers over Bot API; send-side solid | No official server; no webhook→agent standard | If Telegram shipped a first-party MCP (as LINE did), bot control becomes a registry install instead of a maintained wrapper; the receive loop still needs a host |
| (b) LINE | **Official MCP server** — gap already closed on the send side | MCP server is preview-grade; reply/webhook flow absent | If LINE promotes it past preview + adds reply tokens, a full LINE OA conversation loop runs off-the-shelf; today the webhook half is custom |
| (c) WhatsApp | Community MCP or hosted third-party | Meta withholding MCP; pushing proprietary Meta Business Agent instead | If Meta exposed Cloud API as official MCP, service messaging joins the swappable-champion pool; until then every champion here is unofficial and revocable by Meta policy |
| (d) Email | Gmail MCP (held) + Resend hosted MCP (OAuth) | Effectively closed | Champion binding is a choice, not a build. Watch the Agent Plugins Standard (Resend, Aug 2026) as a possible layer above MCP |
| (e) Storage | Google Drive MCP (held); R2 in-product | Closed for Drive; R2 is S3-only | An R2/S3 MCP would let agents pull corpus objects through the same door as Drive — but Karant's cage may *want* R2 below the protocol layer |
| (f) Cron/host | Fly.io or Railway by hand | **Largest gap**: no substrate exposes provision/schedule/logs as MCP; scheduling is below the protocol layer everywhere | If a PaaS shipped "MCP control plane" (deploy, cron, read logs as tools), agents could self-provision persistence; today this is exactly where RUNNER.md's discipline applies — a human provisions, the agent reports |
| (g) Benchmarks | MCP-Bench / MCP-Universe for MCP-specific; BFCL v4 for general | No per-*server* conformance suite — benchmarks rank models, nothing certifies a server | If the official registry added conformance/eval badges, champion selection becomes data-driven; today it is reputation-driven, with an 18.5% evaluator error rate behind published scores |

---

## 4. Extrapolations (falsifiable, dated)

1. **By 2027-03-31, Telegram or Meta (at least one) publishes a first-party MCP server
   for its bot/business-messaging API.** Falsified if neither has a vendor-owned repo or
   hosted endpoint by then. Basis: LINE (done), Resend (done), and MCP's stateless
   2026-07-28 core removing the main hosting objection.
2. **By 2027-06-30, at least one major PaaS (Fly.io, Railway, Render, or Vercel) ships
   an official MCP server covering deploy + scheduled-job control.** Falsified if none
   exists. Basis: class (f) is the widest capability-over-protocol overhang on this map.
3. **By 2027-01-31, the official MCP registry surfaces some verification/conformance
   signal per server (badge, test result, or version-pin attestation) beyond namespace
   ownership.** Falsified if listings still carry no machine-checkable quality field.
4. **By 2027-06-30, no new agent↔agent protocol launched after 2026-09 reaches 50
   named adopting organizations; new entrants position as A2A/MCP layers.** Falsified
   by a counterexample. Basis: both ACPs folded into A2A within ~a year.
5. **By 2027-03-31, MCP-Universe or MCP-Bench (or a successor) is cited in at least one
   frontier-model release announcement as a headline agentic metric.** Falsified if
   model cards still quote only BFCL/τ-bench-style abstract-tool evals.

---

*Recon method: WebSearch sweeps 2026-09-06; secondary sources marked as such. Nothing
here was executed; no candidate was installed or tested.*
