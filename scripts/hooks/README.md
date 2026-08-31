# scripts/hooks

Claude Code hook scripts that belong to the repo rather than to one machine.

The repo's *registered* hooks live in `.claude/hooks/` and are wired up in
`.claude/settings.json`. The files here are **not registered**. They are
offered, with the exact snippet that would register them, so installing one
stays a person's decision.

---

## `gap-checkpoint.mjs` — three events, one checkpoint

**What it does.** At a moment when an undecided thing gets rounded off into
"done", it asks whether anything was, and names the files that changed so the
question is about something rather than generic. Capture is one line
(`npm run gap -- judged "…"`, `scripts/gap.mjs`, or `/gap`). It also reports
when the gap census has **drifted** far enough to be worth re-running
`/work-graph sequence` — see *The drift line* below.

### The three moments

| Event | The moment | Why it is a distinct moment |
|---|---|---|
| `Stop` | a turn ends | work claims to be done — the original trigger |
| `SubagentStop` | a subagent hands back | a finding the subagent judged minor, a check it skipped: the parent never sees it, so the handback is where it has to be asked |
| `PreCompact` | the context is about to be thrown away | the last instant anything noticed this lap can still be written down |

`Stop` and `SubagentStop` are **separate events** — a hook registered on `Stop`
does not fire for a subagent. Each needs its own registration; both point at
this same file.

### `SubagentStop` — the claim that it needs no code change, checked

The gap note said this hook would serve `SubagentStop` "with no code change".
That is **half true, and the half that is false is the wording**:

- **Behaviourally, true.** The only field the hook reads that is
  `Stop`-specific is `stop_hook_active`, and it is read as
  `input.stop_hook_active === true` — absent means `undefined`, which is not
  `true`, so the hook proceeds. `cwd` falls back to `process.cwd()` and the
  repo root is resolved by `git rev-parse --show-toplevel` from wherever it
  lands, so the hook works with **no stdin at all** (driven and confirmed).
- **In its wording, false.** Under `SubagentStop` the old message said *"Work
  is being called done"*, which is not what happened — a subagent handed back
  mid-turn. The header is now chosen from `hook_event_name`, and uses
  `agent_type` when the payload carries it.
- **The backoff lane is shared with `Stop`, deliberately.** A handback
  immediately followed by a parent stop with no further work is ONE moment and
  gets ONE question. If the parent does more work the signature moves and
  `Stop` asks again.

**What could not be verified.** The published hooks reference lists
`hook_event_name`, `cwd`, `session_id`, `transcript_path`, `agent_id` and
`agent_type` in a *common* field set said to apply across events, but it does
**not** state the `SubagentStop` payload field-by-field, and it documents
`stop_hook_active` for `Stop` only. So the field list above is what the hook
*tolerates*, not what the harness was observed to send: every one of them is
optional in this code and the hook was driven with each present and each
absent. Nobody here has captured a real `SubagentStop` payload. To do that:
`claude --debug-file /tmp/hooks.log`, trigger a subagent, read the log.

### `PreCompact` — can two hooks share the event?

**Yes, and it is already happening on `SessionStart`.** Two independent facts:

1. The hooks reference: *"When multiple hooks match the same event, every
   hook's command runs to completion before Claude Code merges the results"*,
   and *"when an event fires, Claude Code runs all matching hooks in parallel"*.
2. On this machine, `SessionStart` is registered in **both**
   `.claude/settings.json` (this repo) and the cockpit plugin's
   `hooks/hooks.json`. The header of `.claude/hooks/session-start.sh` records
   that the *user-level* twin had to be taught to stand down *"otherwise both
   fire and every block prints twice"* — coexistence measured the hard way.

The cockpit plugin registers `PreCompact` at
`~/.claude/plugins/cache/anak/cockpit/*/hooks/hooks.json` (the "boxing lap"
felt-nudge). Registering this one too adds a second message; it does not
replace or suppress cockpit's.

`systemMessage` **is** honoured on `PreCompact` — cockpit's `pre-compact.sh`
emits exactly that and its nudge is seen on screen. That same script is also
where `trigger` (`manual` | `auto`) and `transcript_path` are read from the
payload, which is where this hook's `trigger` handling comes from. `auto`
gets different wording: nobody chose that moment.

### The drift line — the repeat edge, made visible, not automated

Nothing re-runs the census when a gap is filed
(`gaps.jsonl`, `g-20260831-4d1248`). The sponsor's accepted **bootstrap cut**
is that he runs `/work-graph sequence` by hand. **This hook does not run it and
never will.** What it does is stop the cut being invisible: it says when the
census has drifted enough that a hand-run is worth it.

It speaks when, since the last recorded sequence run, either:

- **a `judged` gap was filed** — only a human finds those, and one is enough to
  move the order; or
- **`KARANT_GAP_DRIFT_N` gaps of any kind** were captured (default `5`).

**A `derived` gap alone does not qualify.** Driven and confirmed: three derived
gaps, clean tree → silent; one judged gap appended → speaks.

**Where the "last sequence run" fact lives:** `docs/record/sequence-runs.md`,
an append-only ledger named after its two siblings, `docs/record/lens-runs.md`
and `docs/record/shelve-runs.md`. **It does not exist yet**, and this hook does
not create it — writing a record of a run nobody recorded is the fabrication
the gaps file exists against. The hook takes the latest ISO date it finds in
that file.

Note the departure from `lens-runs.md`, whose header insists *"the lens never
reads this file"*. That principle is intact: the **mode** still does not
consult it — the **cadence** does, which is precisely what a repeat edge is.

Until the ledger exists there is a stopgap: the newest
`docs/record/sequence/gaps-YYYY-MM-DD.json`, the dated artifact the founding
run actually left on disk. With **neither**, the hook reports **ABSENT, not
zero** — "no sequence run has ever been recorded", never "0 new since the
epoch", which would read as a measurement. A date-only marker compares as that
day's midnight, so gaps captured later the same day count as new: that errs
toward asking, which is the safe direction for a nudge.

### Why silence has to be free

`CONTEXT.md`, **Cadence** (amended 2026-08-30): a cadence's SILENCE is a stop
by construction — the tick either produces a signal or it produces nothing, and
nothing is the resting state. A checkpoint that speaks on every tick is a nag,
and a nag gets turned off; then the cadence has delivered less than no capture
at all. So:

- **Nothing moved and no drift → nothing printed, exit 0.** `git status
  --porcelain --untracked-files=all` empty *and* the drift test not firing, and
  the hook is silent on all three events. This is the load-bearing rule.
- **Backoff** (Cadence's first discipline), in **two lanes**. The signature is
  `HEAD` + the changed-path set + `git diff --stat HEAD` + the drift counts,
  stored in `.git/karant-gap-checkpoint.json` — inside `.git`, so it can never
  appear in `git status`. Lane `stop` is shared by `Stop` and `SubagentStop`;
  lane `precompact` is its own, because being pre-empted by a `Stop` that
  already fired is the exact failure `PreCompact` exists against — compaction
  destroys the memory the question is about.
- **It never blocks and never fails the session.** No `decision: "block"`, no
  exit 2. Every internal error is swallowed and the process exits 0 with no
  output. A broken checkpoint must not become a broken session.

The old single-lane state format (`{"signature":…}`) is read as *no state*, so
the first tick after this change asks once more. That is the whole migration.

### Run it by hand

```bash
node scripts/hooks/gap-checkpoint.mjs                       # no stdin — still works
echo '{"hook_event_name":"Stop","cwd":"'"$PWD"'"}'         | node scripts/hooks/gap-checkpoint.mjs
echo '{"hook_event_name":"SubagentStop","cwd":"'"$PWD"'","agent_type":"Explore"}' \
                                                            | node scripts/hooks/gap-checkpoint.mjs
echo '{"hook_event_name":"PreCompact","cwd":"'"$PWD"'","trigger":"auto"}' \
                                                            | node scripts/hooks/gap-checkpoint.mjs
```

Each lane backs off, so a second identical run is silent — delete
`.git/karant-gap-checkpoint.json` between runs when driving it.

Output is one line of JSON with a `systemMessage` field — that is the field the
harness shows to the **human** in the terminal. Plain stdout from a hook goes to
Claude's context, not to the screen; the same lesson is recorded at the top of
`.claude/hooks/session-start.sh`.

### Install

Add to `.claude/settings.json` (project) or **`.claude/settings.local.json`**
(this machine only — that is where the `Stop` entry lives today). **Do this by
hand. Nothing installs it for you**, and no agent will edit that file.

`Stop` is likely already registered. The two lines that are new are
**`SubagentStop`** and **`PreCompact`** — add those keys beside it:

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
    ],
    "SubagentStop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"$CLAUDE_PROJECT_DIR/scripts/hooks/gap-checkpoint.mjs\"",
            "timeout": 10
          }
        ]
      }
    ],
    "PreCompact": [
      {
        "matcher": "manual|auto",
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

Merge these keys into the existing `hooks` object rather than replacing it —
`.claude/settings.json` already registers `SessionStart` there.

`SubagentStop` supports a matcher on agent type; it is omitted on purpose, so
every subagent handback is checked. `PreCompact`'s `manual|auto` matcher
mirrors the one cockpit uses and covers both triggers.

### Turn it off

```bash
KARANT_GAP_CHECKPOINT=0        # per command, or exported for a session
KARANT_GAP_DRIFT_N=10          # raise the drift threshold instead of silencing
```

Set either in the `env` block of `settings.json` to change behaviour without
unregistering. Delete an event's entry to remove that one moment and keep the
others. Deleting the state file (`.git/karant-gap-checkpoint.json`) only resets
the backoff.

## The observed payload — and why the docs were not enough

`docs/record/hook-payloads.md` holds one REAL Stop payload, captured
2026-08-31 by this hook recording its own stdin. Read it before writing any
hook here. Three things it settled:

- **Three fields arrive that no documentation mentions**: `effort`,
  `background_tasks`, `session_crons`.
- **Two fields the documentation names for Stop were not sent**: `stop_reason`
  and `tool_use_count`. A hook branching on `stop_reason` reads `undefined`,
  concludes there is nothing to do, and exits quietly — indistinguishable from
  a hook with nothing to say. Writing to the docs would have shipped a silent
  no-op.
- **`stop_hook_active` IS sent on Stop**, which the documentation states only
  for `SubagentStop`. This hook's re-entry guard depends on it and works —
  nothing in the documentation said it would.

`SubagentStop` and `PreCompact` are still **unobserved**. The recorder is armed
for them; until one fires, everything believed about their shape is assumption,
and the record says so rather than showing an empty table.

Two corrections to what this README said before the capture:
- The default hook timeout is **600 seconds**, not the 10 the install snippet
  pins. Ten is a deliberate choice for this hook (it must never delay a stop),
  not the platform default.
- `SubagentStop` **does** support a matcher, on agent type. Omitting it here is
  a choice — every handback is checked — not a limitation.
