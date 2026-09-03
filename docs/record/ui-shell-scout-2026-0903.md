# UI-shell scout — impressive open-source panes Karant could skin or steal from

Dated record, 2026-09-03. Reconnaissance pull only — **licence-free by house
rule**: each candidate's licence is recorded as a fact for the later adoption
gate, and nothing here was filtered or ranked by it.

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

## The contract any shell must map onto

From the code as it stands on `anak_dev_ui` plus `change/coordination-pane`
(commit `78f31d6`, `/pane` over `loadOrgWorkflows`):

- **runs** — status CHECK in `0001`: `queued · running · blocked_ask · done ·
  failed · abandoned`; plus `current_function` (1–11 dot ribbon),
  `spend_usd / budget_usd`, `workflow_row`, `engine`, `chain_id`.
- **asks** — reason vocab (`missing_document`, `ambiguous_scope`,
  `document_conflict`, `budget`, `loop`, `agent_requested`, `risk`), state,
  headline, deadline; an unlisted reason prints RAW.
- **runners** (0049) — identity, `transport`, `last_seen_at` heartbeat;
  staleness is a **display judgement** (`RUNNER_STALE_MS` in `/pane`), it
  authorises nothing. `refresh_token` is never selectable.
- **runner_jobs** — `queued · claimed · done · failed · abandoned`.
- **"waiting on you"** — `src/lib/workflow/attention.ts`: derived by
  `attentionOf`, never stored; reasons `ask · gate · decision`; loaders THROW
  on error because `[]` is the dangerous shape.

What already exists: `src/app/(app)/agents/page.tsx` (cross-org run cards,
dot ribbon, budget bar, ask panel, 3-second poll, per-run banner choice) and
`change/coordination-pane`'s `/pane` (org-scoped: workflows via the shared
`WorkflowCard`, runners with staleness chips, jobs). Any borrowed shell is a
skin over these loaders, not a replacement for them.

## Honesty test applied throughout

CLAUDE.md's trap: **a station that verifies nothing is worse than one that is
absent**, and **absent must report as absent, not zero**. So for each
candidate: what could its widgets show from our contract without inventing a
fact? A trace waterfall with no traces, a "health" gauge over a table we do
not populate, or a success-rate dial over runs whose success Karant cannot
verify — all fail the test regardless of how good they look.

---

## Ranked shortlist

### 1. Temporal UI (`temporalio/ui`) — steal patterns, do not skin

- **What it renders:** workflow list with status chips and saved filters; a
  per-workflow **event-history timeline** (compact, graph, and raw JSON views
  of the same events); pending-activities panel; a distinct visual state for
  workflows blocked on a signal.
- **Honest mapping:** near-total. Its data model is ours with different
  nouns — workflows≈runs, event history≈`run_events`/`run_gates`,
  "pending activity / awaiting signal"≈`blocked_ask`/waiting-on-decision.
  Its timeline never claims an outcome it did not record, which is exactly
  the `thread.ts` discipline.
- **Cannot show honestly:** nothing structural — but its "terminated vs
  failed vs canceled" trichotomy is richer than our `failed/abandoned` and
  must not be faked by splitting one status into invented sub-states.
- **Stack fit:** SvelteKit + Svelte 5 + Tailwind + its Holocene design
  system — **not embeddable** in our Next.js/React app; a standalone app
  otherwise. Patterns port; components do not.
- **Licence (fact only):** MIT (`temporalio/ui`, `ui-server` both MIT).
- **Verdict: STEAL.** The three-views-of-one-event-history pattern (compact /
  graph / raw) over `buildThread` output, and the filterable status-chip list,
  are the two highest-value lifts in this whole scout.

### 2. Mission Control (`builderz-labs/mission-control`) — closest concept match; steal layout, distrust gauges

- **What it renders:** the exact genre asked for — self-hosted control plane
  for AI agent fleets: dispatch tasks, review runs, track spend, 26 panels
  (tasks, agents, logs, tokens, cron, alerts, pipelines), WebSocket/SSE push,
  SQLite-backed.
- **Honest mapping:** runs list, spend-vs-budget, per-agent activity feed,
  job queue — all map to `runs`, `usage_ledger`-derived spend, `runner_jobs`.
- **Cannot show honestly:** its success-rate and "agent health" panels — Karant
  cannot verify a runner told the truth, and a green run proves tests passed,
  not that software is correct. Also its task-dispatch buttons: our MCP tools
  are read-only on purpose, and a pane must not grow a second door around
  `src/lib/api/ctx.ts` (ADR-0006).
- **Stack fit:** Next.js + SQLite + WebSocket — same framework, so component
  ideas translate directly; but it authenticates its own way and knows nothing
  of RLS, so skinning it whole would put security in the UI, which is banned.
- **Licence (fact only):** MIT. ~5.2k stars.
- **Verdict: STEAL layout and information architecture** (the "one control
  surface, panels by concern" arrangement for `/pane`), never the write paths
  or the health gauges.

### 3. Uptime Kuma (`louislam/uptime-kuma`) — steal ONE visual: the heartbeat bar

- **What it renders:** the best-known heartbeat wall in open source — a row of
  ticks per monitor, colour by state, configurable range; status pages.
- **Honest mapping:** `runners.last_seen_at` is exactly a heartbeat. A per-
  runner tick bar (one tick per `mcp_heartbeat`/check-in interval, grey for
  "no report", never red-for-guessed-down) upgrades `/pane`'s single staleness
  chip into a texture a person can read at a glance. Crucially: 0054's
  heartbeat returns a REASON, so ticks can carry it honestly.
- **Cannot show honestly:** "uptime %" — Karant records when a runner reported
  in, not whether it was up between reports. A percentage over gaps is a gauge
  rendering nothing real. Render ticks and gaps; compute nothing.
- **Stack fit:** Vue + Node — not embeddable; the visual is trivially
  re-drawable in React/Tailwind (it is a flex row of divs).
- **Licence (fact only):** MIT. ~88k stars.
- **Verdict: STEAL the heartbeat-bar visual only.**

### 4. Langfuse (`langfuse/langfuse`) — steal the trace/session detail idiom, later

- **What it renders:** trace waterfall (nested spans with per-span cost and
  latency), sessions view, cost dashboards; the most-adopted self-hostable
  LLM observability UI.
- **Honest mapping:** per-run cost breakdown (our `usage_ledger` rows are its
  "observations with cost"); a run-detail waterfall over `run_events` when a
  run has enough events to warrant it.
- **Cannot show honestly:** evaluation scores, quality dashboards, latency
  percentiles — we do not record model latency per step, and a score panel
  over nothing is the trap by name. Self-hosting the real thing needs
  ClickHouse + Redis + Postgres + app — heavy for a skin.
- **Stack fit:** Next.js/React/Tailwind — the same stack, so its detail-page
  composition is directly readable as reference code.
- **Licence (fact only):** MIT outside `/ee` folders; `/ee` is
  source-available, licence-key gated.
- **Verdict: STEAL the cost-annotated event waterfall idiom** for the run
  detail page; do not adopt the platform.

### 5. agent-fleet-o (`escapeboy/agent-fleet-o`) — the striking live visual, mostly un-stealable

- **What it renders:** live force-directed team graph (Cytoscape.js) of
  agents, humans and crews with real-time updates; visual DAG workflows;
  human-in-the-loop approvals.
- **Honest mapping:** the *approvals-as-first-class-nodes* idea rhymes with
  asks; a graph of run → ask → addressee could be drawn from real rows.
- **Cannot show honestly:** the animated "agents collaborating" graph implies
  live inter-agent traffic we do not record; our runs are lines of stations,
  not an emergent swarm. Drawing them as a force graph would be theatre.
- **Stack fit:** Laravel + Reverb WebSockets — wrong stack entirely.
- **Verdict: DEAD END as a shell; keep only the thought** that an open ask can
  be rendered as an edge pointing at a person.
- **Licence (fact only):** repository is public on GitHub; licence file not
  confirmed in this pull — record as *unverified*, to be read at adoption
  time.

---

## Honest mapping table — top pick (Temporal UI patterns onto Karant)

| Temporal UI element | Karant source of truth | Honest? | Note |
|---|---|---|---|
| Workflow list + status chips | `runs.status` (0001 CHECK, six values) | Yes | Chips already exist in `/agents`; the lift is Temporal's saved filters + status facets |
| "Awaiting signal" visual state | `attentionOf` → `waiting` + `waitingReason` | Yes | Derived, never stored — matches Temporal, which also derives it from history |
| Event-history: compact view | `buildThread` (`src/lib/workflow/thread.ts`) | Yes | Pure function already exists; this is a second renderer over the same turns |
| Event-history: graph view | `run_events` + `run_gates` ordering | Yes | Our dot ribbon is a degenerate graph view already; extend, don't replace |
| Event-history: raw JSON view | `run_events.payload` verbatim | Yes | The most honest widget possible — shows the row, claims nothing |
| Pending-activities panel | open `asks` rows (reason, headline, deadline, addressee) | Yes | `/agents` ask panel, promoted to a facet |
| Workflow "duration" | `created_at` → `ended_at` / `last_event_at` | Yes | Elapsed time is a recorded fact |
| Retry / failure counters | rework ceiling events (0071) | Partial | Show loop count only where an event recorded it; absent ≠ zero |
| "Success rate" style aggregates | — | **No** | `done` means the run finished, not that the output is correct; no aggregate dial |
| Terminate/signal buttons | `runs/stop.ts` via one-door only | Guarded | Stop exists (`StopButton`); no other write may enter through a pane |

## Dead ends, named

- **agent-fleet-o's force-directed swarm** — theatre over data we do not have
  (above).
- **n8n / Flowise / Windmill as shells** — workflow-*authoring* canvases, not
  run-*observation* panes; Karant's lines are fixed by `v2-model.ts`/the DSL,
  so a drag-to-edit canvas would render an editing affordance that verifies
  nothing and edits nothing. Licence facts for the record: n8n fair-code
  (Sustainable Use), Flowise Apache-2.0, Windmill AGPLv3 (frontend Svelte 5).
- **Airflow / Prefect UIs** — DAG-run grids assume scheduled DAGs with
  many historical runs per definition; our unit is one run per request, and
  their signature grid (task × run matrix) has no honest axis here. Apache-2.0
  both; not pulled deeper for that reason.
- **AgentOps dashboard** (`AgentOps-AI`, MIT, Next.js dashboard, self-host
  needs Supabase + ClickHouse) — session-replay/time-travel is built on SDK
  telemetry emitted from inside the agent process; Karant's agent writes
  `run_events` through its cage instead. Adopting the UI without that
  telemetry gives replay panels with nothing real behind them — the trap
  exactly. A future *pattern* read, not a skin.
- **openclaw-mission-control / ClawDeck** — kanban over Convex; a kanban lane
  is a stored state, and our "waiting on you" is derived-never-stored;
  mapping it to columns would tempt storing it. Not pursued.

## Sources consulted (2026-09-03)

- github.com/temporalio/ui · temporalio/ui-server (MIT; SvelteKit/Tailwind)
- github.com/builderz-labs/mission-control (MIT; Next.js + SQLite)
- github.com/louislam/uptime-kuma (MIT; heartbeat bar)
- langfuse.com/docs/open-source (MIT outside `/ee`)
- github.com/AgentOps-AI/agentops + docs.agentops.ai self-hosting (MIT)
- github.com/escapeboy/agent-fleet-o (licence unverified in this pull)
- windmill-labs/windmill (AGPLv3) · n8n (fair-code) · Flowise (Apache-2.0)
