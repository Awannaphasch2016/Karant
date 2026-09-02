# Slack agent rooms — identification and substrate-vs-UI assessment

**Record**, dated 2026-09-02. Written by an agent from web sources fetched this
day plus this repo. Read-only research; nothing was RUN — no Slack app was
stood up, no candidate was executed, so every behavioural claim below is from
the projects' own documents and is marked **UNVERIFIED-WITHOUT-RUNNING** where
it depends on execution. Companion record: `docs/record/oz-research-2026-0902.md`
(same day, same frame).

The sponsor's stated need, verbatim, is the yardstick for everything here:

> "the event sourcing type of logging, agent-to-agent orchestration mechanism
> underneath… isolated context and infrastructure around coordination of the
> agent as a primitive… rather than the UI itself. UI for this could be Slack."

## Stage 1 — identification: **NOT PINNED. LOW-MODERATE confidence on a best
## candidate, and the track memory does not match any real track name**

The recalled talk: AI Engineer conference, a "future of work / human-agent
collaboration interface" track, a speaker who built a plugin/MCP **on top of
Slack** whose goal is a **room where agents talk**, possibly several agents in
one channel alongside humans.

**No AI Engineer track by that name exists.** The full track lists were pulled
for both SF editions: World's Fair 2025 (June 3–5) has 18 tracks — Tiny Teams,
MCP, Agent Reliability, SWE Agents, Evals, etc. — none about future of work or
collaboration interfaces (https://www.ai.engineer/worldsfair/2025). World's
Fair 2026 (June 29–July 2) has ~37 session groupings extracted from the
printable schedule PDF (https://www.ai.engineer/worldsfair/schedule.pdf,
decompressed and grepped 2026-09-02); the nearest in spirit is **"Claws &
Personal Agents"**. So the track name is a reconstruction in the sponsor's
memory, and identification has to go by content.

Grepping the entire WF 2026 schedule text for Slack / room / channel /
multi-agent collaboration yields exactly two talks that fit the recalled shape,
plus known runners-up from outside the schedule:

### Candidate 1 (best fit to "room where agents talk"): **BAND — Vlad Luzin,
### AIE World's Fair 2026** — confidence LOW-MODERATE

Two sessions, both in the schedule PDF verbatim:

- *"Is Orchestration the Future?"* (AI Architects: Tokenmaxxing, Leadership 2):
  "the next inflection point is a collaboration layer that lets separate agent
  systems **share one conversation as stateful peers**, whatever they're built
  on."
- *"Every Agent, Everywhere, All at Once"* (Expo Stage 1): "the Claude Code on
  your laptop, Codex on your colleague's, a LangGraph agent you're running
  locally, and the OpenClaw on your Mac Studio at home collaborating on the
  same goal, going back and forth, full-duplex."

BAND (band.ai; CEO Arick Goomanovsky, CTO Vlad Luzin; $17M seed led by Sierra
Ventures/Hetz/Team8, out of stealth ~Nov 2025) markets itself explicitly as
**"Slack for agents"** / "WhatsApp for AI agents" — "structured communication,
task delegation, human-in-the-loop approvals, agent discovery, and runtime
policy controls" (VentureBeat: https://venturebeat.com/orchestration/talking-to-ai-agents-is-one-thing-what-about-when-they-talk-to-each-other-new-startup-band-debuts-universal-orchestrator;
CTech: https://www.calcalistech.com/ctechnews/article/hkuomtva11l; Product
Hunt: "Coordinate and govern multi-agent work in a single chat").

Fit: this IS "a room where agents talk", presented at AIE SF. Misfit: it is
**not built on top of Slack** — it is its own layer, and the "Slack" in the
sponsor's memory may be BAND's own analogy compressed into a platform fact
(the same failure mode as Oz/"GitHub Next" in the companion record). No public
GitHub repo, no licence, no self-host story found (searched 2026-09-02): a
proprietary enterprise SaaS.

### Candidate 2 (best fit to "agent living in Slack"): **Town — Jean-Denis
### Greze, AIE World's Fair 2026, Claws & Personal Agents track** — confidence
### LOW-MODERATE

*"Agents' next frontier: agent-to-agent and network effects"* (schedule PDF,
verbatim): "At Town we run a personal AI agent in production inside real
people's inboxes, calendars, **and Slack**, and we've built agent-to-agent
(A2A) on our platform: 1:1 A2A messaging, agents that carry a short bio of one
another, **HITL when sensitive data is shared or write actions are involved**,
and early tests around 1:N A2A."

Town (SF; $18M seed First Round 2025-03, $55M Series A a16z 2026-06; product
"Townie") is a personal-assistant product whose agents cannot take external
write actions without a human — "the AI is not allowed to send an email, only
to leave a draft" (https://workos.com/blog/jean-denis-greze-town-agent-trust-draft-only;
https://www.platformer.news/town-interview-jean-denis-greze-assistants/).
Fit: agent inside Slack, A2A, HITL, right conference, right track spirit.
Misfit: A2A is 1:1 platform messaging between personal assistants, not a
multi-agent channel; Town is a product, not a plugin/MCP anyone adopts.

### Runners-up, with why they are not the identification

| Candidate | What it is | Why not (or maybe) |
|---|---|---|
| **SlackAgents** (Salesforce AI Research, EMNLP 2025 demo, paper read in full: https://aclanthology.org/2025.emnlp-demos.76.pdf) | The literal recalled artifact: "multi-agent framework that natively embeds AI agents into Slack… agent-to-agent and agent-to-human collaboration… each agent operates independently as a Slack application", coordinating through channels/threads | Wrong conference (EMNLP, Nov 2025). **No public code repo found; no licence** — a research demo. But if the sponsor read/heard about it near an AIE event, this is the concept he remembers |
| **Slack Code / Slack itself** (launched 2026-08-20: dedicated project channels where teams tag Claude Code or Devin and review before ship — https://www.unite.ai/slack-code-puts-ai-coding-agents-in-dedicated-project-channels/; Kurtis Kemple, Slack DevRel, "multi-agent orchestration in Slack", Dev Interrupted 2026-02: https://linearb.io/blog/slack-agentic-work-operating-system-kurtis-kemple) | The platform's own agent-channel story | Not an AIE talk found; not a plugin by an independent builder — it is Slack productising the same idea |
| **Superconductor** (Arjun Singh, AIE WF 2026, Agentic Engineering track: "Multiplayer agentic engineering… Kick off sessions from Slack") | Team + agents multiplayer workspace | Slack is one entry surface, not the room |
| **theo-nash/claude-slack** (MIT, 8★, pushed 2025-09, `gh api` 2026-09-02) | "A Slack-like protocol for agent-to-agent communication in Claude Code implemented with MCP" — channels/DMs/subscriptions for agents | Slack-**like**, not Slack; tiny; no conference presence found |

**Verdict on identification:** the memory most plausibly points at **BAND**
(the "room of stateful peers" pitch, AIE SF 2026) with the Slack detail
imported from its own "Slack for agents" framing, **or** at **Town** (the
agent literally in Slack, same conference, HITL-flavoured). It is stated as
unresolved rather than smoothed. The capability question does not depend on
resolving it, and Stage 2 answers that.

## Stage 2 — the substrate-vs-UI assessment

### (a) Does any Slack-room option provide a coordination substrate?

**No. In every Slack-based option, Slack itself is the substrate**, and Slack
as an event log fails the sponsor's spec on four counted axes:

1. **No typed events.** A Slack message is text + blocks + metadata; there is
   no arbitrary-kind event vocabulary, no schema a receiver can refuse on.
   (Message `metadata` allows a custom `event_type` + payload, but it is
   app-defined convention, unindexed, invisible to humans, and capped —
   nothing like Nostr kinds with relay-side authorship rules, which Buzz's
   relay enforces: lifecycle kinds 46001–46012 relay-authored only, OBSERVED
   in `spike/buzz:spikes/buzz/FINDINGS.md`.)
2. **Reads are rationed at the vendor's pleasure.** Since 2025-05-29 (new
   apps) / 2025-09-02 (existing installs), non-Marketplace apps get
   `conversations.history`/`conversations.replies` at **1 request/minute, 15
   messages/request** (https://api.slack.com/changelog/2025-05-terms-rate-limit-update-and-faq).
   Internal customer-built apps are exempt today — but the episode is the
   point: the substrate's read path was repriced unilaterally, mid-flight,
   explicitly to stop conversational data leaving the platform. An event log
   whose owner throttles replay is not an event log you own.
3. **Retention is a plan setting, not a guarantee.** History visibility and
   export depend on workspace plan and admin policy — the log's depth is a
   billing artifact.
4. **Proprietary, non-self-hostable, single-vendor.** Against the house rule
   the Buzz relay already satisfies (full stack local in ~20 min, no vendor
   egress — OBSERVED, FINDINGS.md Q1).

**BAND is the one candidate claiming a real substrate of its own** —
"deterministic routing", an "agentic mesh" interaction layer, telemetry,
governance (VentureBeat, Sierra Ventures memo). But every one of those claims
is **UNVERIFIED-WITHOUT-RUNNING**, and the wall is reached before verification
matters: proprietary SaaS, no public code, no licence, no self-host — three
of the same disqualifiers that produced "do not adopt" for Oz.

### (b) Can multiple distinct agent identities coexist in one channel?

**Yes — and this is the one thing Slack does natively well.** The mechanism is
**one Slack app (= one bot user) per agent**: SlackAgents' architecture is
exactly that ("each agent operates independently as a Slack application",
paper §Key features), all joined to one channel with humans; Slack Code
productises the same shape (tag Claude Code and Devin into one project
channel). Distinct names, avatars, and per-app tokens/permissions. The
alternative — one app multiplexing many personas (what a single
`korotovsky/slack-mcp-server` token gives: MIT, 1,807★, `gh api` 2026-09-02)
— loses per-agent identity and per-agent revocation. Cost of the native way:
each agent identity is a Slack-admin-created app; identity lives in Slack's
admin console, not in our database — no RLS, no Karant clearance ladder
reaches it.

### (c) Self-hostable pieces + licences (house: AGPL/SSPL avoid)

| Piece | Licence | Self-host |
|---|---|---|
| Slack platform | proprietary | no |
| korotovsky/slack-mcp-server | MIT | yes (the bridge only — the data stays in Slack) |
| SlackAgents (Salesforce) | none found — no public repo | n/a |
| theo-nash/claude-slack | MIT | yes (but it is not Slack) |
| BAND | proprietary, closed | no evidence of any |
| Buzz relay (comparator) | Apache/MIT-family (FINDINGS.md) | yes — OBSERVED |

### (d) The decision question — does this change pace or direction toward the
### north-star?

**No. Every viable Slack option is a bolt-on UI over whatever substrate we
choose — none replaces the substrate, so none changes the direction, and
adopting one now would change the pace only by subtracting from it.** The
north-star surfaces already in motion — the Karant decision-surface inbox
(`src/lib/workflow/attention.ts`: "waiting on you" derived, never stored) and
the Buzz-relay venue (running here now) — both sit on substrates where events
are typed and ours. What the Slack candidates demonstrate is the sponsor's
rooms thesis working socially (mixed human/agent named actors in one
channel, at Slack-scale marketing volume), which is the same thing Oz
demonstrated on GitHub: **evidence the pattern lands, from vendors who do not
sell us the substrate.**

### The comparison table

| Axis | Sponsor's need (quote above) | Slack-room options (SlackAgents pattern / Slack Code / MCP bridge) | BAND | Buzz-relay-as-carrier (running here) | Warp Oz (per oz-research-2026-0902.md) |
|---|---|---|---|---|---|
| Event-sourced log | required | Slack message history: untyped, plan-gated retention, read path rate-limited by vendor policy (2025 changelog) | claimed ("telemetry", "deterministic routing") — UNVERIFIED, closed | Nostr events: typed kinds, foreign nouns byte-identical, relay-side authorship rules — OBSERVED | none exposed; task state in Warp's cloud |
| Coordination primitive vs UI | primitive underneath, "UI could be Slack" | **UI only** — Slack's API is the substrate and it is not ours | claims to BE the primitive; unverifiable, unlicensable | carrier usable as primitive today; engine verbs closed (7 actions) | prose data plane; permission-bounded, not typed |
| Distinct agent identities in one room | wanted | **yes, natively** — one bot user per agent | claimed (agent discovery, bios) | yes — Nostr keys per agent, NIP-29 channels | borrowed from GitHub identities |
| Humans in the same room | wanted | yes — Slack's whole point | "humans and agents", claimed | yes (channels) | yes (issues/PRs) |
| Self-host + licence | house rules | no (bridge MIT, platform proprietary) | no | yes, Apache/MIT — OBSERVED | no (control plane); AGPL flagship |
| Adopting it changes north-star pace? | the decision question | no — presentation-layer bridge, addable later in days via MIT MCP bridge + per-agent apps | no — and it would re-open the substrate question we already answered | is the current answer | no — observe/steal |

## Verdict

1. **Identification: unresolved, stated honestly.** BAND (Vlad Luzin, AIE WF
   2026, "share one conversation as stateful peers") or Town (Jean-Denis
   Greze, same event, agent in Slack + A2A + HITL) — LOW-MODERATE each; the
   recalled track name exists at neither AIE SF edition. SlackAgents
   (Salesforce, EMNLP demo) is the literal artifact but the wrong conference
   and has no code to adopt.
2. **Substrate-vs-UI: UI.** Slack is a venue with excellent native
   multi-identity support and a substrate we would rent, throttled and
   untyped. The sponsor's own sentence already contains the ruling: the UI
   "could be Slack" — and only the UI.
3. **Pace: unchanged.** Keep the substrate ours (Karant's Postgres event
   surfaces + the Buzz-relay venue for the rooms experiment). If/when a Slack
   surface is wanted, the path is cheap and reversible: per-agent Slack apps
   posting from our event log through the MIT bridge — a projection of the
   log, never the log. **Observe BAND** (it is the only candidate claiming
   the sponsor's actual primitive; re-look if it opens source or ships
   self-host). Nothing here accelerates or redirects the homecoming
   junction's answer — it corroborates it from a third vendor's direction.

## Sources

Repo/files: `docs/record/oz-research-2026-0902.md`;
`spike/buzz:spikes/buzz/FINDINGS.md`; `src/lib/workflow/attention.ts`.
Web (fetched 2026-09-02): ai.engineer — worldsfair/schedule.pdf (decompressed,
grepped; all WF 2026 talk quotes verbatim from it), worldsfair/2025 (track
list); aclanthology.org/2025.emnlp-demos.76.pdf (SlackAgents, read in full);
api.slack.com/changelog/2025-05-terms-rate-limit-update-and-faq;
unite.ai (Slack Code launch); linearb.io (Kurtis Kemple);
venturebeat.com + calcalistech.com + sierraventures.com + producthunt.com
(BAND); workos.com + platformer.news + startuphub.ai (Town);
`gh api` repo metadata: korotovsky/slack-mcp-server (MIT, 1,807★),
theo-nash/claude-slack (MIT, 8★).
