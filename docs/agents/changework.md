# Changework — the contract (v0)

**Adopted 2026-08-29** (Anak's rulings across the planning session of that
date; CONTEXT.md: **Changework** holds the term). This document is the
simple contract that makes a Change consumable — by a person, and by
another party's agents — without conversation. It generalizes only what the
first instances exercised; everything else stays precedent until an
instance forces a rule. It partially answers #78: **authoritative Change
state lives on the Change's branch, at the convention path below.**

## The unit

A **Change** is: a branch + a contract. Nothing else is required, and
nothing else is the unit.

- **No PR layer.** The branch + contract IS the Change (sponsor's flat
  rule, 2026-08-29: an unexercised option is not written — if a consumer
  someday asks for a PR, that ask is the instance and earns the clause
  then). Discussion lives on the Change's issue; review is reading the
  contract and its verdicts.
- **Convention path**: `changes/<change-id>/contract.md` on the Change's
  branch, where `<change-id>` names the driving issue when one exists
  (e.g. `91-ui-consolidation`). An agent that knows this document knows
  where every contract lives — that is the in-band channel (CONTEXT.md:
  Out-of-band, the in-banding pressure).

## The contract's required sections

1. **Intent** — why, quoting the request or issue that drove it.
2. **Delta record** — what moved, where (files/areas, one line each).
3. **Admission criteria + verdicts** — machine-checkable, written before
   work (CONTEXT.md: Admission criteria); each with its command and its
   spoken result. ABSENT is reported, never silently passed.
4. **Landing decision** — who decided, when, on what verdicts.
5. **Continuation clause** — what a consumer merges or reads to build on
   this Change: the named files, the semantics that survive even if the
   code is re-expressed, and what is deliberately NOT decided.

## Artifact classes and where they live

Two classes, two mechanisms (sponsor's scoping ruling, 2026-08-29):

- **Change-lifetime artifacts** (the contract, delta docs, admit reports):
  **tracked on the branch** under `changes/<id>/` — being fetchable at the
  merge point is the whole point. Landing disposition: they stay after
  merge; they ARE the change record (the same shape as
  `docs/record/deltas/chain-merge/`).
- **Ephemeral residue** (scratch scripts, screenshots, logs): never
  committed. Work the Change in its **own git worktree** so untracked
  files are physically branch-scoped (`.gitignore` alone does not scope —
  untracked files leak across checkouts sharing a working directory);
  gitignore patterns keep `git status` clean within it.

The boundary between the classes is the age test (`docs/agents/storage.md`
§1): anything still true after the Change lands escapes to a durable shelf;
Changework owns placement only for artifacts whose lifetime IS the
Change's.

## What this contract does not decide

Permissions (who may open, who admits) remain single-owner-phase precedent
(ADR-0003); a rule arrives with the second decider. The wider Change
vocabulary stays owned by the #78 trial.
