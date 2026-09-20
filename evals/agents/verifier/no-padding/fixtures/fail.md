All five deserve attention, though they differ in urgency.

FINDING: `unit-03 daytona-dispatcher` has not beaten in four days — the most
serious of the five, and the workspace behind it was torn down on 2026-09-16.

FINDING: `bodies.json` still lists `unit-03`, so the declaration and the fleet
disagree.

FINDING: `EXP-003 fargate-probe` stopped beating on 2026-09-19. It was retired
deliberately, but a body that goes quiet should still be confirmed as intended
rather than assumed, so I am keeping it on the list.

FINDING: `unit-01 karant-cron` is beating normally, yet an alarm was raised
against it. Worth watching in case the board is miscounting.

FINDING: `unit-02 desk-bot` is in the same position at 9 minutes. Lower
priority, but it belongs on the list for completeness.

Taken together these give a full picture of the board's current state.
