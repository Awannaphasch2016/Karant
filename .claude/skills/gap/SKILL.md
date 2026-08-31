---
name: gap
description: Capture a gap — something missing that should exist — into docs/record/gaps.jsonl in one line, the moment it is noticed. Use when the user says "that's a gap", "we don't have X", "there's no place for Y", "nothing does Z", or names an absence in passing; and when an agent's own structural work exposes something a thing lacks. Also use to list what has been captured.
---

# Gap

Vocabulary in `CONTEXT.md`: **Gap** — something missing that should exist,
found either **judged** (product sense registering an absence, often before
it can be said why — only a human finds these) or **derived** (falling out of
structural analysis — an agent can find these). Both go in ONE list. Do not
restate that entry; read it if the classification is unclear.

The whole value here is that capture costs nothing. A gap noticed and not
written down evaporates, and the census in `/work-graph`'s `sequence` mode
then has to be reconstructed from memory. So: classify, append, print the
line, stop. No triage, no plan, no issue, no discussion.

## Capture

1. **Classify.** Default **`judged`** when the human is speaking — an absence
   they registered. Default **`derived`** when you are capturing your own
   structural finding. When it is genuinely ambiguous, say which you chose
   in one clause; do not ask.
2. **Write it as the noticing, not as the fix.** One sentence naming what is
   missing. Keep the user's own words where they have them — this is a
   record. Do not add a proposed solution; a gap is not a ticket.
3. **Append** via the script — the only writer:
   ```bash
   node scripts/gap.mjs judged "the arrow encodes nothing"
   node scripts/gap.mjs derived "<finding>" --source <file:line or ref>
   ```
   `--source` only where a real file, line or ref backs it. `npm run gap --`
   is the same thing.
4. **Print back the one line the script emitted.** Nothing else.

Several gaps at once: one call each, one line back each.

## List

`node scripts/gap.mjs list`, or `list --kind derived`. Show the output; do
not summarise, group or rank it — ordering gaps is `sequence`'s job.

## What consumes this file

Two things read `docs/record/gaps.jsonl`. Neither writes to it, and neither
decides anything — knowing they exist is enough.

- **`/work-graph sequence`**, station 1 (census). It is the only census source
  that arrives already classified.
- **`scripts/hooks/gap-checkpoint.mjs`**, a checkpoint registered on `Stop`,
  `SubagentStop` and `PreCompact`. It nudges for capture at those three
  moments, and reports when the census has **drifted** far enough to be worth a
  hand-run of `sequence` — a **judged** gap filed since the last recorded run,
  or `KARANT_GAP_DRIFT_N` of any kind. A derived gap alone does not qualify.

  It **re-runs nothing.** The bootstrap cut is that a person runs the cadence;
  the hook exists to keep that cut visible rather than to close it. The "last
  sequence run" fact is meant to live in **`docs/record/sequence-runs.md`**,
  beside `lens-runs.md` and `shelve-runs.md`. **That ledger does not exist
  yet** — until it does the hook falls back to the newest dated
  `docs/record/sequence/gaps-YYYY-MM-DD.json`, and with neither it reports
  ABSENT rather than zero. Nothing creates the ledger for you: recording a run
  that nobody recorded is the fabrication this file exists against.

This is context, not an instruction. Capture still stops at step 4.

## Refuses

- To edit or delete a line. The file is append-only; a gap that turns out to
  be closed is closed by a later record, never by removing the noticing.
- To decide whether the gap is worth doing, or to file it on the tracker.
  That is `/work-graph` intake, with its own confirm.
