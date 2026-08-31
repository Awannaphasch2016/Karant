# Refactoring `scripts/guards.mjs` — the step log

**Date:** 2026-08-31 · **Branch:** `anak_dev_ui` · **Scope:** structure only, no
behaviour change.

> **Promoted. This is a record, not a procedure** (`docs/agents/storage.md` §1).
> The reusable half of this log is now `.claude/skills/refactor/SKILL.md`, which
> names this run as its founding instance. **Audited passage by passage on
> 2026-08-31: everything generalisable here is already in the skill, and nothing
> was moved.** The mapping, so nobody has to re-derive it — §1 → station 2 · §2 →
> station 3 · §3 → station 4 · §4 → station 5 · §5 → station 6 · §6 and §11 →
> *"The tree can move underneath you"* · §7 → station 2 (the baseline dance) ·
> §8 → station 8 (the path-list motion) · §9 → stations 7 and 8 (scripted
> transcription, the comment move) · §10 → *"The oracle, before anything"* and
> station 7 (the hoisting pass) · §12 → station 9 · §13 → station 8 · *"The
> reusable shape"* → the ten stations.
>
> What stays here and belongs nowhere else is the **instance**: the 34 guard ids
> in append order, the `EXEMPT_FILES` widening as it actually happened, the
> `no-nfkc` canary transcript, the `1388 → 1386` diff line. A procedure that
> carried those would be describing one file instead of a shape. Read this when
> you want to see the skill's rules with a real run behind them; read the skill
> when you are about to refactor something.
>
> **Read the skill first.** `/refactor` is the door; nothing below is a
> workflow, and this file records no invariant that a check can hold.

The oracle, fixed before anything moved:

```
doppler run --project ai-pilot --config dev -- npm run guards
SUMMARY guards 30/30 · 4 skipped
```

Later strengthened from "the summary line matches" to "`diff` of the entire
report is empty" — see step 6.

---

## 1. Ran the oracle before reading a single line

`doppler run --project ai-pilot --config dev -- npm run guards` →
`SUMMARY guards 30/30 · 4 skipped`. Nothing was touched first. A refactor that
starts from an unverified green is a refactor with no oracle at all.

## 2. Read the whole file before deciding anything

1,609 lines, read in four passes, plus a `grep -n` skeleton of every top-level
declaration. I did not skim. Two things in this file only become visible from a
complete read, and both would have broken the refactor if I had inferred the
structure from the first 300 lines:

- The suite **exempts itself from its own greps** — `EXEMPT_FILES` held exactly
  `scripts/guards.mjs`, because the file names every banned construct in order
  to ban it. Split it into ten files and ten new files start failing the suite.
- The report **header is printed in the middle of the file** (a `console.log`
  block sitting between the database rules and the last two guards), while two
  guards are defined and called *after* it. Nothing else printed, so the
  ordering was invisible in the output — but it meant "extract the runner" was
  not a pure cut-and-paste.

## 3. Wrote down the execution order before moving anything

The `results` array order *is* the report. I listed all 34 guard ids in the
order they are appended — 4 secrets, 1 auth, 2 Thai, 10 consistency checks, 5 UI
string rules, 3 SQL, 1 bundle, 1 cage, 4 database, 1 banner, 1 overclaim,
1 one-door — and treated that list as a constraint on every later move. 30 pass
+ 4 skip = 34, which is where the oracle's numbers come from.

## 4. Decided the split by "what does this rule read?", not by line count

Four `lib/` modules, because those are the four things every rule needs and
nothing else:

| module | answers |
|---|---|
| `lib/files.mjs` | which files exist, and is this one in scope |
| `lib/source.mjs` | give me this file with its comments blanked out |
| `lib/report.mjs` | the ledger, and the per-line `guard-allow:` marker |
| `lib/grep.mjs` | the "pattern must not appear on a line in a scope" shape |
| `lib/flags.mjs` | `--bundle`, read once instead of by whoever needs it |

Then one `rules/` module per **family**, where a family is "rules that would be
edited in the same change" — not "rules that happen to be adjacent". That put
the five UI-string rules together, the three shared-vocabulary rules together,
and the banner rule next to the overclaim rule (both are CLAUDE.md's *Never
claim completion*), even though they are 130 lines apart in the original.

`run.mjs` holds the order and the printing. The order is now a literal array of
sixteen function names — the report's table of contents, readable in one screen,
which is the single thing the original file could not show you.

## 5. Stage A: extracted `lib/` only, then ran the oracle

I did not move a single rule in the first move. Cut the five infrastructure
concerns out, had `guards.mjs` import them, ran the suite. Green.

This is the step I would keep if I could keep only one. It proved the module
boundaries, the path resolution and the shared-mutable-`results` design before
any rule had moved — so if it had gone red, the suspect list was five functions
long instead of thirty-four rules.

## 6. False start / surprise #1 — a FAIL I could not reproduce

The first run after stage A came back `SUMMARY guards 29/30 · 1 failed`, with
`one-door` red. I re-ran it: green. Ran it twice more: green, green. I could not
reproduce it and I did not have the failing hit list.

I did not shrug it off, but I also could not explain it at the time. **Step 11
explains it, and it was not my refactor.** Recording it here in the order it
actually happened, because the temptation at this moment — "it passes now, move
on" — is exactly the wrong instinct, and the reason I could not diagnose it was
that my oracle was too weak.

## 7. Upgraded the oracle from a line to a byte-for-byte diff

Because of step 6 I stopped trusting the summary line. I wanted the *whole
report* compared, which meant capturing a real baseline — hard, because the
original file is self-contained and the new directory sitting beside it is
itself scanned by every `scripts/`-scoped rule.

So: moved `scripts/guards/` out of the repository, `git checkout
scripts/guards.mjs`, ran the original, saved the full output, moved everything
back. From that point the oracle was `diff BASELINE.txt <run>` — empty, or the
move is wrong. Stage A diffed empty.

## 8. Surprise #2 — the self-exemption had to widen, and that is a real decision

`EXEMPT_FILES` was an exact-path `Set`. The new rule modules carry the banned
patterns (the service-role matcher, the connection-string matcher, the
normalisation-form matcher), so they must be exempt or the suite fails on
itself. I widened it to a predicate: the entry file, or anything under
`scripts/guards/`.

This is the one place where I changed a line that is not pure motion, so it gets
said out loud rather than buried: **it is the same exemption, for the same
reason, following the code that moved.** It is aimed at the suite's own
directory and nothing else — `scripts/` at large is still fully scanned, which
step 12's canary proves by failing on a file two directories away. It also keeps
the per-rule file counts in the report identical, which the byte-diff confirms.

## 9. Stage B: cut all sixteen rule families out in one scripted move

I did **not** retype any rule. I wrote a throwaway Python script that slices the
file by line range, wraps each slice in an exported function, and derives each
module's import list by grepping the slice for the identifiers it uses. Machine
transcription, so a rule cannot be subtly reworded in transit.

One genuine improvement went in here, and it is a comment move: a 25-line
essay explaining the Thai-literal rule sat 550 lines away from the rule it
explains, stranded between two unrelated guards. It now sits on top of that
rule, in `rules/ui-strings.mjs`.

`node --check` on all 22 files, then the oracle: **diff empty**.

## 10. Stage C: flattened the wrappers — and this one bit

The scripted extraction left five modules shaped
`export function checkX() { innerRule(); function innerRule() { … } }` — a
function whose whole body is a call to the function defined beneath it. I wrote
a second script to hoist the inner function to module level and drop the
wrapper.

**It broke `database.mjs`, and it broke it silently.** That module is not one
function: it is one function *plus three bare `report(…, "SKIP", …)` statements*
for the checks that need a live database. Hoisting dedented those three
statements out of the wrapper and onto module scope — where they would run at
**import** time, in `run.mjs`'s import block, before any other guard. Same 34
guards, same 30/30, **wrong order**: three skips would have jumped to the top of
the report.

Caught by the byte-diff, not by the summary line. Had I stayed with
`SUMMARY guards 30/30 · 4 skipped` as the oracle, this ships. Fixed by keeping a
real wrapper for that module: a private `reportGeneratedTypes()` plus the three
skips inside the exported function.

I then hand-checked every other rule module for the same shape
(`grep -n '^report(\|^grepRule(' rules/*.mjs`) — `database.mjs` was the only one.

## 11. Surprise #3 — the repository was changing underneath me

After stage C the diff came back with **one** changed line:
`1388 literal t() keys` → `1386`. I had touched nothing under `src/`.

`git status` explained it: the working tree was not the one I started with. Files
that were modified at session start were now clean, `src/messages/en.json` and
`th.json` were now modified, and a new untracked `docs/record/deltas/` directory
had appeared. **A concurrent session was editing the repo while I refactored.**

That is also the answer to step 6: the unreproducible `one-door` FAIL was almost
certainly a server action mid-edit by the other session. It was never my code.

The fix is not to argue with it — it is to re-baseline. I re-captured
`BASELINE2.txt` from the original file against the *current* tree, using the
same move-the-directory-out dance, and diffed the refactored suite against that.
**Empty.**

Lesson for the reusable workflow: an oracle that reads the whole repository is
only valid against one snapshot of it. If the tree can move under you, the
baseline must be re-taken from the same snapshot as the comparison — and a
one-line diff is more likely to be the *world* changing than your refactor.

## 12. The canary — broke it on purpose, watched it go red

A refactored suite that can no longer fail is worse than the file I started
with, so:

```
$ printf '\nconst canary = "x".normalize("NFKC");\n' >> scripts/rls-test.mjs
$ npm run guards ; echo exit=$?
FAIL  no-nfkc
      → scripts/rls-test.mjs:1353: const canary = "x".normalize("NFKC");
29 passed · 1 failed · 4 skipped
SUMMARY guards 29/30 · 1 failed · 4 skipped
exit=1

$ git checkout scripts/rls-test.mjs
$ npm run guards ; echo exit=$?
SUMMARY guards 30/30 · 4 skipped        # byte-identical to BASELINE2
exit=0
```

Chosen deliberately: `no-nfkc` exercises the whole refactored plumbing at once —
the file walk, the scope matcher, the comment stripper, the exemption marker,
the grep-rule shape, the ledger, the exit code. And it fires on a file in
`scripts/`, two directories from the suite's own exemption, which is the
evidence that step 8's widening is aimed and not an off-switch.

## 13. What I did not do

- Did not touch `package.json`. `npm run guards` still runs
  `node scripts/guards.mjs`; that file is now 33 lines and one import.
- Did not add, remove, rename or re-scope a guard.
- Did not change a single `why` string, pattern, threshold or scope array.
- Did not "improve" a rule I thought was weak. Several tempted me. A structural
  refactor and a behavioural change must never arrive in the same diff, because
  the oracle can only prove one of them.
- Did not delete the long comments. They are the reason this suite is trusted;
  they moved with their rules and nothing else happened to them.

---

## The reusable shape, in the order that mattered

1. Run the oracle **first**, on an untouched tree.
2. Read the whole file. Twice if it hides its own structure.
3. Write down the observable ordering the output depends on, and treat it as a
   constraint.
4. Make the oracle as strong as you can afford — a full-output `diff`, not a
   summary line. The one defect that nearly shipped was invisible to the
   summary line.
5. Extract the shared plumbing **first**, and run the oracle before any real
   logic moves.
6. Move the logic by script, not by hand. Machines do not paraphrase.
7. Run the oracle after every structural move, not at the end.
8. Break it on purpose at the end. Confirm the right name, the right line, and
   the right exit code — then confirm green is still byte-identical.
9. If exactly one line of the diff changed, suspect the world before you suspect
   yourself.
