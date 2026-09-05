# OZ research — identification and assessment against the Buzz frame

**Record**, dated 2026-09-02. Written by an agent from web primary sources
(fetched this day) plus this repo. Nothing here was RUN — unlike the Buzz spike,
no Oz component was stood up, so every behavioural claim about Oz is marked
**UNVERIFIED-WITHOUT-RUNNING** where it depends on execution. Sources are the
projects' own repos/docs wherever one exists; a Warp blog post is used only for
Warp's own positioning statements, quoted as marketing, not as measurement.

## Identification — MODERATE-HIGH confidence, with one named misfit

**"OZ" is Warp's Oz** — the agent-orchestration platform at `oz.warp.dev`,
launched April 2026 by Warp (Denver Technologies, Inc.), announced in
"Introducing Oz: the orchestration platform for cloud agents"
(https://www.warp.dev/blog/oz-orchestration-platform-cloud-agents). It is the
only prominent project named Oz in the agent-orchestration space: GitHub repo
search for name:oz + agent orchestration surfaces essentially nothing else above
noise, and the Oz-adjacent repos with real stars are all `warpdotdev/*`
(`oz-skills` 823★, `oz-for-oss` 306★, `oz-agent-action` 118★, `oz-agent-worker`
41★ — `gh repo list warpdotdev`, 2026-09-02).

Two facts in the sponsor's description fit imperfectly, and honesty requires
naming them rather than smoothing them:

1. **"Open source" is half-true.** Warp — the client, "an agentic development
   environment, born out of the terminal" — was open-sourced 2026-04-28
   (`github.com/warpdotdev/warp`, 64,712★, AGPL-3.0 with two MIT UI crates).
   **Oz itself, the cloud orchestration control plane, is proprietary.** Open
   pieces of the Oz ecosystem: `oz-skills` (MIT), `oz-for-oss` (MIT),
   `oz-sdk-typescript` (Apache-2.0), `oz-agent-worker` (**no LICENSE file** —
   README says only "Copyright © 2026 Warp").
2. **"GitHub Next" does not connect.** githubnext.com/projects lists no project
   named Oz or similar (fetched 2026-09-02). The nearest GitHub Next projects in
   *topic* are **Agentic Workflows** ("Towards Natural-Language Programming for
   GitHub Actions") and **Continuous AI** — plausible the sponsor discussed those
   in the same breath as Oz because they occupy the same "agents woven into the
   platform, humans supervising" space, not because Oz is theirs. Also
   plausible: Warp's OSS repo note "OpenAI is the founding sponsor of the new,
   open-source Warp repository" got compressed in a voice transcript into a
   platform-company association.

**On "human-in-the-loop as core thesis": partially supported.** Warp's stated
goal is verbatim: *"our goal is to create a new way of building, where humans
and agents collaborate in the open to ship better software, more quickly"*
(https://www.warp.dev/blog/the-virtuous-loop-of-open-agentic-development). The
platform's oversight design is *steering and review*, not mandatory gates — the
launch post offers "watch the progress of the Oz agent and hop in and steer it"
and "agent <> human handoff to continue work locally". Even the name is the
tell: Warp's own conference talk is titled "The Agent Behind the Curtain" — the
Wizard-of-Oz frame, in which the impressive automaton has a human behind it. So
HITL is load-bearing in Oz, but as **collaboration and steerability**, not as
the hard-gate thesis of, say, HumanLayer. If the sponsor meant a project whose
*entire reason to exist* is the human approval primitive, Oz is the wrong
identification and HumanLayer is the right shape — but it is not named Oz.

### Runners-up, rejected

| Candidate | Why rejected |
|---|---|
| `humanlayer/humanlayer` | HITL *is* its core thesis (approval SDK for agents), but nothing about it is called Oz |
| `agentscope-ai/HiClaw` / `AgentTeams` | "human-in-the-loop task coordination via Matrix rooms" — closest to the sponsor's *rooms* concept, but not named Oz, low profile |
| GitHub Next Agentic Workflows / Continuous AI | Right lab, right topic, wrong name; likely the "same breath" neighbour, not the referent |
| `VasylMedvid77/Oz` | Named Oz, "lightweight agent orchestrator … planning, implementation, review, testing, handoff" — near-zero stars/activity; almost certainly a Warp-Oz-era hobby repo |
| `subgraph/oz`, `outmoded/oz`, `metasoarous/oz` | Sandboxing / web auth / dataviz — not agents |
| Warp `oz-for-oss` alone | Real and open (MIT), but it is a satellite of the platform, not "the project" |

Everything below assesses **Warp's Oz** (platform + its open satellites), read
through the Buzz frame of `spike/buzz:spikes/buzz/FINDINGS.md`.

## 1. Core thesis, in its own words

- *"Warp is an agentic development environment, born out of the terminal. Use
  Warp's built-in coding agent, or bring your own CLI agent (Claude Code, Codex,
  Gemini CLI, and others)."* — `warpdotdev/warp` README (2026-09-02).
- Launch post positioning: 2026 as *"the year of agent orchestration"*; *"Claude
  Code is built for individuals, Oz is built for teams."*
  (warp.dev/blog/oz-orchestration-platform-cloud-agents)
- *"humans and agents collaborate in the open to ship better software, more
  quickly"* (warp.dev/blog/the-virtuous-loop-of-open-agentic-development).
- `oz-for-oss` README: *"Workflows and skills to help people and agents
  collaborate on open-source software with the power of Oz!"* — intelligence in
  `.agents/skills/`, a webhook control plane, humans initiating via slash
  commands.

## 2. Architecture through the Buzz frame: carrier vs engine

Buzz's measured shape (FINDINGS.md, OBSERVED): **open carrier, closed engine** —
foreign nouns travel byte-identical through the event log; foreign *verbs* are
refused at ingest (`unknown variant 'karant_station', expected one of
send_message, send_dm, …` — seven actions, five triggers), lifecycle kinds
46001–46012 are relay-authored only, and the engine **silently drops** foreign
keys it stored (`OK=true`, keys gone from the `workflows` table).

Oz inverts this almost exactly:

- **The data plane is prose, and therefore maximally open.** Oz's unit of
  instruction is a natural-language task plus markdown **skills**
  (`.agents/skills/*/SKILL.md`, per `oz-skills` README: skills are "markdown
  files that teach AI agents about your conventions"). Karant vocabulary —
  stations, decision points, RACI parties — would pass through untouched because
  *nothing validates it at all*; an LLM interprets it. Where Buzz's carrier
  keeps your nouns and its engine ignores them with a green OK, Oz's engine
  *reads* your nouns — with LLM reliability, not schema reliability.
- **The verb surface is not enum-closed; it is permission-bounded.** There is no
  `WorkflowDef` grammar with seven verbs. An Oz agent runs real shell commands
  in a cloud environment; the closure is imposed by environments, secrets
  scoping, and profiles/permissions, plus GitHub-side identity: *"agents always
  operate using the GitHub permissions of the triggering user"* (docs.warp.dev,
  team access/billing/identity page, via search snippet). **UNVERIFIED-WITHOUT-
  RUNNING**: how tightly a cloud-agent profile actually constrains a determined
  prompt was not tested here.
- **Structured surfaces exist at the edges**, not the core: `oz-agent-worker`
  receives task JSON (env, secrets, image, sidecars — deliberately kept out of
  argv/env of the subprocess) over an *outbound* WebSocket to Warp's servers;
  `oz-for-oss` skills demand structured outputs (e.g. review-pr writes
  `review.json` with critical/important/suggestion/nit categories — All Things
  Open write-up corroborating the skill files).

Consequence for us: Buzz would refuse our verbs at a wall you can point at; Oz
would accept anything and give back best-effort interpretation. **Buzz fails
loudly at ingest and silently at the engine; Oz cannot fail at ingest at all.**
Neither carrier is a typed home for `<line>.<decision>` semantics.

## 3. Human gates and approvals — mechanism, and is it real?

Mechanisms, each cited:

- **Interactive permissions (Warp app/CLI):** "Agents notify you when they need
  input, such as permission to run a command or approval to apply a code diff";
  MCP denylist can "require approval before calling certain servers, even if
  they're also in the allowlist"; agent profiles set autonomy scope
  (docs.warp.dev — Agents in Warp; Agent Permissions; Profiles & Permissions
  pages, located via search 2026-09-02; the permissions page returned 404 on one
  legacy URL, content confirmed via the pages above).
- **Cloud-agent steering:** "Agent Session Sharing" links so a team can "watch
  the progress of the Oz agent and hop in and steer it"; explicit
  agent↔human handoff to local (launch post). **UNVERIFIED-WITHOUT-RUNNING.**
- **Process gates in `oz-for-oss` / the Warp OSS repo itself** — this is the
  part observable from the outside, and it is *real and exercised*:
  - Human maintainers apply readiness labels `ready-to-spec` /
    `ready-to-implement` before contributors or agents proceed
    (`warpdotdev/warp` README, "Issue to PR").
  - `evaluate-auto-implement-eligibility-local/SKILL.md` defines **seven gates**
    an issue must pass before an agent may implement *without* a human —
    "The bar is deliberately high", "If any gate fails, or if you are uncertain
    about any gate, the answer is `false`", gates excluding judgment calls,
    unknown root cause, security-sensitive areas, cross-cutting scope. Note the
    inversion: **human involvement is the default; autonomy is the gated
    exception.** That is Karant's own adoption rule ("start at human_gate, move
    only on recorded evidence") arrived at independently.
  - Agent review as a required gate *before* human review on Warp's PRs (All
    Things Open article; secondary source, consistent with the
    `review-pr-local` / `security-review-pr` skills in the repo).
- **Evidence of exercise:** `warpdotdev/warp` issue #15703 (2026-09-01,
  09:45:12) received a substantive triage comment from `warp-for-oss[bot]` at
  09:45:24 — **12 seconds** — and a second triage pass 3 seconds after the
  reporter's follow-up; every one of the six most recent issues had ≥1 comment
  same-day (gh api, 2026-09-02). The loop visibly runs, in public, at volume
  (build.warp.dev advertises "thousands of Oz agents" on the repo).

**Honest comparison with Buzz's gate:** Buzz's `request_approval` was measured
broken — executor logs "Step suspended — awaiting approval", mints a token,
then an outer layer logs `WARN approval gates not yet implemented — see WF-08`
and marks the run `failed` 71 ms in; `workflow_approvals` empty; nothing posted
to the channel (FINDINGS.md Q3, OBSERVED). Oz's *process* gates are observably
exercised in public GitHub state, which is stronger evidence than Buzz offered —
but Oz's *runtime* approval behaviour (does a cloud agent actually suspend and
wait when a profile demands approval, or does something above it time out?) is
exactly the class of claim Buzz taught us not to trust from reading:
**UNVERIFIED-WITHOUT-RUNNING, and the Buzz result is the prior for why.**

## 4. Maturity

- `warpdotdev/warp`: 64,712★, 5,145 open issues, pushed within hours of
  reading (2026-09-02T00:59Z); repo created 2021, source opened 2026-04-28.
  Dev-channel tags near-daily in the visible window (gh api tags).
- Company-backed (Denver Technologies), OpenAI named as "founding sponsor of the
  new, open-source Warp repository" (README) — funded, but also a single-vendor
  dependency and a live strategic alignment to one model vendor.
- Responsiveness: issue triage in seconds (agent), maintainer escalation path
  `@oss-maintainers` documented. Contrast Buzz's RFC #2754: 5 weeks unanswered.
  Closest analogous thread found on the open satellites: `oz-agent-worker` #69
  "Release helm charts into a registry", open since 2026-05-06 with 3 comments —
  the open-source *satellites* move much slower than the flagship repo.
- Satellites: `oz-skills` 823★ (created 2026-01), `oz-for-oss` 306★ (2026-03),
  SDKs 26★/21★. Young, active, small.

## 5. Self-hostability + licence — the house-rules wall

- **The Oz control plane cannot be self-hosted.** `oz-agent-worker` exists to
  run the *execution* on your infrastructure (Docker/K8s/direct/command
  backends), but it is "Self-hosted worker for Oz cloud agents" that "connects
  to Oz via WebSocket" and "requires a Service account API key with team scope
  and network egress to Warp servers" (its README). The brain stays at Warp.
  Compare Buzz Q1 (OBSERVED): the whole relay stood up locally from
  `ghcr.io/block/buzz:main` in ~20 minutes, four containers, no vendor in the
  loop.
- **Licences, from the files:** `warpdotdev/warp` — *"Warp's UI framework (the
  `warpui_core` and `warpui` crates) are licensed under the MIT license. The
  rest of the code in this repository is licensed under the AGPL v3"* (README);
  LICENSE-AGPL opens *"Copyright (C) 2020-2026 Denver Technologies, Inc. / GNU
  AFFERO GENERAL PUBLIC LICENSE Version 3"*. **House rule: AGPL avoid — the
  flagship is squarely in the avoid column.** `oz-skills` MIT, `oz-for-oss` MIT,
  `oz-sdk-typescript` Apache-2.0 — all fine. `oz-agent-worker` has **no LICENSE
  file at all** (gh api contents, 2026-09-02): not open source in any usable
  sense despite the public repo.

## 6. Venue fitness — the sponsor's rooms

The rooms concept (MEMORY: rooms + agent-collab ladder, #102) wants a
channel-like shared space where **named identities, human and agent alike**,
post and coordinate. Oz's actual surfaces:

- Task threads / agent sessions in the Oz web app, with session-sharing links a
  team can watch and steer — *per-run*, agent-centric, not a standing room.
- **GitHub itself is Oz's room.** The observable coordination space is issues
  and PRs, where `warp-for-oss[bot]`, factory identities (labels
  `factory:wilson`, `factory:revops-factory` on fresh issues — gh api,
  2026-09-02), and humans all post under named identities with a permanent
  transcript. That *is* named-identity human+agent coordination — but the venue
  is GitHub's, borrowed, with GitHub's identity model and no Karant-style RLS.
- No channel primitive of Oz's own; Warp's community coordination happens in
  Slack (`#oss-contributors`).

Verdict on venue: Oz demonstrates the sponsor's rooms thesis *works* (mixed
human/agent named actors in one auditable space), but it does not *provide* the
room — it squats productively in GitHub. Buzz, for all its broken gate, is the
one that actually ships a room primitive (NIP-29 channels on a self-hosted
relay). For the rooms concept, matrix-based HiClaw/AgentTeams and Buzz are
venue candidates; Oz is a pattern to copy.

## 7. Verdict in the house frame: **OBSERVE, and STEAL — do not adopt**

- **Adopt: no.** Three independent disqualifiers: the control plane is a
  proprietary SaaS with mandatory egress to Warp (self-host rule), the flagship
  licence is AGPL (house avoid), and the data plane is prose — there is no
  typed slot where `src/lib/dsl/core.ts`'s vocabulary could live *enforced*
  rather than *interpreted*.
- **Expressing our DSL's human-gate semantics in Oz** (what it would take):
  our `AuthorityPattern` maps onto Oz only as *configuration prose plus
  permission profiles*. `human_gate` ≈ an agent profile requiring approval for
  the relevant action class; `threshold_delegation` / `policy_constrained` ≈
  skill-file instructions (LLM-enforced, i.e. not enforced);
  `dual_authorization` has no Oz primitive at all. `JudgmentShape`,
  `DecisionParties` (RACI), `independentOf` — nothing to bind to; they would
  ride as markdown the way Karant keys rode Buzz's kind-1 tags: carried,
  believed by nobody's engine. Same conclusion as Buzz, reached from the
  opposite architecture: **only two of our verbs map** (Buzz: `request_approval`
  + `send_message`; Oz: "require approval" + "post a comment").
- **Steal (three things, all cheap):**
  1. **Autonomy as the gated exception** — `oz-for-oss`'s seven-gate
     auto-implement eligibility skill, with "uncertain ⇒ false", is the best
     public articulation of our own adoption rule ("start at human_gate, move
     only on recorded evidence"). Steal the gate list shape for when a Karant
     line's decision moves off `human_gate`.
  2. **Readiness labels as human gates in a borrowed venue** — `ready-to-spec` /
     `ready-to-implement` applied by a human before agents proceed: a zero-infra
     human-gate mechanism we could run on Nordize/karant today, consistent with
     our existing triage-label vocabulary (`ready-for-agent`/`ready-for-human`).
  3. **Agent review as a required pre-human gate with structured output**
     (review.json categories) — maps cleanly onto a Karant verify station whose
     performer is an agent and whose decision stays human-accountable, with
     `independentOf` the implementing role — our DSL already says this; Oz shows
     it running at 65k-star scale.

### Point-by-point: Buzz vs Oz

| Axis | Buzz (block/buzz — measured, FINDINGS.md) | Oz (Warp — read, not run) |
|---|---|---|
| What it is | Self-hosted Nostr relay: private team comms + workflow engine | Proprietary cloud orchestration for coding agents + open satellites |
| Core thesis | Private team communication, agents as participants | "Humans and agents collaborate in the open"; orchestration at team scale |
| Open source | Yes, whole stack (relay image pulled and run) | Client AGPL-3.0/MIT; **control plane closed**; worker repo unlicensed |
| Self-host | OBSERVED: full stack local in ~20 min, no vendor egress | Execution only; brain at Warp, outbound WS + API key required |
| Data plane | Open carrier: foreign nouns/tags byte-identical (OBSERVED) | Prose: anything passes, nothing validated — LLM-interpreted |
| Verb surface | Closed enum: 7 actions, 5 triggers, refusal names the set (OBSERVED) | Open-ended shell, bounded by permissions/env, not grammar |
| Foreign-key fate | Kept in log, **silently dropped by engine** (OBSERVED) | Read by the model; fidelity probabilistic (UNVERIFIED) |
| Human gate | `request_approval` exists, **measured broken**: suspend → outer layer fails run in 71 ms, no persisted approval, invisible in channel (WF-08) | Profiles/approvals + process gates; process gates **observably exercised in public** (12-second bot triage, label gates); runtime gate UNVERIFIED |
| Lifecycle authorship | Relay-only (46001–46012 refused from clients) — OBSERVED | Platform-only (task state lives in Warp's cloud) — by construction |
| Maturity | v0.2.1; RFC #2754 5 weeks unanswered | 64.7k★ flagship, near-daily tags, seconds-level (agent) triage; satellite issues slower (#69 open 4 months) |
| Rooms/venue | Ships the room primitive (channels, named keys, self-hosted) | Borrows GitHub as the room; ships none of its own |
| Licence vs house rules | Apache/MIT-family (acceptable) | **AGPL flagship — avoid**; MIT/Apache satellites fine |
| House verdict | Carrier usable, engine not; gate broken | Observe/steal; adopt blocked on licence + SaaS + prose plane |

## Sources

Repo/files: `spike/buzz:spikes/buzz/FINDINGS.md`; `/workspaces/karant/src/lib/dsl/core.ts`.
Web (fetched 2026-09-02): github.com/warpdotdev/{warp,oz-agent-worker,oz-skills,oz-for-oss,oz-sdk-typescript} (READMEs, LICENSE files, trees, issues via `gh api`); warp.dev/blog/oz-orchestration-platform-cloud-agents; warp.dev/blog/the-virtuous-loop-of-open-agentic-development; docs.warp.dev (agent-platform overview; permissions/profiles pages via search); githubnext.com/projects; allthingsopen.org/articles/warp-open-source-agent-first-contribution-workflow (secondary, corroborating skill files); oz-for-oss `.agents/skills/evaluate-auto-implement-eligibility-local/SKILL.md` and `.github/oz/config.yml` (primary, quoted).
