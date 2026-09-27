---
name: launch
description: Start a unit of background work — a recon, an investigation, a survey, a research task, a scout, a sweep, a long read. Use whenever work is about to be handed to a subagent or run in the background, and BEFORE reaching for the Agent tool. Triggers on "go read this", "look into", "investigate", "research", "scout", "find out", "survey", "dig into", "go find", or any request whose answer requires reading more than fits in one turn.
---

# launch

**The description above is a TRIGGER, not documentation.** It exists to fire
when work is about to be handed off, because that is the moment the rule has to
act. Scouted 2026-09-20: *"it shouldn't be called a description, it should be
called a trigger — its only job is to get the right agent to pull it in."*

## Why this exists

The law — *a unit must not share a mortality span with the thing that launched
it* — sat in `docs/loops/INVARIANTS.md` for three days and was violated twice in
three hours. **Not by forgetting.** The rule was in working memory and quoted
in argument the same afternoon. It failed by **non-recognition**: launching a
subagent presents as *"go read this"*, never as *"designing a checker"*, so
nothing connected the act to the law.

A louder rule cannot fix non-recognition. **This intercepts the habit instead.**

Cost, measured the day it was built: two recon agents killed mid-flight with
nothing written, 21 transcripts lost, and a research fan-out of three
sub-agents that produced no file.

## Do this

```bash
node scripts/launch.mjs --unit <name> --out <repo/path> --task-file <file>
```

Then **commit and push** the queued file. It runs on a GitHub Actions runner —
a body that does not die when this session does — and writes STARTED and
FINISHED rows to the shared record, so the off-box orphan checker sees a run
that began and never ended.

For a genuinely local run:

```bash
node scripts/launch.mjs --here --unit <name> --task "..." --why "<one line>"
```

`--here` is allowed and never silent. It announces that the unit shares a fate
with this session and records the reason beside the run.

## What it refuses, and why each refusal is the point

- **No `--unit`** — a run with no name cannot be found, reused, measured, or
  graduated. 190 subagent launches happened before the first one had a name;
  exactly one description was ever repeated. 190 rentals, zero assets.
- **No `--out` off-box** — a unit that has not declared what it owes cannot be
  checked for having produced it. If it truly produces nothing durable it is a
  conversation, not a unit.
- **`--here` without `--why`** — the local body is sometimes correct and is
  never the default. The trade gets stated, not assumed.

## Not this skill's job

Deciding *what* the unit should investigate. That is the task, and it belongs in
the prompt. This decides **where it runs and what it owes** — the two questions
that were being skipped.
