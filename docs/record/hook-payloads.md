# The observed hook payload — what the harness actually sends

**Record.** Captured 2026-08-31 09:26 UTC on Claude Code, by
`scripts/hooks/gap-checkpoint.mjs`, which records its stdin verbatim to
`~/.claude/hook-payloads/<event>.json` before parsing it. This is not a reading
of the documentation; it is one real payload, and it stays true of its date.

Until this capture, **every hook in this repo was written against a field list
the published documentation states only partially, and tested against payloads
we built by hand** — so the suites proved what the code tolerated, never what
the harness sent (`gaps.jsonl` g-20260831-2920ca).

---

## Stop — observed

```jsonc
{
  "session_id":            "d797e007-…",
  "transcript_path":       "/home/…/projects/-workspaces-karant/<session>.jsonl",
  "cwd":                   "/workspaces/karant",
  "prompt_id":             "a7a27daf-…",
  "permission_mode":       "bypassPermissions",
  "effort":                { "level": "medium" },
  "hook_event_name":       "Stop",
  "stop_hook_active":      false,
  "last_assistant_message": "…the full text of the message that just ended…",
  "background_tasks":      [ { "id": "…", "type": "monitor" | "subagent",
                               "status": "running", "description": "…" } ],
  "session_crons":         []
}
```

## What the capture settled, and it cuts both ways

**Three fields the documentation does not mention at all.** `effort`,
`background_tasks`, `session_crons`. A hook written from the docs would never
look for them.

**Two fields the documentation names for Stop that were NOT sent.**
`stop_reason` and `tool_use_count`. This is the predicted failure made concrete:
a hook branching on `stop_reason` reads `undefined`, decides there is nothing to
do, exits quietly, and is indistinguishable from a hook with nothing to say.
**Writing to the documentation would have produced a silent no-op.**

**One field we assumed and were right about by luck.** `stop_hook_active` is
documented for `SubagentStop`; for the main agent's `Stop` the documentation is
silent. It is sent, and `gap-checkpoint.mjs`'s re-entry guard depends on it. The
guard works. Nothing in the documentation said it would.

## `background_tasks` is the useful one

It lists every background lane alive at the moment the turn ends — subagents and
monitors, each with `id`, `type`, `status` and `description`.

That is the missing signal for CLAUDE.md's **never stop without a report** rule
(2026-08-31): *"a report that says only 'waiting on you' while agent-runnable
work sits undone is the failure this rule exists against."* Until now nothing
could observe that condition at the moment it occurred. Now the checkpoint can
say, at the stop itself, how many lanes are still running — which is the
difference between a rule a person remembers and a rule the machine notices.

## Still unobserved — ABSENT, not empty

`SubagentStop` and `PreCompact` have **not** been captured. The recorder is
armed for them and writes one file per event name, so they land the first time
either fires. Until then, everything this repo believes about their shape is
still an assumption, and the two files simply do not exist rather than existing
empty.

## What this record does not tell you

- **One build, one moment.** Fields may be added or removed by an upgrade, and
  nothing here notices. The recorder overwrites newest-wins, so re-reading this
  file against `~/.claude/hook-payloads/Stop.json` is the drift check — nothing
  performs it automatically.
- **One session's values.** `permission_mode` was `bypassPermissions` because
  that is how this session runs; it is not a constant.
- **Presence is not contract.** An undocumented field observed once may be
  removed without notice. Depending on `background_tasks` is a bet, and the code
  that reads it should treat absence as normal rather than as an error.
