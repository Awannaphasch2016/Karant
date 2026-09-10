# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

Edit the right-hand column to match whatever vocabulary you actually use.

## What exists on the repo today

Measured 2026-08-06 with `gh label list`, re-measured later the same day: of the five above, `wontfix`, `needs-triage`, `needs-info` and `ready-for-human` now exist — the middle three were created on first use by issues #24 and #25, which is the expected mechanism, not an error. Only `ready-for-agent` remains uncreated. The repo otherwise carries the GitHub defaults (`bug`, `documentation`, `duplicate`, `enhancement`, `good first issue`, `help wanted`, `invalid`, `question`) plus `proposal`, `nordize-comment`, `dev workflow`, `Anak_audit`, `needs for upcoming demo`.

## The full label standard (proposed)

The five roles above are one slice of a larger standard — durable topic labels vs an ephemeral state machine, with `[name]-comment` / `[name]-approve` as the collaboration signal. It is **proposed, not adopted**: see issue #25 and [issue-labels.md](issue-labels.md) beside this file. Every string in the table above survives that standard unchanged, so this mapping needs no edit when it lands.
