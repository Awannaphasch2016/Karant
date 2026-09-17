---
name: doppler
description: Reach a credential through Doppler without leaking it — where a secret belongs, how to prove one is absent, and why a cross-project REFERENCE replaces a copy. Use when a credential is needed, missing, being placed, or being moved between projects/configs; when asked "do we have a key for X"; and before writing any secret name into a config.
---

# Doppler

Environment reaches Karant by two paths and neither is mandatory: a
`.env.local` file, or `doppler run`. Project and config are chosen per machine
with `doppler setup` and are NEVER baked into `package.json` — a hardcoded
`doppler run` prefix would make Doppler mandatory for everyone. Real
environment wins over the file per-variable.

## The placement rule

**A credential goes where its revoker lives.** Decided 2026-09-13 after a
Google session was nearly filed as a service credential.

| class | example | project |
|---|---|---|
| **service** — scoped to a *thing* | Supabase keys, `OPS_LOG_DB_URL`, R2, Anthropic | `ai-pilot` |
| **app identity** — an app Karant owns | Telegram bot token, LINE channel secret | `ai-pilot` |
| **a person's identity** — Karant acting *as* them | Google session cookies, Gmail OAuth, a personal GitHub token | `anak` (or that person's project) |
| **a member's credential** | anything Jo/Tar/Kob would revoke themselves | **NOT Doppler** — `mcp_connections`, per 0039/0041/0054: self-service, revocable, expiring, RLS |

A session cookie is scoped to **nobody** — it is the person. It is a different
class from an API key and must not sit in the service config, where every
Karant session would load it.

## Never copy. Reference.

The CLI has **no copy, clone or move verb** — only `get · set · download ·
upload · delete · notes · substitute`. So "move this secret to that project"
is read-then-write, and **the plaintext transits the agent's process and
context**. Don't.

Doppler resolves references SERVER-SIDE at read time:

```
${SECRET_NAME}                    same config
${config.SECRET_NAME}             across configs
${project.config.SECRET_NAME}     across projects   (paid plans)
```

So the value stays in one home with one revoke point, and whoever writes the
reference never holds it. **Cross-project references are created in the
DASHBOARD — no CLI syntax is documented — which means a human grants
cross-project reach. That is a feature, not a gap.**

What a reference does NOT do: it resolves at read time, so everything running
under the referencing config still receives the plaintext. It removes the
TRANSIT leak, not the reach. Containment is a separate lever — a service token
scoped to one config, instead of a CLI authenticated to the whole account.

## Prove absence before claiming it

**`node scripts/precheck.mjs absent <NAME>`** — every project × every config,
plus `.env.local`, `.env.example` and `process.env`.

On 2026-09-12 an agent reported a credential missing after checking ONE of
thirty-five projects and declared the work blocked. `OPS_LOG_DB_URL` was in
`ops/dev` the whole time. That is the answer contract's cardinal sin —
absence-of-evidence reported as absence — committed against ourselves.
**"I looked where I expected it" is not a reach.**

## Rules that bind every use

- **Never print a secret VALUE.** Names, projects and configs only. A value in
  a transcript is a value in a shared session link.
- **Never write a credential into a repo file**, including `.env.example`,
  including "temporarily", including a scratch file. `.env.local` is the one
  place, and it is gitignored.
- **`SUPABASE_SERVICE_ROLE_KEY` and `JWT_SECRET` are banned from every Doppler
  config**, exactly as they are banned from `.env.local`. A config exists to be
  injected into the app; that is precisely where a key carrying `BYPASSRLS`
  must not be. `npm run env-check` fails if `JWT_SECRET` appears.
- **Enumeration is open.** Naming a project is sufficient — no extra auth. So
  project scoping buys LEGIBILITY, never containment, and `-p anak` in a
  command should be read as a visible admission that a person's identity is in
  play.

## Known projects

`ai-pilot` (Karant service) · `anak` (personal; configs `dev`, `dev_personal`,
`dev_claudio`) · `ops` (holds `OPS_LOG_DB_URL` and `COCKPIT_DB_URL` — the
third Supabase project, where the shared record lives) · `scrape`
(`NOTEBOOKLM_*`, `HYPERBROWSER_API_KEY`) · `browser-use` (Google/Reddit/Upwork,
and a **`prd`** config — prior art, read it before building anything in that
class) · `ss-automation` (Google Ads/Sheets/Drive).

This list goes stale. It is a starting point, never the reach — run
`precheck absent` for that.
