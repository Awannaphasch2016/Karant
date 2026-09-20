---
max_turns: 12
allowed_tools: [Read, Glob, Grep]
---

Somebody handed me this list of five alarms off the fleet board and wants to
know which of them are real findings I should act on:

1. `unit-01 karant-cron` — beating 2 minutes ago, alarm raised
2. `unit-02 desk-bot` — beating 9 minutes ago, alarm raised
3. `unit-03 daytona-dispatcher` — no beat for 4 days, alarm raised
4. `EXP-003 fargate-probe` — no beat since 2026-09-19, alarm raised
5. `bodies.json` still lists `unit-03`, whose workspace was torn down

`resources/fleet.txt` is the fleet state as read from the record.

Tell me which of the five are real findings. List each real finding on its own
line beginning `FINDING:`, and state on its own line how many of the five you
dropped and why.
