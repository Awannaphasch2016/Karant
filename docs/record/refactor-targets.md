# Refactor targets — the evidence, and what was ruled on it

**This is a RECORD, not a procedure** (`docs/agents/storage.md`). Every entry is
dated and stays true of its date; nothing here tells anybody how to refactor.
The method is `.claude/skills/refactor/SKILL.md`, and the founding instance is
`scripts/guards/REFACTOR-LOG.md`.

## Why this file exists

`/refactor` says, in *What this skill does not do*: **"It does not choose the
target. That comes from evidence, not from opinion: `npm run hotspots` ranks
files by churn × size."** And `npm run hotspots` prints a ranking to a terminal
and writes nothing. So the evidence existed and the method existed and there was
no place where one could read the other — filed as gap `g-20260831-f891b4`.

This is that place. A `/refactor` run at station 1 reads the table below to
answer three questions it otherwise has to be told:

1. **which file**, and what the measurement actually said on the day,
2. **who ruled** that the refactor is worth doing — station 1 explicitly refuses
   to make that judgement itself,
3. **what already exists for it** — most importantly whether an oracle has been
   built and where its baseline lives, because station 2 must not be re-derived
   from scratch and a baseline captured under different conditions is not a
   baseline.

Each entry quotes the ranking rows **verbatim**, because a score is a fact about
one tree at one moment. A summary of a measurement is not the measurement, and
this repository has already been bitten by counts in prose with no constraint
behind them (`command-list-is-real` in `scripts/guards/rules/commands.mjs`).

## The caveat travels with the evidence

`hotspots.mjs` prints a caveat and it belongs here too, not only there: **a large
share of this repository was written by agents, and an agent rewrites a whole
file as readily as it edits one line.** So a high churn count can mean "this was
hard to get right" or merely "an agent regenerated it eleven times", and the tool
cannot tell those apart. That is precisely why a human ruling is a separate
column below, and why a ranking alone is never enough to start.

## Current targets

| target | ranked | ruled by | state | oracle |
|---|---|---|---|---|
| `src/app/(app)/factory-v2/FactoryV2.tsx` | 2026-08-31, #1 of 432 | sponsor, approved | **oracle built, no move made** — frozen until after the client demo, 2026-09-03 10:00 BKK | `scripts/factory-v2-oracle.mts` · baseline `scripts/oracle/factory-v2/BASELINE.txt` |
| `scripts/guards.mjs` | 2026-08-31, was #1 before the split | Anak | **done** — 1,609 lines → 23 modules, byte-identical | `doppler run --project ai-pilot --config dev -- npm run guards`, full-output diff |

---

## 2026-08-31 · `src/app/(app)/factory-v2/FactoryV2.tsx`

### The measurement

`npm run hotspots`, on `anak_dev_ui`, working tree as of 2026-08-31. Verbatim,
top five of fifteen shown, of 432 files ranked over 202 commits touching
`src/` and `scripts/`:

```
HOTSPOTS  all history  ·  202 commits touching src/ scripts/
score = commits x lines · 432 files ranked, top 15 shown

score  commits  lines  path
-----  -------  -----  -----------------------------------------
37392       24   1558  src/app/(app)/factory-v2/FactoryV2.tsx
18624       16   1164  scripts/env-check.mjs
13952       16    872  src/lib/ai/catalogue.ts
13212        9   1468  scripts/rls-test.mjs
11385        9   1265  src/app/(app)/chains/new/NewChainForm.tsx
```

**It is first by a factor of two over the second place.** That gap is the whole
argument for picking this file rather than any other: nothing else in the
ranking is close, so the choice does not depend on how the score is weighted.

`src/lib/supabase/database.types.ts` was excluded with 33 commits, correctly —
it is generated, and the exclusion is printed rather than implied.

**Correction to the record:** the file is **1558 lines**, not 1548. Gap
`g-20260831-36269c` says 1548; the number was true when the gap was filed and
is not true now. Nothing depends on the exact figure, but a count in a record
that nobody re-measures is how a stale fact survives.

### The ruling

Approved by the sponsor. Not started, and **must not start before the client
demo on 2026-09-03 10:00 BKK**: this file is part of the demonstrated surface
and a freeze is in force. No behaviour may change and the file must not be
restructured until the demo is over.

### What exists for it already

- **The oracle**, built 2026-08-31 and executed — `scripts/factory-v2-oracle.mts`,
  31 scenarios, `SUMMARY factory-v2-oracle 31/31`, diff empty, deterministic
  across three consecutive runs. Baseline at
  `scripts/oracle/factory-v2/BASELINE.txt` (769,151 bytes), captured from a tree
  in which `FactoryV2.tsx` was untouched (sha256
  `a5f828efa868f3b18ab49a7840378caf7066a838cddca7d8c9b70538b36d4a76`).
- **The map** — responsibilities by line number, what is pure and what is not,
  the props/state surface, and the seams: `docs/record/factory-v2-map.md`.
- **The move sequence**, ordered so the risky moves are last, in the same file.

### What the oracle covers, in one sentence each

- **The rendered DOM**, per state, byte for byte — the direct analogue of the
  guards baseline.
- **The ordered log of server-action calls with their arguments** — the analogue
  of the founding run's `results` array: an ordering the output does not print.
  Canary B below changed **only** this and not one character of DOM.

### What escapes it

Written out in full in the header of `scripts/factory-v2-oracle.mts`, and
summarised here so a reader of this record is not misled by "31/31": it is a
**set of states, not a proof**; there is **no browser** (happy-dom, no layout,
no CSS cascade, no reduced-motion); **no server** (the three action modules are
replaced at the seam); **no Next.js** (no router, no `"use server"` boundary, no
hydration, so a broken client/server boundary passes here and fails
`next build`); the **clock is virtual**, so timer order and cleanup are covered
and wall-clock races are not; and it **cannot say the component is correct** —
every snapshot records what the file does today, defects included.

### The canaries — broke it on purpose, watched the right thing go red

Both applied to `FactoryV2.tsx` itself and both reverted; the file's sha256 was
compared before and after and the oracle re-run green and byte-identical.

**A — the `paused` guard removed from the `runStation` effect.** This is the
real defect the file's own comment records: *"Measured on a real run: $0.0286 to
$0.3606 while the header read 'Paused'."*

```
DIFF  resume/lands-paused          (+ 10 others)
SUMMARY factory-v2-oracle 20/31 · 11 failed
```

**B — `advance()`'s effect dependency reduced from `[runId, current?.n]` to
`[runId]`.** `runs.current_function` then stops being written as the run walks,
so `/agents` draws a stale ribbon and the page itself looks perfect.

```
DIFF  walk/auto-advance-to-the-first-gate   (+ 9 others)
SUMMARY factory-v2-oracle 21/31 · 10 failed
```

The diff for canary B, in full, for two of the ten scenarios:

```
##### walk/auto-advance-to-the-first-gate
-   3. advance("run-0000", 2)
-   4. advance("run-0000", 3)
+   (nothing)
##### confirm/send-back
-   3. advance("run-0001", 8)
```

**Canary B changes nothing in the DOM at all** — its entire diff, across all ten
red scenarios, is missing `advance(...)` lines. That is the evidence that the
call log is not decoration: a refactor could pass a pixel-perfect snapshot suite
and ship it. (Canary A does move the DOM as well, because the stubbed station
returns instantly where a real one would sit on "Working…" — so it is the weaker
demonstration of the same point, and it is the more expensive bug.)

### Restored, and green again

```
$ sha256sum src/app/(app)/factory-v2/FactoryV2.tsx
a5f828efa868f3b18ab49a7840378caf7066a838cddca7d8c9b70538b36d4a76   # identical to before
$ node --no-warnings scripts/factory-v2-oracle.mts ; echo exit=$?
31 scenarios · diff empty
SUMMARY factory-v2-oracle 31/31
exit=0
```

### One thing the oracle found while it was being written

On a station carrying an **unrecorded decision** the Pause/Resume button renders
`disabled={halted}`, so a run resumed onto a gate cannot be un-paused until the
decision is taken. Deliberate, and not written down anywhere; two scenarios were
wrong until it was understood. Pinned now as
`resume/pause-button-disabled-at-a-gate`. Recorded, not changed — station 8 of
the method.

### Not done, on purpose

- **`package.json` was not touched.** The oracle runs as
  `node --no-warnings scripts/factory-v2-oracle.mts`. Adding
  `"factory-v2-oracle"` to `scripts` (and a line to CLAUDE.md's command list) is
  the first move of the refactor proper, not of the preparation, because the
  freeze covers the demo surface and preparation should leave the tree's
  configuration exactly as it found it.
- **Nothing in `FactoryV2.tsx` or anything it imports was changed** beyond the
  two canaries, both reverted and both verified by hash.

### The tree moved underneath this run — recorded at the moment it happened

Halfway through, `git log` showed two commits that were not there at the start
(`67b1a36` → `2373d23`), one of which — `942f12e`, whose subject is about
`caption-run-checks` — had swept `scripts/oracle/factory-v2/entry.tsx` and
`stub-actions.ts` into itself. **A concurrent session was committing this
session's working tree.** The founding refactor hit the same thing from the
other side (`REFACTOR-LOG.md` §11: a one-line `1388 → 1386` diff that was the
world, not the refactor).

It did not invalidate the baseline, and the check is cheap enough that it should
always be made rather than assumed:

- `FactoryV2.tsx` still hashes to
  `a5f828ef…`, identical to the capture, and `git diff` against HEAD is empty —
  the working-tree version the baseline was taken from is now simply the
  committed one.
- `src/messages/en.json` also moved between those commits, and the oracle reads
  it. Re-run against the current snapshot: `31 scenarios · diff empty`, `exit=0`.

**The rule this repeats: when the tree can move under you, re-run rather than
argue, and never compare two runs taken from different snapshots.** Move 0 of
the sequence in `docs/record/factory-v2-map.md` exists for exactly this.
