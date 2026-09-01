# Race index — the first async stint, 2026-08-31 → 09-01

**Record.** One page of pointers so the sponsor can audit this race manually
and so the same async collaboration workflow can be re-run elsewhere with
nothing lost. This file holds NO content of its own — every line is an address
into a trace that already exists. If a trace is not listed here, the audit
cannot see it, which is itself a finding to file.

## What this race was

The first sustained human-and-agent async stint: the sponsor on the phone
("on the road" — steering, eyes off the road), agents driving the lane, the
report series as the only surface he read. In-car (terminal) resumed 09-01.

## The traces, by what an audit would ask

| audit question | where the trace lives |
|---|---|
| What was decided, and what awaits me? | `docs/record/reading-position.md` — per-report read/unread + open choices |
| Every report, by handle, with address | `docs/record/report-handles.md` (sources in `docs/reports/`, rebuild: `build.sh`) |
| Every gap noticed, opened, closed, by whom-kind | `docs/record/gaps.jsonl` — append-only; `npm run lane` folds it |
| Every agent run: why, branch, Change, landing report | `docs/record/agent-runs.jsonl` — `npm run agents list` / the CP page |
| The board's trajectory, run by run | `docs/record/lens-runs.md` (runs 29–31 are this stint) + the MB artifact |
| What landed on which branch | `git log anak_dev_ui` since `dd762da` · branches `change/*`, `spike/buzz` |
| What the harness itself learned (rules changed mid-race) | `CLAUDE.md` working agreement (lane rule, never-stop-without-report) · `preferences/decision-briefs.md` (silence-not-consent, walk-the-asks, forks-resolved-alone, report handles) |
| What was observed vs read (the spike) | `spike/buzz` branch, `spikes/buzz/FINDINGS.md` |
| Known losses and near-losses THIS race | scratchpad wipe (report sources — recovered, moved into repo) · 23 gaps stranded on a frozen branch (reconciled) · two `"add"` ledger records (superseded) · the lane emptied-from-memory stop (115 items) |

## What does NOT survive a machine, still

The session transcript itself (`~/.claude/projects/...jsonl`) and the hook
payload captures (`~/.claude/hook-payloads/`) live outside the repo. The
portable-intelligence contract (`changes/portable-intelligence/contract.md`)
names this as criterion 4, unmet.

## Vocabulary the sponsor floated this stint (station 8 — his gate, unminted)

in the car (terminal, full control) · on the road / practice race (phone —
steering, eyes off the road) · the stint itself as the auditable unit.
