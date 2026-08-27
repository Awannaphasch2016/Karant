# Own-repo access from a borrowed workspace

**The rule: provision access to my own repos as a named grant, never as a
login session — and canary any new credential with a write.**

A workspace opened on someone else's repo (a Codespace on `Nordize/karant`)
must be able to push to my own repos (`Awannaphasch2016/claude-plugins`)
without an interactive `gh auth login` each time. Access is provisioned once,
by the ladder below, and verified by a canary that writes.

## Why — the grant is the unit, not the account

Observed 2026-08-27: pushes to `Nordize/karant` (a repo I do not own)
succeeded while pushes to my own `claude-plugins` returned 403. A Codespace's
`GITHUB_TOKEN` is minted per-codespace and scoped to **the repo the codespace
was created from** — it is not "me", it is a grant list, and ownership is
irrelevant to it. Same lesson as the agent cage's credential ≠ identity: what
a credential can reach is what it was granted, not who holds it.

## The ladder, best first

1. **Declarative codespace grant — zero secrets.** In the working repo's
   `.devcontainer/devcontainer.json`:
   ```json
   "customizations": { "codespaces": { "repositories": {
     "Awannaphasch2016/claude-plugins": { "permissions": { "contents": "write" } }
   }}}
   ```
   Every new codespace asks once at creation; the auto-minted token then
   includes the repo. Touches the host repo, so it rides a PR there.
2. **The stored `gh` OAuth token.** A past `gh auth login` leaves an
   account-wide token in `~/.config/gh/hosts.yml`, inert only because the
   env var outranks it. `GITHUB_TOKEN= git push …` (blanking the var for one
   command) falls back to it. Born interactive — dies interactive; a
   fallback, not a provision.
3. **A fine-grained PAT in Doppler — for headless and non-codespace
   environments.** Single repo, **Contents: Read and write** and nothing
   else, named `GH_<RESOURCE>_TOKEN`. The live instance:
   `GH_CLAUDE_PLUGINS_TOKEN` in Doppler `ai-pilot/dev`.
   ```bash
   doppler run -p ai-pilot -c dev -- bash -c \
     'git push https://x-access-token:$GH_CLAUDE_PLUGINS_TOKEN@github.com/Awannaphasch2016/claude-plugins.git main'
   ```

## Traps, each one paid for

- **The "Public repositories" radio hides every write option** on the
  fine-grained token form. For a public repo you still pick **"Only select
  repositories"**; the public radio silently means read-only-everything, and
  the symptom is "there is no Read and write anywhere on this page".
- **A read canary against a public repo proves nothing.** `git ls-remote`
  with an *empty* token "passed" (2026-08-27, the token variable was in a
  different Doppler project and expanded to `len=0`) because anonymous read
  succeeds on public repos. The canary-that-updates-zero-rows lesson, wearing
  credentials: a credential canary must exercise the granted power — push a
  test tag and delete it.
- **Doppler location is part of the fact.** The token lives in `ai-pilot/dev`
  — a `doppler run` against the wrong project yields an empty variable and no
  error. The `accounts` project's description references a preference
  `manage-account-with-doppler` that does not exist in this folder — a
  dangling reference, left recorded here until it is written or the
  description is fixed.

## How to check

```bash
cd /workspaces/cockpit && git tag canary-token-write
doppler run -p ai-pilot -c dev -- bash -c \
  'git -c credential.helper= push https://x-access-token:$GH_CLAUDE_PLUGINS_TOKEN@github.com/Awannaphasch2016/claude-plugins.git canary-token-write \
   && git -c credential.helper= push https://x-access-token:$GH_CLAUDE_PLUGINS_TOKEN@github.com/Awannaphasch2016/claude-plugins.git :refs/tags/canary-token-write'
git tag -d canary-token-write
```
Pass = `[new tag]` then `[deleted]`. Run 2026-08-27: both lines printed.

---
*Recorded 2026-08-27, from the cockpit 0.5.x push sessions: the 403, the
empty-token "pass", and the write canary that finally bit.*
