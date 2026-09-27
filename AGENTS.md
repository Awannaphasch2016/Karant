# Karant — operating instructions

A subscription SaaS giving a software house a persistent engineering knowledge
layer, scoped per client. Corpus is Thai government software-delivery documents.

**Every answer resolves to a page, clause or cell in a real file — or names the
file that is missing. That behaviour is not a feature. It is the product.**

---

## Read these, in this order

| File | What it is | When |
|---|---|---|
| `docs/spec/SPRINTS.md` | **Execution order.** Eleven sprints (S0–S10), acceptance criteria each | Start of any work session |
| `docs/spec/PHASE-1.md` | Reference spec — what to build and why each decision went that way | Before touching an area |
| `docs/diagrams/karant-flow.src.html` | The same thing as diagrams, including C4 at four levels. Built output is not tracked: `node tools/build-flow-doc.mjs docs/diagrams/karant-flow.src.html` | To orient |
| `docs/spec/FACTORY.md` | **START AT §17. §§1–16 DESCRIBE A DELETED MACHINE** — Factory V1, the eight-gate document machine, was CUT on 2026-08-30 (`2bfd2ac`), so §§1–16 — over 800 lines — are a dated record, not the product. §17 onward is Factory V2: eleven stations, stops rather than gates, the machine that still runs. Read §§1–16 only for the history behind a decision §17 inherited | Before touching `runs`, `asks`, `/agents` or anything multi-org |
| `docs/spec/RUNNER.md` | **DESIGN, NOT BUILT.** How Karant could learn whether generated code runs, without running it. Self-hosted runner; managed sandbox recorded and deferred | Before anyone proposes an execution environment |

`SPRINTS.md` tells you what is next. `PHASE-1.md` tells you why. Do not
re-derive a decision that is already written down — and do not overturn one
without saying so out loud.

**`runs.workflow_row` and `runs.current_function` were designed, encoded in
`0001`, wired to a UI chip and a dot ribbon, and never written down.** If you
find another decision in a `CHECK` constraint with no prose behind it, that is
the same failure — write it down rather than working around it. → docs/record/lessons.md#decisions-with-no-prose-behind-them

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
supabase/migrations/0088_restore_not_admin  A STATUS WORD IS A CONTRACT. 0083 renamed
                                       org_decide_join's refusal not_admin -> not_allowed while
                                       fixing its default role, and three callers read that
                                       word. `decideJoinRequest` had no case for the new one, so
                                       every PERMISSION refusal fell to `default` and told the
                                       person "that request no longer exists" — they would go
                                       looking for a deleted row while it sat in the queue.
                                       Found only because two connect-checks canaries went red.
                                       Restored rather than the callers updated, because
                                       org_add_member_by_email says not_admin for the same
                                       condition and keeping the rename left TWO words for one
                                       state. Renaming an RPC status has no compiler behind it
                                       and fails in the flattering direction
supabase/migrations/0086_org_invites  the OTHER half of 0084's asymmetric doors —
                                       inviting somebody who already works elsewhere. It is not
                                       an oracle because it NEVER LOOKS THE ADDRESS UP: the
                                       privacy property comes from the ABSENCE of a lookup, not
                                       from a matched pair of answers, which is the weaker
                                       construction 0045 kept having to repair. The token is
                                       NEVER in the database — the app sends sha256 only, and
                                       hashes before the wire so pgcrypto cannot put the
                                       plaintext in pg_stat_statements or a slow-query log. The
                                       inviter's clearance is re-checked AT ACCEPT TIME, because
                                       an invite outlives by 90 days the session that made it and
                                       a demoted admin's promise must stop being keepable.
                                       `owner` is refused outright. Header records a DESIGN THAT
                                       CHANGED BECAUSE A CHECK SAID NO: peek was granted to
                                       `anon` so the accept screen could name the organisation
                                       while signed out, 0011's lockdown revoked it on the next
                                       line with no allowlist, and the page now says what it is
                                       without saying whose — which reveals less anyway
supabase/migrations/0087_many_pending_and_removal  TWO THINGS, and the second one ADDS NO
                                       POLICY. Part 1: the pending-request index goes per
                                       (person, organisation) — but COALESCED, because org_id is
                                       NULL for an unmatched slug and (user_id, org_id) would
                                       restore 0045's accumulation bug where a typist reaches
                                       hundreds. Part 2: 0004 has let an OWNER remove another
                                       OWNER since August (50 <= 50) and nothing ever offered it
                                       — `shipped-unshipped`. The last owner needs no guard and
                                       the header proves why: removing an owner requires being
                                       one AND not being yourself, so it takes two and leaves
                                       one. `org_remove_member` exists for what a bare DELETE
                                       cannot do — name which clause refused, and withdraw the
                                       pending request that does NOT cascade
supabase/migrations/0085_context_injected  the event that makes #87 F8 DECIDABLE. An
                                       evaporated cross-line handoff and an unreadable note
                                       produced the SAME symptom and neither left a row, so
                                       trail 1's finding could not be diagnosed. Written per
                                       WALK, never per station. It RECORDS, it does not gate —
                                       nothing reads it to decide anything, which is why the
                                       call site ignores a failed write
supabase/migrations/0082_member_roles  ONE PERSON, SEVERAL ROLES (#169). A SECOND TABLE,
                                       not a second org_members row — 0001's primary key is
                                       inside the protected range AND four things break on a
                                       duplicate row: visible_project_ids' array_agg has no
                                       DISTINCT, whoami ties on its sort key (the bug 0046
                                       closed), the member list shows one human twice, and
                                       add-by-email answers already_member. A second role
                                       grants CAPABILITIES, never project VISIBILITY. Read
                                       the header for why admin carries min_rank 40
supabase/migrations/0060_decision_points  the vocabulary 0001 called seventeen and
                                       nobody ever wrote down. It is THIRTY-TWO as of
                                       2026-09-21 (was 29 when 0060 landed; the CHECK now
                                       lives in 0081_iso_documents_line.sql), as
                                       `<line>.<decision>`, and guards keeps it in
                                       step with v2-model.ts. THE NUMBER IS NOT THE POINT
                                       AND WILL DRIFT AGAIN — `decision-point-vocabulary`
                                       compares the code against the CHECK, so those two
                                       cannot disagree; only this sentence can, and on
                                       2026-09-21 it did. Read the guard, not this line.
                                       The SHAPE is stable and is what matters: every
                                       decision point is one of SIX types, each bound to
                                       the station that asks it —
                                         Scope      · interpret · what is being asked
                                         Assessment · evaluate  · how serious is it
                                         Direction  · decide    · which way
                                         Approach   · plan      · how, and when
                                         Accuracy   · verify    · is this right
                                         Approval   · confirm   · may this go
                                       The DISTRIBUTION is a finding about the product,
                                       not a tally: Direction 9 and Approval 10 are 19 of
                                       32, while Approach is 1. A person here chooses
                                       WHICH WAY and grants PERMISSION; almost nothing
                                       asks them HOW
src/lib/factory/local-build.ts         BOTH factories build in Karant's OWN process
                                       — V2 at station 9, the Factory at gate 5.
                                       Refused on Vercel, off outside development, and
                                       the refusal is REPORTED. No container, so it
                                       runs registry scripts as whoever started it.
                                       The runner it replaced is DELETED; RUNNER.md
                                       section 0 says why and what to restore
scripts/rls-test.mjs                   23 isolation invariants — 23/23, run 2026-08-06
scripts/guards.mjs                     the static guards six acceptance boxes promise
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
src/lib/factory/config.ts              rows · stations · gates. Copies of CHECKs — see 22
src/lib/factory/engine.ts              what opening each gate DOES. Gates 2 and 4 cost
src/lib/factory/assert.ts              what Validate can honestly claim. Read the nfc note
src/lib/factory/key.ts                 workflow-output keys. NOT in r2/sign.ts, so it is testable
src/lib/factory/v2-requirements.ts     an obligation quoted VERBATIM from the request,
                                       or dropped. There is no document behind a brief
src/lib/factory/buildability.ts        what can be known about generated code WITHOUT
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
src/lib/api/ctx.ts                     THE ONE DOOR — ADR-0006. Ctx for a cookie caller
                                       (actionCtx) and a bearer caller (apiCtx); every
                                       operation module takes it, so one function serves
                                       the browser and a script alike
src/app/api/v1/                        31 bearer routes over those modules. ONE middleware
                                       exclusion (api/v1); every route fails closed itself
src/lib/api/openapi/                   one fragment per feature, merged at /api/v1/openapi.json
src/lib/factory/v1-attach.ts · v1-build.ts   the document line, lifted out of a
                                       725-line action; v1-run.ts fell with the V1 cut (2bfd2ac) —
                                       725-line server action. Same functions, now callable
src/lib/answer/ask.ts · build-blueprint.ts · build-sprint-plan.ts · attachment.ts
src/lib/admin/members.ts · ai-models.ts · src/lib/mcp/connections.ts
src/lib/projects/ · src/lib/runs/stop.ts · src/lib/org/onboarding.ts
src/lib/workflow/attention.ts          ONE definition of "waiting on you" across both
                                       machines. Derived, never stored — see FACTORY.md §12
src/lib/workflow/thread.ts             a run's persisted rows → conversation turns. Pure,
                                       so a reopened tab shows exactly what was written
src/app/(app)/projects/[id]/           the workspace: Overview · Documents · Ask tabs (Overview
                                       replaced Workflows 2026-09-15; ?tab=workflows still lands),
                                       and workflows/[runId], the conversation. A single workflow
                                       is a CHAIN OF ONE underneath (plan[0].chosenByHand, status
                                       `running` forever) — drawn as a workflow, never as a chain
```

**A cast is a promise, not a check.** Never `as`-cast PostgREST rows; map the
columns, and let a live check compare what the function returns with what the
file reads. → docs/record/lessons.md#cast-is-a-promise

**A STATION THAT VERIFIES NOTHING IS WORSE THAN ONE THAT IS ABSENT.** An
interface that reports a check as done is worse than one that never offered it,
because the reader stops looking. → docs/record/lessons.md#station-that-verifies-nothing

**AND ONLY A FILE CAN SAY WHAT A FILE CONTAINS.** `buildability.ts` reads the
files rather than asking the model — and **an empty finding list is not "this
builds"**; every message there is a defect found, never a verdict. → docs/record/lessons.md#only-a-file-can-say-what-a-file-contains

**A LIBRARY SET UP BY A CLI ARRIVES HALF-BUILT, AND IT BUILDS GREEN.** A
shadcn project without `components.json`, the colour map and the `:root` tokens
is an open item (four rules in `buildability.ts`, gated on two signals, silent
under a palette plugin and on Tailwind 4) — and canary every rule against a
hand-fixed copy, because the first matcher had its own false positive. → docs/record/lessons.md#library-set-up-by-a-cli-arrives-half-built

**A BANNER DOES NOT HAVE TO DRIFT TO BECOME FALSE. THE PRODUCT CAN MOVE
UNDERNEATH IT.** Two banners, `AI_DRAFT_BANNER` and `AI_DRAFT_BANNER_BUILT`,
chosen per run from `build.log`; a station a PERSON rewrote says so instead. → docs/record/lessons.md#banner-does-not-have-to-drift-to-become-false

**A NON-CHECKING STATION MUST REPORT ABSENT, NOT ZERO.** Absent and clean are
different facts, and a shared return shape is where they get conflated. → docs/record/lessons.md#non-checking-station-reports-absent

**`--read-only` DENIES npm A WRITABLE HOME, AND IT PRESENTS AS A BROKEN
REPOSITORY.** Point `HOME` and `npm_config_cache` inside the tmpfs. And
**`npm run`'s listing must not be scraped to detect a script** — parse the
manifest; a green run that ran nothing is the worst answer a runner can give. → docs/record/lessons.md#read-only-denies-npm-a-writable-home

**A CHECK CANARY THAT UPDATES ZERO ROWS TESTS NOTHING.** Verify the canary
touched a row before believing what it says about the constraint. → docs/record/lessons.md#canary-that-updates-zero-rows

**If a task appears to require changing a policy in `0001`–`0038`, stop and
raise it.** Those encode decisions that took a full review to reach.

**A column-level `REVOKE` cannot subtract from a table-level `GRANT`.** Never
grant table-level SELECT on a table holding a secret — enumerate the readable
columns instead, so the secret is excluded by never being included. 0041. → docs/record/lessons.md#column-revoke-cannot-subtract

**An R2 object carries NO Content-Type unless you set one, and the default is
`application/xml`.** Set `response-content-type` and
`response-content-disposition` as SIGNED query parameters on the presigned GET;
`<a download>` is IGNORED for cross-origin URLs. `engine.ts` `downloadUrl()`. → docs/record/lessons.md#r2-object-carries-no-content-type

**Sanitise what the product DERIVES; validate what a person TYPED.** A rule
tightened on the input side breaks every name derived from data stored before
it. `toSafeStem()` in `src/lib/factory/key.ts`. → docs/record/lessons.md#sanitise-derived-validate-typed

**A GITIGNORED BUILD INPUT IS A DEPLOYMENT THAT DIFFERS FROM YOUR LAPTOP.**
`tools/mermaid.min.js` is derived in `prebuild` from a pinned version, `guards`
compares the three files that name the path, and the build EXECUTES the bundle
against DOM stubs — because the bundle's global is not visible from the rendered
page, and a wrong footer still draws charts, in the wrong colours. → docs/record/lessons.md#gitignored-build-input

**A PLACEHOLDER BEHIND A COPY BUTTON GETS PASTED.** Ask for the value and
substitute it, ABOVE the snippet rather than in a note under it. `clonePath` in
`McpPanel.tsx`. → docs/record/lessons.md#placeholder-behind-a-copy-button

**`@karant/mcp` HAS NEVER BEEN PUBLISHED, and every config on that page told
people to run it.** Until it is published the snippets point at a clone, and
`mcp/` needs its own `npm install` because it is not hoisted to the root. → docs/record/lessons.md#karant-mcp-has-never-been-published

**AND IT MUST NOT BE PUBLISHED PUBLICLY. KARANT IS PRIVATELY LICENSED.** When
it happens it is a private scoped package or a private registry.
`mcp/package.json` carries `"private": true` — and `npm publish --dry-run` does
NOT exercise that guard; the refusal lives in `libnpmpublish`, not npm's CLI. → docs/record/lessons.md#must-not-be-published-publicly

**Every export from a `"use server"` module must be an async function.**
`tsc` has nothing to say about it; shared constants go in a plain module
(`TTL_DAYS` lives in `src/lib/mcp/ttl.ts`, not in `mcp/actions.ts`). → docs/record/lessons.md#use-server-exports-must-be-async

**A throw inside a server action is a crash page, not a message.** Wrap the
work, return the message. And **`.maybeSingle()` ERRORS on two rows**, so it is
the wrong call on any table where a stage can legitimately write twice. → docs/record/lessons.md#throw-in-a-server-action-is-a-crash-page

**PostgREST reports a write RLS refused as a SUCCESS affecting zero rows.**
Check the error on every write — and a refused INSERT raises while a refused
DELETE returns zero rows, so count `rowCount` rather than asking "did it throw?". → docs/record/lessons.md#postgrest-reports-a-refused-write-as-success

**A `search_path = ''` function may not call a SQL helper that has no `SET`
clause of its own.** Give every NEW `LANGUAGE sql` helper a `SET` clause, or
accept that no `search_path = ''` function may call it. 0044's cost was
measured: +2.0% to +5.4% on RLS-filtered reads. → docs/record/lessons.md#empty-search_path-and-inlined-sql-helpers

**A test that connects through `DIRECT_URL` runs as `postgres`, which carries
`BYPASSRLS`.** `set_config('role','authenticated',true)` as well as the claims,
or the policy layer is unverified. → docs/record/lessons.md#direct_url-tests-run-as-postgres

**Any migration that creates a routine ends with `select
karant_lock_down_routines();`** — `ALTER DEFAULT PRIVILEGES … REVOKE EXECUTE ON
ROUTINES FROM PUBLIC` does not stop a new function carrying the built-in PUBLIC
EXECUTE grant on this database. Measured, twice, in `0011`'s header. `npm run
db-checks` check 7 fails if one is forgotten.

**"Reviewed" is not "runs".** Prefer evidence from a command over confidence
from a reading — of your own work most of all. → docs/record/lessons.md#reviewed-is-not-runs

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

### One door — ADR-0006, 2026-08-21

Every operation lives in a module under `src/lib/` that takes a `Ctx` and knows
nothing about who is calling. It has a bearer route under `src/app/api/v1/`.
A server action may exist only as a thin wrapper — build the ctx, call the
module, return — over such a module, and carries `// one-door: src/lib/<module>.ts`.
The three cookie-writers (`(auth)/actions.ts`, `locale-action.ts`,
`org-action.ts`) are the named exemption: only a page's own response can set a
first-party cookie. `npm run guards` `one-door` fails on a thick action, a
missing marker, or a module no route imports. Stated by Anak: an agent that
grows its own way in is the colleague who bypasses the team's interface.

The browser still calls the thin actions. That is allowed by the rule and is
not debt; re-pointing pages at `fetch()` was considered and not adopted.

### The interface has two languages. The corpus has one.

Three different things, and conflating any two breaks the third.

**Amended 2026-08-04.** The interface ships **EN and TH**, chosen by the
reader; a Thai string typed into a component is still a hard-coded label, and it
is still wrong. → docs/record/lessons.md#interface-amended-to-two-languages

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
`docs/spec/RUNNER.md` §7. When a runner has executed something, Karant may report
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

Every generated `.md` and every completed run card carries this, **verbatim** —
and so does any AI-written analysis handed to a person in any shape at all: a
`.docx`, a spreadsheet, an issue comment, a chat reply. **A paraphrased
disclaimer in the reader's own language is not this banner**, because a wording
chosen per deliverable is a wording that can be softened per deliverable:

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

**EXCEPT where Karant executed something, and then that banner is a lie.**
`local-build.ts` runs `npm install` and `npm run build` in Karant's own process,
so on such a run "not run" is ambiguous and "It cannot execute code" is false. → docs/record/lessons.md#banner-is-a-lie-where-karant-built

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
without exception.

All three blocks are pinned to `src/lib/ai/draft-banner.ts`
character for character by `npm run guards`.

---

## Commands

**Every `*-checks` script (and `guards`) ends with ONE line, printed by
`scripts/lib/summary.mjs`: `SUMMARY <name> <passed>/<total>`, plus `· <n> failed`
and `· <n> skipped` when non-zero; exit 1 iff failed > 0. A refusal (missing env,
an interlock) prints NO summary line. Grep stdout for `^SUMMARY `. Decided
2026-08-21; the per-suite comments below are history and keep their old counts.**

```bash
npm run build          # TypeScript strict, zero errors
npm run family  -- [X] # the FAMILY of one branch: ancestors above, every branch below,
                       #   --window 2 --hook is what the session-start hook prints as [family]
                       #   each with fork point (~ = merge-base, later than the true split once
                       #   a parent was merged), +ahead/-behind, and WHICH WORKTREE holds it —
                       #   two sessions can run in parallel only on branches that each have one
npm run verify         # thai + zip + ingest + guards + typecheck + build + bundle
npm run env-check      # validate .env.local — shape, then live read-only probes
npm run demo-preflight # the automated half of a demo dry-run: vendor credit, app up,
                       #   sign-in, demo-org data, the chain door, the demo-ops files.
                       #   Proves the MACHINERY ANSWERED, never that the demo lands;
                       #   run under doppler (ai-pilot/dev) with the dev server up
npm run db:push        # supabase db push — applies 0001 → 0038
npm run db:types       # regenerate src/lib/supabase/database.types.ts
npm run db:seed        # psql -f supabase/seed.sql — karant-stage ONLY
npm run db-checks      # 13 read-only checks against the live schema. Said 9 until
                       #   2026-08-31 — the count drifted as checks were added and
                       #   nothing compares this ledger's numbers to the suites
npm run clearance-checks # 6 · router-checks 13 · drain-resume-checks 13 — all live,
                       #   and all UNDOCUMENTED until 2026-08-06. Run them.
npm run ingest-checks  # 91 — extraction, classification, xlsx records
npm run gate-checks    # the coverage gate. The count is DATA-DEPENDENT — 55 static
                       #   plus 1 + 4 live checks per project in the target database,
                       #   so it grows as the stage corpus does. 37 on 2026-08-06;
                       #   76 on 2026-09-15 (5 projects). Holds ONE policy in three
                       #   places — 0017's `allowed` (read statically AND live, both
                       #   values of p_needs_commercial), GATE_POLICY in gate.ts, and
                       #   the copy that describes it, pinned. #18 shipped because the
                       #   live probe only ever asked the commercial half. CANARIED
npm run cite-checks    # 18 — citation validation, five drop reasons
npm run answer-checks  # 38 — the answer contract, vendor stubbed
npm run plan-checks    # 50 — the generated build and sprint plans
npm run export-checks  # 15 — provenance appendix, tamper detection
npm run messages-checks # 8 — en.json vs th.json: key parity BOTH ways, placeholders
npm run org-checks     # 15 — the karant-org cookie narrowing (8 static, incl. a
                       #   canary) plus 0046 in the live schema (7)
npm run factory-checks # 22 — 0047, BEHAVIOURAL: a real senior, junior, agent and
                       #   stranger try to open a gate. Rolled back, always
npm run gate-engine-checks # 32 — the factory's pure logic: object-key traversal,
                       #   input parsing, substitution, every assertion
npm run zip-checks     # 15 — the ZIP WRITER, read back by src/lib/ingest/zip.ts.
                       #   Thai paths, CRC-32 check value, refusals
npm run requirements-checks # 17 — clause -> requirement -> test attachment, and
                       #   0048. Generated tests NEVER land in test_cases
npm run attention-checks # 41 — attentionOf: all three waiting sources and their
                       #   negatives, both machines. CANARIED on the gate-8 rule
npm run thread-checks  # 30 — buildThread: ordering, every turn kind, a note-less
                       #   station still appears. CANARIED by dropping the sort
npm run documents-line-checks # 32 — a line that hands over DOCUMENTS (#87 F9), PURE.
                       #   Trail 1's documentation line shipped a Vite scaffold with a
                       #   WorkspaceHeader.tsx, because V2_BUNDLE_SYSTEM is a CONSTANT
                       #   opening "produces a REPOSITORY" and Execute was never told its
                       #   line. The line now picks its prompt (line-deliverable.ts, a map
                       #   SEPARATE from v2-model so dsl-parity is untouched; every line
                       #   named, none defaulted), and the handover is measured against
                       #   what the BRIEF named — never against the line's name, or a run
                       #   would owe documents nobody asked for. CANARIED three ways:
                       #   reverting documentation to repository, the pre-fix prompt, and
                       #   a loose any-word matcher. That last canary FAILED TO BITE at
                       #   first — the test case shared no words, so both matchers passed;
                       #   "integration alone is not integration and tests" is the case
                       #   that discriminates
npm run invite-checks  # 38 — 0086, BEHAVIOURAL and rolled back. Proves the DATABASE accepts
                       #   what src/lib/org/invites.ts produces (the hash is recomputed here
                       #   rather than imported), that the plaintext token appears nowhere, and
                       #   that token_hash left the column grant. CAUGHT A DESIGN ERROR ON ITS
                       #   FIRST RUN: peek was granted to `anon` and 0011's lockdown revoked it
                       #   on the next line, so the grant was dead and the page would have said
                       #   "not found" for a valid invitation. THE CANARY IS A PAIR — a
                       #   since-demoted inviter refused AND the same invite working once they
                       #   outrank it again — because either half alone passes an always-refuse
                       #   implementation. Canaried by making karant_clearance_of return 999:
                       #   36/38. What it CANNOT establish: that a link reaches a mailbox.
                       #   Karant sends no mail (#172) and the panel says so rather than
                       #   claiming delivery
npm run removal-checks # 25 — 0087, BEHAVIOURAL and rolled back. EVERY REMOVAL CASE IS ARRANGED
                       #   TWICE, against the raw DELETE (where 0004's policy decides) and
                       #   against org_remove_member (which is `security definer`, runs as
                       #   postgres, carries BYPASSRLS, and so the policy does NOT run for it —
                       #   its own three checks are the enforcement). The ladder therefore lives
                       #   in two places and can drift; a case passing one door and failing the
                       #   other IS the drift, and is the whole reason this suite is not shorter.
                       #   Canaried by restoring 0045's per-person index: 16/23. The coalesce
                       #   canary is the one that matters — without it unresolved requests
                       #   accumulate, which is the bug 0045 closed and the reason 0084 refused
                       #   to widen this index at all
npm run context-event-checks # 7 — 0085 / #87 F8, BEHAVIOURAL and rolled back. Two rows with
                       #   an IDENTICAL empty `stations_carried` must still be distinguishable:
                       #   empty + no `unreadable` means the previous line wrote nothing, empty
                       #   + a reason means it wrote and could not be fetched. That pair IS the
                       #   finding. The canary is a SECOND INSERT of a near-miss type, not a
                       #   read of pg_get_constraintdef — a check that reads the constraint text
                       #   passes against one recreated NOT VALID, and a canary touching zero
                       #   rows tests nothing. CANARIED by restoring the pre-0085 constraint:
                       #   2/7. What it CANNOT establish: that a real walk writes one — that
                       #   needs a paid walk, and the next trail is the test of it
npm run chain-blocks-checks # 26 — the two blocks appended to a chain request, PURE. A read
                       #   REGENERATES (baseRequest -> rebuild -> server appends fresh);
                       #   ten reads converge to the same bytes.
                       #   REPORTED FROM THE FORM 2026-09-11: "this step is blocking me
                       #   again and again". `stripRetrieved` cut from its marker to the
                       #   END of the text, on a comment's assumption that clarifications
                       #   come FIRST. They come second — the first read appends the
                       #   retrieved block before the questions can be answered — so every
                       #   press of "Read the request" DELETED the person's answers and
                       #   every line justification inside them. They re-added, the request
                       #   changed, the read went stale, the page said read it again: a
                       #   loop with no exit, costing a paid call per lap. CANARIED by
                       #   restoring the old one-line cut
npm run chain-fuse-checks # 25 — the chain's TWO fuses, PURE with a stubbed client.
                       #   SPEND (#87 F1/F11): trail 1 showed FOUR surfaces and THREE
                       #   numbers — ledger $0.8565 · run_chains.spend_usd $0.464 ·
                       #   summary $0.517. Both mistakes are pinned by a CANARY that
                       #   reproduces the wrong number: the per-outcome accumulator that
                       #   misses a station which billed then refused, and the .find()
                       #   that took ONE ledger row for a station Execute billed several
                       #   times. Spend is MAX(ledger, runs.spend_usd) because
                       #   usage_ledger needs clearance >= 30 and RLS FILTERS rather than
                       #   erroring — a ledger-only sum would read $0.00 for a low-
                       #   clearance caller and the ceiling would never blow. CANARIED.
                       #   ASK (#87 F7/F12): an OPEN ask STOPS the walk. Trail 1 ran
                       #   station 10 with ask e6c1df17 open and finished `done` over it.
                       #   The gate reads the asks TABLE, not runs.status (0056 lets a
                       #   loop raise its own ask, so the label lags the fact), and an
                       #   UNREADABLE read stops rather than reading as "nobody waiting".
                       #   It does NOT void the ask — 0003's `answer` policy needs
                       #   clearance >= ask_required_rank and a refused UPDATE returns
                       #   success affecting zero rows
npm run desk-checks    # 71 — the DESK, PURE: no Telegram, no network, no database.
                       #   Built 2026-09-21 after Anak asked "do you have a test for
                       #   this? If you don't, why not?" — the bot had been edited all
                       #   night with no oracle, so the only test harness was a person
                       #   taking screenshots at 2am. It does not check that a function
                       #   returns a string; it checks SURFACE COHERENCE — the couplings
                       #   that break silently when one end moves: a button whose
                       #   callback_data no handler reads, a handler for a control that
                       #   vanished, a room rendered with no walkthrough and no admission
                       #   of it, a room reporting CLEAN when its source was UNREADABLE,
                       #   a factory line swallowing a second decision at one station.
                       #   FOUND A REAL DEAD CONTROL on its first honest run: the Thai
                       #   Register button emitted `reg:start` and nothing handled it.
                       #   CRIED WOLF TWICE FIRST — v1 reported four dead controls of
                       #   which three were its own imprecision, v2 conflated the two
                       #   callback namespaces and called seven live controls dead. It
                       #   was tightened before being believed. CANARIED three ways: a
                       #   planted handler-less button, health() reporting UNKNOWN as
                       #   clean, and a re-statement blanking a description.
                       #   RUNS ON CI, not here — recon.yml's header says a thing and
                       #   the thing that checks it must not share a mortality span, and
                       #   this suite was authored, run and judged by one agent on one
                       #   box until that was noticed
npm run queue-checks   # 11 — the standing queue, PURE: rows on the record parsed
                       #   into items, ordered by THEORY OF CONSTRAINTS (weight = how
                       #   much work is blocked behind, transitively; ties break on age,
                       #   oldest first), aged past a threshold, resolved by a later row.
                       #   Built 2026-09-20 after a blocker was asked for FIVE times and
                       #   turned out never to have been real — the fixture for a
                       #   resolved item is that exact case. A dependency cycle
                       #   terminates rather than hanging the walk. The Lambda inlines
                       #   this logic (a zip carries no repo); this suite is the
                       #   authority if the two ever drift
npm run fleet-alarm-checks # 8 — the fleet alarm is BOUND to a declared subject set
                       #   (docs/agents/bodies.json), not derived from what it has
                       #   observed. It used to alarm on any actor that had ever
                       #   beaten, so a body could not be retired and a finished
                       #   ephemeral task alarmed forever: on 2026-09-20 the room
                       #   held two reds and NEITHER was a fault — EXP-003's Fargate
                       #   task self-terminated on purpose, and Daytona had been dead
                       #   four days with nothing to act on. Every fixture is drawn
                       #   from the fleet that day. Retiring a body REMOVES its check
                       #   rather than silencing it, and an UNDECLARED beating body is
                       #   reported, because binding must not become blindness.
                       #   CANARIED by removing the binding: 6/8, and the two that
                       #   fail are exactly the two false reds
npm run claim-check-checks # 10 — the SPAN rule as code, not a sentence. A claim that
                       #   says "end to end" must name BOTH ends on its own line; every
                       #   other span word ("proven", "verified", "it works") must carry
                       #   a boundary marker. Two fixtures per rule, a must-fail and a
                       #   must-pass, every must-fail drawn from real history rather than
                       #   invented — a170a2e's actual line, the v2 neighbour-line
                       #   regression, and the two phrases the never-claim-completion
                       #   table bans. TOOK THREE VERSIONS TO BITE: v1 passed its own
                       #   founding case because a latency satisfied "some boundary
                       #   nearby", and v2 passed because an unrelated arrow on the NEXT
                       #   line rescued the claim. CANARIED both ways — inert tool 6/10,
                       #   reverted own-line fix 9/10. It checks that both ends are
                       #   NAMED, never that they are the RIGHT ends
npm run notify-checks  # the Slack notify projection (#46/#54), PURE + STUBBED: an
                       #   attention TRANSITION → one Slack payload per change kind,
                       #   rendered through the real dictionary; the real poster
                       #   REFUSES-and-reports with no token AND touches no network;
                       #   a Slack reply maps to an asks UPDATE through the one door
                       #   (stubbed ctx). No live Slack — the bot token is Anak-only.
                       #   CANARIED: a still-waiting run produces no ping
npm run agent-evals    # 27 — the eval suite for the three agents in `.claude/agents/`
                       #   (builder · verifier · miner). SCORED AGAINST SAVED FIXTURES,
                       #   NOT AGAINST A LIVE AGENT, and the header says so on every run:
                       #   `claude plugin eval` is in EARLY ACCESS and refuses both to run
                       #   a suite and to scaffold one (measured 2026-09-21 — `init --bare`
                       #   prints "currently in early access" and writes nothing). The
                       #   cases are written in that harness's documented shape anyway
                       #   (case.yaml + prompt.md + graders/*.md) so the gate opening
                       #   costs no rewrite, and ONE CHECK PROBES THE REAL BINARY — the day
                       #   it stops refusing, this suite goes red rather than staying a
                       #   fixture runner quietly. What runs today: each case's
                       #   DETERMINISTIC graders (regex · tool_used) executed against two
                       #   saved responses — a pass fixture and a MUST-FAIL fixture that
                       #   READS WELL and violates the contract. The scored property is
                       #   INERTNESS: at least one grader must FAIL the must-fail fixture,
                       #   because a grader that passes everything is how a suite comes to
                       #   report 115/115 over five dead commands (2026-09-21). Every case
                       #   names a DATED INCIDENT from this repo in its meta.json — delete
                       #   one only after reading which failure it stands against. What it
                       #   CANNOT establish: whether an agent behaves this way, and whether
                       #   the judgement is right rather than the SHAPE — the 8 `llm`
                       #   graders carry that half and need a judge model, so they are
                       #   reported skipped, never passed. CANARIED four ways: a must-fail
                       #   fixture made to satisfy every grader (inertness went red), a
                       #   grader pattern replaced with `.` (case stayed green — which is
                       #   why the non-discriminating count is printed), `claude` off PATH
                       #   (SKIP, never PASS), and no cases (REFUSED, exit 3, no SUMMARY)
npm run org-visibility-checks # 28 — 0083 AND 0084, BEHAVIOURAL, rolled back. An organisation
                       #   chooses whether it can be FOUND; private withdraws LISTING, not
                       #   the door — somebody told the slug may still ask, which is how
                       #   0042 expected this to work. Publishing is the OWNER's, not
                       #   can_manage_permissions, because since 0082 that includes
                       #   project_manager and publishing the client's NAME is not a
                       #   personnel act. Closes the one-step oracle 0042 promised shut and
                       #   0045 twice found open: org_id left the column grant, so a real
                       #   slug and a nonsense one are indistinguishable again. TWO CANARIES
                       #   that only discriminate as a PAIR — private unreadable by a
                       #   stranger AND public readable — because either alone passes an
                       #   always-true or always-false policy. Canaried by widening org_read
                       #   to `using (true)`: 23/24. 0084 — A PERSON MAY JOIN SEVERAL
                       #   ORGANISATIONS: org_request_join's refusal was `user_id = v_uid`
                       #   with no org, so belonging anywhere refused you everywhere; it is
                       #   scoped now. The OTHER door stays shut on purpose — 0040 refuses a
                       #   cross-org address for TWO reasons and multi-org spent only the
                       #   second (whoami picking arbitrarily, fixed by 0046 + pickOrg); the
                       #   first stands, since separating its three answers tells anyone who
                       #   can guess an address where that person works. So multi-org happens
                       #   by ASKING, which also means nobody is put into another company's
                       #   organisation without consenting. Canarying 0084 CRASHES the suite
                       #   rather than reddening one line — the pre-0084 function throws
                       #   23505 on a second Join press, which is itself the bug 0083 fixed
npm run member-roles-checks # 20 — 0082, #169: ONE PERSON, SEVERAL ROLES.
                       #   BEHAVIOURAL and rolled back — it arranges the scenario in a
                       #   transaction against the LIVE schema, asks the database the same
                       #   questions the app asks, and rolls back. What must be true is a
                       #   property of karant_clearance, karant_can and four policies, so a
                       #   pure test would only prove the shape of some TypeScript. Sets the
                       #   role AND the claims — on DIRECT_URL a test connects as `postgres`,
                       #   which carries BYPASSRLS, and a policy check that forgets passes
                       #   for the wrong reason. Covers the ladder (owner 50 > admin 40 >
                       #   project_manager 30, all three able to manage people and
                       #   permissions) and the union both ways. Ends in five CANARIES, each
                       #   arranging the mistake the design exists to prevent: owner refused
                       #   as a secondary role, a non-member refused, an undefined role
                       #   refused, the same role twice refused, and project visibility NOT
                       #   doubling — the last is the property that made a second table the
                       #   right answer. The discriminating case is arranged on purpose: a
                       #   capability the PRIMARY role lacks, or the union test would pass
                       #   whether or not the union existed. admin's min_rank=40 pin proven
                       #   load-bearing by removing it: admin derives to 30 and collapses
                       #   into manager
npm run permission-checks # 21 — 0076-0080 BEHAVIOURAL: the role ladder DERIVED from a
                       #   table, grants enumerated, acknowledgement follows the
                       #   provider. Nordize's suite, merged up 2026-09-15
npm run daytona-build-checks # the DAYTONA VENUE — Phase 0 passed 2026-09-13: allowlisted
                       #   npm install 577ms; network_block_all refuses with EAI_AGAIN.
                       #   Nordize's suite + docs/spec/DAYTONA-RUNNER.md, merged up
npm run facts          # the justification graph, DERIVED from in-row names (gaps
                       #   verbs, eval-set sources) — never a second store. `dirty`
                       #   lists beliefs citing superseded facts (13 found on first
                       #   run, 2026-09-15, exit 1); `trace <id>` shows what a fact
                       #   stands on and its suspect closure. Record + prose docs NOT
                       #   yet projected — reported absent, never clean
npm run toc            # the standing queue, DERIVED at read time, never stored —
                       #   census (tracker + gaps via lane's rules + record claims)
                       #   -> one list, filtered per claimant (--for agent|human),
                       #   ordered: declared classification, then age. `toc claim <id>
                       #   --by <body>` APPENDS the claim to the shared record (seq'd,
                       #   idempotent), so grabbing an item is itself evidence and two
                       #   bodies cannot silently take the same one. Unreadable sources
                       #   print UNKNOWN, never zero. Round-tripped 2026-09-15: claim of
                       #   #144 landed seq 100 and left the queue on re-read
npm run canary-checks  # 6 — CALIBRATES scripts/canary.mjs against planted ground
                       #   truth: known positive, known negative, discrimination
                       #   (the inertness check), and 3-draw repeatability. Canaried
                       #   2026-09-14 by making the instrument inert: B and C went
                       #   red, and D PASSED — 3/3 agreement on a false verdict, so
                       #   trials measure STABILITY, never truth. Spends real engine
                       #   probes (KARANT_CANARY_ENGINE, default claude/haiku)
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
runner-checks          # DOES NOT EXIST as a command. Listed here twice until 2026-08-21 with two
                       #   different counts (20 and 31); no script in package.json, no file
                       #   under scripts/. The runner it would test was DELETED (RUNNER.md §0).
                       #   Left as a line so nobody re-adds the claim without adding the suite
npm run factory-checks # 27 — now includes the writes that silently did nothing
                       #   until 0051. Counts rowCount, not just absence of error
npm run provenance-checks # 16 — 0061, BEHAVIOURAL and rolled back. Karant's own
                       #   output is never quotable; a client's document is untouched;
                       #   a banner in the LAST chunk still un-quotes the whole
                       #   document; and the trigger is disabled on purpose to prove
                       #   every other PASS was the trigger and not a column default
npm run connect-checks # 70 — could not START from an unknown date until 2026-08-21:
                       #   three stray lines outside the env-loader IIFE (SyntaxError). The
                       #   count above was unverifiable the whole time. Fixed, 70/70 again
                       # — MCP connections, join requests, the agent cage,
                       #   RLS policies, CROSS-TENANT isolation for both new tables,
                       #   and 0054's expiry: reason precedence, the column grants,
                       #   and a canary proving a FUTURE expiry is still honoured
npm run mcp-checks     # the MCP server, over stdio. Asserts the tool AND prompt
                       #   surfaces as SETS, that NO tool can start a run or open a
                       #   gate, that no prompt asks for one, and that the prompts
                       #   which ANSWER name the coverage gate first
npm run http-checks    # 20 — middleware + open-redirect + the two PUBLIC pages a link lands on.
                       #   Needs `npm run dev`. THE ANCHOR IS THE <h1>, never a substring of the
                       #   page: the dictionary is serialised into the client provider, so EVERY
                       #   message key appears in the payload of EVERY page and a grep for one
                       #   branch's wording matches a page that rendered the other. Measured
                       #   twice — the `next` prop in 2026-08-04, the invite heading in 2026-09-24.
                       #   Covers where a stray auth `code` goes (the /reset-password default that
                       #   ate the signup confirmation) and /invite signed out, as a PAIR of URLs
                       #   because an always-one-branch page passes either alone. CANARIED by
                       #   breaking the middleware default (16/17) and by removing /invite from
                       #   PUBLIC_PATHS (17/20)
npm run rls-test       # 23 isolation invariants — DESTRUCTIVE, five interlocks
npm run mcp:inspect    # MCP Inspector, before wiring into any AI client
# ---- the rest of the suite ledger (union completed at the chain merge,
# 2026-08-28 — command-list-is-real now enforces that every *-checks script in
# package.json is named here; one line each, headers in the scripts say more)
npm run thai-checks             # S0 · the Thai rules that need no database and no vendor
npm run corpus-checks           # S3 acceptance, against the LIVE INDEXED CORPUS
npm run spend-checks            # S4 · the spend cap tested as a CAP, not as a table that exists
npm run reaper-checks           # S4 · the reaper covers BOTH stages, with distinct reasons
npm run typed-checks            # S4 · typed test-case extraction
npm run cascade-checks          # S4 · the free CPU filter cascade
npm run provider-checks         # S4 · a provider adding sub-processors cannot be selected silently
npm run caption-checks          # S4 · vision captioning rules
npm run caption-run-checks      # S4 · the caption run end to end
npm run ocr-checks              # S4 · OCR gating
npm run risk-checks             # risk extraction
npm run correction-checks       # corrections pipeline
npm run artifact-checks         # workflow artifacts
npm run defect-checks           # defect records
npm run cache-checks            # answer cache
npm run page-gate-checks        # per-page gating
npm run drain-resume-checks     # drain and resume
npm run search-isolation-checks # search stays inside the org
npm run router-checks           # model routing
npm run cropbox-checks          # PDF cropbox handling
npm run anchor-checks           # citation anchors
npm run contamination-checks    # cross-corpus contamination
npm run v2-requirements-checks  # clause → requirement extraction, V2 side
npm run v2-loop-checks          # Execute's loop arithmetic + the rework ceiling (0071)
npm run virtual-walk-checks     # #74 · the virtual station provider: flag resolution, the
                       #   planted-defect fixture in BOTH states against the REAL checker,
                       #   and (gated, KARANT_VIRTUAL_WALK=1) a full zero-spend walk
npm run dsl-parity-checks       # the DSL compiles to v2-model VERBATIM — 15, canaried
npm run dsl-org-checks          # 18 — the DSL's ORGANIZATION layer: roles, performers, RACI
                       #   parties, and INDEPENDENCE declared per decision. The first
                       #   version of that rule was inferred from the station graph and
                       #   its own dogfood refused it — responsible and accountable are
                       #   routinely one party. Canaried, and it proves compile() is
                       #   byte-identical for a line that declares roles
npm run chain-checks            # 0062/0064/0065, BEHAVIOURAL and rolled back
npm run chain-walk-checks       # the walk's decision, PURE — no database, no vendor
npm run chain-plan-checks       # station 0's arithmetic, PURE
npm run chain-obligation-checks # station 0's paid half — verbatim quotes or refusal
npm run rework-checks           # 0071/0072, BEHAVIOURAL and rolled back — who may set the ceiling
npm run line-checks             # the LINE channel, PURE + STUBBED: known-vector signature HMAC
                       #   (canaried by tampering one byte), event parsing, env-absent refusal
                       #   REPORTED not thrown, request shape against a stubbed fetch. Phase 1
                       #   sends NOTHING — the webhook route imports no send function
npm run telegram-checks         # 44 — the Telegram Mini App AND the /karantai command,
                       #   PURE: no bot, no network, no environment. The initData accept case is
                       #   a vector computed by OPENSSL, not by the code under test, because the
                       #   classic error (HMAC key and message swapped) makes a stable digest
                       #   that agrees with itself and never matches Telegram. The webhook
                       #   secret is a STRING COMPARE, not a signature — Telegram does not sign
                       #   the body. And webhook.ts is asserted to import nothing that can reach
                       #   the database: a channel is a room, so the bot replies with a BUTTON
                       #   and never with a run title. That import check ONCE COULD NOT FAIL —
                       #   a lost backslash made the pattern `froms+` — so it is a substring
                       #   test now, canaried by planting the string
npm run telegram:register       # setWebhook, once. Generates the 32-byte secret rather than
                       #   inviting somebody to think of a word, REFUSES to guess the origin,
                       #   and never prints the bot token — which is a path segment of every
                       #   Bot API URL and so the easiest credential here to leak into a log
npm run desk-live-checks # the desk's LIVE checks, kept separate from `desk-checks` on
                      #   purpose. Written 2026-09-21 after a verifier instrumented
                      #   desk-checks' own ok(): of 115 checks, 0 asserted a live
                      #   observable and 53 were regexes over its own source, and it
                      #   reported 115/115 at the moment the desk's only room had ceased
                      #   to exist. Every check here must touch the Telegram API, the
                      #   record or a running process, and it REFUSES rather than passes
                      #   when it cannot reach its subject. Needs TELEGRAM_BOT_TOKEN
npm run mind          # the MIND store on AWS S3 — `probe | ls | put | get | sync`. The mind
                      #   is what the agent-system knows about ITSELF (rulings, mistakes,
                      #   verdicts, audits, records); artifacts are a project's documents and
                      #   run outputs. THE SPLIT IS PHYSICAL AS OF 2026-09-21 and it was a
                      #   PREFIX before: the R2 ai-pilot/dev token is BUCKET-SCOPED and
                      #   returns 403 on ListBuckets and CreateBucket, so `mind/` had to live
                      #   inside karant-documents. Anak, 04:45 — "if R2 has a problem, just
                      #   use S3". The self-hosted-model/dev AWS keys (IAM user `anak`,
                      #   account 755283537543) DO list and DO create, so the mind is now
                      #   s3://karant-mind in ap-southeast-1 — public access blocked four
                      #   ways, VERSIONING ON so an overwrite is recoverable. R2 KEEPS THE
                      #   ARTIFACTS and holds no mind/ key. Six objects migrated ETag-verified
                      #   before any R2 delete. SigV4 is the same computation as
                      #   src/lib/r2/sign.ts; the canonical URI is encoded ONCE because this
                      #   is S3 — bedrock.ts double-encodes because it is NOT, and copying
                      #   that here is a 403 that reads like a bad secret. Run under
                      #   `doppler run -p self-hosted-model -c dev --`
npm run mind-live-checks # 23 — the mind store, EVERY CHECK OVER THE NETWORK, no regex over
                      #   its own source: a signed LIST, each synced file's remote ETag
                      #   against the local MD5, a PUT/GET/DELETE round trip, public access
                      #   blocked, the bucket holding NOTHING outside mind/, and versioning
                      #   OBSERVED rather than read off a setting — two PUTs to one key must
                      #   leave two recoverable versions. Check 7 asks R2 whether any mind/
                      #   key is left and is SKIPPED, never passed, when the R2 variables are
                      #   absent (stack both dopplers to run it). REFUSES (exit 3, no SUMMARY)
                      #   with no credentials AND on an unreachable bucket. CANARIED four ways
                      #   on 2026-09-21: the wrong-secret check made inert gave 22/23 · 1
                      #   failed; deleting gaps.jsonl gave 21/23 · 2 failed (and restoring it
                      #   by dropping the delete marker proved the versioning claim); no env
                      #   and a non-existent bucket both exited 3 with no summary line
npm run knowledge-index # RUN IT UNDER `doppler run -p ops -c dev --`, or it writes a
                      #   DEGRADED block: the record is unreachable without OPS_LOG_DB_URL, and
                      #   the derivation then replaces the rulings/mistakes/verdicts section with
                      #   "UNREADABLE from here". That is the honest output and it is still a
                      #   REGRESSION to commit — it reports absent, never zero, but it throws
                      #   away a block somebody else derived correctly. Nearly committed
                      #   2026-09-21; `guards` cannot catch it, because a degraded block matches
                      #   a fresh degraded derivation. DERIVES the "What is already known" block
                      #   in CLAUDE.md from the
                      #   record, docs/record/*.md, .claude/agents/*.md and package.json, and
                      #   writes it between TOC:BEGIN/TOC:END. NOT `npm run toc`, which is the
                      #   standing WORK QUEUE — this one answers what is already known, that
                      #   one what to do next. `guards`' `knowledge-index` rule fails when the
                      #   committed block drifts from a fresh derivation
node tools/build-flow-doc.mjs docs/diagrams/karant-flow.src.html
```

**Environment reaches every command above by either of two paths, and neither is
mandatory.** Each script that needs a file declares
`--env-file-if-exists=.env.local`: a file that exists loads exactly as it always
did, and a machine without one runs env-less and fails at its own validation
rather than dying at the flag before any code runs. That is what makes injection
possible at all.

```bash
npm run env-check                    # .env.local on this machine
doppler run -- npm run env-check     # Doppler delivers; no file needed
```

Project and config are chosen per machine with `doppler setup` and are **never**
baked into `package.json` — a hardcoded `doppler run` prefix would make Doppler
mandatory for everyone and break the file path, which is the same coordination
problem in mirror image. Real environment wins over the file per-variable, so
under `doppler run` a stale `.env.local` can only fill gaps, never override.

Everything below about what the environment may CONTAIN applies to a Doppler
config unchanged — `env-check` reads `process.env`, so it works identically
under either delivery. `SUPABASE_SERVICE_ROLE_KEY` and `JWT_SECRET` are as
banned from a Doppler config as from a file, and for the same reason: a config
that exists to be injected into the app is exactly where they must not be.

`engines.node` is `>=20.12.0` because that is the release
`--env-file-if-exists` arrived in; a lower floor would promise a Node where all
25 scripts fail with `bad option`. Measured 2026-08-28 on Node 26.5.1:
`--env-file` on a missing file prints `not found` and never reaches the script;
`--env-file-if-exists` warns and continues.

**`mcp/` has its own `node_modules`.** `cd mcp && npm install` — it is not
hoisted to the root, and without it the server dies on `Cannot find package
'@modelcontextprotocol/sdk'`. → docs/record/lessons.md#mcp-has-its-own-node_modules

**Three variables, one letter apart, and none falls back to another.**

| variable | what it is | who uses it |
|---|---|---|
| `KARANT_MCP_TOKEN` | `krnt_v1.…` — a Karant connection issued on `/mcp`. Does not expire | the MCP server |
| `KARANT_MCP_ACCESS_TOKEN` | a signed-in USER's `access_token` (a JWT, ~1 hour) | the MCP server, legacy path |
| `SUPABASE_ACCESS_TOKEN` | the Supabase CLI's management PAT, `sbp_…` | `db:types` · `db:push` |
→ docs/record/lessons.md#three-variables-one-letter-apart

**Prefer `KARANT_MCP_TOKEN`, and the reason is a failure mode rather than
convenience.** An expired `KARANT_MCP_ACCESS_TOKEN` does not error: the server
starts, every tool lists, and every query returns NO ROWS because RLS filters
them — absence of a clause reported as absence of an obligation, through a
different door. → docs/record/lessons.md#prefer-karant_mcp_token

A connection refreshes itself and reports in to Karant on every refresh, which
is what makes per-connection revocation reach a machine nobody can walk over to.
It FAILS CLOSED: a client that cannot reach Karant stops rather than running
unsupervised. 0039, 0041.

**`JWT_SECRET` must never be in `.env.local`.** A symmetric HS256 secret for
this project can mint `{"role":"service_role"}`, which carries `BYPASSRLS` and
turns off every policy including the agent cage — *a secret that mints the
banned key is worse than the banned key* (`src/lib/agent/session.ts`).
`env-check` fails if it appears.

**Supabase is hosted. No Docker, no local stack.** The Supabase CLI's `gen types
--db-url` and `db --local` both start containers, so type generation goes
through `SUPABASE_ACCESS_TOKEN` and the Management API. **TWO projects, both
`ap-southeast-1`:** `karant-stage` (development and the isolation suite;
disposable) · `karant-prod` (migrations only, never a reset). The destructive
suite runs against the same project development uses. → docs/record/lessons.md#two-supabase-projects-not-three

`DIRECT_URL` must be the **session pooler, port 5432**. The transaction pooler
on 6543 rejects `SET LOCAL ROLE`, which every policy test depends on — and it
fails looking like a policy bug, not a connection one.

**`npm run rls-test` deletes orgs. Five interlocks:**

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
5. **the census arms interlock 3** — added 2026-08-31, because 3 was dead.
   `KARANT_PROD_PROJECT_REF` cannot be set today: `karant-prod` does not exist,
   so the guard CLAUDE.md called unarguable was switched off and no value could
   arm it. Both `rls-test` and `env-check` now take a read-only project census
   (`GET /v1/projects` with the `sbp_` PAT) and **refuse when the account holds
   more than one project while the ref is blank**. One project and a blank ref
   passes, and says out loud that it becomes a refusal the moment there are two.
   A census that cannot be taken is reported **UNKNOWN and does not refuse** —
   refusing on "I could not look" makes an offline run impossible and gets
   routed around, which is how an interlock dies. The condition is the guard;
   the value was never the guard

**A Supabase pooler string carries the project REF and never the project
NAME** — measured. Never infer the target from the URL's text; compare refs. → docs/record/lessons.md#compare-refs-not-url-text

---

## Working agreement

- **Branches are two hops deep and wide at the leaves — `develop › anak_dev ›
  <stream>`.** Every stream is a sibling under `anak_dev`; none stacks on
  another. Need what another stream built? It merges up first, then
  `merge-parent` brings it down — one hop. `proto/<name>` is the exception:
  ephemeral, may hang off anything, its result lives in a PR. Stated 2026-08-21
  after a six-deep chain grew in one week; `new-branch.sh` refuses a third hop
  and `lineage`/`family` flag one.
- **Plan before building.** Anything touching more than three files gets a
  written plan first.
- **Never mark a task complete without proving it works.** A checkbox ticked from
  reading the code is worse than an unticked box, because it stops anyone looking
  again.
- **When something is blocked or wrong, say so and stop.** A silent workaround
  here becomes a silent wrong answer in front of a client.
- **Run `npm run lane` before stopping.** Added 2026-08-31, after I stopped with
  **115 items in the agent lane** and he had to ask why nothing was running. I
  had not judged the lane empty; I had *recalled* it empty, which is the same
  failure as an audit that scans for artifacts instead of walking the asks —
  **memory is not a queue.** A lane held in the head empties whenever attention
  moves, silently, and silently is indistinguishable from the work being done.
  Two corollaries, both learned the same afternoon: **waiting on my own
  subagents is not being blocked** — their work is in the agent lane, not his;
  and **a report is not a reason to stop.** The rule below says never stop
  without a report, and I had inverted it into never report without stopping.
- **Never stop without a report.** Stated by Anak 2026-08-31. There are exactly
  two reasons to stop: the work is finished, or a judgement is needed that only
  he can make. Both are reportable, so **a stop with no report is a third thing
  and it should not exist** — the cadence for reporting is the act of stopping
  itself, not a clock. What the report must carry differs by which stop it is:
  finished → what was done and what evidence says so; blocked → what is needed,
  from whom, and what is already prepared behind it. A report that says only
  "waiting on you" while agent-runnable work sits undone is the failure this
  rule exists against: **drive the agent-runnable queue toward zero, so that
  what remains in front of a person is only ever judgement.** Reports for a
  person to answer carry a handle — `preferences/report-handles.md`.
- **Cut stretch items, never acceptance criteria.** Each sprint names what to cut
  first. If that is not enough the sprint gets longer; the bar does not drop.
- **Correct the record out loud.** If a fact in `PHASE-1.md`, `SPRINTS.md` or a
  memory file turns out to be wrong, fix that document in the same session —
  several errors in this spec survived because they were only ever mentioned in
  conversation. Noting the contradiction in chat is not correcting it.

---

## Shared surfaces

These four are reached the same way from any harness: through the files named,
using whatever affordance the running harness provides. Where a harness offers
a shortcut for one of them, the shortcut is a convenience — the file is the
authority. Nothing in this section overrides the sections above; where a
harness's default workflow disagrees with `SPRINTS.md` or with anything in
**Non-negotiables**, this file wins and the disagreement gets said out loud
rather than resolved quietly.

### Issue tracker

Issues live in GitHub Issues on `Nordize/karant`, reached through the `gh` CLI.
Every agent-written issue or comment carries the AI-draft banner from **Never
claim completion**. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles under their own names — `needs-triage`,
`needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. Only `wontfix`
exists on the repo today; the other four are created on first use, which is
expected. See `docs/agents/triage-labels.md`.

### Where writing goes

`docs/agents/storage.md` — the age test (record · rule · procedure ·
preference · working note · tripwire) and the shelf each type lives on. Apply
it to a passage, a file or a folder, and log every run in
`docs/record/shelve-runs.md`. This file holds rules only; the dated story
behind a rule is in `docs/record/lessons.md`, and a new lesson is appended
there and pointed at from its rule, never written here in full.
Adopted 2026-08-21.

### Domain docs

Single-context — one `CONTEXT.md` and `docs/adr/` at the root, created
2026-08-12. `CONTEXT.md` holds the work-graph and collaboration vocabulary
(the product vocabulary stays in `PHASE-1.md` and `SPRINTS.md`, which it
supplements and never restates); `docs/adr/` opens with the substrate decision
and its seam. `docs/adr/0000-anthropic-direct-key.md` is an ADR in everything
but location — reconcile rather than duplicate if a later ADR touches model
access. See `docs/agents/domain.md`.

### Preferences

`preferences/` holds the user's durable taste — style, document shape,
ergonomics. Before producing a document, diagram, or page, check its index
(`preferences/README.md`) and apply any file covering that kind of work.
Presentation only: nothing there overrides this file. A new one is a file in
`preferences/`, added to that index.

<!-- TOC:BEGIN -->
## What is already known — DERIVED INDEX

*Generated by `npm run knowledge-index`. Do not hand-edit: `npm run guards`
(`knowledge-index`) fails when this block no longer matches a fresh derivation.*

#### The shared record — rulings, mistakes, verdicts (as of 2026-09-24)

Read with `doppler run -p ops -c dev -- node scripts/record.mjs read --json`.
Counts move every hour; the guard compares which kinds appear and how old this stamp is, never the numbers.

- **ruling** — 4 on the record
  - `ruling:isolate-concurrent-agents` · seq 811 · 2026-09-20 · anak — RULING (Anak, 2026-09-21 04:50): CONTAINER-USE PER SET OF AGENTS ON THE SAME TASK. Agents working concurrently
  - `ruling:lift-off-the-main-thread` · seq 788 · 2026-09-20 · anak — STANDING RULING (Anak, 2026-09-21 04:05): ANYTHING THAT CAN BE LIFTED OFF THE MAIN THREAD MUST BE. "Whatever y
  - `ruling:mechanize-or-admit` · seq 706 · 2026-09-20 · anak — RULING (Anak, 2026-09-21 01:01): TURN IT MECHANICAL. "So you do not forget it, because you cannot, because it 
- **mistake** — 26 on the record
  - `mistake:shipped-unshipped` · seq 947 · 2026-09-21 · agent — MISTAKE shipped-unshipped — a control existed in the code and never reached the user · model: UNKNOWN · what: 
  - `mistake:asserted-unchecked` · seq 946 · 2026-09-21 · agent — MISTAKE asserted-unchecked — stated something as fact when the check for it was available and not run · model:
  - `mistake:local-not-shared` · seq 940 · 2026-09-21 · agent — MISTAKE local-not-shared — wrote shared state to a file on one box · model: UNKNOWN · what: the mind synced a 
- **verdict** — 21 on the record
  - `verdict:false` · seq 851 · 2026-09-20 · ablation — VERDICT FALSE (user-facing) · claim: mechanical agent tasks are one class that a cheaper model handles identic
  - `verdict:confirmed` · seq 850 · 2026-09-20 · ablation — VERDICT CONFIRMED · claim: haiku matches opus exactly on a small deterministic extract-and-count task · observ
  - `verdict:unverifiable` · seq 845 · 2026-09-20 · self-audit — VERDICT UNVERIFIABLE (user-facing) · claim: a cheaper model performs mechanical agent tasks identically to Opu
#### The record — 113 dated documents under `docs/record/`

Each purpose below is the file's own first heading and lead sentence, never a summary written here.

- `docs/record/a2a-ecosystem-recon-2026-0917.md` — A2A ecosystem recon — 2026-09-17 — Researched 2026-09-17 via primary sources (official specs/repos/press) where available; secondary
- `docs/record/activegraph-scout-2026-0920.md` — ActiveGraph — scout — **Date** 2026-09-20 · **Raised by** Anak, supplying the URL after I failed to
- `docs/record/agent-ui-recon-2026-0920.md` — Agent-UI recon — what makes a UI good for DRIVING an agent, and what two such UIs differ on — **Record**, dated 2026-09-20.
- `docs/record/analogy-register.md` — The analogy register — the domains this repo reasons in — The glossary in `CONTEXT.md` reasons **word by word**:
- `docs/record/arch-views-scout-2026-0903.md` — Architecture-description viewpoints — reconnaissance pull, 2026-09-03 — Karant reads documents and proposes approaches.
- `docs/record/bench-recon-2026-0908.md` — Bench recon — the deferred concept candidates (Group C), 2026-09-08 — Ordered by Anak ("Implement Group A and B.
- `docs/record/benchmark-env-recon-2026-0916.md` — Recon: Agent behavior eval harnesses — 2026-09-16 — Karant reads documents and proposes approaches.
- `docs/record/bending-semantic-space.md` — Bending semantic space — Karant's own findings — *A running literature of what this harness has discovered about **managing,
- `docs/record/browser-control-recon-2026-0905.md` — RECON-PULL — browser control for the Karant harness: claude-chrome and the alternatives — **For** Anak · **Date** 2026-09-05 · **Feeds** Nordize/ka…
- `docs/record/card-types.md` — The card-type ledger — what the remote seat can and cannot absorb — Karant reads documents and proposes approaches.
- `docs/record/chrome-plugin-recon-2026-0908.md` — Recon: Claude for Chrome × Karant's CLI sessions — 2026-09-08 — Asked by Anak mid-demo:
- `docs/record/code-graph-recon-2026-0921.md` — Recon: code-graph / codebase-mapping tooling for coding agents — 2026-0921 — Karant reads documents and proposes approaches.
- `docs/record/concurrency-vocabulary-2026-0902.md` — Concurrency-control vocabulary for ChangeWork — 2026-09-02 — Reconnaissance pull for the sponsor's gate:
- `docs/record/context-layer-recon-2026-0917.md` — Context-layer recon — 2026-09-17 — Primary-sourced scan of vendors that ingest a corpus (repo or docs) and maintain a
- `docs/record/coordination-patterns-2026-0901.md` — Coordination patterns for standing mixed human–agent units — 2026-09-01 — A catalog for the sponsor's gate:
- `docs/record/coordination-patterns-literature-audit-2026-0903.md` — Literature-backing audit of the coordination-patterns catalog — 2026-09-03 — **Findings for discussion —
- `docs/record/daytona-runbook-2026-0901.md` — Daytona → Claude Remote Control runbook — 2026-09-01 — **Working note / procedure.** Goal:
- `docs/record/desk-verification-2026-0921.md` — Desk verification — independent probe, 2026-09-20/21 — **Verifier:** a separate agent that did not build the desk and did not read the
- `docs/record/dr-report-scope-2026-0905.md` — DR daily-report capability — scoping recon (NOT a build) — **Date:** 2026-09-05 · **For:** #124 (shape decision) / #117 (P'Top's DR bot request)
- `docs/record/event-model-diff-2026-0902.md` — Event-model diff — Karant vs Buzz, measured (2026-09-02) — The sponsor's comparison operation, executed:
- `docs/record/fact-graph-toolbox-recon-2026-0915.md` — Recon: rentable toolbox for the self-evolving fact graph — 2026-09-15 — Karant reads documents and proposes approaches.
- `docs/record/factory-v2-map.md` — FactoryV2.tsx — the map, and the move sequence — **A RECORD, dated 2026-08-31, against sha256
- `docs/record/false-open-sweep-2026-0906.md` — False-open sweep of the gap ledger — 2026-09-06 — Anti-entropy pass over `docs/record/gaps.jsonl`, aimed at the un-propagated-success
- `docs/record/harness-chat-ui-recon-2026-0905.md` — Harness chat-UI recon — the surface a seat-user types INTO (#135) — **Record**, dated 2026-09-05.
- `docs/record/harness-tips.md` — Harness tips — techniques that make this harness effective — *The corpus of the `harness-tips` unit (`.claude/skills/harness-tips/`).
- `docs/record/hft-issue7-sellable-analysis-2026-0907.md` — yuanta-quant/HFT issue #7 — flowchart + Sellable root-cause investigation — Karant reads documents and proposes approaches.
- `docs/record/hft-issues-draft-2026-0903.md` — Draft GitHub issues for yuanta-quant/HFT — REVIEW COPIES, not posted — Karant reads documents and proposes approaches.
- `docs/record/hft-project-understanding-2026-0903.md` — HFT project — durable understanding (yuanta-quant/HFT) — Karant reads documents and proposes approaches.
- `docs/record/hook-payloads.md` — The observed hook payload — what the harness actually sends — **Record.** Captured 2026-08-31 09:26 UTC on Claude Code, by
- `docs/record/hosted-venue-scout-2026-0902.md` — Hosted-venue scout — can the sponsor BUY the Buzz venue? — **Record**, dated 2026-09-02.
- `docs/record/infra-toolbox-recon-2026-0912.md` — Infrastructure toolbox recon — build vs rent, scored against the invariants — 2026-09-12 · ordered by Anak ("recon pull on toolbox...
- `docs/record/intake-bridge-recon-2026-0906.md` — Intake-bridge recon — Google Drive vs Notion for out-of-band document hand-off (#135) — **Record**, dated 2026-09-06.
- `docs/record/issue-18-diagnosis.md` — Issue #18 — diagnosis — **Dated** 2026-08-31 · branch `anak_dev_ui` @ `b34b4f6` · target
- `docs/record/jo-super-prompt-finsight-2026-0908.md` — Super prompt ตัวอย่างจากพี่โจ้ (racing-Jo) — WWP AI FinSight — **Contributed:** 2026-09-08, via seat racing-Jo (driver:
- `docs/record/judgment-scales-2026-0902.md` — Binary vs continuum scales for agent value-judgments — a literature survey — *Record · 2026-09-02 · reconnaissance pull, web read-only · sponsor's …
- `docs/record/ladder-run-2026-0901.md` — Ladder run · 2026-09-01 · the first ladder-specialist pass — An analyst's record, not a builder's.
- `docs/record/lens-runs.md` — Lens runs — append only — One entry per `/work-graph lens` invocation.
- `docs/record/lessons.md` — Lessons — the record behind CLAUDE.md's rules — This file is APPEND-ONLY and dated.
- `docs/record/loop-engineering-alignment-2026-0916.md` — Our loops vs "loop engineering" — convergence audit — 2026-09-16 — Karant reads documents and proposes approaches.
- `docs/record/maturity-ladders.md` — Maturity ladders — the theory, and the foundation for a maturity-ladder agent — *Synthesised 2026-09-03 with Anak, from the many ladders named acro…
- `docs/record/mcp-ui-recon-2026-0905.md` — MCP-UI recon — servers that serve INTERACTIVE UI, and whether Karant should (#135 delta) — **Record**, dated 2026-09-05.
- `docs/record/mistake-corpus-2026-0921.md` — Mistake corpus — 148 user corrections, 2026-08-20 → 2026-09-20 — Mined 2026-09-21 from `/home/codespace/.claude/projects/-workspaces-karant/*.jsonl`.
- `docs/record/mistake-corpus-verification-2026-0921.md` — Verification of the mistake corpus — all 148 incidents — Subject:
- `docs/record/notebooklm-ecosystem-recon-2026-0912.md` — NotebookLM-equivalent ecosystem — recon — **2026-09-12 (UTC; 2026-09-13 BKK).** Asked by Anak after a NotebookLM route was
- `docs/record/out-of-band-nordize-2026-0904.md` — Out-of-band voice message — Nordize (Panupong Wongsupa) → Anak, 2026-09-04 — **Captured in-band on Anak's instruction ("out of band conversation —
- `docs/record/out-of-band-robert-2026-0904.md` — Out-of-band chat — Robert Grant → Anak, 2026-09-04 — **Captured in-band on Anak's instruction ("out of band conversation with Robert
- `docs/record/oz-research-2026-0902.md` — OZ research — identification and assessment against the Buzz frame — **Record**, dated 2026-09-02.
- `docs/record/phantom-roster-2026-0901.md` — Phantom member roster — mocked addresses, 2026-09-01 — **Record.** The sponsor mocked these six addresses ("when it is required, I
- `docs/record/pr-review-rent-recon-2026-0915.md` — Recon: rented PR review as a falsifiable gate — Greptile · CodeRabbit · Macroscope — 2026-09-15 — Karant reads documents and proposes approaches.
- `docs/record/presentation-tooling-2026-0902.md` — Presentation-creation automation — reconnaissance pull, 2026-09-02 — Web-only, read-only research.
- `docs/record/protocol-map-2026-0906.md` — Protocol-adoption map — 2026-09-06 — Web recon for the capability/execution-spec doctrine:
- `docs/record/ptop-corpus-clean-2026-0907.md` — P'Top Gemini DR log — cleaning and assessment, 2026-09-07 — Task P2b.
- `docs/record/race-index-2026-0831.md` — Race index — the first async stint, 2026-08-31 → 09-01 — **Record.** One page of pointers so the sponsor can audit this race manually
- `docs/record/reachglobal-research-2026-0906.md` — Meta-ads campaign-management innovation scan — September 2026 — Desk scan of public sources, compiled 2026-09-06.
- `docs/record/reading-position.md` — Where Anak paused — **Record.** Updated whenever he stops mid-report.
- `docs/record/recon-community-activation-2026-0904.md` — RECON-PULL — scheduling tools, and what actually moves a lurker — Karant reads documents and proposes approaches.
- `docs/record/recon-computer-use-2026-0904.md` — RECON-PULL — computer use for Karant: where it earns its place, and what to read — **For** Anak · **Date** 2026-09-04 · **Feeds** Nordize/karant#11…
- `docs/record/recon-cross-session-comms-2026-0904.md` — Recon-pull — cross-session / agent-to-agent comms (2026-09-04) — Karant reads documents and proposes approaches.
- `docs/record/recon-identity-equivalence-2026-0904.md` — RECON — identity equivalence & metacognition, Anak's prior work (2026-09-04) — **Goal.** Recover what Anak already built on a *metacognition layer …
- `docs/record/recon-leaderboard-rewards-2026-0904.md` — RECON-PULL — leaderboards that motivate, and whether a chain earns its keep — Karant reads documents and proposes approaches.
- `docs/record/recon-messaging-channels-2026-0904.md` — RECON-PULL — four messaging channels for the Karant agent, easiest first — **For** Anak · **Date** 2026-09-04 · **Feeds** Nordize/karant#122 · **Ki…
- `docs/record/recon-messaging-line-source-2026-0904.md` — LINE (Official Account + Messaging API) as an agent-messaging channel — **Record**, dated 2026-09-04.
- `docs/record/recon-messaging-whatsapp-source-2026-0904.md` — WhatsApp as a messaging channel for an autonomous coding agent — Research date / access date for all sources below:
- `docs/record/recon-mobile-decision-surface-2026-0904.md` — RECON-PULL — the agent→human decision/approval surface on mobile — **For** Anak · **Date** 2026-09-04 · **Kind** territory scan (what the toolbox
- `docs/record/recon-survey-tools-2026-0904.md` — Survey / form tooling for the 6-seat harness debrief — **Record**, dated **2026-09-04**.
- `docs/record/refactor-targets.md` — Refactor targets — the evidence, and what was ruled on it — **This is a RECORD, not a procedure** (`docs/agents/storage.md`).
- `docs/record/report-handles.md` — Report handles — the registry — One line per published report, minted under
- `docs/record/rnd-budget-recon-2026-0920.md` — R&D budget recon — 2026-09-20 — **Question**:
- `docs/record/robert-problems-readiness-2026-0907.md` — Live-session readiness: 6 workflow problems (Meta-ads agency founder) — Prep for a ~1-hour live working session where the client picks ONE problem to
- `docs/record/room-ui-recon-2026-0905.md` — Room-UI recon — embeddable stacks for room-per-scope (#134) — **Record**, dated 2026-09-05.
- `docs/record/s2l-bench-2026-0907.md` — S2L bench trial — Andres Povis's Retell/Gmail APM outbound caller — Date:
- `docs/record/sandbox-recon-2026-0907.md` — Sandbox recon — Act-0 twin runs (2026-09-07) — Standing SANDBOX capability for dropping an external client's codebase into an
- `docs/record/scope-thesis-2026-0911.md` — The expanded scope — Anak's thesis, as told to Nordize (2026-09-11) — SOURCE:
- `docs/record/scouting-agent-behaviour-2026-0917.md` — Scouting: agent behaviour, interfaces & knowledge work — 2026-09-17 — Four conference talks, read in full, scouted as one cluster against the
- `docs/record/scouting-aie-talks-2026-0917.md` — Scouting report — AI Engineer conference talks, nine videos Anak flagged — Dated 2026-09-16.
- `docs/record/scouting-backlog-A-2026-0917.md` — Scouting backlog A — 2026-09-17 — Six transcripts, against ~85 already-scouted talks in the eleven files at
- `docs/record/scouting-jasonliu-workshop-2026-0917.md` — Scouting: "Full Workshop: Setting Yourself Up for Success" — 2026-09-17 — Source:
- `docs/record/scouting-memory-2026-0917.md` — Scouting: memory systems, motion-graphics skill, DuckDB — 2026-09-17 — Three transcripts.
- `docs/record/scouting-mixed-2026-0917.md` — Scouting — mixed batch, 2026-09-17 — Five transcripts, five different kinds of source.
- `docs/record/scouting-protocols-measurement-2026-0917.md` — Scouting: agent protocols & measurement — 2026-09-17 — Sourced from four World's Fair talk transcripts (verbatim/paraphrase, no
- `docs/record/scouting-retrieval-2026-0917.md` — Scouting: search & retrieval for agents — five-talk cluster — 2026-09-17.
- `docs/record/scouting-taste-deliverables-2026-0917.md` — Scouting: taste, design & deliverable production — 2026-09-17 — Five transcripts read as one cluster, from `/tmp/claude-1000/-workspaces-karant/tra…
- `docs/record/scouting-tools-2026-0917.md` — Scouting run — YouTube tool-review corpus, 2026-09-17 — Potential-spotting, not lesson extraction.
- `docs/record/scouting-tsaiconf-2026-0917.md` — Scouting: TypeScript/Mastra AI conference — 10 talks, 2026-09-17 — Checked against today's eight scouting files (-aie-talks, -retrieval,
- `docs/record/scouting-workflows-A-2026-0917.md` — Scouting: agentic-engineering workflows — batch A (2026-09-17) — Source:
- `docs/record/scouting-workflows-B-2026-0917.md` — Scouting workflows — batch B (2026-09-17) — Five David Ondrej-channel interviews.
- `docs/record/scraping-toolbox-recon-2026-0915.md` — Recon: bot-blocked public data — the scraping toolbox — 2026-09-15 — Karant reads documents and proposes approaches.
- `docs/record/seat-style-profiles-2026-0908.md` — Seat-style profiles — prompting-style analysis of real users, 2026-09-08 — Ordered by Anak ("characterize style of prompting of each user...
- `docs/record/seatworthiness-battery-v1.md` — Seatworthiness battery — v1 draft — "seatworthiness" is liked (2026-09-06) but not minted —
- `docs/record/second-engine-transposition-2026-0914.md` — Second engine: what transposed and what did not — 2026-09-14 — Codex CLI 0.154.0 (`gpt-6-astra`) logged in by Anak.
- `docs/record/semantic-space-analysis-2026-0906.md` — Morning briefing — the semantic space, open gaps — **For Anak, first thing 2026-09-06.
- `docs/record/semantic-space-loose-threads-2026-0906.md` — Semantic-space loose threads — transcript reconnaissance, 2026-09-06 — Mined from the raw session transcripts under
- `docs/record/session-capability-gaps-2026-0916.md` — Session capability gaps — MAPE-K Monitor pass 1 (2026-09-16) — The Acquire loop's Monitor stage (cn-10):
- `docs/record/session-regression-audit-2026-0921.md` — Session regression audit — 2026-09-20/21 — Karant reads documents and proposes approaches.
- `docs/record/settings-sync-recon-2026-0921.md` — Settings sync across multiple Claude instances — recon, 2026-09-21 — **Question**, asked by Anak 2026-09-21:
- `docs/record/shelve-runs.md` — Shelving runs — the reference log — APPEND-ONLY and dated.
- `docs/record/slack-agent-rooms-2026-0902.md` — Slack agent rooms — identification and substrate-vs-UI assessment — **Record**, dated 2026-09-02.
- `docs/record/software-factory-deep-pull-2026-0915.md` — Deep pull: the two public software factories — 2026-09-15 — Karant reads documents and proposes approaches.
- `docs/record/software-factory-recon-2026-0915.md` — Recon: rasmic/software-factory — 2026-09-15 — Karant reads documents and proposes approaches.
- `docs/record/speed-to-lead-mapping-2026-0907.md` — speedtolead — Andres Povis's outbound caller, mapped onto the eleven-station line model — Date:
- `docs/record/standing-cadences.md` — Standing-live cadences — the roster (classified 2026-09-07) — The standing-live class (gap 2124f4) applied to CADENCES:
- `docs/record/standing-unit-ladder-2026-0906.md` — The standing-unit maturity ladder — task force → institution — *Synthesised 2026-09-06 on `anak_dev_ui`, by reconnaissance-pull over the gap
- `docs/record/stint-index-2026-0902.md` — Stint index — the Yuanta sprint, 2026-09-01 → 09-02 — **Record.** Addresses for the next context session.
- `docs/record/telegram-e2e-recon-2026-0915.md` — Recon: Playwright-for-Telegram — testing the bot UI without a human — 2026-09-15 — Karant reads documents and proposes approaches.
- `docs/record/telegram-recon-2026-0906.md` — Telegram recon — a multi-agent control pane & decision surface (#135) — **Record**, dated 2026-09-06.
- `docs/record/token-economy-recon-2026-0917.md` — Token economy for premium Claude: keeping Fable as daily driver — **Date:** 2026-09-17
- `docs/record/transcript-api-screen-2026-0915.md` — Screen: YouTube transcript API — the video-in source adapter — 2026-09-15 — Karant reads documents and proposes approaches.
- `docs/record/typesafe-smart-software-recon-2026-0920.md` — TypeSafe "smart software" recon — 2026-09-20 — **Question**:
- `docs/record/ui-consolidation-plan-2026-0901.md` — UI consolidation (#91) — state and remaining plan, 2026-09-01 — A dated record:
- `docs/record/ui-shell-scout-2026-0903.md` — UI-shell scout — impressive open-source panes Karant could skin or steal from — Dated record, 2026-09-03.
- `docs/record/venue-ui-scout-2026-0902.md` — Venue UI scout — a vendor UI to piggyback — **Record**, dated 2026-09-02.
- `docs/record/vercel-marketplace-screen-2026-0916.md` — Screen: the Vercel Marketplace catalog (33 offerings) — 2026-09-16 — Karant reads documents and proposes approaches.
- `docs/record/video-qa-recon-2026-0907.md` — Video corpus Q&A — screen-level recon (2026-09-07) — Goal:
#### The agents — 4 under `.claude/agents/`

- **builder** (`.claude/agents/builder.md`) — Implements a change and MUST leave behind a live check for it. Use for any build that produces a surface a person will touch — a UI, a command, a control, a notification path. I…
- **miner** (`.claude/agents/miner.md`) — Mines the whole conversation corpus for moments the user corrected the agent, and emits them as a timestamped, classed sequence for statistical analysis. Use to build or extend …
- **recon** (`.claude/agents/recon.md`) — Investigate a question against primary sources and land the findings as a repo file. Use for any reconnaissance — a vocabulary, a vendor landscape, a standard, a technique — whe…
- **verifier** (`.claude/agents/verifier.md`) — Independently checks claims made by another agent, by observation rather than by reading its source. Use after any build, before believing any "it works", and whenever a claim i…
#### The suites — 75 `*-checks` scripts in package.json

Derived from package.json, so this list cannot claim a suite that does not exist — which `runner-checks` did for weeks.
2 of them are LIVE suites that must reach a real subject and refuse rather than pass: `desk-live-checks`, `mind-live-checks`.

`anchor-checks` · `answer-checks` · `artifact-checks` · `attention-checks` · `buildability-checks` · `bundle-checks` · `cache-checks` · `canary-checks` · `caption-checks` · `caption-run-checks` · `cascade-checks` · `chain-blocks-checks` · `chain-checks` · `chain-fuse-checks` · `chain-obligation-checks` · `chain-plan-checks` · `chain-walk-checks` · `cite-checks` · `claim-check-checks` · `clearance-checks` · `connect-checks` · `contamination-checks` · `context-event-checks` · `corpus-checks` · `correction-checks` · `cropbox-checks` · `daytona-build-checks` · `db-checks` · `defect-checks` · `desk-checks` · `desk-live-checks` · `documents-line-checks` · `drain-resume-checks` · `dsl-org-checks` · `dsl-parity-checks` · `export-checks` · `factory-checks` · `fleet-alarm-checks` · `gate-checks` · `gate-engine-checks` · `http-checks` · `ingest-checks` · `invite-checks` · `line-checks` · `mcp-checks` · `member-roles-checks` · `messages-checks` · `mind-live-checks` · `notify-checks` · `ocr-checks` · `org-checks` · `org-visibility-checks` · `page-gate-checks` · `permission-checks` · `plan-checks` · `provenance-checks` · `provider-checks` · `queue-checks` · `reaper-checks` · `removal-checks` · `repo-checks` · `requirements-checks` · `rework-checks` · `risk-checks` · `router-checks` · `search-isolation-checks` · `spend-checks` · `telegram-checks` · `thai-checks` · `thread-checks` · `typed-checks` · `v2-loop-checks` · `v2-requirements-checks` · `virtual-walk-checks` · `zip-checks`
<!-- TOC:END -->
