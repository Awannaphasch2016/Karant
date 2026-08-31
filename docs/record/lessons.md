# Lessons — the record behind CLAUDE.md's rules

This file is APPEND-ONLY and dated. Every entry is the narrative that once sat
under a rule in `CLAUDE.md` — what happened, when, how it was found — moved
here verbatim so the rule could stay short. Each entry keeps the rule's pointer
(`_Rule: CLAUDE.md_`), and a new lesson is added at the END and linked from the
rule it justifies, never inserted or rewritten. These entries are candidates for
backfilling into the work graph (Nordize/karant issues) as precedent nodes, one
per entry.

## Decisions with no prose behind them

_Recorded 2026-08-06_ · _Rule: CLAUDE.md_

**`runs.workflow_row` and `runs.current_function` were designed, encoded in
`0001`, wired to a UI chip and a dot ribbon, and never written down.** Grepped
2026-08-06: zero hits in `PHASE-1.md` and `SPRINTS.md`. `FACTORY.md` is where
they now live, and **S9** is the sprint record — written 2026-08-07, after the
whole subsystem had reached the same position one level up: six migrations and
seven check suites that `SPRINTS.md` had never heard of. If you find another decision in a `CHECK` constraint with no
prose behind it, that is the same failure — write it down rather than working
around it.

## Cast is a promise

_Recorded undated_ · _Rule: CLAUDE.md_

**A cast is a promise, not a check.** `retrieve.ts` handed PostgREST rows back as
`as RetrievedChunk[]`, and that type declares `id` while the function returns
`chunk_id`. So `id` was `undefined` on every row ever retrieved, and nothing said
so. It emptied the build plan (four probes de-duplicated onto the key
`"undefined"` — one passage from a 3,190-chunk project) and made `cite.ts`'s
"was this chunk retrieved?" test unfalsifiable, because `{undefined}.has(undefined)`
is always true. Unit fixtures could not catch it: they build chunks by hand with
a real `id`, so the code under test saw a shape production never produced. Only
the live function can say what the live function returns — `db-checks` check 8
now compares `pg_proc.proargnames` against what the file reads.

## Station that verifies nothing

_Recorded 2026-08-08_ · _Rule: CLAUDE.md_

**A STATION THAT VERIFIES NOTHING IS WORSE THAN ONE THAT IS ABSENT.** Factory
V2's `modelStations()` returned the decision stations plus Execute, so station 9
**Verify** was never called on any line: the ribbon lit it, `run_events` recorded
`segment.done` against it, and the run reported it as walked. It was found only
when `checkBuildability` was wired into it and never fired once on a real run.
An interface that reports a check as done is worse than one that never offered
it, because the reader stops looking. 2026-08-08.

## Only a file can say what a file contains

_Recorded undated_ · _Rule: CLAUDE.md_

**AND ONLY A FILE CAN SAY WHAT A FILE CONTAINS.** Run 7450ad44 produced a
Next.js project whose open-item list came back EMPTY while `app/page.tsx`
imported through `@/` and `tsconfig.json` declared no `paths`. `next build`
failed with two `Module not found` errors; adding `"baseUrl": "."` and
`"paths": { "@/*": ["./*"] }` made it exit 0 and `next start` answer 200. The
loop could not have found that, because a model asked "is there anything left to
do?" answers from what it INTENDED. `src/lib/factory/buildability.ts` reads the
files instead, and what it finds becomes an open item — but note what it still
cannot say: **an empty finding list is not "this builds"**, and every message in
that module is phrased as a defect found rather than a verdict.

## Library set up by a CLI arrives half-built

_Recorded 2026-08-09_ · _Rule: CLAUDE.md_

**A LIBRARY SET UP BY A CLI ARRIVES HALF-BUILT, AND IT BUILDS GREEN.**
shadcn/ui is not a package — `npx shadcn init` GENERATES `components.json`, the
`theme.extend.colors` map and the `:root` custom properties, and `npx shadcn add`
copies the component in. Execute runs no command, so a model asked for shadcn
writes the half it has read a thousand times, `button.tsx`, and omits the half
that gives those class names meaning. Run 764fce10, measured 2026-08-09:
`bg-primary`, `border-input`, `ring-ring` and `ring-offset-background` against
`theme: { extend: {} }` and a stylesheet with no `:root` — and **`npm install &&
npm run build` exited 0 and printed `Compiled successfully`**, because an
undefined Tailwind colour is not an error, it emits nothing. Every button
rendered bare. A UI checkbox would not have helped; the intent was already
unmistakable. Four rules in `buildability.ts` catch it, gated on TWO signals
(`components/ui/*` **and** a token utility) so a project that merely organises
components that way is left alone, and standing down entirely where a plugin such
as daisyUI could be supplying the palette.

**AND THE CANARY CAUGHT THE RULE'S OWN FALSE POSITIVE.** The first matcher
refused to count `hsl(var(--primary-foreground))` as declaring
`primary-foreground` — the character before the name is a dash, which the
word-boundary guard excluded — so a CORRECTLY fixed repository still earned four
blocking findings, each of which would have spent a paid Execute pass. Found by
running the rule against a hand-fixed copy, not by reading it. While fixing it:
**`tailwind-no-config` was failing every Tailwind 4 project**, which needs no
config file at all. Neither had reached production, which is the only reason
neither had already cost money.

## Banner does not have to drift to become false

_Recorded 2026-08-09_ · _Rule: CLAUDE.md_

**A BANNER DOES NOT HAVE TO DRIFT TO BECOME FALSE. THE PRODUCT CAN MOVE
UNDERNEATH IT.** `ai-draft-banner-verbatim` compares `CLAUDE.md` against
`draft-banner.ts` character for character, and it passed the whole time the
archive of run `14cf1399` carried `build.log` at its root — `next build`, exit
0 — beside a README reading *"Nothing here was installed, built, started or
exercised"* and *"It cannot execute code"*. The two texts agreed with each
other; both were wrong, because `local-build.ts` had made Karant execute
things. **A verbatim check cannot see this class of failure at all.** So there
are two banners now, `AI_DRAFT_BANNER` and `AI_DRAFT_BANNER_BUILT`, chosen per
run by whether a build was attempted — read out of `build.log`, not from an
event, so a run packed before any of this still describes itself correctly.
Every `docs/*.md` carries one too, and a station a PERSON rewrote says so
instead: labelling their words an AI draft is the same misattribution pointing
the other way.

## Non-checking station reports absent

_Recorded undated_ · _Rule: CLAUDE.md_

**A NON-CHECKING STATION MUST REPORT ABSENT, NOT ZERO.** Every station returned
through one path, so Confirm reported `blocking: 0` after Verify had reported
one, and the completion card under-reported the exact thing it exists to report.
Absent and clean are different facts, and a shared return shape is where they
get conflated.

## Read-only denies npm a writable home

_Recorded 2026-08-08_ · _Rule: CLAUDE.md_

**`--read-only` DENIES npm A WRITABLE HOME, AND IT PRESENTS AS A BROKEN
REPOSITORY.** The runner's container had only `/tmp` writable, so `npm install`
died with *"Log files were not written due to an error writing to the
directory: /root/.npm/_logs"* and exited non-zero on a project that installs
perfectly well. `HOME` and `npm_config_cache` point inside the tmpfs now. And
**`npm run`'s listing must not be scraped to detect a script** — grepping it
matched nothing, so a project with a working `build` script was reported as
having none and the job PASSED BY DOING NOTHING. A green run that ran nothing is
the worst answer a runner can give; the manifest is parsed instead. Both found
by running it, 2026-08-08.

## Canary that updates zero rows

_Recorded undated_ · _Rule: CLAUDE.md_

**A CHECK CANARY THAT UPDATES ZERO ROWS TESTS NOTHING.** 0060's constraint was
canaried with `update asks set decision_point = $1 where id = (select id from
asks limit 1)` — and `asks` was empty, so every statement affected no rows,
evaluated no constraint, and reported all six values as ACCEPTED including
`feature_development.made_up`. It looked like a CHECK that did not work; it was
a canary that did not run. Re-done with real INSERTs inside a rolled-back
transaction, it refuses a bare id, an unknown decision, a decision paired with
the wrong line, an empty string and the uppercased form. Verify the canary
touched a row before believing what it says about the constraint.

## Column revoke cannot subtract

_Recorded undated_ · _Rule: CLAUDE.md_

**A column-level `REVOKE` cannot subtract from a table-level `GRANT`.** 0039 shipped

```sql
grant select, insert, update, delete on mcp_connections to authenticated;
revoke select (refresh_token) on mcp_connections from authenticated;
```

and its own comment called the second line load-bearing. Postgres accepts both
and the second does NOTHING: a table-level SELECT covers every column, and a
column revoke only narrows column grants. The migration applied cleanly,
`db push` reported success, and a live credential was readable through PostgREST
until `connect-checks` asked `has_column_privilege()` and got `true`. Never
grant table-level SELECT on a table holding a secret — enumerate the readable
columns instead, so the secret is excluded by never being included. 0041.

## R2 object carries no Content-Type

_Recorded 2026-08-06_ · _Rule: CLAUDE.md_

**An R2 object carries NO Content-Type unless you set one, and the default is
`application/xml`.** `signedRequest` signs a string body and sets no type, so
every Software Factory artifact was stored untyped — and a browser opening an
`.html` file declared as XML gets a parse-error page, not a file. It presents
exactly as "the download is broken" and sends everyone to look at the wrong
layer. `<a download>` cannot rescue it either: **the attribute is IGNORED for
cross-origin URLs**, so the link navigates to R2 instead of saving. The fix is
`response-content-type` and `response-content-disposition` as SIGNED query
parameters on the presigned GET — they cannot be tampered with after issue.
Measured 2026-08-06; `src/lib/factory/engine.ts` `downloadUrl()`.

## Sanitise derived, validate typed

_Recorded undated_ · _Rule: CLAUDE.md_

**Sanitise what the product DERIVES; validate what a person TYPED.** A rule
tightened on the input side breaks every name derived from data stored before
it. `isSafeArtifactName` began refusing whitespace, and the next repack of a run
holding `greeting .html` derived `greeting .zip` and threw. A person at a
keyboard can be told which character to remove; nothing is at a keyboard when
gate 7 names its archive. `toSafeStem()` in `src/lib/factory/key.ts`.

## Gitignored build input

_Recorded 2026-08-07_ · _Rule: CLAUDE.md_

**A GITIGNORED BUILD INPUT IS A DEPLOYMENT THAT DIFFERS FROM YOUR LAPTOP.**
`tools/mermaid.min.js` was a 3.5 MB bundle that existed on one machine and in no
commit. Every layer downstream was right — `loadMermaid()` read it,
`mermaidScripts()` inlined it, `next.config.ts` traced it — and the trace's own
comment predicted the failure word for word: *"the plan would still generate,
diagrams would quietly degrade to source, and nothing would say why it worked
locally."* Tracing cannot include a file the build never received. So every plan
generated from the deployed app printed **mermaid source where a chart belonged**,
while the same code drew charts in dev. `scripts/build-mermaid-bundle.mjs` now
derives it in `prebuild` from a pinned version, and `guards` compares the three
files that name the path. Measured 2026-08-07 on two real plans.

**AND THE BUNDLE'S GLOBAL IS NOT VISIBLE FROM THE RENDERED PAGE.** esbuild puts
the module NAMESPACE at `globalName`, so the footer has to lift `.default` onto
`globalThis.mermaid` by hand. Get it wrong and **the diagrams still draw** —
mermaid's own `startOnLoad` fires — but in mermaid's default colours, because
`mermaidBoot()` returned at `typeof mermaid === 'undefined'`, and the chart stops
following the light/dark toggle. A reviewer sees a chart. It was caught by
measuring a fill colour, and the build now executes the bundle against DOM stubs
and asserts `initialize`/`run` rather than trusting a byte count.

## Placeholder behind a copy button

_Recorded 2026-08-07_ · _Rule: CLAUDE.md_

**A PLACEHOLDER BEHIND A COPY BUTTON GETS PASTED.** `/mcp` handed out three
client configs containing the literal string `/absolute/path/to/karant/mcp/index.mjs`,
each with a Copy button beside it, and it was pasted verbatim into a real Cline
config within minutes — `Cannot find module 'C:\absolute\path\to\karant\…'`.
Copying exactly what is shown is what the button is FOR; expecting somebody to
edit the thing they just copied is expecting them to undo the affordance. Ask
for the value and substitute it, ABOVE the snippet rather than in a note under
it — a correction offered after the copy has happened is a correction nobody
reads. `clonePath` in `McpPanel.tsx`, 2026-08-07.

## karant-mcp has never been published

_Recorded 2026-08-07_ · _Rule: CLAUDE.md_

**`@karant/mcp` HAS NEVER BEEN PUBLISHED, and every config on that page told
people to run it.** `npm view @karant/mcp` answers E404. So `npx -y @karant/mcp`
failed to spawn for all three clients, for as long as the page has existed —
and the symptom is NOTHING: an MCP server that dies during startup is a silent
red dot in Cline and a missing entry in Claude Desktop, so it reads as "Karant
is broken" rather than "that command is not a real command". Until it is
published the snippets point at a clone, and `mcp/` needs its own `npm install`
because it is not hoisted to the root.

## Must not be published publicly

_Recorded 2026-08-07_ · _Rule: CLAUDE.md_

**AND IT MUST NOT BE PUBLISHED PUBLICLY. KARANT IS PRIVATELY LICENSED.**
Recorded 2026-08-07, and it corrects advice given earlier the same day: the
recommendation was "publish it public, the code carries no secret", which was
true about credentials and wrong about the question. `mcp/index.mjs` holds no
key — it reads the token and URLs from the environment — but *carries no secret*
is not *licensed for public distribution*, and `npm publish --access public` puts
the source in a registry that mirrors, caches and indexes it. **npm unpublish is
heavily restricted after 72 hours**, so that is close to irreversible.

Deferred, not abandoned. When it happens it is a **private scoped package** (a
paid npm org) or a private registry — and note what that costs, because it is
the reason the clone route is not obviously worse: a private package puts an
`npm login` back in front of every colleague, which is the friction publishing
was meant to remove. The clone instructions are the honest interim and may turn
out to be the honest permanent.

`mcp/package.json` carries `"private": true`, so the constraint is enforced and
not merely written down. Two things about verifying it:

- **`npm publish --dry-run` DOES NOT EXERCISE THE GUARD.** It prints
  `+ @karant/mcp@0.1.0` and exits 0, because dry-run never reaches the code that
  refuses. Anybody checking this the obvious way will conclude the flag does
  nothing — or worse, that publishing is fine.
- **The refusal lives in `libnpmpublish`, not in npm's CLI.** npm 11.17.0's own
  check is `if (workspace && manifest.private)` — workspaces only, and `mcp/` is
  deliberately not one. What actually stops it is
  `libnpmpublish/lib/publish.js`, whose FIRST statement is
  `if (manifest.private) throw … EPRIVATE`, before any network call. Read
  2026-08-07 rather than assumed; an authenticated publish was not run, because
  that needs npm credentials.

## Use-server exports must be async

_Recorded undated_ · _Rule: CLAUDE.md_

**Every export from a `"use server"` module must be an async function.** A
`const` array exported beside the actions builds nothing — `Only async functions
are allowed to be exported in a "use server" file` — and **`tsc` has nothing to
say about it**, so `npm run typecheck` passes and `npm run build` fails. Shared
constants go in a plain module: `TTL_DAYS` lives in `src/lib/mcp/ttl.ts`, not in
`mcp/actions.ts`, for exactly that reason.

## Throw in a server action is a crash page

_Recorded undated_ · _Rule: CLAUDE.md_

**A throw inside a server action is a crash page, not a message.** `runStage`
returns for anything a person can act on, but the helpers under it throw — and
an unhandled throw reached Next as a stack trace where a sentence beside the
button belonged. Wrap the work, return the message. And **`.maybeSingle()`
ERRORS on two rows** rather than returning the newer one, so it is the wrong
call on any table where a stage can legitimately write twice.

## PostgREST reports a refused write as success

_Recorded 2026-08-07_ · _Rule: CLAUDE.md_

**PostgREST reports a write RLS refused as a SUCCESS affecting zero rows.**
So `await supabase.from(x).insert(...)` with the error unchecked reads exactly
the same whether the policy allows everything or nothing. Found three times in
one afternoon on 2026-08-07:

- `run_events` had a SELECT policy and an agent cage and **no INSERT policy and
  no INSERT grant** — from `0001` until `0051`. Every `gate.opened` event ever
  written was discarded, the table held **zero rows across the database**, and
  an audit trail was `0046`'s entire justification for existing.
- `workflow_artifacts` had no DELETE policy or grant, so going back a gate
  destroyed nothing while the interface reported that it had.
- An attachment PUT signed `bytes.toString("binary")` and sent the buffer, so
  R2 answered 400 — the one that DID surface, because it was not a database write.

Check the error on every write. And note the two failure modes differ: a
refused INSERT raises, a refused DELETE returns zero rows. A check that only
asks "did it throw?" passes a delete that deleted nothing — `factory-checks`
counts `rowCount` for exactly that reason, and was canaried by revoking `0051`'s
grants and watching it go red.

## Empty search_path and inlined SQL helpers

_Recorded undated_ · _Rule: CLAUDE.md_

**A `search_path = ''` function may not call a SQL helper that has no `SET`
clause of its own.** Postgres INLINES a simple `LANGUAGE sql` function, and the
inlined body is parsed in the CALLER's search_path — so an unqualified call
inside that body fails, naming a function nobody wrote a line about. Qualifying
the CALL does not help; it is the body that fails.

`is_agent()` was the one that bit, in 0042: its body calls `karant_claims()`
unqualified. **0044 gave it its own `SET`, so it is safe from any caller now** —
`can_manage_permissions`, `karant_clearance` and `is_org_member` already were.
The rule still holds for any NEW `LANGUAGE sql` helper: give it a `SET` clause,
or accept that no `search_path = ''` function may call it.

0044's cost was measured rather than assumed, because `is_agent()` sits in a
RESTRICTIVE policy on nearly every table and losing inlining touches every
query: **+2.0% to +5.4%** on RLS-filtered reads, 12 runs each, reproducible.
Recorded in 0044's header so nobody rediscovers it with a profiler.

## DIRECT_URL tests run as postgres

_Recorded 2026-08-06_ · _Rule: CLAUDE.md_

**A test that connects through `DIRECT_URL` runs as `postgres`, which carries
`BYPASSRLS`.** Setting `request.jwt.claims` impersonates a user for
`auth.uid()` and leaves every POLICY switched off — so a check written that way
tests SECURITY DEFINER functions honestly (they enforce with their own
predicate) and tests RLS not at all, while its labels claim otherwise.
`set_config('role','authenticated',true)` as well, or the policy layer is
unverified. Found 2026-08-06 in `connect-checks`: a stranger could read another
user's `mcp_connections` row with claims alone, and could not once the role was
assumed. The policies were right; the test was weaker than it read.

## Reviewed is not runs

_Recorded undated_ · _Rule: CLAUDE.md_

**"Reviewed" is not "runs".** `0001` had been reviewed for months and failed on
its first real `db push`: `is_org_member()` sat in Section 1 but read
`org_members`, which Section 2 creates 33 lines later, and Postgres validates a
`LANGUAGE sql` body at CREATE time. Prefer evidence from a command over
confidence from a reading — of your own work most of all.

## Interface amended to two languages

_Recorded 2026-08-04_ · _Rule: CLAUDE.md_

**Amended 2026-08-04.** This section used to read "the interface is English" and
required that no Thai character appear anywhere under `src/`. The interface now
ships **EN and TH**, chosen by the reader. What did not change is the reason the
old rule existed: a Thai string typed into a component is still a hard-coded
label, and it is still wrong. It moved rather than relaxed.

## Banner is a lie where Karant built

_Recorded 2026-08-09_ · _Rule: CLAUDE.md_

**EXCEPT where Karant executed something, and then that banner is a lie.**
`local-build.ts` runs `npm install` and `npm run build` in Karant's own process,
so on such a run "not run" is ambiguous and "It cannot execute code" is false.
Measured on run `14cf1399`, 2026-08-09: the delivered archive carried
`build.log` at its root showing `next build` exit 0, **beside a README saying
nothing had been built by anybody**. The banner had not drifted — the product
changed underneath it, and `ai-draft-banner-verbatim` could not see it, because
this file and the constant still agreed with each other while both were wrong.

## mcp has its own node_modules

_Recorded undated_ · _Rule: CLAUDE.md_

**`mcp/` has its own `node_modules`.** `cd mcp && npm install` — it is not
hoisted to the root, and without it the server dies on `Cannot find package
'@modelcontextprotocol/sdk'`. That was true for weeks while three S6 boxes were
recorded as "needs a human at a keyboard": nothing had ever run.

## Three variables one letter apart

_Recorded 2026-08-04_ · _Rule: CLAUDE.md_

**Three variables, one letter apart, and none falls back to another.**

| variable | what it is | who uses it |
|---|---|---|
| `KARANT_MCP_TOKEN` | `krnt_v1.…` — a Karant connection issued on `/mcp`. Does not expire | the MCP server |
| `KARANT_MCP_ACCESS_TOKEN` | a signed-in USER's `access_token` (a JWT, ~1 hour) | the MCP server, legacy path |
| `SUPABASE_ACCESS_TOKEN` | the Supabase CLI's management PAT, `sbp_…` | `db:types` · `db:push` |

The last two shared a name until 2026-08-04, so the MCP server could never
start — PostgREST answered `Expected 3 parts in JWT` six times a run.

## Prefer KARANT_MCP_TOKEN

_Recorded 2026-08-06_ · _Rule: CLAUDE.md_

**Prefer `KARANT_MCP_TOKEN`, and the reason is a failure mode rather than
convenience.** An expired `KARANT_MCP_ACCESS_TOKEN` does not error: the server
starts, all seven tools list, and every query returns NO ROWS because RLS filters
them. An AI client then tells a person "this project has no documents" about a
corpus that is fully indexed — the same class of error as reporting absence of a
clause as absence of an obligation, arriving through a different door. Measured
2026-08-06: 2,485 minutes dead, `mcp-checks` 6 of 10 failing, nothing anywhere
saying why.

## Two Supabase projects, not three

_Recorded 2026-08-01_ · _Rule: CLAUDE.md_

**Supabase is hosted. No Docker, no local stack.** Not a preference — the
Supabase CLI's `gen types --db-url` and `db --local` both start containers, so
type generation goes through `SUPABASE_ACCESS_TOKEN` and the Management API.
**TWO projects, both `ap-southeast-1`:** `karant-stage` (development and the
isolation suite; disposable) · `karant-prod` (migrations only, never a reset).
Decided 2026-08-01. This file previously said three, with a dedicated
`karant-test`; that was cut deliberately, not forgotten. The consequence is that
the destructive suite runs against the same project development uses, which is
why the interlocks below were rewritten rather than merely renamed.

## Compare refs, not URL text

_Recorded undated_ · _Rule: CLAUDE.md_

Interlock 4 used to accept any non-empty value, and interlock 3 used to grep the
connection string for `test`. **A Supabase pooler string carries the project REF
and never the project NAME** — measured — so that grep could not pass and its
advice ("name the project karant-test") could not have helped. Never infer the
target from the URL's text; compare refs.

## a term minted in the register it was sweeping — 2026-08-30

The 08-29 sweep retired "line" for "workflow" across 69 user-facing strings in
two languages. On 08-30 the agent minted a glossary term called **Guest line**
— carrying the retired word into brand-new vocabulary, one day later, inside
the very skill whose job is keeping words and concepts in agreement. The
sponsor caught it and added the second reason it should not exist: the one-door
direction may remove "guest" as a category at all, so the term risked outliving
its referent as well as its register.

Removed the same day; the concept is described the long way in
`.claude/skills/map-workflow/SKILL.md` until it earns a non-legacy name and a
second instance. **The lesson for the vocabulary walk: `verify`'s spread check
tests whether the new word displaces others, and it never asked whether the new
word is one the house is actively retiring.** A sweep and a coinage that run a
day apart do not check each other; nothing in the stations made them.
## A guard armed by a value nobody can set — 2026-08-31

_Recorded 2026-08-31_ · _Rule: CLAUDE.md, "npm run rls-test deletes orgs"_ ·
_Code: `scripts/rls-test.mjs` interlock 5, `scripts/env-check.mjs`_

CLAUDE.md called interlock 3 — rls-test's production refusal — "the only guard
here that cannot be argued with". It was also OFF, and had been since it was
written: it refuses when the target ref equals `KARANT_PROD_PROJECT_REF`, and
that variable is blank. Both files said so out loud, every run, in yellow.

Nobody was being careless. **The variable could not be set.** `karant-prod`
does not exist — measured 2026-08-31, `supabase projects list` returns exactly
one project, `karant-stage` — so there is no ref to type. The estate was
DECIDED as two projects on 2026-08-01 and only one of them was ever created,
which is why the lesson above ("Two Supabase projects, not three") reads as
current and is not: the decision is intact, the second project is imaginary.

That leaves a guard whose arming date is the day someone creates a second
Supabase project, and whose arming depends on that person remembering a
variable they have never had a reason to touch. A warning printed on every run
for a month arms nothing; it is read as scenery.

**Guard the CONDITION, not the value.** Both files now take a census — one
read-only `GET /v1/projects` against the Management API — and:

- one project on the account, ref blank: correct, and it says which project it
  found;
- more than one project, ref blank: `env-check` FAILS and `rls-test` REFUSES TO
  RUN, naming every project it found;
- census not takeable (no `sbp_` PAT, no network): reported as UNKNOWN, and it
  does not refuse. Refusing on "I could not look" would make an offline laptop
  unable to run the suite against an empty stage database, and the remedy would
  be routed around rather than performed.

Interlocks 1–4 are untouched; this is a fifth condition, and it removes
nothing. **Canaried** on 2026-08-31 by stubbing the census to return two
projects: `env-check` went from SKIP to `FAIL rls-test production guard — THIS
ACCOUNT NOW HOLDS 2 PROJECTS AND KARANT_PROD_PROJECT_REF IS BLANK`, and
`rls-test` printed `REFUSING TO RUN — this account holds more than one project
and the production interlock is blank` and exited 1 before opening a database
connection. Stub removed; both went back.

The general shape: **a safety check whose activation depends on a future human
action is not armed, it is scheduled — and nothing is holding the calendar.**
Where the trigger is observable, watch for it.

## Absolutes against a shared database — 2026-08-31

_Recorded 2026-08-31_ · _Code: `scripts/s4-caption-run-checks.mts`_

`npm run caption-run-checks` failed 11 of 13 on an untouched tree, and not one
of the failures was about the code it tests. `spend_to_date()` (0020) sums the
ledger for an org, kind and project **all the way back — there is no period
window** — and karant-stage is shared and disposable, so roughly 126 committed
`vision_image` rows had accumulated against the org the suite picks. The cap
case set a ceiling of "about two and a half images" and the gate answered
`cap_reached` before the first call; the counting checks counted other people's
rows; and the closing invariant demanded that the WHOLE TABLE hold zero
`vision_image` rows, which is a claim about the database rather than about the
suite.

Every one of those assertions was written as an absolute against a table the
suite does not own. On a disposable shared database that is a suite which
cannot pass, and **a suite that cannot pass is a suite nobody reads** — the
same failure as a green tick nobody verified, arriving from the other side.

**The fix is a baseline, not a clean-up.** Three shapes were considered: a
unique probe org per run (correct, and it means inserting into `auth.users`,
which is what `rls-test` does behind four interlocks); clearing the org's
ledger inside the rolled-back transaction (two lines, and it puts `delete from
usage_ledger` into a file that must never be able to delete anything — harmless
under rollback, a data-loss bug after one careless edit, and a reader cannot
tell which at a glance); and reading the baseline and asserting the delta,
which is what was done. `usage_ledger.id` is a monotonic identity, so `max(id)`
read before the run makes `id > that` mean "written by this run"; the cap is
set to `spend already on record + 2.5 images` so it binds at the third image
whatever came before; and the closing invariant asserts this suite left nothing
behind while REPORTING the residue rather than failing on it.

**Not verified.** The rewrite is unrun: this environment has no `.env.local`
and no `DIRECT_URL`, and the suite needs the real gate on a live database. It
parses and it introduces no new type error (the two `tsc` reports on the file
predate the change), and that is all that can be claimed for it. Somebody with
stage credentials has to run `npm run caption-run-checks` before the count in
CLAUDE.md's command list means anything.
