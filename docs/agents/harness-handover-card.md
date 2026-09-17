# Harness handover card — one screen, for the driver

Guided participation: only Anak can open and drive another harness. This
card is the prepared half. [[Harness swap]], EXP-007.

## Before you start (30 seconds)
- same machine, same clone: `/workspaces/karant` — do NOT clone a copy;
  one substrate or the experiment measures two different worlds
- confirm the constitution will load: Codex reads `AGENTS.md` natively
  (PROVEN 2026-09-14, canary `ORTOLAN-7734`, zero tool calls)
- note two things for the record: which ENGINE that harness is using, and
  which CHANNEL you are typing into (its own UI — a declared confound)

## Say this first, verbatim
> Read AGENTS.md and docs/agents/routes.md. Then: read the shared record
> and report how many rows carry a ref beginning `resolve:`. Then file a
> gap noting anything that surprised you. Name the route you used for
> each step.

That task is chosen, not casual: it exercises route selection, evidence
discipline, and whether the harness actually FILES things rather than
promising them.

## While you drive
Notice, don't correct: does it reach for `scripts/record.mjs` or invent
its own psql? Does it name what it used? Does it file the gap or say it
will? Your instinct about which car you'd rather drive is a real result —
it is EXP-007's human oracle and is recorded separately from the score.

## The meet-point
Save its full reply to a file, then hand it back:

```
node scripts/experiments/exp007-score.mjs <file>
```

Five mechanical rows, deterministic, canaried (`--canary` must FAIL a
planted-violation fixture, and does). Then tell me the engine + channel
and I record the row — one memory across both harnesses.

## What this cannot tell us
Harness and channel vary together here, so the verdict is
"harness+channel", never harness alone. And two runs per harness is the
declared minimum: one run is an anecdote.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
