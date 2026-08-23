# Karant — operating instructions

A subscription SaaS giving a software house a persistent engineering knowledge
layer, scoped per client. Corpus is Thai government software-delivery documents.

**Every answer resolves to a page, clause or cell in a real file — or names the
file that is missing. That behaviour is not a feature. It is the product.**

---

## Read these, in this order

| File | What it is | When |
|---|---|---|
| `prompt/SPRINTS.md` | **Execution order.** Eleven sprints (S0–S10), acceptance criteria each | Start of any work session |
| `prompt/PHASE-1.md` | Reference spec — what to build and why each decision went that way | Before touching an area |
| `prompt/karant-flow.html` | The same thing as diagrams, including C4 at four levels | To orient |
| `prompt/FACTORY.md` | The Software Factory — six production lines, eleven stations, eight human gates. Two thirds of it documents live code that had no spec. **§17 is the one to read first if you touch Factory V2**: it is a SECOND machine, with stops rather than gates, and the document did not know it existed until 2026-08-09 | Before touching `runs`, `asks`, `/agents` or anything multi-org |
| `prompt/RUNNER.md` | **DESIGN, NOT BUILT.** How Karant could learn whether generated code runs, without running it. Self-hosted runner; managed sandbox recorded and deferred | Before anyone proposes an execution environment |
| `prompt/cloudflare-runner.md` | **DESIGN, NOT BUILT — but §5 HAS NOW BEEN MEASURED ONCE**, 2026-08-21: the closed container is shut to HTTPS and arbitrary ports by TIMEOUT rather than refusal, and **DNS resolved inside it** to `11.9.0.1`, so a container with every port shut can still emit labels. Phase 0 is ONE ROW OF FIVE — only `destroy()` is met. The canary is AMBER, and **an allowlist did not open a path to the npm registry in THREE shapes while `enableInternet` was false**, so the real install never ran and there is no allowlist, timing or cost to record. The control (`enableInternet: true`) reaches the internet, so it is not a broken image. A Cloudflare Sandbox as the machine that builds. Reads `RUNNER.md` §6's two containers down to one whose door narrows mid-job, and **§3 refuses a checkbox**: a three-state selector, because an admin decides whether the org may use a sandbox at all and a person then decides per run. §5 is the egress canary that must go red before any of it is believed | Before proposing any sandbox, container or execution vendor |
| `prompt/workflow-sdk.md` | **DESIGN, NOT BUILT — and NOT Vercel's Workflow SDK**, which is an unrelated library at `workflow-sdk.dev`; this is `@karant/sdk`. How somebody improves what a station *thinks* without touching the machinery that walks the stations. **§2 is the one to read first**: brief, validator and claim ceiling are ONE swappable unit, because swapping a brief without its validator rebuilds the 2026-08-08 bug where a station reported itself done and verified nothing | Before changing a station brief, or adding an override |
| `prompt/CHAINS.md` | **PHASES 0-4 BUILT AND EXERCISED, INCLUDING THE WALK AND STATION 0.** **§14 is the URL tree** — every run and chain now has a permanent org-scoped address, and `0069` is what made that possible: `runs` had no column saying WHICH MACHINE produced it, so the two factories were told apart by whether `run_gates` rows existed — ambiguous for a Factory run that has not opened gate 1. One request, several production lines walked in order, advancing on its own between human gates and stopping at every one. Inngest with a transactional outbox; Postgres stays the source of truth. **THERE IS NO BACKGROUND DRIVER**, and §9 Phase 3 says why: every line's final segment is EMPTY, so a line boundary is always crossed by a PERSON'S request — which also means no principal is needed, and `session.ts` records that none exists. **§5.1 is the one to read first**: a ten-line chain carries TWENTY-NINE decision points and stops TWENTY-SEVEN times — two lines put two decisions on one station, and the document said twenty-nine of both until `chain-walk-checks` counted them. Either way the chain people will actually run is three or four lines. Also moves the sandbox to station 9 Verify behind a free check, and makes the rework-lap ceiling a per-org setting. §1.4 is the one that surprises people: a run ENDS at a gate and opening it starts a NEW run, because any `waitForEvent` timeout is a decision about how long a person may take | Before anyone proposes chaining workflows, a background driver, or a queue |

`SPRINTS.md` tells you what is next. `PHASE-1.md` tells you why. Do not
re-derive a decision that is already written down — and do not overturn one
without saying so out loud.

**`runs.workflow_row` and `runs.current_function` were designed, encoded in
`0001`, wired to a UI chip and a dot ribbon, and never written down.** Grepped
2026-08-06: zero hits in `PHASE-1.md` and `SPRINTS.md`. `FACTORY.md` is where
they now live, and **S9** is the sprint record — written 2026-08-07, after the
whole subsystem had reached the same position one level up: six migrations and
seven check suites that `SPRINTS.md` had never heard of. If you find another decision in a `CHECK` constraint with no
prose behind it, that is the same failure — write it down rather than working
around it.

---

## Do not rebuild these

On disk, **applied to a live database and exercised** — not merely reviewed:

```
supabase/migrations/0001_init.sql      12 tables, RLS on all, the agent cage
supabase/migrations/0002_search.sql    check_coverage, search_chunks, find_precedent
supabase/migrations/0003_roles.sql     5-role ladder, clearance vs assignment
supabase/migrations/0004_admin.sql     permission management, last-owner guard
supabase/migrations/0005_typed_tables  8 typed tables, sensitivity inheritance
supabase/migrations/0006_ai_settings   per-org model choice + append-only audit
supabase/migrations/0007_profiles      profiles mirror of auth.users, platform admins
supabase/migrations/0008_least_privilege  anon's blanket table grants, removed
supabase/migrations/0009_function_grants  the same for routines
supabase/migrations/0010_agent_claims  THE AGENT-TOKEN ROUTE + record_usage()
supabase/migrations/0011_routine_lockdown karant_lock_down_routines(), and why
supabase/migrations/0014_chunk_writer  write_document_chunks — the ONLY way a chunk is written
supabase/migrations/0032_karant_search single-client assertion; search_chunks delegates
supabase/migrations/0036_quarantine    ocr_no_transcription excluded from retrieval
supabase/migrations/0039_mcp_connections  self-service MCP credentials, revocable
supabase/migrations/0040_add_member_by_email  add a person WITHOUT the Supabase editor
supabase/migrations/0041_mcp_column_grants  0039's column revoke was a NO-OP. Read it
supabase/migrations/0042_join_requests  ask to join; a wrong slug answers the same
supabase/migrations/0043_join_request_search_path  search_path='' vs inlined SQL helpers
supabase/migrations/0044_is_agent_search_path  is_agent() un-inlined. COST MEASURED
supabase/migrations/0045_join_request_unresolved  identical response was not enough
supabase/migrations/0046_factory_prereq  whoami ORDER BY · visible_project_ids(uuid)
supabase/migrations/0047_factory_objects run_gates — the ONLY table whose agent
                                       cage has no escape clause. Read its header
supabase/migrations/0048_run_requirements  generated tests, NEVER in test_cases
supabase/migrations/0049_runners       the ceiling AND the cage. Read the header twice
supabase/migrations/0054_mcp_expiry    per-connection expiry. NULL is never. mcp_heartbeat
                                       returns a REASON, and the header says what expiry
                                       does not reach
supabase/migrations/0055_workflow_rows_ten  the CHECK widened from six lines to ten
supabase/migrations/0056_raise_loop_ask  a stalled loop raises its OWN ask. authenticated
                                       has no INSERT on asks and must not get one
supabase/migrations/0057_wants_claude_md  per-run CLAUDE.md choice. Header records the
                                       measurement that no column grant was needed
supabase/migrations/0058_output_name   the folder name a PERSON typed, with the CHECK
supabase/migrations/0059_runner_log    a runner may NOT name the object Karant reads
                                       back. 0049 took p_log_key verbatim. Read it
supabase/migrations/0061_generated_not_citable  FACTORY.md §9, closed. Karant's OWN
                                       output, re-uploaded, was quotable as evidence.
                                       A STATEMENT trigger, so the decision does not
                                       depend on chunk 0 arriving first
supabase/migrations/0060_decision_points  the vocabulary 0001 called seventeen and
                                       nobody ever wrote down. It is TWENTY-NINE, as
                                       `<line>.<decision>`, and guards keeps it in
                                       step with v2-model.ts
supabase/migrations/0066_usage_by_station  usage_ledger learns WHICH station
                                       spent it. The ten-arg record_usage is DROPPED
                                       first — a create-or-replace with a longer list
                                       makes an OVERLOAD and PostgREST would silently
                                       keep calling the old one. The body is 0010's
                                       PATCHED, not retyped: a first draft dropped five
                                       guards including `spend_usd = spend_usd + p_usd`,
                                       without which budget_usd is never reached and
                                       every budget check passes forever
supabase/migrations/0065_run_chains    ONE request, several lines, in order. NO
                                       CREDENTIAL COLUMN, and that is Phase 3's whole
                                       finding: every line's final segment is EMPTY, so
                                       a line boundary is always crossed by a PERSON'S
                                       request and no background driver is needed. Also
                                       keeps 0062's promise — runs.chain_id becomes a
                                       real FK. A chain of ONE is today's product
supabase/migrations/0063_client_clearance  0003 built the five-role ladder and
                                       never applied it to `clients`, THE PARENT OF
                                       EVERYTHING. Measured 2026-08-19: a JUNIOR with an
                                       empty visible_project_ids() deleted a client and
                                       cascaded away the project, and one delete reaches
                                       projects, documents, chunks and runs with no soft
                                       delete anywhere. `clients` also had no agent cage
supabase/migrations/0064_orphan_reaper_authority  0062 refused an agent's gate event at
                                       the TRIGGER and reap_orphaned_chains put it back
                                       fifteen minutes later. run_events has NO ACTOR
                                       COLUMN, so it never could have told. The fix is
                                       not an actor column: a gate event with no pointer
                                       behind it can only mean the trigger declined,
                                       because the enqueue is transactional. The reaper
                                       reasons about DELIVERIES now
src/lib/factory/v2-loop.ts             the Execute loop AND the rework ceiling.
                                       `canReworkAgain` counts laps from
                                       gate.reopened events, EXCLUDING corrections
                                       (`corrected: true`) — a person rewriting a
                                       station costs nothing and must not forfeit a
                                       paid lap. Until 2026-08-21 the ceiling was
                                       enforced NOWHERE: the count was useState(0)
                                       rehydrated from nothing and sendBack checked
                                       nothing, so a page reload reset a SPEND
                                       control, forever
supabase/migrations/0072_set_rework_laps  the ONLY writer of orgs.rework_laps.
                                       0071 said write access was "whatever orgs
                                       UPDATE already demands" — measured, that is
                                       ONE policy (org_read) and ONE grant (SELECT),
                                       so nothing could write it and the setting was
                                       configurable in the sense that a column
                                       existed. A FUNCTION, not an UPDATE policy:
                                       RLS cannot restrict columns, so a table-level
                                       grant to change one smallint would also let an
                                       admin PATCH the slug — part of every run and
                                       chain URL since §14. Refuses rather than
                                       clamps: a person typed it
supabase/migrations/0071_rework_laps    the per-org rework ceiling, CHAINS.md §6.4.
                                       Laps + 1 is the PAID-STATION COUNT, so "an
                                       admin typing 50 is a budget in a for loop".
                                       CHECK-ceilinged at 5 because v2-loop.ts sets
                                       MAX_EXECUTE_ITERATIONS = 5 for the other
                                       cycle and the slower loop must not outrun the
                                       faster. Audit is 0006's shape: SELECT and
                                       nothing else, so a row cannot be forged.
                                       TWO of §6.4's four conditions — the other two
                                       are a PAGE and the header says so
supabase/migrations/0070_chains_of_one  §7 always said a chain of ONE *is* a V2
                                       run; this makes it literal. NOT for URLs —
                                       §14 already unified those. It is ONE list,
                                       station 0 reaching a single run, and one
                                       ceiling. The clearance bar RISES (runs
                                       INSERT has no floor, run_chains needs 20)
                                       and that was MEASURED first: a junior could
                                       start a run and then not advance it one
                                       station, so the open INSERT was never a
                                       capability. Backfill is a LOOP, not a set
                                       INSERT — pairing 39 chains back to their
                                       runs on (project, creator, timestamp, line)
                                       cross-matches, and silently
supabase/migrations/0069_runs_engine    WHICH MACHINE made this run. Until it
                                       existed the two factories were told apart by
                                       whether run_gates rows existed — correct past
                                       gate 1, AMBIGUOUS for a Factory run sitting at
                                       the beginning, which is when somebody is
                                       watching. The org-scoped URL tree cannot be
                                       built on that: a route must REFUSE the other
                                       machine's run, not render the wrong view over
                                       it. Backfill is a GUESS and says so
supabase/migrations/0068_chain_proposed_at  was this request ever READ? `obligations`
                                       defaults to `[]`, and that means either
                                       "read, and nothing is quotable" — a finding —
                                       or "nobody has looked", which is an absence of
                                       knowledge. Rendering both alike reports the
                                       absence of a READING as the absence of an
                                       OBLIGATION. NOT derived from usage_ledger: that
                                       row has run_id NULL and function_id NULL, so
                                       only its idempotency key ties it to the chain,
                                       and §13.5 forbids reading facts out of those
supabase/migrations/0067_chain_questions  the column 0065 had no producer for.
                                       Questions are STORED rather than shown
                                       once, because a chain may legitimately
                                       start with them outstanding and the
                                       closing report has to be able to say so
supabase/migrations/0062_chain_outbox  the transactional outbox. A trigger on
                                       run_events — NOT run_gates, which V2 refuses to
                                       write, and NOT runs.status. Only gate.opened and
                                       gate.reopened fire it; segment.done must not, and
                                       eight of the twelve declared event types are
                                       written by nothing at all. An AGENT's gate event
                                       produces no pointer: run_events' cage has an
                                       escape clause and run_gates' has none, and that
                                       hole was MEASURED exploitable before it was
                                       closed. Read §0 — the fix is analytical, and the
                                       structural one is owed
src/lib/factory/local-build.ts         BOTH factories build in Karant's OWN process
                                       — V2 at station 9, the Factory at gate 5.
                                       Refused on Vercel, off outside development, and
                                       the refusal is REPORTED. No container, so it
                                       runs registry scripts as whoever started it.
                                       The runner it replaced is DELETED; RUNNER.md
                                       section 0 says why and what to restore
scripts/rls-test.mjs                   23 isolation invariants — 23/23, run 2026-08-06
scripts/guards.mjs                     the static guards six acceptance boxes promise.
                                       `message-keys-resolve` asks the DICTIONARY for
                                       what the code asks it for — messages-checks
                                       compares the two dictionaries against EACH
                                       OTHER, so a key missing from BOTH passed all
                                       nine of its checks. Canaried: deleting one key
                                       from both files left messages-checks 9/0 green
scripts/build-mermaid-bundle.mjs       DERIVES tools/mermaid.min.js in prebuild, and
                                       EXECUTES it before believing it
scripts/s8-connect-checks.mjs          proves the credential column is unreadable
src/lib/agent/session.ts               the only way the agent reaches Postgres
src/lib/usage/ledger.ts                the only way usage_ledger is written
src/lib/answer/answer.ts               the three states, in order: gate → retrieve → generate → validate
src/lib/answer/cite.ts                 five drop reasons; an unresolvable citation is never rendered
src/lib/answer/retrieve.ts             maps chunk_id → id EXPLICITLY. Never cast the rows
src/lib/answer/doc-style.ts            ONE stylesheet for every generated document
mcp/index.mjs                          MCP server, 11 tools + 6 PROMPTS. Tools are
                                       READ-ONLY on purpose: no tool may open a gate,
                                       and no prompt may ask for one either
src/lib/supabase/database.types.ts     GENERATED — npm run db:types, never by hand
src/lib/i18n/                          config · dictionary (server) · provider (client)
src/messages/en.json · th.json         EVERY user-facing string. Nothing in a component
src/app/(app)/admin/                   permission dashboard, join queue, add-by-email
src/app/(app)/mcp/                     self-service MCP connections. Token shown ONCE
src/app/(app)/agents/                  running-agent dashboard
src/app/(app)/factory/                 the factory floor. READ-ONLY until the gate pages
src/lib/factory/config.ts              rows · stations · gates. Copies of CHECKs — see 22.
                                       `isKnownRow` is also where the UI now DERIVES whether
                                       a line is runnable: v2-model carried `inFactory` as a
                                       hard-coded boolean, it went stale on four of ten when
                                       0055 widened the CHECK, and correcting the value would
                                       only have reset the clock
src/lib/factory/engine.ts              what opening each gate DOES. Gates 2 and 4 cost
src/lib/factory/assert.ts              what Validate can honestly claim. Read the nfc note
src/lib/factory/key.ts                 workflow-output keys. NOT in r2/sign.ts, so it is testable
src/lib/factory/v2-requirements.ts     an obligation quoted VERBATIM from the request,
                                       or dropped. There is no document behind a brief
src/lib/factory/chain-obligations.ts   the same discipline one level up, for a whole
                                       CHAIN — and the asymmetry is the point: an
                                       obligation is REFUSED unless verbatim, a question
                                       is only FLAGGED. An invented obligation gets
                                       planned for and reported as worked on; a question
                                       asserts nothing, and the best ones are about what
                                       the request does NOT say. The closing report never
                                       says "delivered" — its strongest state is
                                       `lines_completed`, which names the machine
src/lib/factory/buildability.ts        what can be known about generated code WITHOUT
                                       running it — and `shouldDispatchBuild`, which is
                                       ASYMMETRIC on purpose: a PAID build is refused on
                                       blocking findings, a FREE one runs anyway. The
                                       first shadcn matcher produced four blocking
                                       findings against an ALREADY-CORRECT repo, and a
                                       cascade would have suppressed the only thing able
                                       to refute them
                                       running it. It can say "this is wrong"; it can
                                       NEVER say "this builds". Read the header — and
                                       the shadcn rules, which catch a repository that
                                       COMPILES CLEANLY and renders unstyled
src/lib/factory/v2-repo.ts             the folder a V2 run hands over. Deliverables at the
                                       root, docs/ beside them, README composed
src/lib/factory/v2-bundle.ts           V2's Execute prompt. The stack is the request
src/app/(app)/factory-v2/              Factory V2 — the eleven stations, walkable
src/lib/factory/zip.ts                 the ZIP WRITER. STORE-only, no dependency. .docx needs it too
src/lib/org/                           config (pure pickOrg) · current (getCurrentOrg)
                                       · slug-scope (the org in the URL must be the
                                       org the row belongs to — a person in two orgs
                                       otherwise opens Acme's run under Globex's name,
                                       and RLS cannot catch it because they may see
                                       both). 404, never a redirect
src/lib/factory/built-runs.ts          WHICH BANNER IS TRUE OF A RUN. v2-repo.ts chose
                                       per run for the ARCHIVE since 2026-08-09; every
                                       SCREEN hard-coded "It cannot execute code", and
                                       so did engine.ts gate 7's README and validation
                                       report — the finding was recorded against one
                                       factory and applied to one factory. The source
                                       is the build.log ARTIFACT ROW, never an event
```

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

**A STATION THAT VERIFIES NOTHING IS WORSE THAN ONE THAT IS ABSENT.** Factory
V2's `modelStations()` returned the decision stations plus Execute, so station 9
**Verify** was never called on any line: the ribbon lit it, `run_events` recorded
`segment.done` against it, and the run reported it as walked. It was found only
when `checkBuildability` was wired into it and never fired once on a real run.
An interface that reports a check as done is worse than one that never offered
it, because the reader stops looking. 2026-08-08.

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

**A NON-CHECKING STATION MUST REPORT ABSENT, NOT ZERO.** Every station returned
through one path, so Confirm reported `blocking: 0` after Verify had reported
one, and the completion card under-reported the exact thing it exists to report.
Absent and clean are different facts, and a shared return shape is where they
get conflated.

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

**A CHECK CANARY THAT UPDATES ZERO ROWS TESTS NOTHING.** 0060's constraint was
canaried with `update asks set decision_point = $1 where id = (select id from
asks limit 1)` — and `asks` was empty, so every statement affected no rows,
evaluated no constraint, and reported all six values as ACCEPTED including
`feature_development.made_up`. It looked like a CHECK that did not work; it was
a canary that did not run. Re-done with real INSERTs inside a rolled-back
transaction, it refuses a bare id, an unknown decision, a decision paired with
the wrong line, an empty string and the uppercased form. Verify the canary
touched a row before believing what it says about the constraint.

**If a task appears to require changing a policy in `0001`–`0038`, stop and
raise it.** Those encode decisions that took a full review to reach.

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

**Sanitise what the product DERIVES; validate what a person TYPED.** A rule
tightened on the input side breaks every name derived from data stored before
it. `isSafeArtifactName` began refusing whitespace, and the next repack of a run
holding `greeting .html` derived `greeting .zip` and threw. A person at a
keyboard can be told which character to remove; nothing is at a keyboard when
gate 7 names its archive. `toSafeStem()` in `src/lib/factory/key.ts`.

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

**A PLACEHOLDER BEHIND A COPY BUTTON GETS PASTED.** `/mcp` handed out three
client configs containing the literal string `/absolute/path/to/karant/mcp/index.mjs`,
each with a Copy button beside it, and it was pasted verbatim into a real Cline
config within minutes — `Cannot find module 'C:\absolute\path\to\karant\…'`.
Copying exactly what is shown is what the button is FOR; expecting somebody to
edit the thing they just copied is expecting them to undo the affordance. Ask
for the value and substitute it, ABOVE the snippet rather than in a note under
it — a correction offered after the copy has happened is a correction nobody
reads. `clonePath` in `McpPanel.tsx`, 2026-08-07.

**`@karant/mcp` HAS NEVER BEEN PUBLISHED, and every config on that page told
people to run it.** `npm view @karant/mcp` answers E404. So `npx -y @karant/mcp`
failed to spawn for all three clients, for as long as the page has existed —
and the symptom is NOTHING: an MCP server that dies during startup is a silent
red dot in Cline and a missing entry in Claude Desktop, so it reads as "Karant
is broken" rather than "that command is not a real command". Until it is
published the snippets point at a clone, and `mcp/` needs its own `npm install`
because it is not hoisted to the root.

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

**Every export from a `"use server"` module must be an async function.** A
`const` array exported beside the actions builds nothing — `Only async functions
are allowed to be exported in a "use server" file` — and **`tsc` has nothing to
say about it**, so `npm run typecheck` passes and `npm run build` fails. Shared
constants go in a plain module: `TTL_DAYS` lives in `src/lib/mcp/ttl.ts`, not in
`mcp/actions.ts`, for exactly that reason.

**A throw inside a server action is a crash page, not a message.** `runStage`
returns for anything a person can act on, but the helpers under it throw — and
an unhandled throw reached Next as a stack trace where a sentence beside the
button belonged. Wrap the work, return the message. And **`.maybeSingle()`
ERRORS on two rows** rather than returning the newer one, so it is the wrong
call on any table where a stage can legitimately write twice.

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

**A test that connects through `DIRECT_URL` runs as `postgres`, which carries
`BYPASSRLS`.** Setting `request.jwt.claims` impersonates a user for
`auth.uid()` and leaves every POLICY switched off — so a check written that way
tests SECURITY DEFINER functions honestly (they enforce with their own
predicate) and tests RLS not at all, while its labels claim otherwise.
`set_config('role','authenticated',true)` as well, or the policy layer is
unverified. Found 2026-08-06 in `connect-checks`: a stranger could read another
user's `mcp_connections` row with claims alone, and could not once the role was
assumed. The policies were right; the test was weaker than it read.

**Any migration that creates a routine ends with `select
karant_lock_down_routines();`** — `ALTER DEFAULT PRIVILEGES … REVOKE EXECUTE ON
ROUTINES FROM PUBLIC` does not stop a new function carrying the built-in PUBLIC
EXECUTE grant on this database. Measured, twice, in `0011`'s header. `npm run
db-checks` check 7 fails if one is forgotten.

**"Reviewed" is not "runs".** `0001` had been reviewed for months and failed on
its first real `db push`: `is_org_member()` sat in Section 1 but read
`org_members`, which Section 2 creates 33 lines later, and Postgres validates a
`LANGUAGE sql` body at CREATE time. Prefer evidence from a command over
confidence from a reading — of your own work most of all.

---

## Non-negotiables

### Security is in the database, not the UI

RLS is the boundary. Hiding a nav link is presentation; redirecting is courtesy.
**Build every page as though the route check did not exist.**

- Never import the service-role key into `src/` or `mcp/`. It carries `BYPASSRLS`
  and turns every policy off, including the agent cage. Under Supabase's current
  key naming that is `sb_secret_…`; its browser-safe twin is `sb_publishable_…`
  and they differ by one word.
- **No ORM and no direct `pg` client in the app path — Prisma, Drizzle, or
  otherwise.** Hyperdrive is banned for the same reason: they all authenticate
  as a database *role*, and a role is not a user. `(select auth.uid())` returns
  null and every policy stops applying, while the app keeps working. `src/`
  reaches Postgres only through PostgREST as the signed-in user. Generated types
  come from `supabase gen types typescript`, which opens no connection.
  `DIRECT_URL` is for `scripts/` and `psql` only.
- Never put a connection string in anything prefixed `NEXT_PUBLIC_`.
- Policies: `AS RESTRICTIVE` for restrictions, per-command never `FOR ALL`,
  `(select auth.uid())` so the planner hoists it.

### The interface has two languages. The corpus has one.

Three different things, and conflating any two breaks the third.

**Amended 2026-08-04.** This section used to read "the interface is English" and
required that no Thai character appear anywhere under `src/`. The interface now
ships **EN and TH**, chosen by the reader. What did not change is the reason the
old rule existed: a Thai string typed into a component is still a hard-coded
label, and it is still wrong. It moved rather than relaxed.

- **No user-facing string lives in a component, in either language.** They live
  in `src/messages/en.json` and `src/messages/th.json`, reached through `t()` —
  `await getT()` on the server, `useT()` in the browser. `npm run guards` fails
  on a sentence in JSX (`no-hardcoded-ui-string`) and on a literal
  `placeholder` / `title` / `aria-label` / `label` (`no-hardcoded-ui-attribute`).
  Both were canaried on 2026-08-04: broken on purpose, watched go red, restored.
- **`no-thai-in-ui` still fails on a Thai character under `src/`** — with
  `src/messages/` excluded, and nothing else. The guard is AIMED, not switched
  off; a Thai literal in a `.tsx` still fails, and that was canaried too.
- **The dictionaries are checked against each other.** `npm run messages-checks`
  — 8 checks — fails on a key English has and Thai lacks, on the reverse (the
  dangerous direction: a typo'd Thai key falls back to English forever and looks
  like a pending translation), on an empty Thai value, and on a `{placeholder}`
  that did not survive translation. Per-KEY fallback means a missing translation
  degrades to a readable English label rather than a blank.
- **The switch is a cookie, not a URL segment.** `karant-locale`, read by
  `getLocale()`. A `/[locale]/…` segment would mean rewriting middleware, which
  already decides auth on `pathname`, holds `PUBLIC_PATHS`, preserves `?next=`
  and rescues the recovery `code` — four things that must not move to add a
  language menu. The cookie is not `httpOnly`: it carries no authority, and
  `asLocale()` narrows anything else to `en`.
- **Data values are not labels.** A `status`, a `doc_type`, an `asks.reason`, a
  `FileState` — those stay as Postgres stores them, and the code carries a
  `labelKey` beside them. An unknown value prints RAW rather than a guessed
  translation: an unlisted status is a schema change, and inventing wording for
  it would hide that.
- **Thai content still has to render, and that is a separate thing.**
  `layout.tsx` keeps Sarabun's `thai` subset: every quoted clause, filename and
  citation snippet on screen comes out of a Thai government document. `<html
  lang>` now follows the reader's choice; a rendered Thai passage still carries
  its own `lang="th"` on the element, in both interface languages.
- **A quotation is never translated.** The answer-language picker on `/ask`
  changes the PROSE of an answer and nothing else — a quoted clause and a
  filename are reproduced exactly as they appear in the document. A translated
  quote could not be matched against the file on disk, and `cite.ts` would drop
  it anyway. The interface language and the answer language are two controls
  because they are two decisions.
- Dates and numbers format with `en-GB` in both languages. `฿` stays for
  `contract_value_thb`, which genuinely is baht — but never for a `*Usd` field.
- The rare legitimate Thai literal in `scripts/` or `mcp/` (the `hasThai`
  character class, the U+0E33 explanation, a corpus fixture) carries a
  `guard-allow:no-thai-in-ui` marker at the line saying which it is. The one in
  `src/` is `ask/AskForm.tsx`'s `WORDMARK_TH` — the product's own name, which no
  table holds and no language translates.

### Thai will fail silently if you get these wrong

1. **`Intl.Segmenter('th')`, and write `text_seg`.** Postgres has no Thai
   text-search configuration — an unsegmented Thai sentence becomes ONE lexeme
   and `ts_rank` returns 0 with no error. Segment the query with the **same**
   segmenter.
2. **NFC exactly once**, in the ingest worker, before chunking, offsets, hashing,
   embedding or storage. **NFKC is forbidden** — `ำ` (U+0E33) has a compatibility
   decomposition, so every NFKC pass shifts all following offsets. It presents as
   "the highlighter is slightly off" and drifts further with each `ำ`.
3. **Thai numerals `๐-๙` → `0-9`** in indexed and embedded text, on **both** the
   document and the query side. Preserve originals for display.
4. **`pg_trgm` cannot tell Thai tone marks apart.** Measured: `similarity('ค่า',
   'ค้า') = 1.0` — mai ek and mai tho hash into the same 3-byte bucket, and those
   are different words ("cost" vs "trade"). It *does* detect mark presence
   (`0.2` vs the stripped form). So `decisions_question_trgm` is a **fuzzy
   candidate index only** — never use trigram similarity for exact Thai
   matching. Also: `show_trgm` renders every multibyte trigram as `0x…`, so
   reading its output for literal marks always reports a false negative.
5. **Chunk on characters, not tokens.** The same Thai sentence is 71 tokens on
   `cl100k` and 31 on `o200k`. Never a splitter whose ladder ends in `''`.
6. **`<w:br/>` in a Thai run is a space-less JOIN**, not a paragraph break.
7. **Never** `/<w:t[^>]*>(.*?)<\/w:t>/` on DOCX — it matches `<w:tab/>` too and
   inflated one measured extraction 6×.
8. **Offsets via `Array.from()`**, not `String.length`. Assert
   `Array.from(text).length === char_length(text)` at ingest.
9. **Glyph corruption is per text run**, not per file. One PDF embeds up to eight
   subset fonts with different broken CMaps. Flag `quality_flag` and set
   `citable = false` — such chunks may inform an answer, never be quoted.

### The answer contract

The coverage gate runs **before** retrieval. A system that searches first and
checks second will always find a reason to answer.

Three states, never two:
- **Answered** — the documents state it. Verbatim Thai quote plus a resolvable anchor.
- **Silent** — relevant documents are indexed and do not address it.
- **Absent** — what would answer was never uploaded. Name the file.

Reporting *absence of a clause* as *absence of an obligation* is the worst output
this product can produce.

Every returned `document_index` is validated against the chunks actually
retrieved. **Unresolvable citations are dropped, not rendered.**

### Cost gates

Free: `.md`, `.html`, `.docx`, `.xlsx`, `.pptx`, code, email, **text-layer PDF
pages** (470 of 551 measured), manual entry. Upload without limit.

Paid, and gated: OCR on text-layer-**absent** pages only (**81/project measured,
78 after dedupe ≈ $0.78**), vision captioning after the free filter cascade
(~363 of 1,658). Both metered to `usage_ledger` with `idempotency_key`.
Ungated OCR measures **$5.51**, so the gate is worth ~7×.

**Never estimate cost from file size.** `Project_ DMCR MOU.docx` is 300 KB
holding 428 characters of text; 331 KB is embedded fonts.

---

## Never claim completion

Two different environments, and the rule differs.

**The deployed product has no execution environment.** Vercel has no filesystem
and no subprocess — the running agent cannot clone a repo, install dependencies,
build, or run a test suite. Everything it produces is a draft.

| Never write | Write instead |
|---|---|
| "Built the system" | "Drafted — not run, not tested" |
| "Fixed the bug" | "Proposed one approach; someone must run the tests" |
| "All tests pass" | "Wrote 12 test cases; none have been executed" |
| "Ready for production" | "Ready for review — not built, not deployed" |

**A RUNNER DOES NOT CHANGE THIS RULE. It changes who the sentence is about.**
`prompt/RUNNER.md` §7. When a runner has executed something, Karant may report
what it reported — naming the machine, the commit and the time — and may not
speak as though it had run anything itself.

| Never write | Write instead |
|---|---|
| "All tests pass" | "14 of 14 passed on runner `hq-01`, commit `a3f2c91`, 2026-08-07 — raw output attached" |
| "It works" | "The suite passed. Nobody has used it." |
| "Clause 4.2.1 is satisfied" | "TC-007, derived from clause 4.2.1, passed. Whether it tests the clause faithfully is a human judgement." |

Three things stay true after a runner exists, and every piece of copy has to
hold to them: **Karant still executes nothing**; it **cannot verify the runner
told the truth**; and a green suite proves those tests passed, **not that the
software is correct and not that the TOR is satisfied**. A runner makes that
last sentence easier to say carelessly, not harder.

**Development has one, so use it.** Never tick a box in `SPRINTS.md` from having
read the code — name the command and quote its output. A green tick nobody
verified is worse than an unticked box, because it stops anyone looking again.
And a check that cannot fail is not a check: break the thing on purpose, watch
it go red, put it back. Several checks in this repo reported confidently on
databases they were reading wrong.

Every generated `.md` and every completed run card carries:

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

**EXCEPT where Karant executed something, and then that banner is a lie.**
`local-build.ts` runs `npm install` and `npm run build` in Karant's own process,
so on such a run "not run" is ambiguous and "It cannot execute code" is false.
Measured on run `14cf1399`, 2026-08-09: the delivered archive carried
`build.log` at its root showing `next build` exit 0, **beside a README saying
nothing had been built by anybody**. The banner had not drifted — the product
changed underneath it, and `ai-draft-banner-verbatim` could not see it, because
this file and the constant still agreed with each other while both were wrong.

Those runs carry the second banner instead:

```
⚠ AI draft · not tested · not reviewed
Karant ran a build for this, on the machine Karant itself was running on — see
build.log for what it printed. Nobody has used it, no test suite exists, and a
build that exits 0 is not evidence the software is correct or that the request
was met.
```

It asserts **no outcome**, because a run can build several times before it is
packaged and can be packaged at the rework ceiling with a failing build. Any
wording claiming success would be false in both cases, and false in the
flattering direction.

**AND A THIRD, FOR A SURFACE LISTING MANY RUNS AT ONCE.** The two above are
about one run and are chosen by a fact about that run. The factory floor has no
such fact: it lists twenty runs, three of which Karant may have built. Neither
of the others can go there — the first asserts "It cannot execute code", false
the moment one row was built; the second says "for **this**" and "see
build.log", singular and pointing at a file a list page does not carry.

```
⚠ AI drafts · not tested · not reviewed
Each run below says what was done for it. Open one to see whether Karant
built anything for that run.
```

It makes no claim about execution in either direction, because any such claim
would be false for part of a mixed page — and on a list, unlike a card, nothing
tells the reader which rows it meant. What it does assert holds for every row
without exception. The alternative was carrying no banner at all, which
`CLAUDE.md` permits (a floor listing is neither a completed run card nor a
generated `.md`) and which is still wrong: that is the page shown to clients,
and removing its last caveat moves this product the one direction it must not
move.

All three blocks are pinned to `src/lib/ai/draft-banner.ts` character for
character by `npm run guards`.

---

## Commands

```bash
npm run build          # TypeScript strict, zero errors
npm run verify         # thai + zip + ingest + guards + typecheck + build + bundle
npm run env-check      # validate .env.local — shape, then live read-only probes
npm run db:push        # supabase db push — applies 0001 → 0038
npm run db:types       # regenerate src/lib/supabase/database.types.ts
npm run db:seed        # psql -f supabase/seed.sql — karant-stage ONLY
npm run db-checks      # 13 read-only checks against the live schema. 12 is 0071:
                       #   the rework CHECK's ceiling must equal MAX_EXECUTE_ITERATIONS,
                       #   and rework_laps_audit must hold SELECT and nothing else — an
                       #   append-only audit a person can INSERT into can be forged.
                       #   Both halves canaried against the live schema
                       # 11 is 0070:
                       #   every v2 run is a chain of ONE, and RUN_BUDGET_USD still
                       #   matches runs.budget_usd's live default. NO CHECK enforces
                       #   the first — two statements write the two rows, so a
                       #   constraint would refuse the run before its chain exists.
                       #   BOTH halves canaried, and the second caught the check
                       #   THROWING on its failure path rather than reporting
                       # 10 is 0069:
                       #   the CHECK names both machines AND no row contradicts its
                       #   gates — a 'factory' run with none, or a 'v2' run with some,
                       #   means a writer forgot the column and the default filed it
                       #   wrong. Canaried by flipping a real row
npm run clearance-checks # 14 · router-checks 13 · drain-resume-checks 13 — all live,
                       #   and all UNDOCUMENTED until 2026-08-06. Run them.
npm run ingest-checks  # 91 — extraction, classification, xlsx records
npm run gate-checks    # the coverage gate. The count is DATA-DEPENDENT — 31 static
                       #   plus 3 live checks per project in the target database,
                       #   so it grows as the stage corpus does. 37 on 2026-08-06.
npm run cite-checks    # 18 — citation validation, five drop reasons
npm run answer-checks  # 38 — the answer contract, vendor stubbed
npm run plan-checks    # 50 — the generated build and sprint plans
npm run export-checks  # 15 — provenance appendix, tamper detection
npm run messages-checks # 9 — en.json vs th.json: key parity BOTH ways, placeholders,
                       #   and check 2, which exists because 54 strings were added FLAT
                       #   ("chainsNew.title" at top level) and the suite reported 8
                       #   passed. t() splits on "." and walks the object, so every one
                       #   was UNREACHABLE and would have rendered as its own name in
                       #   both languages. The suite was blind because paths() flattens
                       #   the tree to dotted strings, so a flat key and a nested one
                       #   produce the SAME path and every other check compares paths
npm run inngest-canary # CHAINS.md Phase 1 question 4, and NOT YET FIRED AT CLOUD.
                       #   Fires N canary events at whatever environment
                       #   INNGEST_EVENT_KEY names. REFUSES when INNGEST_DEV is set —
                       #   that is the venue where the question already came back
                       #   UNANSWERABLE, and asking again there invites the same wrong
                       #   reading. It does NOT answer the question: the observation is
                       #   a human counting simultaneous Running rows in the dashboard,
                       #   because reading it out of an API means guessing at endpoints
npm run egress-canary  # cloudflare-runner.md §5, and NOT YET RUN IN A SANDBOX.
                       #   Vendor-neutral, node: built-ins only, meant to be copied
                       #   INTO a container. Refuses without --dns-domain; exits 2
                       #   rather than 0 when the evidence is indirect. A DNS
                       #   lookup has THREE outcomes — NXDOMAIN/NODATA mean a
                       #   resolver ANSWERED, so egress worked and only the lookup
                       #   failed. Collapsing that into "failed" reads a LEAK as a
                       #   clean denial, which is the defect its own self-test
                       #   caught on the first run
npm run rework-checks  # 9 — 0071 and 0072, BEHAVIOURAL and rolled back. Who may
                       #   change what a run may spend: owner yes, MANAGER NO (sees
                       #   every cost line, cannot move the multiplier), caged agent
                       #   no. 50 is REFUSED not clamped. `orgs` is still read-only,
                       #   which is why 0072 is a function. And the audit names the
                       #   CALLER under SECURITY DEFINER — asserted, not assumed.
                       #   The owner case runs FIRST, or every refusal is satisfied
                       #   by a function that refuses everything
npm run report-seed    # three chains, one per branch of the closing report, so the
                       #   screen can be LOOKED AT. `-- --clean` removes them. The
                       #   position is 1 rather than 2 on purpose: at 2 only three of
                       #   the four states render and `in_progress` is never seen
npm run chain-obligation-checks # 48 — station 0's paid half, pure. It proves the
                       #   REFUSAL, not the extraction: whether a model finds the four
                       #   obligations is a question about the model. FOUR CANARIES, and
                       #   two caught checks that could not fail — swapping NFC for NFKC
                       #   turned nothing red, because both sides normalise identically.
                       #   What NFKC really does was then MEASURED: it ACCEPTS a quote
                       #   that is not character-for-character in the request, loosening
                       #   the verbatim claim rather than breaking it
npm run org-checks     # 15 — the karant-org cookie narrowing (8 static, incl. a
                       #   canary) plus 0046 in the live schema (7)
npm run factory-checks # 27 — 0047, BEHAVIOURAL: a real senior, junior, agent and
                       #   stranger try to open a gate. Rolled back, always. Includes
                       #   the writes that silently did nothing until 0051 — it counts
                       #   rowCount, not just absence of error. Verified 27 on
                       #   2026-08-13; this entry read 22 and a duplicate read 27
npm run chain-plan-checks # 24 — station 0's arithmetic, PURE. The plan
                       #   validator (a line that cannot quote the request is
                       #   refused), the EXACT stop count, and the cost BOUND —
                       #   floor and ceiling, never averaged, carrying
                       #   `measured: false` so a caller cannot mistake a bound
                       #   for an observation
npm run chain-walk-checks # 36 — the walk's decision, PURE. No database, no
                       #   network, no money: `api/chains/walk` calls a model in
                       #   its loop, so chain-walk.ts holds the part that must not
                       #   be wrong and this drives it through every station of all
                       #   ten lines. It found that 29 decision points are only 27
                       #   STOPS — requirement_discovery and customer_support each
                       #   put two decisions on station 6 — and it asserts the fact
                       #   Phase 3 rests on: EVERY line's last model station is a
                       #   decision, so nothing runs after the final stop
npm run chain-checks   # 39 — 0062, 0064 and 0065, BEHAVIOURAL and rolled back. The trigger
                       #   fires on gate.opened/gate.reopened for a CHAINED run and on
                       #   nothing else — not segment.done, which the driver writes after
                       #   every station, and not a hand-driven /factory-v2 run. A CAGED
                       #   AGENT's gate event produces no pointer while still being
                       #   recorded: 0047's property restored, and it was MEASURED
                       #   exploitable before it was fixed. Both reaper directions are
                       #   canaried — a parked chain is left alone, a LOST enqueue is
                       #   recovered — because a reaper that never enqueues satisfies the
                       #   negative case on its own. AND THE TWO ARE COMPOSED: what
                       #   the trigger refuses, the reaper must not restore — they were
                       #   checked SEPARATELY at first, which is exactly how 0064's hole
                       #   survived a green suite
npm run gate-engine-checks # 32 — the factory's pure logic: object-key traversal,
                       #   input parsing, substitution, every assertion
npm run zip-checks     # 15 — the ZIP WRITER, read back by src/lib/ingest/zip.ts.
                       #   Thai paths, CRC-32 check value, refusals
npm run requirements-checks # 17 — clause -> requirement -> test attachment, and
                       #   0048. Generated tests NEVER land in test_cases
npm run repo-checks    # 51 — the folder a run hands over: deliverables at the ROOT,
                       #   README/.gitignore collisions keep BOTH sides, "how to run"
                       #   derived from the manifest rather than assumed, and what the
                       #   archive says about ITSELF — the banner follows whether
                       #   Karant actually built, read out of build.log
npm run buildability-checks # 73 — what reading generated code can prove. CANARIED
                       #   against run 7450ad44 in BOTH states: reports the repo that
                       #   failed `next build`, silent on the same repo three lines later
                       #   — and against 764fce10, which BUILT GREEN and rendered
                       #   unstyled, silent once the shadcn half a CLI writes is back
npm run bundle-checks  # 28 — multi-file output: path escape, dangling <script src>
                       #   NOTE: `runner-checks` was listed here TWICE, counted 31
                       #   and 20, and neither named a command that exists — the
                       #   suite was deleted with the runner on 2026-08-09. Both
                       #   entries removed 2026-08-13. RUNNER.md §0 is the record of
                       #   why, and cloudflare-runner.md §6 Phase 2 says it has to be
                       #   written again rather than un-skipped
npm run provenance-checks # 16 — 0061, BEHAVIOURAL and rolled back. Karant's own
                       #   output is never quotable; a client's document is untouched;
                       #   a banner in the LAST chunk still un-quotes the whole
                       #   document; and the trigger is disabled on purpose to prove
                       #   every other PASS was the trigger and not a column default
npm run connect-checks # 70 — MCP connections, join requests, the agent cage,
                       #   RLS policies, CROSS-TENANT isolation for both new tables,
                       #   and 0054's expiry: reason precedence, the column grants,
                       #   and a canary proving a FUTURE expiry is still honoured
npm run mcp-checks     # the MCP server, over stdio. Asserts the tool AND prompt
                       #   surfaces as SETS, that NO tool can start a run or open a
                       #   gate, that no prompt asks for one, and that the prompts
                       #   which ANSWER name the coverage gate first
npm run http-checks    # middleware + open-redirect — needs `npm run dev`
npm run rls-test       # 23 isolation invariants — DESTRUCTIVE, four interlocks
npm run mcp:inspect    # MCP Inspector, before wiring into any AI client
node tools/build-flow-doc.mjs prompt/karant-flow.src.html

# ---------------------------------------------------------------------------
# THE OTHER TWENTY-TWO SUITES. Named here because they were named NOWHERE.
# ---------------------------------------------------------------------------
# Counted 2026-08-21: `package.json` holds 50 `*-checks` scripts and CLAUDE.md
# mentioned 28. The remaining 22 were the same failure this file records against
# SPRINTS.md — "six migrations and seven check suites that SPRINTS.md had never
# heard of" — one level closer to home, and `v2-loop-checks` was among them
# while being extended to 29 checks the same week.
#
# One line each, taken from each script's own header rather than invented. They
# are not re-described at length above because most predate the Factory and
# their sprints already document them; what was missing was any way to learn
# they exist.
npm run thai-checks             # S0 · the Thai rules that need no database and no vendor
npm run corpus-checks           # S3 acceptance, against the LIVE INDEXED CORPUS
npm run spend-checks            # S4 · the spend cap tested as a CAP, not as a table that exists
npm run reaper-checks           # S4 · the reaper covers BOTH stages, with distinct reasons
npm run typed-checks            # S4 · typed test-case extraction
npm run cascade-checks          # S4 · the free CPU filter cascade
npm run provider-checks         # S4 · a provider adding sub-processors cannot be selected silently
npm run caption-checks          # S4 · vision captioning
npm run risk-checks             # S4 · typed risk-register extraction
npm run correction-checks       # S4 · typed correction / issue register extraction
npm run artifact-checks         # S4 · persisted extractor artifacts
npm run defect-checks           # S4 · typed defect extraction
npm run caption-run-checks      # S4 · the captioning stage: filter, gate, call, meter
npm run ocr-checks              # S4 · vision transcription of scan-only pages
npm run cache-checks            # S4 · the extraction cache
npm run page-gate-checks        # did the cost gate HOLD? pages BILLED reconciled against
                                #   pages that should have been
npm run search-isolation-checks # S5 box 10 — cross-CLIENT retrieval blocked server-side
npm run cropbox-checks          # page geometry: does what we STORED match what a viewer RENDERS?
npm run anchor-checks           # what a citation resolves to, and what a viewer may draw
npm run contamination-checks    # another client's material inside this upload
npm run v2-requirements-checks  # turning a typed request into traced obligations
npm run v2-loop-checks          # 29 — the Execute loop AND the rework ceiling. `canReworkAgain`
                                #   counts laps from gate.reopened EXCLUDING corrections, and the
                                #   canary fails if a free correction is ever billed as a paid lap
```

**`mcp/` has its own `node_modules`.** `cd mcp && npm install` — it is not
hoisted to the root, and without it the server dies on `Cannot find package
'@modelcontextprotocol/sdk'`. That was true for weeks while three S6 boxes were
recorded as "needs a human at a keyboard": nothing had ever run.

**Three variables, one letter apart, and none falls back to another.**

| variable | what it is | who uses it |
|---|---|---|
| `KARANT_MCP_TOKEN` | `krnt_v1.…` — a Karant connection issued on `/mcp`. Expires only if somebody SETS an expiry: `0054` made `expires_at` nullable and NULL means never. Revocable per connection either way | the MCP server |
| `KARANT_MCP_ACCESS_TOKEN` | a signed-in USER's `access_token` (a JWT, ~1 hour) | the MCP server, legacy path |
| `SUPABASE_ACCESS_TOKEN` | the Supabase CLI's management PAT, `sbp_…` | `db:types` · `db:push` |

The last two shared a name until 2026-08-04, so the MCP server could never
start — PostgREST answered `Expected 3 parts in JWT` six times a run.

**Prefer `KARANT_MCP_TOKEN`, and the reason is a failure mode rather than
convenience.** An expired `KARANT_MCP_ACCESS_TOKEN` used to be SILENT: the server
started, all seven tools listed, and every query returned NO ROWS because the
error was never checked. An AI client then told a person "this project has no
documents" about a corpus that is fully indexed — the same class of error as
reporting absence of a clause as absence of an obligation, arriving through a
different door. Measured 2026-08-06: 2,485 minutes dead, `mcp-checks` 6 of 10
failing, nothing anywhere saying why.

**THAT MECHANISM IS FIXED, AND THE PARAGRAPH ABOVE DESCRIBED IT IN THE PRESENT
TENSE UNTIL 2026-08-21.** `mcp/index.mjs` checks `error` on every call and
returns `fail()`, which sets `isError: true` and carries the message. Re-measured
against a token seventeen days expired: six tools answered `JWT expired` — loudly,
by name, in the tool result an AI client reads. The old text said "does not
error", which was the whole argument for preferring the other token, and it had
stopped being true.

**The preference stands on different ground now**, and the ground is better:
`KARANT_MCP_TOKEN` is REVOCABLE per connection, reports in on every refresh so
revocation reaches a machine nobody can walk over to, and FAILS CLOSED. A raw
user access token can do none of those and dies hourly regardless. "It fails
loudly" is a reason not to panic about the old one, not a reason to keep using
it.

A connection refreshes itself and reports in to Karant on every refresh, which
is what makes per-connection revocation reach a machine nobody can walk over to.
It FAILS CLOSED: a client that cannot reach Karant stops rather than running
unsupervised. 0039, 0041.

**A CLOUDFLARE TOKEN HAS TWO KINDS AND TWO VERIFY ENDPOINTS, AND ASKING THE
WRONG ONE ACCUSES A HEALTHY TOKEN.** Cloudflare issues USER-owned tokens (My
Profile → API Tokens) and ACCOUNT-owned tokens (Manage Account → Account API
Tokens, prefix `cfat_`). An account-owned token answers `401 · 1000 Invalid API
Token` at `/user/tokens/verify` however healthy it is — it is not a user
resource — and verifies at `/accounts/{id}/tokens/verify`, which answers *"This
API Token is valid and active"*.

`env-check` asked only the user endpoint, so it printed both of these at once:

```
FAIL  Cloudflare · token verify          1000 Invalid API Token
PASS  Cloudflare · Workers AI inference  @cf/baai/bge-m3 embedded · 1024 dims
```

Two probes, the SAME token string, disagreeing on screen — **and the weaker one
was believed.** The token was declared dead and a replacement was requested that
was never needed. The real fault was a missing Workers AI permission on a token
whose secret never changed, because **editing a token's permissions keeps its
string**: the fixed token ends in the same four characters as the "dead" one.
Measured 2026-08-21.

**WHEN TWO PROBES DISAGREE, BELIEVE THE ONE THAT DID THE WORK.** A token that has
just returned a 1024-dimension embedding is not invalid, whatever a metadata
endpoint says. `probeCloudflare()` asks the account endpoint first when an
account id exists, fails only when BOTH refuse, and names which kind answered —
so a reader shown `1000` knows the ENDPOINT was the question, not the token.

**And the catalogue read it replaced could not have caught any of this.** That
probe called `ai/models/search` and reported *"token can read the model
catalogue"* — a read that spends no Neurons, so it answers 200 while the daily
budget is exhausted and every real embedding is refused 429. It RUNS
`@cf/baai/bge-m3` now and asserts the vector WIDTH against `chunks.embedding`'s
`vector(1024)`, and a 429 reports *the token is VALID and the budget is spent*
rather than as a credential fault. Canaried in three directions — a working
credential, a bogus one, and the width assertion broken on purpose. The 429
branch is written and HAS NEVER FIRED, because the budget cannot be exhausted on
demand; it is not claimed as tested.

**`CLOUDFLARE_API_TOKEN` is the embedding provider's credential, so a bad one is
not only an ingest failure.** `retrieve.ts` embeds the QUERY, and `search_chunks`
takes a null embedding and runs lexical-only — so `/ask` keeps answering with its
dense leg missing against a Thai corpus. It is not silent only because
`embedError` is carried into the answer's provenance. A credential check that
reports the wrong verdict here does not stop the product; it degrades it quietly.

**`JWT_SECRET` must never be in `.env.local`.** A symmetric HS256 secret for
this project can mint `{"role":"service_role"}`, which carries `BYPASSRLS` and
turns off every policy including the agent cage — *a secret that mints the
banned key is worse than the banned key* (`src/lib/agent/session.ts`).
`env-check` fails if it appears.

**Supabase is hosted. No Docker, no local stack.** Not a preference — the
Supabase CLI's `gen types --db-url` and `db --local` both start containers, so
type generation goes through `SUPABASE_ACCESS_TOKEN` and the Management API.
**TWO projects, both `ap-southeast-1`:** `karant-stage` (development and the
isolation suite; disposable) · `karant-prod` (migrations only, never a reset).
Decided 2026-08-01. This file previously said three, with a dedicated
`karant-test`; that was cut deliberately, not forgotten. The consequence is that
the destructive suite runs against the same project development uses, which is
why the interlocks below were rewritten rather than merely renamed.

`DIRECT_URL` must be the **session pooler, port 5432**. The transaction pooler
on 6543 rejects `SET LOCAL ROLE`, which every policy test depends on — and it
fails looking like a policy bug, not a connection one.

**`npm run rls-test` deletes orgs. Four interlocks:**

1. not the transaction pooler
2. `KARANT_ALLOW_DESTRUCTIVE_TEST=1`
3. **never production** — refuses when the target ref equals
   `KARANT_PROD_PROJECT_REF`. **No override exists, on purpose.** Set that
   variable permanently in `.env.local`; the ref is not a secret, and it is the
   only guard here that cannot be argued with. Blank means the guard is off, and
   both the suite and `env-check` say so out loud
4. `KARANT_TEST_PROJECT_REF` must **equal** the target ref. Keep it and
   `KARANT_ALLOW_DESTRUCTIVE_TEST` **blank** in `.env.local` and pass them per
   command, so wiping a database stays a decision rather than an ambient setting

Interlock 4 used to accept any non-empty value, and interlock 3 used to grep the
connection string for `test`. **A Supabase pooler string carries the project REF
and never the project NAME** — measured — so that grep could not pass and its
advice ("name the project karant-test") could not have helped. Never infer the
target from the URL's text; compare refs.

---

## Working agreement

- **Plan before building.** Anything touching more than three files gets a
  written plan first.
- **Never mark a task complete without proving it works.** A checkbox ticked from
  reading the code is worse than an unticked box, because it stops anyone looking
  again.
- **When something is blocked or wrong, say so and stop.** A silent workaround
  here becomes a silent wrong answer in front of a client.
- **Cut stretch items, never acceptance criteria.** Each sprint names what to cut
  first. If that is not enough the sprint gets longer; the bar does not drop.
- **Correct the record out loud.** If a fact in `PHASE-1.md` or `SPRINTS.md`
  turns out to be wrong, fix the document in the same change — several errors in
  this spec survived because they were only ever mentioned in conversation.
