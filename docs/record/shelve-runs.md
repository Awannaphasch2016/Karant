# Shelving runs — the reference log

APPEND-ONLY and dated. One entry per `/shelve` run, in the format
`.claude/skills/shelve/SKILL.md` prescribes. This is the record a future
runtime for the same line is held against (`docs/agents/storage.md` §6): it
says what happened, never what was intended. Never edit an earlier entry;
correct one by appending.

## run 1 · 2026-08-23 · audit · CLAUDE.md (683 lines on disk)

passages: 209   types: record 41 · standing rule 130 · procedure 35 · preference 0 · working note 1 · tripwire 2 · no shelf 0
mismatches: 52 (52 on a costlier shelf than needed · 0 on a cheaper one)
stops: decide — 24 passages put to the person; answers: parked
       confirm — parked (nothing reached it)
moves: 0 applied · 0 refused   code-state changes named: 0
felt: —
notes (every place the stations could not say it — these are the gaps to file, not to patch):
  - "passage" is underspecified for TABLES: a row of "Read these" is a passage; a row of
    the env-var table is not. The split was the runner's judgement.
  - a bare heading with no body has no passage rule; folded into the first body below it.
  - **the type table has no row for "front door"** — §2 lists it as a shelf ("rule · front
    door") and §1 gives it no falsifying event. Front door is chosen by SHELF, which
    inverts the skill's own "event before type" rule. 13 passages hit this.
  - a procedure INDEX (the 35 `npm run` lines) has no shelf: procedures live in `scripts/`,
    but the list naming them is every-session.
  - **a rule carrying its own measurement has no type** — 12 passages are "rule + record",
    and every one became a decide stop. The single largest gap.
  - **a rule whose subject was deleted** (0059 and the `--read-only` npm rules, whose runner
    no longer exists) has no state: not falsified, not stale, not fired.
  - a rule with no check is a finding but not a type; the counts line cannot express that
    42 of the 130 rules name no check.
  - "record" in the "Do not rebuild" fence is an INVENTORY of what a migration creates —
    no clear falsifier, and already duplicated in the header it points at. §1's record row
    ("could only have been wrong on the day") fits awkwardly.
  - a fence entry that narrates AND pins needed an ad-hoc rule ("says what must not change
    → rule"); it belongs in SKILL.md.
  - a stale procedure (`db:push — applies 0001 → 0038`, now 0061) is a record by the time it
    is read; the table has no "already false" state.
  - two passages stating the same procedure with different counts (`factory-checks` 22 and
    27) — no rule for duplicates.
  - "working note" keys on "the branch merging", but the one found here keys on a milestone
    (the gate pages landing); same decay, different event.
  - the skill does not say whether the audited file is the version on disk or the one in
    context. They differed. Disk was used.
other findings, outside the shelf question: `config.ts`'s "see 22" is a dangling reference ·
  the skills count here (35) disagrees with storage.md (39) · `db:push`'s migration range is
  23 migrations out of date.
