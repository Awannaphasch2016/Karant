# Secrets and environment

Applies to how configuration and secrets reach every process in this repo —
`npm run dev`, the check suites, the MCP server, and any future CLI.

---

## The rule

**Doppler is the source of environment and secrets. Processes run under
`doppler run`, and nothing is kept in a `.env.local` file.**

```bash
doppler run -- npm run dev
doppler run -- npm run env-check
doppler run -- npm run upload -- --file=… --project-id=…
```

Decided 2026-08-06. `.env.local` remains the documented convention in
`CLAUDE.md` and `README.md` — this preference supersedes the *delivery
mechanism* only. Every rule about what the environment may CONTAIN stays
exactly as `CLAUDE.md` states it, restated here in Doppler terms:

- **`JWT_SECRET` must never be in the Doppler config**, for the same reason it
  was banned from `.env.local` — it mints the banned key. `env-check` reads
  `process.env`, so it still catches this under `doppler run`.
- **The destructive-test interlocks stay per-command.** `KARANT_TEST_PROJECT_REF`
  and `KARANT_ALLOW_DESTRUCTIVE_TEST` are kept OUT of the Doppler config and
  passed inline for the one command that needs them — wiping a database stays a
  decision, not an ambient setting. `KARANT_PROD_PROJECT_REF` (the never-prod
  guard) goes IN the config permanently; it is not a secret.
- Nothing prefixed `NEXT_PUBLIC_` carries a connection string, in Doppler as
  anywhere else.

## Why

- Secrets on disk in a plain file are one `git add -f`, one screenshot, or one
  pasted Notepad window away from leaking — and this repo's `.env.local` was
  literally open in Notepad on a taskbar in a screenshot shared on
  2026-08-06.
- Two people (Nordize and Anak) now work the same project from different
  machines; a file is per-machine and drifts, a Doppler config is shared and
  versioned.
- Rotation (the MCP user token expires hourly; Supabase PATs rotate) becomes
  one dashboard edit instead of an every-machine file edit.

## The migration this requires — NOT YET APPLIED

Measured 2026-08-06: **24 npm scripts pin `--env-file=.env.local`**, and Node
hard-fails when the file is absent (`node: .env.local: not found`) — so under
Doppler-with-no-file, those 24 scripts break before reading any env at all.

The fix is mechanical: `--env-file=.env.local` → `--env-file-if-exists=.env.local`
across `package.json` (verified supported on this repo's Node 24). The flag
then loads the file when someone still has one and silently proceeds when
Doppler supplied the env instead — both worlds work during the transition.

Until that lands, `doppler run` works only for scripts without the flag
(`dev`, `build`, `guards`, …) and fails for the 24 pinned ones.

## Traps

- **`doppler run` scopes to one process.** Two terminals need it twice; a
  bare `npm run dev` in a fresh terminal silently runs env-less and fails
  looking like a config bug, not a missing-wrapper bug.
- **Never print the environment to diagnose.** `doppler run -- printenv`
  defeats the point of keeping secrets off disk; use `npm run env-check`,
  which validates shape without echoing values.
- **`env-check` predates Doppler and still SAYS `.env.local`** in its output
  and comments. It validates `process.env`, so its verdicts are correct under
  `doppler run`; only its wording is stale.
- The MCP server (`mcp/index.mjs`) and any IDE client config must also launch
  under `doppler run` — an MCP client config that sets env vars inline is
  putting secrets back into a file.

## How to check

```bash
doppler --version                     # CLI installed
doppler run -- npm run env-check      # env reaches a process, shape validates
ls .env.local 2>&1                    # expect: No such file or directory
```

---

Added 2026-08-06, when this codespace was found to have no `.env.local` at
all — the migration moment was already here. The 24-script `--env-file`
migration is recorded above and has not been applied.
