---
name: refactor
description: Change the shape of code while proving the behaviour did not change — split a large file into modules, extract a shared library, reorganise a suite. Use when a file has been named as a refactoring target (by /hotspots or by a person), when someone asks to "split this up", "extract these into modules", "clean up the structure", or when a structural move needs an oracle before it starts. Not for changing what code does.
---

# Refactor

Derived, not designed. This charter is the generalisation of one real run:
**`scripts/guards.mjs`, 2026-08-31, on `anak_dev_ui`** — 1,609 lines cut into
23 modules with byte-identical output. The step log it came from is
`scripts/guards/REFACTOR-LOG.md`, kept in the tree as the founding instance,
including its two false starts. Every rule below has that run behind it; where
a rule names a scar, the scar is that run's unless another is dated.

## The distinction that governs everything

- **Structural** — the shape changes, the behaviour is identical. The oracle is
  *the output is unchanged*.
- **Behavioural** — what the code does changes. Its oracle is a test that
  fails before and passes after.

**They must never arrive in the same diff.** The oracle can only prove one of
them: once the output is allowed to differ, nothing left in the run can tell a
deliberate change from a transcription error. This skill covers the structural
half only. If a run discovers that the two are entangled, it stops and says so
rather than shipping a diff that proves neither.

## The oracle, before anything

An oracle is a command whose output you have captured from the untouched tree
and can compare against after every move. **A refactor that starts from an
unverified green has no oracle at all** — you cannot tell whether you broke it
or found it broken.

Two properties, both learned the hard way:

- **Run it first, on a tree you have touched in no way.** Founding instance,
  step 1: `doppler run --project ai-pilot --config dev -- npm run guards` →
  `SUMMARY guards 30/30 · 4 skipped`, before a single line was read.
- **Make it as strong as you can afford.** A summary count is too weak. In the
  founding run a wrapper-flattening script dedented three `SKIP` statements to
  module scope, where they ran at *import* time — same 34 guards, same
  `30/30 · 4 skipped`, **wrong order**: three skips jumped to the top of the
  report. The summary line was identical. Only `diff BASELINE.txt <run>` on the
  full output caught it. Count, exit code and pass/fail set are all invariant
  under a reordering; bytes are not.

**Capturing the baseline may take work, and that work is part of the oracle.**
The founding target scanned its own repository, so the new directory sitting
beside the original polluted the comparison. The dance was: move the new
directory out of the tree, `git checkout` the original file, run it, save the
full output, move everything back. Whatever your equivalent is, do it — a
baseline captured under different conditions than the comparison is not a
baseline.

## The stations

Walk in order; skip none; say which you are at.

**1 · trigger** — state the target and say **structural**, out loud, with the
sentence "the output will be byte-identical when I am done". If you cannot say
that sentence, you are not in this skill.

**2 · oracle** — name the command, run it on the untouched tree, save the
**full output** to a baseline file. Record the exact invocation (env, wrapper,
flags) — an oracle re-run with a different command is a different oracle. If
capturing a clean baseline requires a dance (see above), write the dance down
so it can be repeated at step 9.

**3 · perceive** — **read the whole file.** Not the first 300 lines, not a
skim; plus a `grep -n` skeleton of every top-level declaration. The founding
run read 1,609 lines in four passes and found two facts invisible from any
partial read, either of which would have broken the refactor: the suite
**exempted itself from its own greps** by exact path, and the report header was
printed **in the middle of the file**, with two guards defined and called after
it — so "extract the runner" was not a cut-and-paste. Assume the file hides its
structure until you have read all of it.

**4 · interpret** — write down the **observable ordering the output depends
on**, before anything moves, and treat it as a constraint on every later move.
In the founding run the `results` array order *is* the report: 34 ids listed in
append order, 30 pass + 4 skip, which is where the oracle's numbers come from.
Ordering that nothing prints is still ordering — that is exactly the defect the
byte-diff caught.

**5 · decide** — split by **what each unit reads**, not by line count.
- The shared library is "the things every unit needs and nothing else". The
  founding split was five: which files exist and are in scope · the source with
  comments blanked · the ledger and its per-line allow marker · the
  pattern-in-a-scope shape · the flags, read once.
- Then one module per **family**, where a family is *rules that would be edited
  in the same change* — never *things that happen to be adjacent*. Two guards
  130 lines apart landed in the same module because one paragraph of CLAUDE.md
  governs both.
- The entry point holds the order and the printing, as a literal list. That
  list is the output's table of contents on one screen — the single thing the
  original file could not show anyone.

**6 · plumbing** — extract the shared library **and move zero logic**. Have the
original file import it. Run the oracle.

*This is the step to keep if you can keep only one.* It proves the module
boundaries, the path resolution and any shared-mutable state before any real
logic has moved — so a red result has a suspect list five functions long
instead of thirty-four rules.

**7 · transcribe** — move the logic **by script, not by hand**. The founding
run wrote a throwaway script that sliced the file by line range, wrapped each
slice in an exported function, and derived each module's imports by grepping
the slice for the identifiers it uses. **Machines do not paraphrase**; a hand
that retypes a rule can reword it, and a reworded rule passes review.
- Syntax-check every produced file (`node --check` or the language's
  equivalent) before running the oracle.
- Run the oracle **after every structural move, not at the end**. A diff that
  first appears three moves later costs three moves to bisect.
- A second scripted pass (flattening, hoisting, dedenting) is a structural move
  like any other and gets its own oracle run. That is the pass that bit.
- After any hoisting pass, **grep for the shape that broke** — statements now
  at module scope that were previously inside a function — and hand-check every
  module, not the one that failed.

**8 · restraint** — a standing rule, checked at every station, not a step you
pass once. You will notice weak code while you are inside it. Write it down;
change nothing. The founding run's list of refusals: did not touch
`package.json` · did not add, remove, rename or re-scope a rule · did not
change one message string, pattern, threshold or scope array · did not improve
a rule it thought was weak, and several tempted it · did not delete the long
comments, which are the reason the suite is trusted.

Two motions are permitted here and both must be **said out loud** rather than
buried in the diff:
- **A comment moves with the code it explains.** In the founding run a 25-line
  essay sat 550 lines from its rule, stranded between two unrelated guards; it
  now sits on top of that rule. That is motion, not improvement.
- **A path list that names the file you are splitting must follow the code.**
  The founding target's self-exemption was an exact-path `Set` holding one
  entry; the new modules carry the same banned patterns, so it widened to a
  predicate over the suite's own directory. Same exemption, same reason, aimed
  at one directory and nothing else. Any exact-path list — an ignore file, a
  coverage config, an import allowlist — has this property. Widening one is a
  real decision and gets a paragraph.

**9 · canary** — break something on purpose and watch the **right** thing go
red. A refactored suite that can no longer fail is worse than the file you
started with, because it reports green and nobody looks again.
- Confirm the **right name**, the **right line**, and the **right exit code** —
  not merely that something failed.
- Then restore, re-run, and confirm green is **byte-identical to the baseline**.
  A canary that ends at "it passes again" has not closed the loop.
- **Choose the canary to exercise the most plumbing at once.** The founding run
  picked the rule whose path runs through the file walk, the scope matcher, the
  comment stripper, the exemption marker, the pattern shape, the ledger and the
  exit code — and fired it on a file two directories from the suite's own
  exemption, which is what made step 8's widening demonstrably *aimed* rather
  than an off-switch. Pick the canary that also proves the decision you were
  least sure of.
- Canary the *script's* work, not your reading of it. → CLAUDE.md, *"Reviewed"
  is not "runs"*.

**10 · continue** — write the step log **in the order things actually
happened**, false starts included, and say what you did **not** do. The
founding log's §13 is the more useful half of the document: it is the record
that the diff is structural, and it is what lets a reviewer trust the oracle
instead of re-reading 1,609 lines. Anything you noticed at station 8 and
refused is a finding — file it (`/gap`, an issue) rather than dropping it.

## The tree can move underneath you

An oracle that reads the whole repository is valid against **one snapshot of
it**. In the founding run the diff came back with exactly one changed line —
`1388 literal t() keys` → `1386` — in a directory nothing in the refactor had
touched. `git status` showed a working tree that was not the one the run
started with: a concurrent session was editing the repo. The same session
explains an earlier unreproducible FAIL that had cost an hour of suspicion.

Rules that fall out of it, and they are cheap:

- **If exactly one line of the diff changed, suspect the world before you
  suspect yourself.** Check `git status` against what it was at station 2.
- **Do not argue with it — re-baseline.** Re-capture the baseline from the
  original code against the *current* tree, with the same dance, and diff
  against that. Never compare two runs taken from different snapshots.
- **An unreproducible failure is not a shrug.** Record it in the log at the
  moment it happened, keep going, and come back to it. "It passes now, move
  on" is the wrong instinct; in the founding run the reason it could not be
  diagnosed at the time was that the oracle was still too weak.

## What this skill does not do

- **It does not choose the target.** That comes from evidence, not from
  opinion: `npm run hotspots` ranks files by churn × size — a file both large
  and frequently changed is where complexity and attention meet. A person may
  also name the target. This skill starts once the target is named.
- **It does not decide whether the refactor is worth doing.** Cost, timing and
  whether the shape is actually wrong are a human judgement, and one made
  before station 1.
- **It does not change behaviour** — not a rule, not a threshold, not a
  message. A behavioural change is a separate diff with its own oracle, and it
  goes after this one, never beside it.
- **It does not review the code it moves.** Weakness noticed is recorded and
  left standing; `/code-review` and `/simplify` are the doors for that, on a
  later diff.
