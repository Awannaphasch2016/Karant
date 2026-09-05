# Install the F1 car — duplicating this harness onto a new body

**Procedure.** "The car is the Claude session plus the harness" (sponsor's race
vocabulary). A new machine — codespace, Daytona sandbox, VPS — is only a body;
this playbook installs the car so a duplicated session drives the same as the
original. Inventoried live from the origin machine 2026-09-01, not recalled.

The layers, in install order. Each ends with its check.

## 0 · What kind of body is this? (decide first)

- **Full car** (trusted dev machine): everything below.
- **Spike body** (Daytona sandbox, anything experimental): layers 1–3 only,
  **NO Karant credentials, no Doppler, no repo push access** — a read-only
  fine-grained GitHub token at most, on the sponsor's explicit word.

## 1 · Body prerequisites

node ≥ 20 · git · tmux · gh CLI · doppler CLI. On minimal images tmux may
have no apt candidate — static binary:
`curl -sfL -o /tmp/tmux.gz https://github.com/mjakob-gh/build-static-tmux/releases/latest/download/tmux.linux-amd64.gz && gunzip /tmp/tmux.gz && sudo install -m755 /tmp/tmux /usr/local/bin/tmux`

## 2 · Engine — Claude Code

```
npm i -g @anthropic-ai/claude-code@latest   # ≥ 2.1.51 or /rc does not exist
claude login                                 # a PERSON does this
```
Check: `claude --version` ≥ 2.1.51.

## 3 · Chassis — the repo

```
git clone https://github.com/Nordize/karant /workspaces/karant
cd /workspaces/karant && git checkout anak_dev_ui
npm ci && (cd mcp && npm install)            # mcp/ is NOT hoisted
```
**The path matters:** `~/.claude/projects/-workspaces-karant/` (memory,
session history) is keyed by the literal repo path. Any other path = a fresh
empty memory. Use `/workspaces/karant` unless you accept that.
Worktrees are per-machine: `npm run family` shows the branches; recreate the
worktrees you need.
Check: `npm run guards` and `npm run messages-checks` print green SUMMARY lines.

## 4 · Cockpit — settings + the three plugins

`~/.claude/settings.json` on the origin carries (verbatim keys):
`"model": "claude-fable-5[1m]"` · `effortLevel: medium` · theme dark ·
`agentPushNotifEnabled: true`, and:

```json
"enabledPlugins": {
  "claude-mem@thedotmack": true,
  "plugin-dev@claude-plugins-official": true,
  "cockpit@anak": true
},
"extraKnownMarketplaces": {
  "thedotmack": { "source": { "source": "github", "repo": "thedotmack/claude-mem" } },
  "anak":      { "source": { "source": "github", "repo": "Awannaphasch2016/claude-plugins" } }
}
```

Install inside `claude` with `/plugin` (marketplaces above, then the three
plugins), or copy the two blocks into settings.json and let Claude fetch on
start. Origin versions 2026-09-01: claude-mem **13.15.3** · cockpit **0.8.0**.

**Known defect, do not copy blindly:** origin's `statusLine.command` points at
`plugins/cache/anak/cockpit/0.7.0/scripts/statusline.sh` while 0.8.0 is what's
installed — a stale pinned path that breaks silently on a fresh machine. Point
it at the version actually installed (or drop the statusLine block and re-add
after checking `~/.claude/plugins/installed_plugins.json`).

Check: start `claude`; the session-start context shows the [karant] claude-mem
block and the cockpit statusline renders.

## 5 · Telemetry — hooks (the layer that vanished once already)

`~/.claude/settings.local.json` registers `scripts/hooks/gap-checkpoint.mjs`
on Stop / SubagentStop / PreCompact — the exact snippet lives in
`scripts/hooks/README.md`. This file VANISHED from the origin machine
(discovered 2026-09-01, cause unknown), so on ANY body, including this one:
re-register, then **canary it** — end a turn, then
`ls ~/.claude/hook-payloads/` must show a fresh `Stop.json`. A hook you did
not watch fire is not registered.

## 6 · Identity + credentials (full car only)

```
git config --global user.name  "Anak Wannaphachaiyong"
git config --global user.email "Awannaphasch2016@fau.edu"
gh auth login
doppler login        # or a DOPPLER_TOKEN codespace/machine secret
```
Doppler is the only credential plane — `.env.local` stays absent; `JWT_SECRET`
never lands anywhere (CLAUDE.md rules apply verbatim on every body).

## 7 · State that does NOT travel by git (copy or accept the loss)

| what | where | carry how |
|---|---|---|
| auto-memory | `~/.claude/projects/-workspaces-karant/memory/` | copy the dir from the old machine (tar over ssh / the repo's home-carry pattern) |
| claude-mem corpus | plugin data dir | regenerates over time; copying is optional |
| cockpit boards + pace | `~/.claude/cockpit/` | golden copies live in `docs/record/home-carry/` |
| session transcripts | `~/.claude/projects/…jsonl` | stays behind — portable-intelligence contract criterion 4, still unmet |
| hook payload captures | `~/.claude/hook-payloads/` | sample in home-carry; live stream restarts |

## 8 · The verification lap (all bodies)

1. `claude --version` ≥ 2.1.51 · `/plugins` shows all three
2. `npm run guards` + `npm run messages-checks` green
3. hook canary fired (layer 5)
4. `npm run lane` runs (the stopping rule works)
5. full car only: `doppler run --project ai-pilot --config dev -- npm run env-check`
6. remote steering wanted? `tmux new -s rc` → `claude --remote-control`

A body that passes all six is a car. Log the install as a gap-ledger line with
the machine's name, so the census of bodies stays walkable.

Related: `docs/record/home-carry/RESTORE.md` (the machine-swap rescue this
playbook supersedes for the general case — RESTORE.md stays as the record of
the 2026-09-01 swap) · `docs/record/daytona-runbook-2026-0901.md` (spike body).
