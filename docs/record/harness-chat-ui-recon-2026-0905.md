# Harness chat-UI recon — the surface a seat-user types INTO (#135)

**Record**, dated 2026-09-05. Reconnaissance pull, web + repo read-only:
licences, docs and repo files were fetched and read; **nothing was RUN** — no
library was installed, no agent runtime started, no page rendered. Every
behavioural claim is from the projects' own documents and the repo's own source,
and is **UNVERIFIED-WITHOUT-RUNNING** where it depends on execution. This is the
**delta over the #134 room-UI recon** (`docs/record/room-ui-recon-2026-0905.md`),
not a re-scout of it.

## The delta line — what #134 settled, and the different question this asks

The room-UI recon answered **"what renders the CHANNEL?"** and settled it: Karant's
own tables — `runs` + `run_events` + `asks` + `workflow_artifacts`, folded by
`src/lib/workflow/thread.ts` into typed turns (incl. the decision-gate-as-message,
`kind:"problem"`), badged by `attention.ts` — already ARE the room backend; the
one missing primitive is a free-form human message; build on assistant-ui/
CopilotKit **patterns** (MIT), import no heavy store, avoid Matrix/AGPL.

This scout answers a question that recon explicitly deferred: **"what renders the
CHAT-INPUT surface, streams the reply, and — the load-bearing part — what actual
AGENT is on the other end of the box a non-developer types into?"** #135 is
P'Tar's demand (2026-09-05 phone call): replace the **raw Claude Code terminal**
that seat-users (P'Tar, P'Kob, Anan, Jo, Bogdan, Nordize) use today with a
product chat surface. The terminal is not a metaphor here — it is literally
Claude Code, a full agentic loop that edits files and runs bash. That fact
reframes everything below.

## What the repo already holds for the chat surface (checked before surveying)

The existing conversation surface is
`src/app/(app)/projects/[id]/workflows/[runId]/` (`page.tsx` +
`ConversationClient.tsx`). Read in full, it establishes three load-bearing facts
the survey must respect:

1. **The thread is server state; the client only presses buttons.** Every turn
   comes from `buildThread` over persisted rows. After each server action the
   client calls `router.refresh()` and re-reads — it **never appends a turn from
   client state**, on purpose (the `solver-live` failure: transcript lived in the
   tab, run stayed `running` in the DB). This is the doctrine any streaming kit
   must be bent to, not around.
2. **There is no streaming today, and no free-form chat.** A station that calls a
   model is a **disabled button carrying the station's name** — one press, one
   server action (`runStation`), one refresh (`FACTORY.md §12`: the band must not
   lie about motion). The "composer" at the bottom is **not** a chat box: it is
   `correctStation`, which REPLACES the current station's note verbatim and
   rewinds the run. So the product has a *conversation projection* but not a
   *conversational input* and not token streaming.
3. **The decision gate is already a first-class answerable message.** `asks`
   (typed `reason` CHECK, `options jsonb`, one recorded answer, RLS-isolated,
   answered through the one door) renders as `kind:"problem"`, and `pendingDecision`
   / `SurfaceView` render the inline accept/send-back gate. No surveyed kit
   beats this primitive; they only match it with stream-frame approvals.

**What "the agent does work" actually IS in this repo — the crux.** Two candidate
"agents" exist, and NEITHER is a general chat agent:

- `src/lib/agent/session.ts` is a **read-only retrieval cage** — `agentSearchChunks`
  + `describeAgentScope`, RLS-narrowed to one run. It reaches Postgres and nothing
  else. It cannot edit a file, run a tool, or hold a conversation. It is a *tool
  the agent uses*, not an agent a UI could drive.
- The Factory V2 station engine (`factory-v2/actions.ts` → `runStation`,
  `v2-bundle.ts`, `local-build.ts`) is a **fixed eleven-station HITL line**: each
  station is one synchronous model call that persists a note; `local-build.ts`
  runs `npm build` **only on a dev machine** and **refuses on Vercel** ("Vercel
  gives a function a read-only filesystem, no npm toolchain, and tens of seconds").
  It is a machine that walks a predefined line, not an open agent taking free-form
  instructions.

**Therefore the thing P'Tar talks to today — an open agent that takes "do X" and
edits files/runs bash over many turns — exists in NEITHER path.** It is Claude
Code itself, running on a developer's machine, outside the Karant product. This
is the load-bearing finding: **#135 is not "add a chat box to the V2 engine." It
is "front-end a real coding agent," and Karant does not currently host one.**

## The bar every candidate is held to

1. **Stack fit** — Next.js + Supabase RLS; `src/` reaches Postgres only through
   PostgREST as the signed-in user; every op through a `Ctx` (one door, ADR-0006);
   the thread stays server-authoritative (fact 1 above).
2. **Three render jobs** — (a) streaming assistant text, (b) a tool/station-step
   trace, (c) a decision gate a human answers **in place**.
3. **The agent question** — can the kit drive a *real work-doing agent*, and
   WHERE does that agent execute? Vercel hosts no filesystem/subprocess.
4. **Tenancy + licence** — privately-licensed product; **no AGPL into `src/`**;
   **no cloud substrate holding client conversations.**

## Survey A — the chat-surface kit (streaming text · step trace · inline gate)

| Kit | Licence | Streaming | Tool/step trace | Inline HITL gate | Fit against the bar |
|---|---|---|---|---|---|
| **Vercel AI SDK UI** (`useChat`, v6) | **Apache-2.0** (verified via LICENSE file) | Yes — part-oriented streamed message shape, token previews, `status` state, abort on resubmit | Yes — tool-call parts rendered automatically, partial-input streaming, reasoning blocks | **Yes, native in v6** — `needsApproval` flag (bool or fn), `addToolApprovalResponse`, `onToolCall` returning `undefined` suppresses auto-exec | **Best chat-surface substrate.** Already this stack's idiom, licence-clean, thin. Single-conversation (no rooms) — but rooms are #134's job, and this feeds one thread. The streaming/approval message shape maps cleanly onto AG-UI events (below) |
| **assistant-ui** (12k★, MIT) | **MIT** | Yes — external-store renders YOUR message array; streaming/auto-scroll/markdown handled | Yes — tool-call rendering primitives | Yes — approval gate on external-store runtime (`@assistant-ui/react` ≥0.14.27) | **Best primitive/pattern source** (unchanged from #134). `ExternalStoreRuntime` fits "projection of the log": you own the array, it renders. BUT its native message model is user/assistant/tool — Karant's six turn kinds get squeezed into custom components, at which point the primitives bought little beyond composition |
| **CopilotKit** (37k★, MIT) | **MIT** | Yes | Yes | `renderAndWaitForResponse` / `useHumanInTheLoop` — closest library-level match to ask-as-message | Assumes its own runtime endpoint (a **second door** beside ADR-0006); HITL state lives in the agent session, not a Postgres row RLS sees. **Steal the render-and-wait shape; do not import the runtime.** (unchanged from #134) |

**New since #134 (the delta):** both assistant-ui **and** Vercel AI SDK 6 now ship
**native tool-approval / HITL** as a first-class flag, not a hand-roll. This
lowers the build cost of the inline-gate surface — but note the mismatch: their
approval is a **stream-frame** the agent runtime resolves, whereas Karant's ask is
a **row that survives the tab closing** (`thread.ts`'s founding rule). The kit
renders the gate; the ANSWER must still be written through the one door as an
`asks` row, exactly as `ConversationClient`'s `recordDecision` does now.

## Survey B — the load-bearing question: what AGENT does the box drive?

Four ways to put a real work-doing agent behind the chat box:

| Option | What it is | Where the agent executes | Tenancy | Verdict |
|---|---|---|---|---|
| **A. Drive the existing V2 station engine** | Reuse `runStation` etc.; the "chat" is the station walk | Dev machine (`local-build.ts`), refuses on Vercel | Clean (Karant's own tables) | **Not what #135 asks.** The V2 line is a fixed HITL document/software factory, not an open agent taking "do X." Good for *structured* work; it is not the terminal replacement P'Tar wants. Keep as-is |
| **B. Claude **Managed Agents** via assistant-ui runtime** | Anthropic-hosted agent loop + **sandboxed container per session**; `managed-agents-2026-04-01` beta, `@anthropic-ai/sdk`≥0.113, assistant-ui runtime exists | **Anthropic's cloud** | **VIOLATES the no-cloud-substrate rule** — "conversation data lives in Anthropic's cloud… the API key can see the whole workspace." Session ownership must be validated server-side | **Rejected on tenancy.** Fastest to a demo, wrong on the one constraint Karant will not bend: client conversations must not live on a third-party substrate |
| **C. Claude **Agent SDK** (self-hosted), UI-driven** | The **local** Agent SDK (`@anthropic-ai/claude-agent-sdk`) spawns a `claude` CLI subprocess that runs the agent loop (file edits, bash, tools) on **your own machine**; a UI drives it via `query()` streaming | **A runner you own** (the same machine class as `runners`/0049, `local-build.ts`, RUNNER.md) | **Clean** — agent + conversation stay on Karant-controlled infra | **The recommended agent runtime.** It is the productised form of the raw terminal seat-users use today: same engine (Claude Code / Agent SDK), now driven by a UI over an event stream instead of a TTY |
| **D. Thin custom loop over the Messages API** | Hand-roll an agent loop + tool dispatch | Wherever you host it | Clean | Reinvents the Agent SDK's loop, permission model, session resume. Only if the Agent SDK proves too heavy; not the first move |

**The honest answer to "can `session.ts` be the agent a chat UI drives?" is NO.**
`session.ts` is a retrieval tool, not an agent loop; the V2 engine is a fixed
line, not an open agent. A terminal-replacement chat UI needs a **general agent
runtime that executes on a machine Karant controls** — and that is exactly what
Karant already deferred and half-built: `runners`/`runner_jobs` (0049, zero UI),
`local-build.ts`'s dev-only execution, and `RUNNER.md`. **The chat UI is the
missing front-half of the runner story, and the Claude Agent SDK is the engine
that goes on the runner.**

### What the Agent SDK confirms (docs read 2026-09-05, via claude-code-guide)

Every load-bearing property the terminal-replacement needs is documented and
UNVERIFIED-WITHOUT-RUNNING:

- **Headless drive:** `query({prompt, options})` yields a message stream; multi-turn
  via `resume: sessionId` / streaming input. No CLI/TTY needed.
- **Streaming:** `includePartialMessages: true` emits `StreamEvent`
  (`content_block_delta` → `text_delta` for tokens, `input_json_delta` for
  streaming tool input), then `AssistantMessage` / `UserMessage` (tool results) /
  `ResultMessage` (cost, session id). Exactly the token + tool-trace stream the
  chat surface renders.
- **Persistence & detach:** sessions persist to disk by default; the subprocess
  lives independently, so **closing the tab does not kill the run** — resume by
  id later. Cross-host durability uses a **`SessionStore` adapter (Postgres,
  Redis, S3)** — meaning **the resume backend can be Karant's own database**, a
  clean tenancy fit.
- **HITL:** a `PreToolUse` hook returning `permissionDecision: "ask"` **pauses the
  loop** for a human answer; the hook runs in Karant's process, not the agent's
  context. This is the same "a person answers a gate" primitive as `asks`, now on
  the write/execute side — the corpus-read gate stays `session.ts`'s claims cage.
- **Execution:** subprocess + writable FS required; **container/VM only, ~1 GiB
  RAM + 1 CPU + 5 GiB disk per concurrent session**, one session = one subprocess.
  **Confirmed NOT serverless** (Vercel/Lambda excluded) — the runner split below
  is not a preference, it is the SDK's hosting requirement.
- **Multi-tenant isolation is NOT automatic:** per-tenant `cwd`, `CLAUDE_CONFIG_DIR`,
  `settingSources: []`, `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`, and egress rules must
  be constructed. Session id has no tenant binding — Karant maps id → user.

### Why the split is unavoidable (and already Karant's shape)

Vercel hosts the chat SURFACE (streaming projection, the `asks` gate, the
persisted thread) but **cannot host the agent** (no fs, no subprocess — the SDK
confirms this outright). The agent executes on a runner. This is not a new
architecture — it is `local-build.ts`'s rule ("a developer running `npm run dev`
is NOT on Vercel") and `RUNNER.md`'s managed/self-hosted split, restated for an
interactive agent instead of a build job.

**The transport between the two halves is a bridge Karant must own.** Anthropic's
own Agent SDK docs describe the HTTP/WebSocket-endpoint pattern but ship **no
reusable bridge package**. The **AG-UI** protocol (MIT) has a community
`ag-ui-claude-sdk` integration (Python + TS, released 2026-04-06) that maps the
SDK's message stream onto AG-UI events — a candidate to adopt rather than
hand-roll — but it is **AG-UI-project, not Anthropic-official**, so it is a WATCH,
not a settled dependency. Either way the frontend can be an AG-UI-compatible or
Vercel-AI-SDK frontend; the runner-side glue is a build item Karant owns.

## Survey C — multi-seat identity

Seats are **declared, not authenticated per seat** (memory: seat-casting). Peer
chat UIs bind a conversation to an identity by owning an auth layer (LibreChat,
Open WebUI) — a second identity system Karant must not adopt. Karant's binding is
already decided: a run/thread is RLS-isolated by the **signed-in user + org**;
`asks` addressee (#97, in flight) narrows *who should answer*; #132 resolves seats
as subscribers. The chat surface inherits all of this for free by reading through
PostgREST as the signed-in user — **provided the agent runtime carries the same
identity to Postgres**, which is exactly the `karant_agent_begin` claims cage
(`session.ts`). A runner-hosted Agent SDK session must enter that cage for its
retrieval, so the read side stays RLS-bound even when the agent runs off-Vercel.
This is a genuine open question for build: the Agent SDK's tool that reads the
corpus must go through the caged RPC, not a direct connection. The SDK gives NO
automatic tenant isolation — a shared runner needs per-tenant `cwd`,
`CLAUDE_CONFIG_DIR`, `settingSources: []` and egress rules constructed by hand,
and Karant maps the SDK session id → user (the id carries no tenant binding).

## Ranked verdict

1. **CHAT SURFACE: build on Vercel AI SDK 6 `useChat` (Apache-2.0), keep the
   thread server-authoritative.** It gives streaming text, an automatic tool/step
   trace, and native `needsApproval` HITL in this stack's own idiom, thin and
   licence-clean. Render Karant's `asks` gate through it, but write the ANSWER as
   an `asks` row through the one door (as `ConversationClient` does now) — the kit
   draws the gate, the DB owns it. Steal assistant-ui's external-store composition
   and CopilotKit's render-and-wait shape; import neither runtime.
2. **AGENT RUNTIME: adopt the self-hosted Claude Agent SDK on a Karant-owned
   runner, driven over a bridge Karant owns.** It is the productised form of the
   raw terminal P'Tar wants replaced — same engine, UI-driven over `query()`
   streaming. Every needed property (headless drive, token stream, tab-survivable
   resume with a **Postgres `SessionStore`**, `PreToolUse` "ask" HITL) is
   documented. Anthropic ships no reusable UI bridge, so Karant builds an HTTP/WS
   endpoint on the runner (or WATCHes the community `ag-ui-claude-sdk`, MIT —
   AG-UI-project, not official). Keeps conversations on infra Karant controls,
   which Managed Agents (option B) does not.
3. **REJECT Claude Managed Agents (option B)** despite it being the fastest path
   and having a ready assistant-ui runtime: it puts client conversations on
   Anthropic's cloud, violating the no-cloud-substrate rule. Worth a WATCH only if
   Anthropic ships a tenancy/BAA posture Karant accepts.
4. **DO NOT try to make `session.ts` or the V2 engine be the chat agent.**
   `session.ts` is a read cage; V2 is a fixed line. Keep V2 for structured factory
   work; the terminal-replacement chat drives a general Agent SDK session instead.

## Does this collapse into the #96/#97 pane arc, or is it a distinct build?

**Distinct, but downstream of the same north star and dependent on it.** #96/#97
are the *observe/coordinate* half — a pane that WATCHES runs, renders
`runners`/`runner_jobs`, and addresses asks to people. #135 is the *converse* half
— a surface a person TYPES INTO to drive an agent. They share the backend
(`runs`/`run_events`/`asks`/`attention.ts`) and the identity model, and #135's
agent runtime **is the runner #96 item 2 says has zero UI** — so #135 gives the
runner a front door while #96 gives it a dashboard. Sequencing: **#96/#97 land
first** (they need no new execution substrate and #97's addressee is how a chat
gate gets routed to a named seat); **#135's chat surface can be built on Vercel in
parallel** against a stubbed agent; **#135's agent runtime is gated on the runner
work Karant has deferred since 0049/RUNNER.md** and is the larger, riskier lift.

## Honest build-cost estimate (drafts, not executed)

- **Chat surface on Vercel AI SDK 6 over Karant's own tables** — ~M–L. Streaming
  projection + `asks`-gate wiring + the one free-form-message schema addition #134
  already named. Lower than #134 implied now that HITL is a native flag.
- **Agent SDK on a runner + the bridge** — **XL and the real risk.** Requires the
  runner substrate Karant deferred (0049/RUNNER.md), a runner-owned HTTP/WS bridge
  (or the WATCHed `ag-ui-claude-sdk`), the claims-cage carried into a runner-hosted
  session, per-tenant isolation constructed by hand, a Postgres `SessionStore` for
  tab-survivable resume, fail-closed transport, capacity planning (~1 GiB+1 CPU per
  concurrent seat), and a security review of an interactive agent running arbitrary
  tools on a Karant machine (the exact concern `local-build.ts`'s header raises
  about `npm install` postinstall scripts).
- These are **drafts / a proposed decomposition — nothing here was built, run, or
  tested.** The load-bearing claims (Agent SDK headless drive, resume, HITL,
  AG-UI bridge behaviour) are from vendor docs and are UNVERIFIED-WITHOUT-RUNNING.

## Sources

Repo (read 2026-09-05): `docs/record/room-ui-recon-2026-0905.md`;
`src/lib/workflow/thread.ts`, `attention.ts`; `src/lib/agent/session.ts`;
`src/lib/factory/local-build.ts`, `v2-bundle.ts`;
`src/app/(app)/projects/[id]/workflows/[runId]/{page.tsx,ConversationClient.tsx}`;
issues #135, #96, #97 (`gh`). Licence/activity via `gh api` (2026-09-05):
ag-ui-protocol/ag-ui (MIT, 15,731★, pushed 2026-09-04), vercel/ai (Apache-2.0 per
LICENSE, 26,588★). Web (fetched 2026-09-05): assistant-ui.com/docs/runtimes/
claude-managed-agents (Anthropic-hosted, sandbox-per-session, `managed-agents-2026-04-01`,
conversation data on Anthropic's cloud); assistant-ui external-store + approval-gate
docs; vercel.com/blog/ai-sdk-6 + 2026 AI SDK 6 guides (`needsApproval`,
`addToolApprovalResponse`, part-oriented streaming); copilotkit.ai blog +
docs.ag-ui.com/integrations + github.com/ag-ui-protocol/ag-ui/integrations/
claude-agent-sdk (Python+TS, MIT) and .../claude-managed-agents; PyPI
ag-ui-claude-sdk 0.1.0 (released 2026-04-06). Claude Agent SDK docs
(code.claude.com/docs/en/agent-sdk: overview, agent-loop, sessions, hooks,
hosting, streaming-output), read 2026-09-05 via a claude-code-guide subagent —
`query()` headless drive, `includePartialMessages` StreamEvent stream, `resume`
+ Postgres `SessionStore`, `PreToolUse` "ask" HITL, subprocess/container-only
hosting (~1 GiB+1 CPU/session, no serverless), per-tenant isolation knobs.

---

## BridgeMind + Factory.ai re-look 2026-09-05

Anak surfaced both names in the same Instagram breath (2026-09-05):
"BridgeMind. defly" plus the `factory.ai` link, as UI/harness references for
Karant. Web recon only — nothing installed, nothing run.

### BridgeMind

Anak surfaced the name via Instagram (2026-09-05): "try BridgeMind. I may use
that as UI for Karant." Web recon only — nothing installed, nothing run.

**What resolves to "a UI for an agent/coding harness":** `bridgemind.ai` —
**BridgeMind One**, marketed as an "Agent Super App," a closed, paid, **native
desktop application** (Mac universal build shipping; Windows in development;
Linux unsupported), gated behind a Pro subscription (~$40–50/mo, no free tier).
It bundles four products — BridgeCode (CLI-first coding engine), BridgeSpace
(a multi-pane terminal/Kanban workspace that dispatches agents, incl.
"BridgeSwarm" multi-agent missions), BridgeVoice (local Whisper dictation),
BridgeMCP (multi-agent MCP glue) — around a chat/agent-teammate pane (Dashboard
· Routines · Plugins · Skills rail, a transcript, an "Ask anything…" composer).
**Other name collisions checked and ruled out:** `bridgemindlabs.com` (a 24/7
conversational-agent product, unrelated shape), `bridgemind.live` (a bridge
*card-game* trainer), `bridgeu`/`brightmindsaiacademy` (education, unrelated).
The `github.com/bridge-mind` org is real but publishes standalone open-source
**agent skills** (BridgeSecurity, BridgeSpeak) — not the app itself, which has
no public source.

**Does it front a real agent?** Yes, in the #135 load-bearing sense — docs say
Code mode "hosts Claude Code, Codex, and other CLIs **on your machine**, over
your folders," sandboxed, nothing mounted unless the user mounts it, and those
CLIs "still bill through your own accounts." So BridgeMind is a terminal/UI
shell **around** real agent CLIs (including Claude Code) rather than a skin
with no agent behind it — same category Anak has been testing (P'Tar's raw
terminal, per the ranked verdict above), just productised and multi-pane.

**Adoptability, against Karant's shape:** fails on form before it reaches
tenancy. It is a **standalone native desktop app**, not a web component, npm
package, iframe-able widget, or SDK — nothing in its docs or GitHub org exposes
an embeddable chat surface for a Next.js app. Karant's chat surface has to run
in the browser, inside `src/app/(app)/projects/[id]/workflows/[runId]/`, bound
to Karant's own `runs`/`asks` tables and the signed-in user's RLS session
(per the ranked verdict above). BridgeMind offers no seam to attach that to —
there is no "mount BridgeMind's chat pane in our app" path, self-hosted or
otherwise. It is closed-source and per-seat licensed on top of that, so even a
vendored/self-hosted route (the bar Managed Agents and BAND failed) is not on
the table — there is no source to vendor.

**Tenancy verdict — moot, not passed.** The decisive filter from the rejection
of Managed Agents/BAND was "does client conversation data leave Karant's own
infra onto a third-party cloud." BridgeMind's local-CLI-hosting design (agents
run on the user's own machine, credentials "never enter an engine prompt," own
provider billing) suggests it is *less* cloud-centralizing than Managed Agents
— but the question does not arise, because BridgeMind is not a thing that could
sit inside Karant's Next.js app at all. It is a competing end-user product a
developer installs on their own laptop, not infrastructure Karant could adopt
as `karant.app`'s chat pane.

**Verdict: LOSES TO the recon's conclusion.** It is not a Vercel-AI-SDK-shaped
adoptable UI layer and not a self-hostable runner Karant could stand behind its
own RLS boundary — it is a separate consumer/solo-developer desktop product.
It does not beat build-it-ourselves (wrong form factor entirely) and it does
not meaningfully complement it either (no embeddable artifact, no protocol, no
open backend to borrow) — the only reusable idea is directional, not
architectural: BridgeSpace's multi-pane/Kanban-dispatch treatment of "many
agent threads at once" is a UX reference worth a glance if #96's runner
dashboard ever needs a busier layout, nothing more. **Recommend: no change to
the ranked verdict above** — build the chat surface on Vercel AI SDK 6 over
Karant's own tables, and the agent runtime as a Karant-owned Agent-SDK runner.
Report back to Anak that BridgeMind was checked and does not change the plan;
flag the name ambiguity (bridgemindlabs.com, bridgemind.live) in case a
different product was meant.

Sources (web, fetched 2026-09-05, search-result summaries — direct fetch of
bridgemind.ai and docs.bridgemind.ai returned HTTP 403 and was not read
directly): bridgemind.ai homepage and product pages (BridgeAgent, BridgeSpace,
BridgeVoice, BridgeMCP) via search snippets; docs.bridgemind.ai (Getting
Started, macOS, BridgeSpace, BridgeVoice, BridgeCode) via search snippets;
github.com/bridge-mind org listing; starsearn.com BridgeMind review/alternatives
2026; vibecademy.ai "What Is BridgeMind.ai"; moge.ai and matthewmiller.ai
product write-ups.

---
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
</content>
</invoke>
