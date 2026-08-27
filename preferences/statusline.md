# Statusline

Applies to the Claude Code terminal while working on this repo, or any other.
Presentation and ergonomics only — nothing here is a rule, and `CLAUDE.md` wins
on every point where they could appear to meet.

---

## The preference

**Anak's statusline is the `cockpit` plugin** (`cockpit@anak`, source
`/workspaces/cockpit`, installed at user scope). Two registers; since 0.5.x
the instrument register speaks the **lap model** (one compact = one lap; the
session = the race; compacting = boxing — see `CONTEXT.md` for the terms):

| line | register | shows |
|---|---|---|
| 1 | — | session · checkout · branch lineage · model · effort |
| 2 | alarm | context fill, `↑k/turn` growth, cost |
| 3 | alarm | session (5-hour) and `week·all` (7-day) limits, each with a countdown to reset |
| 4 | alarm | **runway** — `%/active-h · ⛽fuel-h · reset h · lands ~N%` and a verdict |
| `goal` | instrument | the work-graph pace line — a CACHE of the last lens read (`pace.json`, the lens's third dual-write): slack recomputed time-fresh every render, trend arrow, head + turns since the read, provenance stamp `(run N · age)` always shown |
| `lap` block | instrument | this-lap mix bar (`▰` assistant · `▱` tool · `▷` you) with `├ dials` and `└ ctx` liveness indented under it — every reading LAP-scoped |
| `race` block | instrument | the same mix bar for the whole session, then `stint` (sparkline of closed-lap lengths, this lap vs last, median) and, for ~5 turns after a compact, `box` — the `/felt` prompt on the just-closed lap |
| `prefix` | alarm, conditional | `❄ idle Nm (lease expired)` — only when the cache lease has lapsed |

The lap and race bars are equal width on purpose (a stacked bar's only honest
job is composition); absolute size lives in the `t` count. Detail-line indent
is carried in `├`/`└` glyphs, not spaces — the renderer trims leading
whitespace, so an indent that exists only as spaces can be silently removed.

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

**Edit only in `/workspaces/cockpit`; the installed cache is build output.**
The cache (`~/.claude/plugins/cache/anak/cockpit/<version>/`) is the only copy
Claude Code loads, which makes hot-syncing an edit straight into it (`cp` from
source) tempting for instant effect — allowed as a dev shortcut, but it is
exactly how source and running code drift apart, so it must always be closed
out by the legitimate path: push → `claude plugin marketplace update anak` →
reinstall → **diff the cache against the repo** and see byte-identical. A
hot-sync nobody reconciled is an unrecorded fork of the plugin. (And keep the
cache to ONE version: six stale version dirs accumulated by 2026-08-27 before
being cleared.)

---

Added 2026-08-23, the day the seven lines moved from `~/.claude/*.sh` into the plugin.
Updated 2026-08-27: the lap model (cockpit 0.5.x) replaced the flat lab/ctx lines, and the hot-sync-must-reconcile rule was added to "Changing it".
Updated 2026-08-28: the `goal` line (cockpit 0.7.0) — the work-graph pace cache, confirmed after a rendered preview; the statusline never computes graph facts.
