# ActiveGraph — scout

**Date** 2026-09-20 · **Raised by** Anak, supplying the URL after I failed to
find it · **Subject** `yoheinakajima/activegraph`

---

## Why the repo held nothing, and why that is not the excuse

The infra-toolbox recon (2026-09-12) surveyed **transports and durable
execution** — Kafka, Redpanda, Kurrent, NATS, Convex, Restate. It never asked
about **agent runtimes**. So the repo genuinely had no record of ActiveGraph.

That explains the empty grep. It does not explain the failure, which was that
I ran `grep -rli` over `docs/record/` and treated the empty result as an
inability to identify the referent — then guessed LangGraph from phonetic
proximity. **No web search was run at all.** Assumption type 5 in the
assumption register, *Reach*: "I looked where I expected it, so it's absent."
`WebSearch` was available the whole time. The term is one search away — the
project has a PyPI package, a doc site, two arXiv papers and 650 stars.

## What it is

| | |
|---|---|
| repo | `yoheinakajima/activegraph`, Apache-2.0, Python 3.11+, 650 ★ |
| version | v1.10.0 (2026-07); v1.0 shipped 2026-05 behind an external user-test gate |
| pitch | "Event-sourced graph runtime for durable and stateful agents" |
| papers | "The Log is the Agent" (arXiv:2605.21997) · "Regimes" (arXiv:2606.10241) |
| store | SQLite default, Postgres as an extra |

Thesis, in its own words: *"The graph is the world. Behaviors are physics. The
trace is the proof."* Behaviors react to a shared graph rather than messaging
each other. Twelve primitives: Graph · Events · Behaviors · Relations ·
Patches · Views · Frames · Policies · Patterns · Replay · Forking · Failure
model.

## Convergence with what Karant already built — independently

Four of its load-bearing rules are rules this repo reached on its own:

| ActiveGraph | Karant |
|---|---|
| "The graph is a projection of the event log" | the projection law — `surface ≡ project(record)`; derive graphs, never store |
| Policies: approval/gating owned by the **runtime**, not by behaviors | *"NEVER LET THE ORCHESTRATOR OWN GATE STATE"* (infra recon) · gates in the database, not the UI |
| Failure model: a failure is a `behavior.failed` **event**, not an exception | a refusal is recorded, not thrown — the record carries refusals |
| Append-only log as the single substrate | `record_append` / `record_read` over an append-only Postgres table |

That is convergent evolution, and it is evidence the shape is right. It is
**not** a reason to adopt: we already have the substrate those rules describe,
in Postgres, in the language the product is written in.

## What it has that we do not

**Fork-and-diff.** Branch a run at any event, reconfigure the fork, run it,
and structurally diff against the parent — with an LLM replay cache so the
shared prefix does not re-bill. That is hypothesis testing on an agentic
system: *"would this station have gone differently with that prompt"*, answered
by running it rather than by arguing. Karant has no counterpart. Every rework
loop today re-runs from the top and re-bills.

Second, smaller: **`context.read` events** (v1.10) — each behavior execution
commits one batched event recording *what it looked at*. That is the Bound
check made structural: the subject a unit consulted is declared by the runtime,
not reconstructed from the unit's own account.

## Verdict

**Do not adopt. Steal two ideas.**

Against adoption: Python against a TypeScript/Postgres product; it would be a
second substrate beside the record, and a second place gate state could live —
the exact failure the infra recon named. The ADR ban on a second store applies.

For stealing:
1. **Fork-and-diff** — worth a design pass against `run_chains`. The replay
   cache is the part that makes it affordable and the part we would have to
   build.
2. **`context.read`** — a per-station record of what was consulted, emitted by
   the walker rather than claimed by the station.

Both are queue items, not builds. Neither is on the constraint.

## Not verified

Nothing was installed or run. Every claim above is read off the README, the
GitHub API, and the project's own status section. The papers were not read.
Fork-and-diff's cost claim ("no new LLM calls" on the shared prefix) is the
project's, not a measurement.

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```
