---
description: Bring a dead harness seat back by name — /revive racing
argument-hint: <seat-name> | --list
allowed-tools: Bash(node scripts/revive-seat.mjs:*), ListAgents, SendMessage
---

# /revive

Bring a dead seat back as a live, addressable session. Its conversation is
intact on disk; only the process is gone.

Argument: `$ARGUMENTS`

## Run

With no argument, or `--list`:

```
node scripts/revive-seat.mjs --list
```

Otherwise:

```
node scripts/revive-seat.mjs $ARGUMENTS
```

## Then report what is TRUE, not what was attempted

The script prints one of three outcomes. Relay the one it actually printed:

- **`✓ … is back`** — the process came up AND republished its name. Confirm by
  calling `ListAgents`, or by sending it a message: before the revive the bare
  name resolves by prefix to several seats, after it resolves to exactly one.
  That resolution is the proof; a spawned process is not.
- **`⚠ PARTIAL`** — a socket appeared but no name yet. Say exactly that. It is
  usually still loading (a large transcript takes a while) or mid-turn. Re-run
  with `--list` rather than declaring success.
- **`✗ FAILED`** — nothing was revived. Do not soften it.

Refusals are correct behaviour, not errors — report the reason plainly:
already alive (exit 3), unknown or ambiguous name (exit 2), a Remote Control
seat that lives on another machine (exit 4).

## Tell the driver what a revived seat is and is not

- **Kept:** the entire conversation history.
- **Lost:** background shells, in-flight subagents, the Remote Control link —
  they died with the old process.
- **Unattended:** resume replays the tail of the last turn, so the seat may
  start working the moment it comes up, with nobody watching. Measured on the
  first real revive (`racing`, 2026-09-08). Revive a seat you intend someone
  to attend to.

If the revived seat belongs to another person, send it one message saying it
was revived, by whom, and that its in-flight work did not survive — it cannot
see any of that from the inside.

## Scope

Any seat may revive any other seat, deliberately. The seats are one account,
one machine, one checkout, and identity is declared rather than authenticated,
so a permission check here would enforce a boundary that does not exist while
implying one that does. **This is an interim tool: when Karant is really
multi-tenant, revive gets scoped for real and this version retires.**

Only seats that ran on THIS machine can be revived. Sessions come alive where
they were started; nothing here reaches another machine.
