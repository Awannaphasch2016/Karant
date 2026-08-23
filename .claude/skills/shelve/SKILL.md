---
name: shelve
description: Decide what a piece of writing IS and where it goes, by the age test. Use when the user asks "where does this go", "what kind of doc is this", "is this a record or a rule", "audit CLAUDE.md", "shelve this", or before placing any new agent-facing writing (a lesson, a rule, a procedure, a plan, a one-off report) — and when another skill is about to write a file under docs/, CLAUDE.md, preferences/ or .claude/ and has not yet said which shelf it belongs on.
---

# Shelve

Two questions, asked of a **passage** — never of a file, because one file can
hold several answers and the failure this skill exists to find is a
record-shaped passage sitting on a rule-shaped shelf.

1. **The age test** — *what event would make this untrue?* The answer is the
   type: record · standing rule · procedure · preference · working note ·
   tripwire. A passage will describe itself as a spec while being a history;
   it cannot lie about what would falsify it.
2. **The shelf** — *when must this enter an agent's context?* Every session ·
   when invoked by name · when searched or linked · once by link · when its
   observer looks. Location falls out of the answer.

The tables that define both live in `docs/agents/storage.md` §1 and §2. Read
them before every run; do not restate them here, and do not answer from
memory — the shelves are editable and this skill must follow them.

## The line this skill is, before it is one

This skill is the **reference implementation** of a line that does not exist
yet. Its stations are named so that promotion to the DSL is a transcription,
not a redesign, and so the log below can be held against a future runtime.
Walk them in order; skip none; say which you are at.

| Station | What happens | Output |
|---|---|---|
| **trigger** | the scope: a path, a folder, or one pasted passage — and which mode asked (below) | the scope, restated |
| **perceive** | split the scope into passages: a heading and its body, a paragraph, a comment block above a CHECK, a code-fence entry. Number them | the passage list, counted |
| **interpret** | the age test per passage: name the **falsifying event** in one clause, then the type it implies. The event comes first; the type is derived from it, never chosen directly | per passage: event → type |
| **evaluate** | the shelf the type needs vs the shelf the passage is on. A mismatch is a finding; say which direction (costlier shelf than needed, or cheaper) | the mismatch list, with reasons |
| **decide** · **stop** | every passage where the falsifying event is genuinely ambiguous — a rule carrying its own measurement, a procedure that reads as a record — is put to the person with the candidate types and what each would mean for where it lives. **Do not pick.** | the person's answers |
| **plan** | the moves: destination file and section; the one-line pointer left behind on the old shelf; what must not be rewritten (a record is appended to, never edited) | the move plan |
| **execute** | produce the moves as a **diff** — do not write to the tree. A record file may only grow at its end | the diff |
| **verify** | `npm run guards`, `npm run messages-checks`, `npm run vocab-check`; every pointer resolves; every record file changed only by appending | findings, or "none" |
| **confirm** · **stop** | the person approves the diff, or sends it back with a reason | approval |
| **continue** | apply the diff if approved; append the run to the log; if any move was a record that belongs on the work graph, say so — filing it goes through `/work-graph` intake and its own confirm, never from here | the log entry |

A stop is passed only by the person's answer. Nothing in this skill infers,
defaults or "assumes approval" at **decide** or **confirm**; if the person is
not available, the run parks there and the log says so.

## Modes

Three ways in; one line underneath. A mode is where the run starts and stops,
not a different procedure.

| Mode | Trigger | Runs stations | Stops at |
|---|---|---|---|
| `age` | one passage, pasted or pointed at | trigger → interpret | after interpret — reports the falsifying event and the type, nothing moves |
| `where` | one passage or one file | trigger → evaluate, then plan | after plan — reports the shelf and the move it would make; asks before executing |
| `audit` | a file or a folder | trigger → evaluate | after evaluate — reports every mismatch, grouped by direction, with counts per type. Moving is a separate `where` run per finding, or one run with the person's go-ahead |

When the user's words do not name a mode, `where` is the default for one
thing and `audit` for many.

## Rules the stations must obey

- **Passage, not file.** Never report a whole file as one type. `CLAUDE.md`
  was 829 lines because nobody asked the question per paragraph.
- **Event before type.** A classification without the falsifying event
  named beside it is not a finding; it is an opinion. Write the event.
- **A record is never rewritten.** Moving a record means appending it
  verbatim at the end of the destination and leaving a pointer; correcting
  one means appending a correction. If a move would require editing the
  text, stop and say why.
- **A rule without a check is reported as such** — "standing rule, no check"
  is its own finding, and it is the person's decision whether it gets a check
  or is demoted to a record. Do not write the check from inside this skill.
- **Code state is out of scope.** If a move needs a change to source, a
  migration or a script, the plan names it and stops; that is another line
  (today: a person; later: a PR line this one chains to).
- **The shelves come from `storage.md`.** If a passage fits no row, that is a
  finding about the policy, reported as "no shelf" — not a new row invented
  mid-run.

## The log — every run, no exceptions

Append one entry to `docs/record/shelve-runs.md`. Append only; never edit an
earlier entry. The entry is the evidence a future runtime is measured
against, so it records what happened, not what was intended:

```
## run N · YYYY-MM-DD · <mode> · <scope>

passages: <count>   types: record <n> · standing rule <n> · procedure <n> · preference <n> · working note <n> · tripwire <n> · no shelf <n>
mismatches: <count> (<n> on a costlier shelf than needed · <n> on a cheaper one)
stops: decide — <n> passages put to the person; answers: <summary or "parked">
       confirm — <approved | sent back: reason | parked>
moves: <count applied · count refused>   code-state changes named: <n>
felt: <rot | tangled | fine | one word of the person's choosing>
notes: <anything the stations could not say — the DSL gaps, in one line each>
```

`felt` is the person's word, asked for at **continue**, never filled in by
the agent. If the person gives none, write `felt: —`.

## What this skill does not do

It does not file issues, open gates, run migrations, or write a check. It
does not decide an ambiguous type. It does not move a file whose move would
change what code reads. It reports, asks, and — once told — applies a diff.
