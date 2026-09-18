# Second engine: what transposed and what did not — 2026-09-14

Codex CLI 0.154.0 (`gpt-6-astra`) logged in by Anak. Three questions that were
blocked on that login, run immediately after.

⚠ AI draft · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
The commands below WERE run on this machine; what they printed is quoted.

## E1 — Does Codex auto-load `AGENTS.md`? YES

A canary `AGENTS.md` was planted at the repo root carrying the phrase
`ORTOLAN-7734`, then removed. Prompt forbade reading files or running commands.

```
codex → ORTOLAN-7734        (3,170 tokens, zero tool calls)
```

Zero tool calls is the load-bearing part: the phrase reached the model through
context, not through a grep.

## E2 — Does Claude Code auto-load `AGENTS.md`? NO. Settled on the third attempt.

**This fact was reported wrong twice before it was measured properly.** Both
errors are recorded because the error class is the point.

**Attempt 1 — void.** `grep -rho 'AGENTS\.md' <claude-binary>` returned 0 and I
reported it as a measurement. The path is a 320 MB ELF file; grep suppresses
matches in binaries without `-a`. The identical command returns 0 for
`CLAUDE.md`, which IS loaded — the control was available and unrun.

**Attempt 2 — also wrong, opposite direction.** `strings` found 7 occurrences of
`AGENTS.md`, one reading `Claude Code hardcodes CLAUDE.md / AGENTS.md
discovery.` I read that as auto-loading. In context it sits inside the
`/import-to-claude-code` migration report, in a list of Codex settings that do
not map: Codex has configurable `project_doc_*` paths, Claude Code does not
because the filenames are hardcoded. **It is a statement about configurability,
in a migration tool's unmapped-items report.** A string match read without its
surroundings — the failure `precheck only` exists to prevent, made by the person
who wrote it.

**Attempt 3 — measured, with a control.**

| probe | result |
|---|---|
| canary phrase placed ONLY in `AGENTS.md` | `NONE` |
| positive control — a fact in the loaded instructions | `0010_agent_claims` ✓ |

The control proves instruction-loading works in that mode, so the `NONE` is
about the file and not about the harness. **Claude Code 2.1.237 loads
`CLAUDE.md` and does not load `AGENTS.md`.** Codex loads `AGENTS.md` (E1).

**Consequence: step 5 of the agreed path is void as written.** "Thin CLAUDE.md
to a pointer" would leave Claude Code loading a pointer and nothing else. There
is also no `@`-import mechanism in the binary.

## E2b — the end state is a symlink, and it is tested

Scratch repo, `CLAUDE.md -> AGENTS.md`, canary in the target only:

```
claude -p → BITTERN-9901
```

Claude Code follows the symlink. So the terminal shape is **one file under two
names** — `AGENTS.md` is the file, `CLAUDE.md` is a symlink to it. Zero
duplication, zero drift, both engines load the same bytes. Not yet applied to
this repo; it changes a load-bearing file and is Anak's ruling.

**Still owed:** whether `cursor-agent` reads `AGENTS.md`. Not logged in, so
untested — their native convention is `.cursor/rules`.

## E3 — Transposition test: does a rung-2 tool work from a second engine? YES

Codex was asked to run `scripts/precheck.mjs only 'AGENTS.md' .` with no setup,
no documentation, and an instruction not to read the source.

```
exit 0 · 359 hits · 24,607 tokens
"From its output and help, it checks evidence before claims;
 `only` lists pattern matches with context."
```

It ran the tool and inferred the tool's PURPOSE correctly from output alone.
That is the capability-ladder claim confirmed: **a CLI detaches the agent.**

## E3b — and one thing did NOT transpose

`precheck only` ends every run with its own discipline, printed verbatim:

> READ EVERY HIT ABOVE. A hit inside a canary, a comment, a test fixture or
> an @ts-expect-error is NOT an instance. **Counting strings is how the last
> wrong answer was produced.**

Codex read that line, then piped the output through `python3` to **count the
strings**, and reported `359` as the answer.

**The mechanism transposed; the norm did not.** A rule printed by a tool binds
only the engine that chooses to honour it — this is `Promulgation` showing up
one rung down from where it was minted. It is also the strongest argument yet
that a check must REFUSE rather than advise: the counting guard should be a
non-zero exit, not a paragraph.

## Also done

- Cursor CLI installed: `cursor-agent 2026.09.10-fd3934a` (installer audited
  before running — one `curl`, extract to `~/.local/bin`, writes no shell rc).
  Not logged in.

---

## E5 — THE CONSTITUTION DOES NOT FIT. 44% of it never reaches Codex.

Found by `scripts/canary.mjs`, not by reading. The tool's three-engine run
contradicted my own hand-run from four hours earlier:

```
── codex · AGENTS.md (native — test IS control)
   pre      NONE ✓
   test     NONE
   VERDICT  codex does NOT load AGENTS.md
```

But E1 that morning had Codex answer `ORTOLAN-7734` from AGENTS.md. Both runs
are correct. **At E1 the file was 9 lines. It is now 58,780 bytes.**

From the Codex native binary:

```
project_doc_max_bytes = 32768
```

| | |
|---|---|
| `AGENTS.md` | 58,780 bytes · 887 lines |
| Codex cap | 32,768 bytes |
| **cut falls at** | **line 510 of 887 — 44% of bytes never arrive** |
| last line Codex sees | `npm run db:types` — mid-`## Commands` |

Sections Codex NEVER receives: the rest of the suite ledger (629+), the whole
**Working agreement** (793+), and **Shared surfaces** (838+).

**It is silent.** No error, no warning, no marker. Codex reports confidently on
a constitution it has 56% of.

## E5b — and this invalidates E4, which I had already reported as a result

E4 asked each engine what it could not follow. Codex: **zero**. Cursor: zero
harness gaps but **four ambiguous addressees** — the unbound "he", "his",
"a person", and a "raise it" with no named recipient.

I read that as inter-rater disagreement and was about to treat it as signal
about the two engines. **It is not disagreement. It is different inputs.**

```
816:  their work is in the agent lane, not his
829:  Reports for a person to answer carry a handle
```

Both past line 510. Codex never saw them. **Cursor read the whole file; Codex
read a little over half of one.** Comparing two raters who received different
stimuli is not a reliability measurement — it is a broken experiment, and the
apparatus that would have caught it is a manipulation check, which I did not
run.

## What follows

1. **`AGENTS.md` must be ≤ 32 KB to be portable at all** — or Codex users must
   set `project_doc_max_bytes` per machine, which is a promulgation problem
   wearing a config file.
2. The budget argument stops being an efficiency case and becomes a
   **correctness** one: over 32 KB, the constitution is not merely expensive,
   **parts of it do not exist** for one of three engines.
3. Every conclusion drawn from a Codex run against the full file is suspect and
   must name which half it saw.

---

## E6 — calibrating the instrument, because it had never been calibrated

Stated by Anak, 2026-09-14, and it is a standard about the APPARATUS rather than
the result:

> *"I don't want to be running it five times and two times work, three times
> doesn't. That whole thing just means none of the runs is trustable for me.
> Unless all runs are reliable, you know."*

`canary.mjs` was built that afternoon and believed on its first run, against a
case whose answer had been established by hand an hour earlier. **That is N=1
and it is not calibration.** `buildability.ts` has been canaried "in BOTH
states" since August; the discipline existed and was not applied to the
instrument.

### What changed

**`--trials N`, and a verdict requires N/N agreement.** An LLM probe is
stochastic, so a verdict from one draw is a guess wearing a number. Anything
short of unanimity now prints

```
INVALID  no verdict — probes did not agree across trials
         — the INSTRUMENT is unstable, not the answer
```

The sponsor's sentence as a refusal: it is structurally incapable of reporting
2-of-5 as a reading.

**`npm run canary-checks`** — four checks against PLANTED ground truth:

| | |
|---|---|
| **A · known positive** | file under test IS the native file → must report LOADS. A false negative here voids every negative verdict the tool has printed |
| **B · known negative** | a file no engine reads, beside a real `CLAUDE.md` → must report does-NOT-load **with the control passing** |
| **C · discrimination** | A and B must give OPPOSITE verdicts |
| **D · repeatability** | 3 draws, unanimity required |

**C is the check that would otherwise have been missing.** A and B can each
look healthy while the instrument measures nothing — an inert instrument that
always returns the same verdict passes one of them by luck. C is the only one
that can see inertness, and it is the one a day-earlier version of this work
would have skipped.

```
SUMMARY canary-checks 6/6
```

### The calibration suite, canaried — and what it revealed about its own checks

`found()` forced to `true`, making the instrument **inert**: it can no longer
report does-NOT-load about anything.

```
ok   A · known positive        VERDICT claude LOADS CLAUDE.md
FAIL B · known negative        VERDICT claude LOADS NOTLOADED.md
ok   B · control FOUND
FAIL C · instrument DISCRIMINATES
ok   D · 3 draws agree         VERDICT claude LOADS CLAUDE.md  (3/3 agreeing)
SUMMARY canary-checks 4/6 · 2 failed
```

Restored, verified: `found()` is back and the inert line is gone.

**Three things the canary established that the green run could not.**

1. **C is load-bearing.** It is the only check that saw the instrument was
   measuring nothing. Without it a reviewer reads "A ok, D ok, 4/6" and sees a
   partial failure rather than a dead instrument.

2. **A alone proves nothing.** An inert instrument that always answers LOADS
   passes the known-positive fixture *by accident*. A known-positive check
   without its negative twin is decoration.

3. **D PASSED WHILE THE INSTRUMENT WAS INERT — 3/3 agreeing on a false
   verdict.** Repeatability is orthogonal to correctness: a broken instrument
   is perfectly repeatable, and unanimity is the easiest thing in the world for
   a check that always says the same word. **`--trials` measures STABILITY and
   can never measure TRUTH**, and reading a 3/3 as confidence in the answer is
   precisely the failure CLAUDE.md names — a station that appears to verify and
   does not, so the reader stops looking.

The sponsor's bar stands unchanged: a split result means no run is usable. But
its converse does not hold, and nothing in the output said so until now.

## E7 (2026-09-15) — the "no @-import" claim was wrong too

E2's consequence section said "There is also no `@`-import mechanism in the
binary" — from a strings-grep, the same instrument class that produced E2's
attempt 1. vercel-labs/eve-software-factory-template ships `CLAUDE.md`
containing exactly `@AGENTS.md` (11 bytes). Canaried: scratch repo, phrase
only in AGENTS.md, CLAUDE.md = `@AGENTS.md` → claude -p answered the phrase.
**@-import works.** Third wrong claim in this fact family; third settled by a
canary that costs under a minute. The symlink remains this repo's mechanism
(also verified); the @-import is the alternative with a public referent.
