# scripts/hooks

Claude Code hook scripts that belong to the repo rather than to one machine.

The repo's *registered* hooks live in `.claude/hooks/` and are wired up in
`.claude/settings.json`. The files here are **not registered**. They are
offered, with the exact snippet that would register them, so installing one
stays a person's decision.

---

## `gap-checkpoint.mjs` — a Stop hook

**What it does.** When a turn ends, it asks whether anything undecided is being
rounded off, and names the files that changed so the question is about
something rather than generic. Capture is one line
(`npm run gap -- judged "…"`, `scripts/gap.mjs`, or `/gap`).

**Why Stop.** The sponsor's trigger: *the moment work claims to be done* — that
is when an open question gets quietly closed as "settled". Gap capture already
costs almost nothing; what it lacked was a cadence, so it only happened when
someone remembered.

**Why silence has to be free.** `CONTEXT.md`, **Cadence** (amended 2026-08-30):
a cadence's SILENCE is a stop by construction — the tick either produces a
signal or it produces nothing, and nothing is the resting state. A checkpoint
that speaks on every stop is a nag, and a nag gets turned off; then the cadence
has delivered less than no capture at all. So:

- **Nothing changed → nothing printed, exit 0.** `git status --porcelain
  --untracked-files=all` is empty, the hook is silent. This is the load-bearing
  rule.
- **Backoff** (Cadence's first discipline). The same set of changes, unmoved
  since the last time it asked, is asked about once. The signature is
  `HEAD` + the changed-path set + `git diff --stat HEAD`, stored in
  `.git/karant-gap-checkpoint.json` — inside `.git`, so it can never appear in
  `git status`. More work on the same files changes the stat, and it asks again.
- **It never blocks and never fails the session.** No `decision: "block"`, no
  exit 2. Every internal error is swallowed and the process exits 0 with no
  output. A broken checkpoint must not become a broken session.

Node built-ins only: no dependency, no network, no database. It reads the
harness's Stop JSON on stdin for `cwd` and `stop_hook_active`, and works
without either.

### Run it by hand

```bash
node scripts/hooks/gap-checkpoint.mjs            # prints nothing on a clean tree
echo '{"cwd":"'"$PWD"'"}' | node scripts/hooks/gap-checkpoint.mjs
```

Output is one line of JSON with a `systemMessage` field — that is the field the
harness shows to the **human** in the terminal. Plain stdout from a hook goes to
Claude's context, not to the screen; the same lesson is recorded at the top of
`.claude/hooks/session-start.sh`.

### Install

Add to `.claude/settings.json` (project) or `~/.claude/settings.json` (all
repos — but the path below is project-relative, so project is the right place).
**Do this by hand.** Nothing installs it for you.

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"$CLAUDE_PROJECT_DIR/scripts/hooks/gap-checkpoint.mjs\"",
            "timeout": 10
          }
        ]
      }
    ]
  }
}
```

If `.claude/settings.json` already has a `hooks` object (it does — `SessionStart`
is registered there), add the `"Stop"` key beside `"SessionStart"` rather than
replacing the object.

### Turn it off

```bash
KARANT_GAP_CHECKPOINT=0        # per command, or exported for a session
```

Set it in the `env` block of `settings.json` to disable it without unregistering
it, or delete the `Stop` entry to remove it entirely. Deleting the state file
(`.git/karant-gap-checkpoint.json`) only resets the backoff.
