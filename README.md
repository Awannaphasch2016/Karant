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

## Status

Phase 1, sprint S1. **Nothing is deployed.** The database schema is live on a
hosted Supabase project and the auth surface works end to end; ingestion,
retrieval and the answer path are not built.

| | |
|---|---|
| Schema `0001`–`0011` | ✅ applied · 26 tables, RLS on all |
| Tenant isolation | ✅ **16/16 invariants** |
| Agent principal | ✅ user token + `karant.claims` GUC (`0010`) |
| `anon` / `PUBLIC` reach | ✅ nothing we own (`0008`, `0009`, `0011`) |
| Thai correctness | ✅ 6/6 offline · 8/8 against the database |
| Static guards | ✅ 14 passed, 0 failed |
| Generated DB types | ✅ ~40 type blocks, queries type-checked |
| Pages | `/login` `/signup` `/onboarding` `/projects` `/admin` `/agents` |
| Ingestion (S2–S4) | ❌ not built |
| Answer path (S5) | ❌ not built |
| MCP server (S6) | drafted, not wired |

`prompt/SPRINTS.md` is the execution order and records what was measured.
`prompt/PHASE-1.md` is the reference spec and records why.

---

## Getting started

Requires Node 20+. **No Docker** — Supabase is hosted, and nothing here runs a
local stack.

```bash
npm install
cp .env.local .env.local.bak     # if you already have one
npm run env-check                # validates every variable, live
```

`env-check` reports **PASS / FAIL / SKIP** for each variable — shape first, then
read-only probes against Supabase, Postgres, R2 and Cloudflare. It never writes,
never spends, and never prints a secret. A `SKIP` is never counted as a pass.

Then:

```bash
npm run db:push      # apply migrations 0001 -> 0011
npm run db:types     # generate src/lib/supabase/database.types.ts
npm run dev
```

---

## Commands

| | |
|---|---|
| `npm run dev` | Next.js dev server |
| `npm run verify` | thai-checks → guards → typecheck → build → bundle scan |
| `npm run env-check` | validate `.env.local`, including live read-only probes |
| `npm run guards` | static guards (add `:bundle` after a build) |
| `npm run typecheck` | TypeScript strict, zero errors |
| `npm run thai-checks` | 6 Thai invariants, zero dependencies, no network |
| `npm run db:push` | apply migrations |
| `npm run db:types` | regenerate database types |
| `npm run db-checks` | 6 read-only checks against the live schema |
| `npm run http-checks` | middleware + open-redirect checks (needs `npm run dev`) |
| `npm run rls-test` | **destructive.** 16 isolation invariants — see below |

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

### The interface is English; the corpus is Thai

Two different things. Every user-facing string under `src/` is English and
`npm run guards` fails the build on a Thai character there. Thai still has to
*render* — every quoted clause and filename on screen comes out of a Thai
government document, so `layout.tsx` keeps Sarabun's `thai` subset.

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
- **`TURNSTILE_SECRET_KEY`.** `verifyTurnstile()` fails closed, so without it every
  sign-in and sign-up is refused.

---

## Layout

```
prompt/SPRINTS.md          execution order — what is next, and what was measured
prompt/PHASE-1.md          reference spec — why each decision went that way
prompt/karant-flow.html    the same thing as diagrams, including C4
CLAUDE.md                  operating rules, always loaded

supabase/migrations/       0001 init · 0002 search · 0003 roles
                           0004 admin · 0005 typed tables · 0006 ai settings
scripts/                   guards, env-check, the S0 measurements, rls-test
artifacts/s0-*.json        raw evidence behind the numbers in the spec
src/lib/ai/catalogue.ts    which model runs which step — code, not config
src/lib/supabase/          PostgREST clients and generated types
mcp/                       MCP server, 7 tools (S6)
```

`supabase/migrations/0001`–`0011` and `scripts/rls-test.mjs` encode decisions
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
