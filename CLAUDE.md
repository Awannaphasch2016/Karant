# Karant — operating instructions

A subscription SaaS giving a software house a persistent engineering knowledge
layer, scoped per client. Corpus is Thai government software-delivery documents.

**Every answer resolves to a page, clause or cell in a real file — or names the
file that is missing. That behaviour is not a feature. It is the product.**

---

## Read these, in this order

| File | What it is | When |
|---|---|---|
| `prompt/SPRINTS.md` | **Execution order.** Seven sprints, acceptance criteria each | Start of any work session |
| `prompt/PHASE-1.md` | Reference spec — what to build and why each decision went that way | Before touching an area |
| `prompt/karant-flow.html` | The same thing as diagrams, including C4 at four levels | To orient |

`SPRINTS.md` tells you what is next. `PHASE-1.md` tells you why. Do not
re-derive a decision that is already written down — and do not overturn one
without saying so out loud.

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
scripts/rls-test.mjs                   16 isolation invariants — 16/16 passing
scripts/guards.mjs                     the static guards six acceptance boxes promise
src/lib/agent/session.ts               the only way the agent reaches Postgres
src/lib/usage/ledger.ts                the only way usage_ledger is written
src/lib/answer/answer.ts               the three states, in order: gate → retrieve → generate → validate
src/lib/answer/cite.ts                 five drop reasons; an unresolvable citation is never rendered
src/lib/answer/retrieve.ts             maps chunk_id → id EXPLICITLY. Never cast the rows
src/lib/answer/doc-style.ts            ONE stylesheet for every generated document
mcp/index.mjs                          MCP server, 7 tools
src/lib/supabase/database.types.ts     GENERATED — npm run db:types, never by hand
src/app/(app)/admin/                   permission dashboard
src/app/(app)/agents/                  running-agent dashboard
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

**If a task appears to require changing a policy in `0001`–`0038`, stop and
raise it.** Those encode decisions that took a full review to reach.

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

### The interface is English. The corpus is Thai.

Two different things, and conflating them breaks one or the other.

- **Every user-facing string in `src/` is English.** `npm run guards` fails on a
  Thai character anywhere under `src/` — a Thai literal there is a hard-coded
  label that slipped in, never content, because real Thai arrives at runtime
  from the database.
- **Thai content still has to render.** `layout.tsx` keeps Sarabun's `thai`
  subset: every quoted clause, filename and citation snippet on screen comes out
  of a Thai government document. `<html lang="en">` describes the interface; a
  rendered Thai passage carries its own `lang="th"` on the element.
- Dates and numbers format with `en-GB`. `฿` stays for `contract_value_thb`,
  which genuinely is baht — but never for a `*Usd` field.
- The rare legitimate Thai literal in `scripts/` or `mcp/` (the `hasThai`
  character class, the U+0E33 explanation, a corpus fixture) carries a
  `guard-allow:no-thai-in-ui` marker at the line saying which it is.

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

---

## Commands

```bash
npm run build          # TypeScript strict, zero errors
npm run verify         # thai + zip + ingest + guards + typecheck + build + bundle
npm run env-check      # validate .env.local — shape, then live read-only probes
npm run db:push        # supabase db push — applies 0001 → 0038
npm run db:types       # regenerate src/lib/supabase/database.types.ts
npm run db:seed        # psql -f supabase/seed.sql — karant-stage ONLY
npm run db-checks      # 9 read-only checks against the live schema
npm run ingest-checks  # 91 — extraction, classification, xlsx records
npm run gate-checks    # 31 — the coverage gate
npm run cite-checks    # 18 — citation validation, five drop reasons
npm run answer-checks  # 37 — the answer contract, vendor stubbed
npm run plan-checks    # 50 — the generated build and sprint plans
npm run export-checks  # 15 — provenance appendix, tamper detection
npm run mcp-checks     # 10 read-only · 12 with --write — the MCP server, over stdio
npm run http-checks    # middleware + open-redirect — needs `npm run dev`
npm run rls-test       # 16 isolation invariants — DESTRUCTIVE, four interlocks
npm run mcp:inspect    # MCP Inspector, before wiring into any AI client
node tools/build-flow-doc.mjs prompt/karant-flow.src.html
```

**`mcp/` has its own `node_modules`.** `cd mcp && npm install` — it is not
hoisted to the root, and without it the server dies on `Cannot find package
'@modelcontextprotocol/sdk'`. That was true for weeks while three S6 boxes were
recorded as "needs a human at a keyboard": nothing had ever run.

**`KARANT_MCP_ACCESS_TOKEN` is not `SUPABASE_ACCESS_TOKEN`.** The first is a
signed-in USER's `access_token` (a JWT, ~1 hour) and is why every RLS policy
applies to the MCP server. The second is the Supabase CLI's management PAT
(`sbp_…`) and serves `db:types` / `db:push`. They shared a name until
2026-08-04, so the MCP server could never start — PostgREST answered
`Expected 3 parts in JWT` six times a run. There is no fallback between them,
deliberately.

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
