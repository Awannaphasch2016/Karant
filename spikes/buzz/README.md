# Spike — Buzz, run rather than read

Opened 2026-08-31 at Anak's word: *"rather than just speculating on this, and we
are someone who holds a lot of value in showing the evidence as proof of whether
something works or not — maybe it's a good time to try out to implement Buzz.
Of course I wouldn't want it to clutter my branch."*

**Branch `spike/buzz`, in its own worktree. It must never merge to `anak_dev_ui`
as-is.** A spike's output is knowledge; if any code from it is wanted, it comes
back as its own Change with its own contract.

## What this spike must answer, and nothing else

Written down first so the spike cannot quietly become a rewrite. Each question
is one a reading could not settle — that is the entry test for being here.

| # | question | why reading could not settle it |
|---|---|---|
| 1 | Does a relay actually stand up, self-hosted, in an afternoon? | The docs say one binary plus Postgres, Redis and object storage. Every project says that. |
| 2 | Can an event carrying OUR semantics be published and read back? | The kind gate is enumerated, but a workflow definition may be free-form enough to carry them. This is the adapter question, and it decides whether "closed vocabulary" was a wall or a mismatch. |
| 3 | What does a workflow run reaching an approval gate ACTUALLY do? | The code path reads as a refusal. Whether that is the whole story is a thing to observe, not infer. |
| 4 | Can something outside address a live agent session, and get its output back? | The portable-intelligence Change turns on this. Reading gave "a chat message in, ephemeral encrypted telemetry out" — worth confirming against a running thing. |
| 5 | What does the workspace FEEL like to a person? | Whether its opinions match how we work is not readable from source, and it is the question that decides the interface half. |

## The rules of this spike

- **Nothing here is production code.** No suite, no guard, no CLAUDE.md entry.
- **Record what was OBSERVED, separately from what was expected.** The value of
  a spike is the surprises, and they vanish if the two are written together.
- **A question answered by reading does not belong here.** If it can be settled
  from source, settle it there and keep the spike for what must be run.
- **Time-box it and say so.** An unbounded spike becomes a fork.
- **It may not touch the demo.** Nothing on this branch runs against anything
  the 2026-09-03 walk depends on.

## Findings

_Nothing yet. This spike has not been run._
