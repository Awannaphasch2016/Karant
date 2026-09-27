# Recon: Gas City's agent model — can it coordinate Claude subagents? — 2026-09-27

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

**The question**, Anak 2026-09-27. He has forked and extended Gas City. Four
parts: (1) does it coordinate agents through Beads (`bd`)? (2) can it
coordinate Claude Code's in-process subagents — the ones the Agent tool spawns
inside one session? (3) is the agent model generalised, or is there a
first-class subagent? (4) if subagents only originate from one harness, what
SDK/extension surface exists on either side?

**Why it matters here**: 2026-09-21's finding that in-process subagents die
with their session and are invisible off-box (`agents-off-box`). Gas City's
persistent work state (beads + git) is a candidate answer to exactly that.

**Method and scope.** Shallow read-only clones of `gastownhall/gascity`
(main, pushed 2026-09-27), `gastownhall/beads`, `gastownhall/gascity-packs`,
`steveyegge/gastown`, and `Awannaphasch2016/gascity` (Anak's fork), plus the
GitHub compare API. Nothing installed, nothing run — no `gc`, no `bd`, no
dolt. Every quote below is from those repos' source or docs as of this date.
Out of scope on instruction: Gas Town beyond one context section.

**Licences (fact):** gascity — MIT (`LICENSE`, badge in README). gastown —
MIT, "Copyright (c) 2025 Steve Yegge". beads — MIT, "Copyright (c) 2025 Beads
Contributors". gascity-packs — **no LICENSE file found at the repo root; licence
not established.**

---

## 0. What Gas City is, and its relation to Gas Town

`gastownhall/gascity` README: *"Gas City is an orchestration-builder SDK for
multi-agent systems. It extracts the reusable infrastructure from Gas Town
into a configurable toolkit with runtime providers, work routing, formulas,
orders, health patrol, and a declarative city configuration."*

`docs/getting-started/coming-from-gastown.md`: *"Gas City is the platform that
machinery was extracted into. Two things changed. First, the orchestrator
hardcodes **zero roles** — every role you knew is now configuration … Second
… the orchestrator can now run a formula as a **graph across many agents, out
of your session** — decomposing a job into beads, fanning the ready ones out
in parallel, gating each step on its dependencies, and retrying failures to
completion."*

Gas Town itself now ships as a *pack* on Gas City: `gascity-packs/gastown/
pack.toml` header — *"Gas Town — domain-specific coding workflow pack.
Gastown roles: mayor (coordinator), deacon (patrol), boot (watchdog), dog
(utility recovery), plus rig-scoped agents (witness, refinery, polecat)."* So
Mayor and polecats are, in Gas City terms, configuration: *"Every entry on the
right is **configuration** — a user-configured agent plus a prompt template —
not a built-in platform type"* (mapping-tables intro, same doc). The role
table maps Polecat → *"Scalable/transient agent config (a pool —
`min`/`max_active_sessions`). An operating *style*."* and Crew → *"Persistent
named agent config. An operating *style*."*

Context, one paragraph, on upstream Gas Town (`steveyegge/gastown`, the
pre-extraction orchestrator): its glossary defines Polecats as *"Worker agents
with persistent identity but ephemeral sessions. Each polecat has a permanent
agent bead, CV chain, and work history"*; town-level roles are Mayor, Deacon,
Dogs; rig-level are Polecat, Refinery, Witness, Crew. All of them are
processes Gas Town spawns and owns, *"coordinated with tmux in git-managed
directories"* (glossary, first line). Its propulsion rule is GUPP: *"If there
is work on your Hook, YOU MUST RUN IT."*

## 1. Does it coordinate through Beads?

**Yes, and the coordination primitive is the claimed work item, not the
agent.** Beads README: *"Distributed graph issue tracker for AI agents,
powered by Dolt"* … *"Beads provides a persistent, structured memory for
coding agents."* The whole loop in its own flowchart: `bd create` → dependency
graph → `bd ready` (claimable work) → `bd update --claim` ("agent takes it")
→ `bd close` → blockers released. The FAQ shows the agent-facing surface:
`bd ready --assignee agent-name` and `bd update bd-a1b2 --claim`
(*"Atomically claim an issue (assignee + in_progress)"*).

What `bd` knows about an agent is an **assignee string**. There is no process
handle, no PID, no session — anything that can execute the `bd` CLI (or hit
its MCP server, `beads-mcp` on PyPI) and write a name into `assignee` is an
agent to Beads. That IS the generalised model: the ledger coordinates via
claimed issues, and the claimant's nature is out of scope for the ledger.

Gas City abstracts even that behind a provider seam: README — *"The `bd`
(beads) provider is the default. To use a file-based store instead (no
dolt/bd/flock needed), set `GC_BEADS=file`"*. Work routing on top of beads is
Gas City's own: convoys (*"Convoys stay bead-backed grouping and lineage"*),
`gc sling`, formulas compiled to bead graphs (*"For v2 formulas … the
orchestrator executes control beads; agents execute work beads"* —
coming-from-gastown), and GUPP survives as the hook claim: an agent's
recovery nudge is literally *"Run gc hook --claim --drain-ack --json now; if
it returns work, execute it immediately"* (`docs/reference/config.md`, Agent
`nudge` field).

## 2. The generalised model: agent = config entry + runtime Provider

**Zero hardcoded roles is a checked constraint, not a slogan.** Gas City's own
framework survey (`engdocs/research/w-gc-004-orchestration-framework-survey.md`)
states it: *"The actual unique constraint, per AGENTS.md, is strict: 'If a
line of Go references a specific role name, it's a bug.'"* An agent is a
`[[agent]]` entry in `city.toml` (or a pack's `agents/<name>/agent.toml` +
`prompt.template.md`): name, `dir`/`work_dir`, `scope` (`city` | `rig`),
`prompt_template`, `provider` (claude / codex / gemini / … — 17 built-in
provider profiles per `internal/worker/builtin/profiles.go`), `session`
transport, env, `process_names`. A controller/supervisor loop *"reconciles
desired state to running state"* (README). **There is no first-class subagent
anywhere in this model** — the only agent Gas City knows is one it can start,
observe and stop.

What "can start, observe and stop" means precisely is the runtime `Provider`
interface, `internal/runtime/runtime.go`: *"Provider manages agent sessions.
Implementations handle the details of creating, destroying, and connecting to
running agent processes."* Its methods (all quoted from the interface):
`Start(ctx, name, cfg)`, `Stop(name)`, `Interrupt(name)`, `IsRunning(name)`,
`IsAttached(name)`, `Attach(name)` (*"connects the user's terminal to the
named session"*), `ProcessAlive(name, processNames)`, `Nudge(name, content)`,
`SetMeta`/`GetMeta`/`RemoveMeta`, `Peek(name, lines)` (*"captures the last N
lines of output"*), `ListRunning(prefix)` (*"Used for orphan detection"*),
`GetLastActivity`, `ClearScrollback`, `CopyTo`, `SendKeys`, `RunLive`,
`Capabilities()`. Implementations in-tree: `tmux` (default and fallback —
README: *"tmux is the default session backend **and** the fallback"*),
`subprocess`, `exec`, `acp` (Agent Client Protocol, JSON-RPC over stdio —
config.md `session = "acp"`), `k8s`, `ssh`, `hybrid`, `t3bridge`, and the
external `herdr` backend.

**An in-process Claude subagent structurally cannot satisfy this interface.**
It has no session Gas City created (`Start` is the provider's, not the
harness's), no name in a runtime namespace (`ListRunning`), no attachable
terminal (`Attach`, `Peek`, `SendKeys`), no independent process contract
(`ProcessAlive` inspects a session's process tree that Gas City owns), and no
way to receive a `Nudge` — its only input channel is the parent model's
context. The mismatch is not an implementation gap; the interface's verbs are
about owning a session's lifecycle, and a subagent's lifecycle is owned by
the parent harness turn.

## 3. Claude subagents, question by question

**a. Can a Gas City agent BE a Claude Code session that spawns subagents?
Yes — established two ways.** First, `provider = "claude"` sessions are
ordinary Claude Code processes with whatever tools the harness gives them;
nothing in the provider profile removes the Agent tool. Second, upstream Gas
Town already lives with the consequences: `internal/util/orphan.go` — *"These
are typically subagent processes spawned by Claude Code's Task tool that
didn't"* [clean up]; the Deacon has a command for it (`gt deacon
cleanup-orphans`: *"Claude Code's Task tool spawns subagent processes that
sometimes don't clean up"*), and the orphan detector is written *"to avoid
killing legitimate short-lived subagents"*. So workers spawning subagents is
normal enough that the watchdog special-cases their corpses.

**b. Can Gas City SEE those subagents? Yes — read-only, from the harness's
own transcript files; it does not coordinate them.** This is the sharpest
finding. `internal/sessionlog/agents.go`: *"Claude Code stores subagent files
in {slug}/{session-uuid}/subagents/"*; `FindAgentFiles` globs
`agent-*.jsonl`, `FindAgentMappings` *"scans agent-*.jsonl files alongside
the parent session"* and returns `AgentMapping{AgentID, ParentToolUseID}` —
*"links a subagent to the parent Task tool_use that spawned it"*.
`ReadAgentSession` returns the subagent's full transcript plus an inferred
`AgentStatus` (pending/running/completed/failed). These surface through the
worker API (`Factory.AgentMappings`, `AgentTranscript`). So a Gas City
observing a Claude worker can already enumerate that worker's subagents,
their parent tool-use, transcripts and status — because Claude Code writes
them to disk, not because the subagent reported anything.

The limit is equally explicit. `engdocs/design/structured-stream-format.md`:
*"**inline subagent nesting is outside v1** — subagent mappings and
transcript reads exist as separate worker/API surfaces (`AgentMappings`,
`AgentTranscript`), but `session.structured.v1` deliberately has no reserved
lineage fields … These are provider inline subagents, not Gas City
formula/drain fanout; drain correlation stays in beads, convoys, formulas,
and events."* That last sentence is Gas City's own answer to question 3: the
things it coordinates are beads; a provider's inline subagent is a
transcript artifact it can read, not a worker it dispatches.

**c. Is there a hook surface that would let subagent dispatch/finish flow
into beads?** Nothing purpose-built, but both halves of the plumbing exist
and are the pattern this repo already runs. `bd` is a CLI with hooks-oriented
setup — README: *"bd setup claude # Claude Code - installs hooks/settings"*
(what exactly those installed hooks do was **not verified** here; the claim
is only that beads ships Claude Code hook integration). On the Karant side
the proven local pattern: `.claude/settings.json` wires `PreToolUse` on
`Agent` → `scripts/hooks/agent-dispatch-log.mjs` and `SubagentStop` →
finish/verdict hooks, writing rows to the shared Postgres record. Point those
same hooks at `bd create` (dispatch, as a wisp or child bead under the
worker's current bead) and `bd close` (finish) and every in-process subagent
becomes a ledger row any Gas City can query — the ingestion point is simply
that `bd` is runnable from any process on the box. Gas City additionally
exposes a supervisor event API (`GET /v0/city/{name}/events` + SSE,
`docs/reference/events.md`); whether an external process can **POST** events
into it was **not established** — the docs read as an outbound feed.

**d. Does the Claude Agent SDK change the answer?** It changes packaging, not
structure. Gas City's own survey of the SDK is precise: *"Multi-agent
support: Subagents spawned via the `Agent` tool with per-subagent prompts and
tool lists. Messages carry `parent_tool_use_id` for tracking"* … *"Claude
Agent SDK has no Task Store and no inter-session messaging — every
coordination problem collapses back to nesting (subagent within parent). Gas
City separates the work (beads) from the workers (sessions) so work survives
session death."* A Gas City-spawned headless process using the SDK can run
subagents and, via the SDK's `PreToolUse`/`SubagentStop` hooks, report them
into beads — same pattern as (c), programmatic instead of settings.json. The
subagents remain in-process children either way. There is no Gas City SDK
*for* a subagent; the extension points are packs (agents/, formulas/,
orders/, commands/ — `docs/reference/config.md` header), providers
(`docs/agent-provider-integration.md` upstream; provider profiles +
`session = "acp"` in Gas City), and the beads/event surfaces above.

## 4. Vocabulary against Karant's line model

| Gas City term | Definition (source) | Karant analogue |
|---|---|---|
| bead / issue | *"Git-backed atomic work unit"* (gastown glossary); hash-ID'd, dependency-aware (`bd` README) | a station's unit of work; closest to a run's persisted rows |
| convoy | *"bead-backed grouping and lineage"* (coming-from-gastown) | a run/chain — related work walked as one |
| formula (v2) | steps with `needs` gating readiness; *"orchestrator executes control beads; agents execute work beads"* | the eleven-station line itself — `v2-model.ts` |
| order | *"**Exec order** for shell or orchestrator-side logic; **formula order** to instantiate agent-driven work"* | a station that needs no LLM vs one that does |
| wait | first-class blocking mechanism (waits + mail, session `wait_store`) | `attention.ts` "waiting on you" — but Karant DERIVES it, Gas City stores it |
| converge gate | *"a gate — manual approval or a condition script — decides whether to iterate again or stop"* (understanding-formulas) | the rework ceiling + Approval decision points |
| PendingInteraction | *"a blocking interaction raised by a session … structured approvals, questions"* (runtime.go) | an `ask` — same shape: kind, prompt, options |
| hook (GUPP) | *"a special pinned Bead for each agent … when work appears on your Hook … you must run it"* | no analogue: Karant dispatches; agents do not pull |

Mapping against the six decision types: Gas City's gates are **Approval** and
**Accuracy** shaped (manual approval / condition script / review formulas
that *"gate each phase"*). It has nothing shaped like **Scope** or
**Direction** as a typed decision bound to a station — a human deciding
"which way" is just prompt content to a coordinator agent. Karant's
decision-point vocabulary (32 typed points, six types) is finer-grained than
anything in Gas City's formula spec as read.

## 5. Anak's fork

Found: `Awannaphasch2016/gascity`, public fork of `gastownhall/gascity`,
last pushed 2026-09-25. (No repo named "gas-city-factory" exists under that
account; the "factory" name appears inside the fork — the deploy-agent prompt
opens *"You are a deployment agent in a software factory."*) Compare API:
**9 commits ahead, 107 behind** upstream `main`. Every added file sits in a
new `gascity-aws-deploy/` layer (plus root-level helper scripts); **no
upstream Go source under `internal/` or `cmd/` is modified**. What the layer
is, from its own files:

- a **Telegram approval bot** (`bot/telegram_bot.py`, Dockerfile,
  docker-compose) and a Telegram **Mini App** (`miniapp/index.html`);
- `config/responsibilities.json` — an approval-routing registry: named
  humans (Anak, "nordice") each carrying `responsibilities`
  (`deployment_approval`, `security_review`, `code_review`,
  `architecture_review`, `budget_approval`), some with
  `requires_multiple`/`required_count: 2`;
- one configured agent: `city.toml` with `[extmsg] enabled = true` and
  `[[agent]] name = "deploy-agent", provider = "claude"`, whose prompt
  defines a wire protocol: *"APPROVAL_NEEDED: responsibility_type | title |
  details"* answered by `APPROVAL_GRANTED`/`APPROVAL_REJECTED`, and *"Never
  proceed with sensitive actions without approval"*;
- AWS deployment scripting (Doppler secret fetch, one-command deploy, a
  Flask API shim).

Read against upstream: he extended the **human-approval surface** (Gas City's
`extmsg` + his responsibility routing), not the agent model. His fork answers
Karant's Approval decision type over Telegram; it does not touch the
subagent question. The commit messages are iterative debugging ("Fix asyncio
event loop in bot polling thread", "Use synchronous Telegram API calls in
polling thread"), consistent with a working spike rather than a finished
layer.

## 6. What it would take — Karant's agents as Gas City workers, and what would be lost

**What it would take** (all of this is proposal, none of it run):

1. **A box that keeps sessions.** Gas City requires tmux, git, jq, plus
   dolt/bd/flock for the default beads provider (README prerequisites). The
   deployed product cannot host it (Vercel: no subprocess); this is a
   dev-box/runner-class deployment, same class as `local-build.ts`'s
   constraints.
2. **Each `.claude/agents/*.md` becomes an agent definition**:
   `agents/builder/agent.toml` + `prompt.template.md` with
   `provider = "claude"`, rig = the karant repo. The four agents' prompts
   port nearly verbatim; their tool allowlists become harness config.
3. **Dispatch inverts from push to pull.** Today the parent session calls the
   Agent tool and the subagent inherits context. Under Gas City, work is a
   bead (`bd create` + `gc sling`), the worker claims it off its hook (GUPP),
   and everything the worker needs must be **serialised into the bead**,
   because there is no parent context to inherit. That is the single largest
   port cost: recon/builder briefs here are long and context-rich.
4. **Results invert too**: instead of a report returning into the caller's
   context, the worker closes the bead and mails; the dispatcher must wait or
   poll. Karant's `attention.ts`-style derivation would need a beads-side
   twin.
5. **The bridge for in-process subagents** (the cheap, separable piece): the
   existing `PreToolUse`/`SubagentStop` hooks gain `bd create`/`bd close`
   calls, so subagent activity lands in the same ledger as owned workers.
   This works with or without adopting Gas City itself.

**What would be gained** — precisely the `agents-off-box` gap: work that
survives session death (*"Gas City separates the work (beads) from the
workers (sessions) so work survives session death"*), cross-box visibility
via Dolt push/pull, and a health patrol that restarts stalled workers —
today, a dead recon dies silently with its session.

**What would be lost** versus the current record-based dispatch logging:

- **One ledger becomes two.** Karant's dispatch rows live in the shared
  Postgres record behind RLS and the one-door; beads is a Dolt database with
  its own sync, own auth story, outside every policy in `0001`–`0088`. Two
  sources of truth for "what ran" is the drift class this repo keeps paying
  for (three spend numbers, #87 F1).
- **Context inheritance and the fork.** A forked subagent inherits the full
  conversation; a Gas City worker starts cold from a prompt template. Tasks
  that lean on inherited context (this recon's own retarget mid-flight, for
  example) have no equivalent.
- **The consent boundary.** Subagents run inside the parent harness's
  permission system; no agent message can authorize anything. Gas City
  workers are autonomous sessions with their own trust configuration
  (`dialog_trust_*` in `internal/runtime`) — a materially weaker human-consent
  story than the one CLAUDE.md is built on, unless every sensitive action is
  routed through gates the way Anak's fork routes deployments.
- **Model/cost stamping.** The dispatch hook records model and task per
  launch into the record for later analysis (its header quotes Anak's
  2026-09-21 instruction); beads' assignee string carries none of that —
  usage would come from Gas City's sessionlog usage extraction instead, a
  different pipeline with different gaps.
- **Dependency weight**: tmux + dolt + bd + flock + a supervisor daemon,
  against today's zero-infrastructure hooks.

## What I could not establish

- **Whether an external process can write into Gas City's event feed.**
  `docs/reference/events.md` documents `GET` list/SSE routes only; an event
  *ingest* endpoint was neither found nor ruled out.
- **What `bd setup claude` actually installs** (which hook events, what they
  write). Asserted only that the integration exists, from the README line.
- **Anything about runtime behaviour.** Nothing was installed or executed;
  every mechanism above is read from source and docs, not observed running.
- **gascity-packs' licence** — no LICENSE file at its root as cloned.
- **Whether "Gas City Factory" exists as a distinct artifact.** The fork is
  named `gascity`; "software factory" appears only inside the deploy-agent
  prompt. If Anak has a separate private repo under that name, it was not
  visible to `gh repo list Awannaphasch2016 --limit 100`.
- **Upstream Gas Town's current subagent stance beyond orphan cleanup** — its
  docs were read selectively (glossary, README, orphan/deacon code) per the
  retargeted scope.
