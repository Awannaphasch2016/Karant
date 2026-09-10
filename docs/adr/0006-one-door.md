---
status: accepted 2026-08-21
---

# One door — every operation is a module with a route, and an action is thin

Karant has two kinds of caller: a person in the browser, and an agent holding
a bearer token. Until today they had two kinds of code. The browser reached
operations through server actions under `src/app/`, and most of those actions
DID the work — queried, wrote, called a vendor, signed a URL — while the bearer
path existed only where someone had made it exist: the ten Factory V2 routes
under `src/app/api/factory-v2/`, bound to `src/lib/factory/v2-run.ts`. An agent
could start a V2 run and could not create a project, revoke an MCP connection,
or ask a question. Not because anyone decided that; because nobody had lifted
those yet.

Decided 2026-08-21 (Anak): **one door.** In object terms —

- An **operation** lives in a caller-agnostic **module** under `src/lib/`. It
  takes a `Ctx` — `{ supabase, t, revalidate, getOrgId }`, `src/lib/api/ctx.ts`
  — and cannot tell who built it.
- Every module operation has an HTTP **route** under `src/app/api/v1/<feature>/`,
  authenticated by `apiCtx(request)` from a bearer token. `api/v1` is the ONE
  prefix and the one middleware-matcher exclusion; each feature contributes one
  OpenAPI fragment in `src/lib/api/openapi/` and `/api/v1/openapi.json` merges
  them.
- A **server action** may exist only as a **thin wrapper**: `actionCtx()` from
  the cookie session, call the module, return. Signatures and return shapes do
  not change, so no page moves.
- **Cookie-writers are exempt** — `src/app/(auth)/actions.ts`,
  `src/app/locale-action.ts`, `src/app/org-action.ts`. They exist to touch the
  Next request and response, which a module must not know about, and they carry
  no operation an agent should have.

## Why

An agent is a colleague. Give a colleague an interface that covers a third of
what the team does and they will not stop at a third; they will grow their own
way in — scrape a page, drive a browser, call PostgREST directly with the same
token — and the team's interface stops being where the work is visible. That is
the colleague who bypasses the team's interface, and the product cannot then say
what was done through it. Logic that lives in an action exists for the browser
and silently not for the agent; that asymmetry is the whole defect, and the only
fix that does not recur is for the browser and the agent to call the same
function.

The authority does not move. RLS is the boundary (CLAUDE.md); `apiCtx` builds
its client with the PUBLIC key and the caller's own access token, verified with
`auth.getUser(token)` before any query, so a route grants nothing the same token
could not already do against PostgREST. A second transport, no new authority.

## What it does NOT require

- **The browser keeps calling thin actions.** Nothing is re-pointed at
  `fetch()`; a page that called `startRun()` still calls `startRun()`.
- No route adds an auth check the module does not already rely on, and none
  weakens one.
- No migration and no policy change. A lift that appears to need one stops and
  reports, rather than reaching for `0001`–`0038`.

## Enforcement

`npm run guards` carries `one-door`. For every `"use server"` file under
`src/app/` minus the exempt three: each exported async function body is at most
12 lines; neither the bodies nor any helper beside them contain
`supabase.from(`, `.rpc(`, `fetch(`, `signedRequest(` or `generate(`; the file
carries `// one-door: src/lib/<module>.ts`, that module exists, and at least one
`route.ts` under `src/app/api/` imports it. One line per failing function or
file. Canaried 2026-08-21: a `supabase.from(` added to the one passing file went
red and restoring it went green.

## Measured starting point

From the blast-radius brief, 2026-08-21: **53 operations — 8 done (Factory V2),
7 exempt (the cookie-writers), 38 to lift**, across twenty action files in four
disjoint clusters (factory-v1, ask, people+integrations, projects+runs). The
guard's red list on the day it was added names every one of them; the list is
the backlog, and the ADR is accepted with the list red on purpose — a guard that
only passes is a guard nobody had to lift anything for.

## Applied 2026-08-21 — everything lifted in one pass

Anak chose "lift everything now" over "lift when touched". Result on the same
day: 18 action files thin, 36 module functions behind 31 routes under
`/api/v1`, `one-door` PASS, 14 live check suites green, `next build` exit 0,
and an unauthenticated POST to a v1 route answers 401 with a sentence rather
than a redirect.

One behaviour changed in the move and is recorded rather than hidden:
`createProject` used to distinguish "your permissions could not be read" from
"you belong to no company"; `Ctx.getOrgId()` returns `string | null`, so both
now report the latter (`act.project.noOrg`). The finer key stays in the
dictionary for whoever gives `Ctx` a richer answer.

Two records corrected on the way: `npm run runner-checks` never existed, and
`npm run connect-checks` could not start (a syntax error at its head) for an
unknown period — see CLAUDE.md's command list.

## Amended 2026-08-21 — one builder, and the parameter is the why

`actionCtx()` and `apiCtx(request)` were two builders whose four differences —
which Supabase client, whose dictionary, a real or no-op `revalidate`, the
`karant-org` cookie or `org_members` for `getOrgId` — all stem from ONE cause:
the caller's credential is a cookie or a bearer token. Two unrelated names hid
that cause. Decided (Anak): **one builder, `buildCtx(credential)`**, where
`Credential` is `{ kind: "cookie" } | { kind: "bearer"; token: string }` and
the four fields are derived from `credential.kind` in one place, each with its
reason beside it. A bad or missing bearer token throws `CtxError` (401, the
same dictionary sentence) before any query; routes read the header with
`bearerToken(request)` and answer with `ctxErrorResponse(e)`. The bearer
branch's behaviour — public key, token verified with `auth.getUser(token)`
first, no new authority — is unchanged. `src/lib/factory/v2-api.ts`, the
re-export alias for the ten Factory V2 routes, is deleted; they import
`src/lib/api/ctx.ts` like every other route. No alias of the old names remains.
