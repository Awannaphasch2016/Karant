# Scouting: TypeScript/Mastra AI conference — 10 talks, 2026-09-17

Checked against today's eight scouting files (-aie-talks, -retrieval,
-agent-behaviour, -taste-deliverables, -protocols-measurement, -workflows-A/B,
-tools, -mixed). Only new/confirming/contradicting findings below; rehashes
named and skipped.

## 1. New findings, per talk

**K5yGLO8c6T0 — a16z/Lifefield, "business world model" (HIGH WEIGHT).**
Thesis: **"intelligence is greater than schema."** A chronological activity
log (Facebook-timeline-shaped) is the canonical primitive; fields/stages are
*derived*, re-derivable on schema change — full-unstructured was tried and
rejected ("queries too slow"), landed on semi-structured. Numbers all CLAIM:
$47M Series A; "2M users/month" prior product; seat pricing → "head used
10,000x more than tail"; pure consumption → "nobody touched anything" 3 wks.
Landed: platform+seat fee, consumption pricing for generation work,
**explicitly cannot yet charge for outcomes.** Match: their canonical-log +
derived-everything is the same shape as our append-only record / "derived
structures are projections" doctrine — confirms, independently arrived at.
Mismatch (the interesting part): their schemaless "intelligence > schema"
stance is the *opposite* of Karant's typed tables + CHECK constraints (0005,
0060) — they trade correctness for speed where a wrong CRM field costs a bad
call; Karant can't, because a wrong answer is a false compliance claim. Their
"can't charge for outcome, must charge for work" mildly confirms
`usage_ledger`'s per-work metering over value pricing.

**dGPYsci639Q — "Don't Program an LLM With English" (HIGH WEIGHT).** Core
line: **"every time you see 'you always must'... it's a signal you need a
tool... do not try to program an LLM with English. It will fail."** Named
failure: writing an *algorithm* in prose and re-executing it every turn, not
ambiguity per se. Replacement: semantic tools + a "query data" tool
(ORM-for-agents) — LLM picks sources/IDs, harness joins **deterministically**,
LLM writes SQL against in-process DuckDB rather than reasoning over raw rows;
bad tool-parameter combos rejected mechanically. Vindicates the principle
behind our DSL (procedural logic belongs in enforced structure, not re-derived
prose — same shape as DSL→v2-model.ts) via a different mechanism (they fixed
data access, our DSL fixes workflow structure; stations still get English
content). **New EXP-004 angle:** grep the v1 rubric for imperative/
"always/never" procedural phrasing before assuming a wording fix will hold —
per this talk that phrasing itself signals the logic belongs in code, not
judgment. Numbers CLAIM: "9/10 queries failed" pre-fix; now "500+ tools,"
"60+ skills," self-reported.

**T2W0nIEQIgc — GitHub Agentic Workflows, Don Syme (HIGH WEIGHT).** A YAML
workflow, checked into the repo, compiled to a "lock file" (hardening step),
run as Claude Code or Copilot CLI — **"add a Claude or Anthropic API key...
or whatever coding agent you're using"**, so NOT Copilot-locked — inside an
ephemeral Actions VM. Safety: declarative **"safe output specs"** name the
one action a workflow may take (e.g. "create one issue. That's all") — no
arbitrary write access, PRs never auto-merge. Functionally the same covenant
as `mcp/index.mjs`'s "no tool may open a gate," expressed at the CI-workflow
level rather than the MCP-tool level — a real structural match. "Continuous
AI" named as a third pillar beside CI/CD; Repo Assist (wakes daily, assesses
repo state, picks a task, reports) resembles our factory-floor station-report
idea. No cost numbers given — billed via Actions org billing or a supplied
key; no $/run figure.

**Tm4uT-anXd0 — "MCP or CLI: Why Not Both?" (Sentry) (HIGH WEIGHT).** CLI:
**"reduced context... so true in [MCP] version one,"** human-usable, portable
— **"the CLI is set up once on your shell, but the MCP needs to be set up on
every [harness]."** MCP: no install, easier hosted/enterprise control. Both
share one codebase, `sdk run` as escape hatch. No token/latency numbers — the
context-reduction claim is CLAIM, unmeasured. Vs. our ADR-0006: agrees on one
implementation behind multiple doors, but is **looser** — two independent
front doors, no routing table, door choice is agent/human discretion. Ours is
stricter: one `Ctx`-taking module, reached through exactly a bearer route or
a thin action, decided at module/route level. Agent integration is `--json`
flags + a `sentry schema` dump + an installed harness skill translating NL to
CLI calls — not MCP-wraps-CLI. Worth naming as a real, looser alternative,
not an error.

**40UrR1QeXeE — "You Can't Test What You Can't See" (Arize).** Mostly
ALREADY COVERED (§2). New: triage code-based evaluators first ("practically
free compared to LLM as judge"), reserve LLM-as-judge for fuzzy calls; and a
same-family judge-bias warning ("they tend to agree with people who come from
their own family") — cheap check: does any of `scripts/behavior-evals.mjs`'s
7 graders share a model family with the model that generated the run it
grades.

**mGyyTVk8Ggw — "Agentic UX" (CopilotKit/AG-UI).** New protocol, distinct
from MCP Apps: AG-UI, a 16(→18)-event streaming protocol agent↔any frontend.
`suspend()`/resume maps onto HITL approval, close in shape to our Telegram
card seat, but for a generic client-rendered UI channel we don't have and
don't need now. Low priority.

**ZY2y0u1Qu6w — "Why Monetizing Agents Needs Different Infrastructure"
(Autumn).** Append-only ledger as source of truth + a fast counter/cache for
hot-path concurrency ("using the two in tandem is really the best
architecture"). Confirms `usage_ledger`'s shape; we lack the fast-counter
cache (their fix for concurrent-overdraft) — not needed at our QPS. All
CLAIM, no hard numbers.

**KJtJrlhNAVo — "OpenSearch Research Agent at Scale" (Nearform).** New: a
**"meta index"** — one row per field, `{name, type, human semantic
description}`, joined into context at query/generation time ("the agent has
access to the name `net_worth`, not its meaning") — same doctrine as ours
applied to schema metadata rather than documents, a different surface than
`check_coverage`/`search_chunks`. Also: field-level redaction returns an
explicit reason, not silent omission — matches absent≠zero in spirit,
implemented as row/field ACL rather than RLS.

**aT2viVoHs7A — "Shipping FGA to Production" (WorkOS/Palette) (HIGH
RELEVANCE).** WorkOS FGA as a first layer, **Postgres RLS as tenant
isolation on top, explicitly "defense in depth," fail-closed** — validates
Karant's stance directly. Their incident: a shared MCP result cache leaked
another org's page titles cross-tenant, caught same day, but **"tenant
isolation blocked anything really bad"** — clicking the leaked title returned
nothing, "because the database, independent of the authorization layer,
knew." Confirms RLS-as-real-boundary the hard way. Two new items: (1)
**"background jobs and agents are first-class actors — name them"** — their
system-actor pattern gives each cron/workflow agent its own identity, not a
bypass flag; worth checking whether `record_usage()`/agent-token routes can
distinguish *which run/station* an agent call came from, beyond binary
`is_agent()`. (2) **"every new surface is a trust boundary — audit the MCP
layer often,"** with per-tool (not per-session) scope independence as their
specific gap — check whether `mcp/index.mjs`'s tools are scoped independently
of each other, not just collectively read-only.

**b9EADXS5r78 — "Long-Running Agents, Trace Intelligence & Mastra Factory."**
Mastra Factory: staged software-factory automation (triage→code→validate→
release→docs→monitor) — external validation that staged-station factories
are a live category, not Karant-only (CLAIM: alpha, no production numbers).
Trace Intelligence: cluster traces by goal/outcome so a human reviews
clusters, not individual runs — names the next scaling bottleneck for
`scripts/behavior-evals.mjs` once run volume outgrows one-by-one review; not
urgent today.

## 2. Already covered

- **40UrR1QeXeE (Arize)** trace-inspection/rubric-before-trusting-a-rater —
  matches scouting-aie-talks-2026-0917.md addendum 2.
- **mGyyTVk8Ggw (Agentic UX)** HITL suspend/resume — variant of the
  card-seat/MCP-Apps pattern in scouting-agent-behaviour-2026-0917.md §4.
- **Tm4uT-anXd0**'s MCP Apps mention is a different topic (already fully
  covered in scouting-agent-behaviour and -protocols-measurement) from what
  this talk actually argues (CLI-vs-MCP), so not re-raised.

## 3. Verdicts + top 3

| Finding | Verdict |
|---|---|
| Activity-log canonical primitive (a16z) | ALREADY DO — confirms, no change |
| Schemaless "intelligence > schema" (a16z) | REJECT — contradicts the answer contract's need for a resolvable anchor |
| Tool/deterministic-join over English algorithms (Zayats) | WORTH STEALING — see #1 below |
| GitHub Agentic Workflows' safe-output-spec model | WORTH STEALING — see #3 below |
| Sentry's discretionary CLI/MCP routing | NOTE, DO NOT ADOPT — ADR-0006 is intentionally stricter |
| WorkOS FGA "name background agents as actors" | WORTH STEALING — see #2 |
| Meta-index / field-semantics side table (OpenSearch) | PLAUSIBLE EXP-candidate, not yet scoped against a live pain point |

1. **EXP-004 rubric-v2 procedural-language check.** File:
   `docs/experiments/exp-004-free-model-grader.md`. Grep the v1 rubric for
   imperative/"always never" procedural phrasing before rewording; move any
   found clauses into a deterministic scoring function instead. EXP-candidate:
   rubric v2 with those clauses extracted to code, N/C/M against v1 on the
   same held-out human-graded cards — falsifiable by disagreement-rate drop.

2. **Actor-identity check on `record_usage()`/agent-token routes.** Confirm
   whether an agent call can be traced to which run/station it came from,
   beyond the binary `is_agent()` flag — per WorkOS's "name background agents
   as first-class actors." Read-only check first; only an EXP if the gap is
   real.

3. **Pilot one low-stakes automation as a GitHub Agentic Workflow.**
   Candidate: a weekly repo-assist-style triage, using our Anthropic API key,
   safe-output spec limited to one action (e.g. "create one issue"),
   mirroring `mcp/index.mjs`'s no-tool-may-open-a-gate covenant at the CI
   level. EXP-candidate: two weeks against the equivalent task inside our
   current harness/CI evals, compare $ spent and rework needed — falsifiable,
   and answers the standing goal of moving work off metered surfaces.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
