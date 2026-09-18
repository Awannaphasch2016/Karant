# Karant

A subscription SaaS giving a software house a persistent engineering knowledge
layer, scoped per client. The corpus is Thai government software-delivery
documents — TORs, contracts, SOWs, cost sheets, test reports, UAT records.

**Every answer resolves to a page, clause or cell in a real file — or names the
file that is missing.** That behaviour is not a feature. It is the product.

Reporting *absence of a clause* as *absence of an obligation* is the worst
output this system can produce, so it never has two answer states. It has three:

| State | Meaning |
|---|---|
| **Answered** | The documents state it. Verbatim Thai quote plus a resolvable anchor. |
| **Silent** | Relevant documents are indexed and do not address it. |
| **Absent** | What would answer was never uploaded. The missing file is named. |

--- 

## Status — 2026-08-06

Phase 1, end of S8. **112 of 121 acceptance boxes** at the end of S6; S7 and S8
added since and are recorded in `docs/spec/SPRINTS.md`. Everything that makes this
a product is built and tested against the real corpus. **Nothing is deployed to
production** — `karant-prod` does not exist, by choice.

**Nine boxes remain and none is blocked on code that can be written and
verified today.** Five wait on an Azure Document Intelligence subscription, one
on documents nobody uploaded, one on a production project, two on a few minutes
of clicking. See `docs/spec/SPRINTS.md` for each, with its evidence.

| | |
|---|---|
| Schema `0001`–`0045` | ✅ applied · 33 tables, RLS on all |
| Tenant isolation | ✅ **23/23**, run 2026-08-06 — 17–23 executed for the first time, all passed |
| Agent principal | ✅ user token + `karant.claims` GUC (`0010`) |
| `anon` / `PUBLIC` reach | ✅ nothing we own (`0008`, `0009`, `0011`) |
| Ingestion, free path | ✅ `.docx` `.xlsx` `.pptx` text-layer `.pdf` code email |
| Ingestion, paid path | ⚠️ vision OCR only — Azure DI client written, **not wired** |
| Retrieval | ✅ hybrid dense + lexical, RRF k=60, per-document cap |
| Answer contract | ✅ three states · coverage gate before retrieval |
| Citations | ✅ validated against retrieved passages; unresolvable ones dropped |
| Generated documents | ✅ build plan · sprint plan — both self-contained, diagrams render |
| MCP server | ✅ 7 tools · **Claude Code and Cline**, both connected |
| MCP credentials | ✅ self-service, revocable per connection, never expire (`0039`–`0041`) |
| Getting people in | ✅ request-to-join with approval · add-by-email (`0040`, `0042`–`0045`) |
| Interface language | ✅ EN / TH, every string in `src/messages/` |
| Auth | ✅ sign-in · sign-up · password reset (captcha removed 2026-09-05) |
| Corpus indexed | 56 documents · **3,123 chunks · 0 unembedded** · 4 projects |

### What the product cannot do yet

**Quote a scanned page.** 81 of 551 measured pages have no text layer. They are
read by a vision model, which returns text without coordinates — so those chunks
are stored `citable = false`: they inform an answer and may never be quoted.
Fixing that needs Azure DI, which returns polygons. `src/lib/ai/azure-docintel.ts`
is a complete client and **no file imports it**; it needs credentials *and*
wiring.

`docs/spec/SPRINTS.md` is the execution order and records what was measured.
`docs/spec/PHASE-1.md` is the reference spec and records why.

---

## Getting started

Requires Node 20.12+ — the release `--env-file-if-exists` arrived in, and the
floor `engines.node` declares. **No Docker** — Supabase is hosted, and nothing
here runs a local stack.

```bash
npm install
cp .env.local .env.local.bak     # if you already have one
npm run env-check                # validates every variable, live
```

`env-check` reports **PASS / FAIL / SKIP** for each variable — shape first, then
read-only probes against Supabase, Postgres, R2 and Cloudflare. It never writes,
never spends, and never prints a secret. A `SKIP` is never counted as a pass.

### Where the environment comes from — either path, no coordination

`.env.local` and **Doppler** both work, and each developer picks one without
telling the other. Every script that needs a file declares
`--env-file-if-exists=.env.local`, so a file that exists loads exactly as
before, and a machine with no file runs env-less and fails at its own
validation rather than at the flag.

```bash
npm run env-check                    # uses .env.local on this machine
doppler login && doppler setup       # once per machine
doppler run -- npm run env-check     # Doppler delivers; no file needed
```

`doppler setup` records the project and config **on the machine**; they are
never baked into `package.json`, because a hardcoded `doppler run` prefix would
force Doppler on everyone and break the file path. Real environment beats the
file per-variable, so under `doppler run` a leftover `.env.local` can only fill
gaps — it cannot override a Doppler value.

The rules about what the environment may *contain* are identical either way:
`env-check` reads `process.env`, so it fails on `JWT_SECRET` and
`SUPABASE_SERVICE_ROLE_KEY` under Doppler exactly as it does with a file.

Three variables sit one word apart, and none falls back to another:

| variable | what it is | serves |
|---|---|---|
| `KARANT_MCP_TOKEN` | `krnt_v1.…`, issued by a person for themselves on **/mcp**. Does not expire | the MCP server |
| `KARANT_MCP_ACCESS_TOKEN` | a signed-in user's `access_token` — a JWT, ~1 hour | the MCP server, legacy |
| `SUPABASE_ACCESS_TOKEN` | the Supabase CLI's management PAT, `sbp_…` | `db:types` · `db:push` |

The last two shared a name until 2026-08-04, which meant the MCP server could
never start: PostgREST rejected the PAT with `Expected 3 parts in JWT`, six times
per run, and three acceptance boxes sat unticked for weeks as a result.

**Prefer `KARANT_MCP_TOKEN`, and the reason is a failure mode rather than
convenience.** An expired user token does not error. The server starts, all seven
tools list, and every query returns *no rows* because RLS filters them — so an AI
client reports "this project has no documents" about a corpus that is fully
indexed. That is the same class of error as reporting the absence of a clause as
the absence of an obligation, arriving through a different door. Measured
2026-08-06: 2,485 minutes dead, `mcp-checks` failing six of ten, nothing anywhere
saying why.

A connection refreshes itself and reports back to Karant on every refresh, which
is what lets **Revoke** reach a laptop nobody can walk over to — and it fails
**closed**: a client that cannot reach Karant stops rather than running
unsupervised. Issue one under **MCP Integration** in the app; it is shown once.

`npm run env-check` validates all three and, once a connection exists, stops
reporting a stale legacy token as a failure — it is then dead configuration
rather than a broken credential.

Extracting a legacy `KARANT_MCP_ACCESS_TOKEN` by hand is still documented in
`mcp/README.md` §3, including the trap: a browser holds one session cookie **per
project**, and a generic match takes whichever comes first — measured, it took a
four-day-expired token from an unrelated project and every MCP tool then failed
with PostgREST's `No suitable key or wrong key type`, which names no cause.

**`JWT_SECRET` must not be present.** A symmetric HS256 secret for this project
can mint a `service_role` token, which carries `BYPASSRLS` and switches off every
policy including the agent cage — *a secret that mints the banned key is worse
than the banned key*. `env-check` fails if it appears. See
`src/lib/agent/session.ts`.

Then:

```bash
npm run db:push      # apply migrations 0001 -> 0045
npm run db:types     # generate src/lib/supabase/database.types.ts
npm run dev
```

---

## Commands 

Every count below was read from a run, not from memory.

| | |
|---|---|
| `npm run dev` | Next.js dev server |
| `npm run verify` | thai → zip → ingest → guards → typecheck → build → bundle scan |
| `npm run env-check` | validate `.env.local` — the count moves with what is configured locally |
| `npm run guards` | static guards — **19 · 0 · 4** (`:bundle` after a build — **20 · 0 · 3**) |
| `npm run typecheck` | TypeScript strict, zero errors |
| `npm run thai-checks` | **7** Thai invariants, zero dependencies, no network |
| `npm run zip-checks` | **2** — UTF-8 flag and central-directory handling |
| `npm run ingest-checks` | **91** — extraction, classification, xlsx records |
| `npm run gate-checks` | the coverage gate. **31 static + 3 live per project**, so it grows with the corpus |
| `npm run cite-checks` | **18** — citation validation, five drop reasons |
| `npm run answer-checks` | **38** — the answer contract, orchestration stubbed |
| `npm run plan-checks` | **50** — the generated build and sprint plans |
| `npm run export-checks` | **15** — provenance appendix, tamper detection |
| `npm run mcp-checks` | **10** read-only · **12** with `--write` — the MCP server over the wire |
| `npm run db-checks` | **9** read-only checks against the live schema |
| `npm run clearance-checks` | **6** — the role ladder against the live database |
| `npm run router-checks` | **13** — question routing and suggestion keys |
| `npm run drain-resume-checks` | **13** — the ingest drain resumes rather than re-extracting |
| `npm run connect-checks` | **55** — MCP connections, join requests, the agent cage, RLS policies, cross-tenant isolation |
| `npm run http-checks` | middleware + open-redirect (needs `npm run dev`) |
| `npm run db:push` | apply migrations `0001` → `0045` |
| `npm run db:types` | regenerate database types |
| `npm run mcp:inspect` | MCP Inspector — do this before wiring into any AI client |
| `npm run rls-test` | **destructive.** 23 isolation invariants — see below |

---

## The parts that are load-bearing

### Security lives in the database

RLS is the boundary. Hiding a nav link is presentation; redirecting is courtesy.
**Every page is built as though the route check did not exist.**

The app reaches Postgres only through PostgREST, as the signed-in user. There is
**no ORM and no direct `pg` client in the app path** — Prisma, Drizzle and
Hyperdrive are all excluded for the same reason: they authenticate as a database
*role*, and a role is not a user. `(select auth.uid())` returns null, all 73
policies stop applying, and the app keeps working while returning other tenants'
documents.

Typed queries come from `supabase gen types typescript`, which reads the schema
and opens no connection the app will ever use.

### Thai fails silently if you get it wrong

Each of these was measured against the real corpus, not assumed:

1. **`Intl.Segmenter('th')`, and write `text_seg`.** Postgres has no Thai
   text-search configuration. An unsegmented Thai sentence becomes **one**
   lexeme and `ts_rank` returns 0 — no error, no warning. Measured: 1 lexeme
   unsegmented, 17 segmented; `ts_rank` 0.268 vs 1e-20.
2. **NFC exactly once. NFKC is forbidden.** `ำ` (U+0E33) has a compatibility
   decomposition, so every NFKC pass shifts all following offsets. It presents
   as "the highlighter is slightly off" and drifts with each `ำ`.
3. **Thai numerals `๐-๙` → `0-9`** on both the document and the query side.
4. **Chunk on characters, not tokens.** The same Thai sentence is 71 tokens on
   `cl100k` and 31 on `o200k`.
5. **Offsets via `Array.from()`**, never `String.length`.
6. **`pg_trgm` cannot tell Thai tone marks apart.** `similarity('ค่า','ค้า')` is
   **1.0** — mai ek and mai tho hash into the same three-byte bucket, and those
   are different words ("cost" vs "trade"). It *does* detect mark presence
   (0.2 against the stripped form). So the trigram index is a **fuzzy candidate
   generator only**, never exact Thai matching.

### The interface has two languages; the corpus has one

Three different things, and conflating any two breaks the third.

**The interface is EN or TH, the reader's choice.** Every user-facing string
lives in `src/messages/en.json` and `src/messages/th.json` and is reached
through `t()` — `await getT()` on the server, `useT()` in the browser. Nothing
is typed into a component: `npm run guards` fails the build on a sentence in
JSX and on a literal `placeholder` / `title` / `aria-label` / `label`, and
`no-thai-in-ui` still fails on a Thai character anywhere under `src/` except
`src/messages/`. The choice is a cookie (`karant-locale`), not a URL segment,
because middleware already decides auth on `pathname` and none of that should
move to add a language menu.

**`npm run messages-checks`** compares the two files — key parity in BOTH
directions, no empty Thai value, and every `{placeholder}` surviving
translation. The reverse direction is the one that matters: a typo'd Thai key
falls back to English silently, forever, and reads as a pending translation
rather than a bug.

**The corpus is Thai, and that is separate.** Every quoted clause and filename
on screen comes out of a Thai government document, so `layout.tsx` keeps
Sarabun's `thai` subset in both interface languages, and a rendered passage
carries its own `lang="th"`. A quotation is never translated in either
direction — the answer-language picker on `/ask` changes an answer's prose and
nothing it rests on.

### Cost is gated, and never estimated from file size

Free: `.md`, `.html`, `.docx`, `.xlsx`, `.pptx`, code, email, **text-layer PDF
pages**, manual entry. Measured: **470 of 551 pages** carry a text layer.

Paid and gated: OCR on text-layer-*absent* pages only (**81 pages, 78 after
dedupe ≈ $0.78/project**), and vision captioning after a free filter cascade.
Both metered with an idempotency key.

`Project_ DMCR MOU.docx` is 300 KB holding 428 characters of text; 331 KB is
embedded fonts. Count pages and images at classify time.

---

## Running the isolation suite

`npm run rls-test` proves tenant isolation — the artifact you hand a client's
procurement officer. It is also **destructive**: it inserts into `auth.users`
and deletes orgs.

**It defines 23 invariants, and all 23 have been run — `23/23` on 2026-08-06.**
`main()` awaits `t1` … `t23` and `record()` is called with `n = 1 … 23`, so a
clean run prints `23/23`. Invariants 17–23 cover the chunk writer (17–19), the
coverage gate (20–21) and classification-as-security (22–23); they were written
after the **16/16 of 2026-07-31** and executed for the first time in that run.
The record is SPRINTS.md §"Invariants 17–23 have now been run" — what each one
covers, and the before/after census (2 orgs · 5 projects · 57 documents · 3,124
chunks, all unchanged) that measured the blast radius rather than assuming it.

Two corrections, and they are different failures. On **2026-08-04** this file,
`CLAUDE.md` and `PHASE-1.md` all said "16 isolation invariants — 16/16
passing": a count read from prose rather than from the file, at a point when the
suite already defined 23. That advertised 7 checks as passing which had never
executed once. On **2026-08-06** they were run, and the number became true —
which it had not been for the two days in between, and could not have been made
true by editing any document.

**The figure matters more than most, because it is the one quoted to a client's
procurement officer.** Quote `23/23`, quote the date beside it, and run the
suite and record the output before quoting a number here again.

The estate is **two** Supabase projects — `karant-stage` and `karant-prod` — so
this suite runs against the same project development uses. That makes the
interlocks load-bearing rather than ceremonial.

Four interlocks, and it refuses unless all four hold:

1. `DIRECT_URL` is not port 6543 — the transaction pooler rejects
   `SET LOCAL ROLE`, which every policy test depends on
2. `KARANT_ALLOW_DESTRUCTIVE_TEST=1`
3. **the target is not production** — the ref does not equal
   `KARANT_PROD_PROJECT_REF`. **This one has no override.** Every other guard
   can be satisfied by someone who has decided they know better; there is no
   circumstance in which wiping prod is the intent
4. `KARANT_TEST_PROJECT_REF` **equals** the target's project ref

```bash
KARANT_ALLOW_DESTRUCTIVE_TEST=1 KARANT_TEST_PROJECT_REF=<stage-ref> npm run rls-test
```

Interlock 4 used to accept any non-empty value, so `KARANT_TEST_PROJECT_REF=1`
satisfied it — an acknowledgement that acknowledged nothing. Requiring a match
forces a look at the ref in the connection string, which is the moment someone
notices they are pointed at the wrong database.

Interlock 3 used to grep the connection string for `test`. **A Supabase session
pooler string carries the project REF and never the project NAME:**

```
postgresql://postgres.<ref>:<pw>@aws-1-<region>.pooler.supabase.com:5432/postgres
```

So that check could never pass, and the advice it printed — *"name the Supabase
project karant-test"* — could never have helped, because renaming a project does
not change its connection string. It was a check with no achievable remedy, so
the override became routine. Never infer the target from the URL's text; compare
refs.

Keep `KARANT_ALLOW_DESTRUCTIVE_TEST` and `KARANT_TEST_PROJECT_REF` **blank** in
`.env.local`. Filling them in makes the interlock ambient on every command
instead of a decision made once, deliberately.

`KARANT_PROD_PROJECT_REF` is the opposite and must be **permanently set** — it
is the only guard with no override, and it can only refuse a ref it has been
told about. The ref is not a secret. While it is blank, both `rls-test` and
`npm run env-check` report the production guard as inactive rather than implying
a protection they are not giving.

---

## Deployment

Vercel's Git integration builds **every push the moment it lands**, in parallel
with CI and knowing nothing about it — a commit that fails typecheck ships
anyway. `.github/workflows/ci.yml` closes that: `deploy-preview` and
`deploy-production` both declare `needs: build`, so nothing reaches Vercel until
guards, typecheck, build, the bundle scan and the HTTP checks have passed.

**Turning it on** — three repository secrets (Settings → Secrets → Actions):

| Secret | Where |
|---|---|
| `VERCEL_TOKEN` | vercel.com/account/tokens |
| `VERCEL_ORG_ID` | `npx vercel link` writes both into `.vercel/project.json` |
| `VERCEL_PROJECT_ID` | ” |

Until `VERCEL_TOKEN` exists the deploy jobs **skip with a warning** rather than
failing the run, so adding the secret is what switches deployment on.

**Then turn off the Git integration** (Vercel → Project → Settings → Git).
Until you do, both paths deploy and the last one to finish wins — worse than
either alone.

| Trigger | Result |
|---|---|
| push to any branch except `main`, or a PR | preview deploy, then smoke-tested |
| push to `main` | production deploy, then smoke-tested |

The smoke test is `scripts/s1-http-checks.mjs` pointed at the deployment via
`KARANT_BASE_URL` — the same middleware and open-redirect checks CI runs
locally, re-run against the real thing.

`vercel.json` keeps build settings in git rather than only in the dashboard, and
`scripts/vercel-ignore.mjs` skips builds for documentation-only pushes.
**Its exit codes are inverted** — `0` skips, `1` builds — so it is canary-tested
in both directions rather than trusted.

Two things Vercel needs before any of this works:

- **`NEXT_PUBLIC_*` are inlined at BUILD time.** Setting them in the dashboard
  after a deployment changes nothing until the next build. `prebuild` refuses to
  build without them, so a missing value fails loudly instead of shipping a
  green deployment over a site that 500s on every route.
- **Captcha: none.** Turnstile was removed end-to-end on 2026-09-05 (driver
  ruling, racing-Nordize seat). Supabase's own "Enable Captcha protection"
  toggle must stay OFF — the app no longer sends captcha tokens, so with the
  toggle on every sign-in fails.

---

## Layout

```
docs/spec/SPRINTS.md          execution order — what is next, and what was measured
docs/spec/PHASE-1.md          reference spec — why each decision went that way
docs/diagrams/karant-flow.src.html  the same thing as diagrams, including C4 (built on demand)
CLAUDE.md                  operating rules, always loaded

supabase/migrations/       0001 init · 0002 search · 0003 roles
                           0004 admin · 0005 typed tables · 0006 ai settings
scripts/                   guards, env-check, the S0 measurements, rls-test
artifacts/s0-*.json        raw evidence behind the numbers in the spec
src/lib/ai/catalogue.ts    which model runs which step — code, not config
src/lib/supabase/          PostgREST clients and generated types
mcp/                       MCP server, 7 tools (S6)
```

`supabase/migrations/0001`–`0038` and `scripts/rls-test.mjs` encode decisions
that took a full review to reach. **If a change appears to require editing a
policy there, stop and raise it.**

---

## Never claim completion

There is no execution environment in the authoring loop. Every generated `.md`
and every completed run card carries:

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

The same discipline applies to this repository. A checkbox ticked from reading
the code is worse than an unticked box, because it stops anyone looking again —
so every claim in `SPRINTS.md` names the command that produced it, and anything
that has not been run says so.
