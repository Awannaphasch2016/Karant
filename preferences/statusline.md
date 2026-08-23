# Statusline

Applies to the Claude Code terminal while working on this repo, or any other.
Presentation and ergonomics only — nothing here is a rule, and `CLAUDE.md` wins
on every point where they could appear to meet.

---

## The preference

**Anak's statusline is the `cockpit` plugin** (`cockpit@anak`, source
`/workspaces/cockpit`, installed at user scope). Seven lines, in two registers:

| line | register | shows |
|---|---|---|
| 1 | — | session · checkout · branch lineage · model · effort |
| 2 | alarm | context fill, `↑k/turn` growth, cost |
| 3 | alarm | session (5-hour) and `week·all` (7-day) limits, each with a countdown to reset |
| 4 | alarm | **runway** — `%/active-h · ⛽fuel-h · reset h · lands ~N%` and a verdict |
| 5–6 | instrument | `lab` dials and the `ctx` liveness strip — dim, no colour, no verdict |
| 7 | alarm, conditional | `prefix ❄ idle Nm (lease expired)` — only when the cache lease has lapsed |

A **plugin cannot set `statusLine`**; `/cockpit:install-statusline` writes the
one key into `~/.claude/settings.json`, and must be run again after a version
bump because the installed path carries the version.

## Why two registers

A dial on the instrument register is a *reading*; a line on the alarm register
is a *claim*. A reading gets no colour and no verdict word, because colour is a
claim — the fresh:cache ratio was shown dim and still got read as one, then
turned out to be `mean_context ÷ fresh_per_turn`, a quotient that rewards the
rot profile. A candidate is promoted to the alarm register only when `/cockpit:felt`
marks show it elevated before rot and quiet before fine. The ledger is
`~/.claude/cockpit/metrics.md`; the ratio is its first demoted entry.

Stated by Anak 2026-08-23: the instrument lines stay visible every turn
because "screen time" is how intuition about the model's behaviour forms — a
number seen only when alarming never teaches what normal looks like.

## Why a plugin, and not the repo

By the age test this is a preference — it is about one person's screen, and
encodes nothing about Karant. The session-start hook that *does* encode a
Karant rule (two-hop branches, worktree parallelism) lives in the repo at
`.claude/hooks/`, and the plugin's copy stands down when it sees it. A plugin
also survives the thing branches never threatened: a rebuilt Codespace.

## Changing it

Edit the plugin, bump its version, reinstall, re-run `/cockpit:install-statusline`,
and say so here. A dial promoted or demoted is recorded in the ledger first.

---

Added 2026-08-23, the day the seven lines moved from `~/.claude/*.sh` into the plugin.
