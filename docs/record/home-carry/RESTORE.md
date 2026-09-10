# home-carry — HOME-dir state rescued into the repo, 2026-09-01

These files lived only in `~/.claude/` on codespace opulent-parakeet and would
not survive a machine swap. Copied here verbatim so a fresh codespace loses
nothing load-bearing. On a new machine, restore with:

    mkdir -p ~/.claude/cockpit/rehearsal/demo ~/.claude/cockpit/boards/archive ~/.claude/hook-payloads
    cp docs/record/home-carry/demo-dry-run.md        ~/.claude/cockpit/rehearsal/demo/dry-run.md
    cp docs/record/home-carry/board-golden-run29.html ~/.claude/cockpit/boards/archive/APPROVED-run29-baseline.html
    cp docs/record/home-carry/pace.json               ~/.claude/cockpit/pace.json
    cp docs/record/home-carry/hook-payload-Stop.json  ~/.claude/hook-payloads/Stop.json

| file | why it matters |
|---|---|
| demo-dry-run.md | THE THURSDAY DEMO SCRIPT — the rehearsed 9-step walk |
| board-golden-run29.html | the Move Board's sponsor-ratified structural baseline |
| pace.json | the cockpit statusline's goal row (lens run 31) |
| hook-payload-Stop.json | the only REAL hook payload ever captured |

Also needed on a new machine, not carryable as files: `doppler login` (or set a
DOPPLER_TOKEN codespace secret once at github.com/settings/codespaces — the
cleaner fix), `claude` login + plugins, `npm ci`, and re-registering the
gap-checkpoint hooks in `.claude/settings.local.json` (snippet:
`scripts/hooks/README.md`).
