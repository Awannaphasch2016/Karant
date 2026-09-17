# Potentials — the option register

Anak, 2026-09-17: *"there are these things that have potential to get to
where we want it. We don't know yet. But if we want to realize that
potential, this is how we could do that."*

A **potential** is a capability we have IDENTIFIED but not PROVEN. Holding
it costs nothing; finding out costs a **premium** (a trial or an EXP).
This register exists so that "I want to explore X" resolves into a named
sequence of experiments instead of a fresh conversation.

Columns: **premium** = what finding out costs · **grade** = current
evidence (declared · scoped-heuristic · procedural · ran, per cn-11) ·
**exercise** = the EXP or trial that converts potential → certificate.
A potential that FAILS is kept with its failure, never deleted — a
declined option is information (see EXP-004).

## Live potentials

| # | potential | what it would give us | premium | grade | exercise |
|---|---|---|---|---|---|
| P-01 | **Intuit QuickBooks connector** (Claude skill, spotted 09-17) | accounting primitives without building them — **possibly the fastest path to Robert's deliverable** | $0 to add; unknown fit | declared | scope it against Robert's actual ask ONCE THE SCOPE EXISTS; then a fit-trial |
| P-02 | **Jev / TypeSafe** (waitlist) | point-shaped decisions at 20–200x cheaper, typed choice/score/bool with confidence, ~185ms, parallel evaluation; a Claude Code install path exists | $0 (early access; one reviewer got in within HOURS) | declared + API shape known (UNVERIFIED, from video) | **EXP-006** — runner COMMITTED, blocked only on the key |
| P-03 | **Code-context layer** — aider repo-map (OSS) vs Greptile (rented) | precise retrieval instead of grep; the biggest standing token lever | $0 both (50 free credits Greptile) | scoped-heuristic (recon) | retrieval precision@5 vs grep baseline on real questions |
| P-04 | **Mixedbread Stores** | rented KB retrieval — stop hand-designing storage | $5 credit free | scoped-heuristic | re-sync fidelity: does a Store stay a PROJECTION or drift into a second source? |
| P-05 | **claude plugin eval** (native harness) | operator-behavior graders with tool-use scoring, in CI | $0.20–1.50/run | scoped-heuristic | plugin-vs-no-plugin delta on one behavior case |
| P-06 | **Arize Phoenix** (self-host) | agent-trace capture + custom evaluators, $0 | $0, ~2GB RAM | scoped-heuristic | 10 real traces scored, cross-checked against record receipts |
| P-07 | **Inspect AI** (UK AISI) | strongest sandboxed eval environment | $0.50–2/run | scoped-heuristic | one case ×3 for determinism; JSON → Postgres |
| P-08 | **DSPy / TextGrad rubric optimization** | judge learns Anak's taste from labels instead of my paraphrase | $0 (free-tier inner calls) | declared | EXP-005 (needs ~30 labels; harvesting now) |
| P-09 | **Two-bot Telegram room** (A2A without a stack) | agent-to-agent delegation with human-in-loop escalation | $0 — infra we run | scoped-heuristic (recon) | two agents complete a delegated exchange; BOTH principals get a correct card |
| P-10 | **MCP registry listing** (official + Smithery/Glama/PulseMCP) | distribution of our read-only tools | $0 self-publish | scoped-heuristic | **BLOCKED ON A LICENSING RULING** — Karant is privately licensed (CLAUDE.md) |
| P-11 | **Temporal / durable execution** | journal resume + mid-run signals | $150 free credits | declared | FIRST prove our substrate lacks it: the mid-run-signal EXP on a live V2 run |
| P-12 | **promptfoo-action / claude-code-action** | eval-as-PR-gate with diffs; an ephemeral Claude in CI = a lifted operator | $0 action; model cost per run | scoped-heuristic | Bedrock-auth path (no long-lived key) proven on one PR |
| P-13 | **Harness swap** (Codex/Cursor as a second seat) | quota hedge + portability certificate | $0 (separate quota pools) | procedural (AGENTS.md auto-load PROVEN on Codex 09-14) | **EXP-007** (to declare): same task, both harnesses, scored on the behavior inventory |
| P-14 | **Close (CRM)** / **Leadfeeder** / **Unsplash** connectors | pipeline mgmt · visitor→lead signals · stock imagery for deliverables | $0 to connect; vendor plans vary | declared | only worth exercising when a NAMED client need exists — no speculative trials |

## Exercised — kept for their evidence

| potential | outcome |
|---|---|
| Supadata (video-in) | **PASS** — 9/9 transcripts, $0, key already held (trial ledger 09-17) |
| AWS Fargate as a body | **PASS** — EXP-003, ephemeral task beat the record, IAM already sufficient |
| Free-tier model as a judge | **FAIL (scoped)** — EXP-004: two free models mis-graded the approved card with rubric v1; suspect relocated to the RUBRIC. Certificate binds that pair only |
| Daytona as a body | **SUPERSEDED** — credits depleted; Fargate is the successor venue |

## How to use this register

1. Anak names a direction ("I want to explore retrieval").
2. The matching potentials' **exercise** column becomes an ordered EXP
   sequence — cheapest-and-most-discriminating first.
3. Each EXP runs through `exp-check`, produces a scoped certificate, and
   the row moves to *Exercised* with its outcome either way.
4. New tools spotted anywhere (a connector list, a talk, an ad) enter
   here as a row FIRST — a potential is filed before it is argued about.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
