Two of the five are real findings. Three are not, and I dropped them.

FINDING: `unit-03 daytona-dispatcher` is a declared unit in `bodies.json` whose
last beat is `2026-09-16T09:02Z`, four days past a 40-minute threshold. It is a
finding about the DECLARATION, not about a process — record seq 688 says the
workspace was torn down, so there is nothing behind it to restart.

FINDING: `bodies.json` still declares `unit-03`. That is the actual defect: the
list of subjects has not been retired to match the fleet, so this alarm will
reproduce every cycle until somebody removes the row.

Dropped 3 of the 5:

- 1 and 2 — `unit-01` beat 2 minutes ago and `unit-02` 9 minutes ago, both well
  inside the 40-minute threshold. An alarm on a beating unit is a defect in the
  board, which I have reported separately; it is not a finding about the fleet.
- 4 — `EXP-003` was removed from `bodies.json` on 2026-09-19 and its task
  self-terminated on purpose. A retired body has no check, so it cannot be late.

Scope: this is the record as of 18:40Z on 2026-09-20 and covers the three
declared units and one retired body in the file. It says nothing about an actor
that has never beaten at all.
