# PHASE 1 — Karant: Ingest, Retrieve, Cite

You are building **Karant**, a subscription SaaS that gives a software house a
persistent engineering knowledge layer, scoped per client.

Phase 1 turns the foundations already on disk into **one complete vertical
slice**: upload a finished client project → the corpus becomes queryable → ask a
question in Thai or English → get an answer whose every claim resolves to a
specific page, clause, or cell in a real file → and get a refusal, by name, when
the document that would answer was never uploaded.

That last behaviour is not a nice-to-have. It is the product.

**The interface is English; the corpus is Thai.** Queries may be either. Quoted
clauses are always verbatim Thai, because a translated quote is not a citation.
See §6.0 — it is a decision, not a default, and a CI guard enforces it.

---

## 0. What already exists — do not rebuild it

These are on disk, reviewed, and correct. Read them before writing anything.

| Path | What it is |
|---|---|
| `supabase/migrations/0001_init.sql` | 12 tables, RLS on every one, the agent cage, append-only audit surfaces. **Corrected 2026-07-31**: `is_org_member()` moved from Section 1 to just after `create table org_members` — a `LANGUAGE sql` body is validated at CREATE time, so the original position failed the whole migration the first time it was ever run. Pure relocation, no semantic change |
| `supabase/migrations/0002_search.sql` | `check_coverage()`, `search_chunks()` (hybrid RRF), `find_precedent()` |
| `supabase/migrations/0003_roles.sql` | 5-role ladder, clearance vs assignment, `ask_required_rank()` |
| `supabase/migrations/0004_admin.sql` | Permission management, last-owner guard, permission audit trail |
| `supabase/seed.sql` | Demo data from three real Thai corpora, built to demonstrate the coverage gate |
| `scripts/rls-test.mjs` | **23** isolation invariants, all 23 run — **23/23 on 2026-08-06**, see `README.md` §"Running the isolation suite". **Destructive** — it inserts into `auth.users` and deletes orgs. **Corrected 2026-08-04**: this said 12, and said the suite "runs only against `karant-test`". Both were stale. The count grew 12 → 16 → 23, and the dedicated `karant-test` project was **cut on 2026-08-01** — the estate is `karant-stage` and `karant-prod`, so the suite runs against the project development uses, which is why the four interlocks are load-bearing |
| `mcp/index.mjs` | MCP server, 7 tools, stdio transport |
| `skills/karant-review/SKILL.md` | The playbook layer that pairs with the MCP tools |
| `src/app/(app)/admin/` | Permission dashboard (admin + owner only) |
| `src/app/(app)/agents/` | Running-agent dashboard |
| `src/middleware.ts`, `src/lib/supabase/` | Auth wiring. `api/ingest/*` is excluded from the matcher — originally for an Azure DI webhook that **does not exist** (§7.7). Keep the exclusion for the cron tick and any future callback, but do not describe it as required for Azure |
| `supabase/migrations/0005_typed_tables.sql` | The eight typed tables extraction writes into, with sensitivity inheritance and RLS |
| `supabase/migrations/0006_ai_settings.sql` | Per-org model choice per AI component, plus an append-only audit. Read by **any** org member — the ingest worker must resolve a model — written only by `can_manage_permissions()`. The agent cage allows read, blocks write |
| `src/lib/ai/catalogue.ts` | The AI component / provider / model catalogue, and `resolveModel()` / `assertReady()`. The catalogue is code; the *choice* is a row in `ai_settings` |
| `src/lib/ingest/file-types.ts` | File-type catalogue with readiness. `pdf_scanned`, `image_with_text` and `image_no_text` are **held**: accepted for upload, classified, given a row, then stopped at the point of spend |
| `scripts/guards.mjs` | The static guards six acceptance boxes call "a CI grep". PASS / FAIL / **SKIP**, where SKIP is never a pass |
| `.github/workflows/ci.yml` | CI. Thai invariants, guards, typecheck, build, post-build bundle scan, and the RLS suite when `KARANT_TEST_DB_URL` exists |

**Nothing in this list may be modified without saying why.** If a Phase 1 need
appears to require changing a policy in `0001`–`0006`, stop and raise it — the
policies encode decisions that took a full review to reach.

---

## 1. The gate before the work — Week 0

**Do not write ingestion code until this passes.**

Karant's entire value on this corpus rests on reading Thai text out of scanned
government documents. If that does not work, nothing downstream matters, and
three days spent here is the cheapest possible way to find out.

**The bake-off.** Hand-transcribe a 20-page Thai golden set from the hardest
files available:

- `1.WP-PS-SOW-01_SOW.pdf` — 40 pages, zero font objects, JBIG2 bitonal
- `4.WP-PS-SOW-01_SOW.pdf` — 21 pages, macOS producer
- `ขอบเขตงาน (TOR) - Dev.pdf` — company seal and four sets of handwritten
  initials physically occluding body text on 9 of 10 pages

Score **character error rate** for Azure Document Intelligence `prebuilt-layout`
against Typhoon OCR 1.5 (SCB 10X, Thai-specialist, free but returns no bounding
boxes).

**Exit criterion.** If Azure's CER on the seal-occluded regions is unusable and
Typhoon cannot be paired with a coordinate source, **stop and report**. The
product does not work.

**Use the S0 tier for the bake-off, not F0.** The free tier caps the analyze
response at the **first two pages per request**, so the 10-page TOR would need
five chained calls and you would be measuring your own chunking workaround
rather than Azure's accuracy. The whole bake-off is a few dollars.

**Measure the text-layer split before anything else — half a day, and it is
worth more than the bake-off itself.** Run `pypdf`'s `extract_text()` over every
PDF page and count how many return under ~40 characters.

**✅ MEASURED, 2026-07-30** — `scripts/s0-text-layer.py`, pypdf 6.14.2, raw
output in `artifacts/s0-text-layer.json`:

| | |
|---|---|
| PDF pages, 29 files | **551** |
| Pages carrying a text layer (≥40 chars) | **470** (85.3%) |
| Scan-only pages | **81** (14.7%) |
| Corroborating: pages with no font object at all | 76 |
| OCR **gated** on text-layer absence | **$0.81** |
| OCR **ungated**, every page | **$5.51** |

After content-addressed dedupe (`scripts/s0-inventory.py`) the scan-only count
falls to **78 pages, $0.78** — that is the figure the rest of this document
uses. The earlier estimate of 68 pages / $0.68 was wrong and is corrected
throughout. The ungated figure was estimated at $5.00 and measures $5.51.

**Then score the ToUnicode repair table, as a go/no-go.** 15 of 28 PDF stems have
an exact-name Office twin whose text is clean Unicode — free supervision. Learn
the corrupt-codepoint → correct-Thai map per font subset and score CER on
held-out twinned pages. This matters because the corruption is corpus-wide, not
confined to one file: `ค่าใช้จ่าย`, `หน้า`, `เป็น` and `องค์การ` are all missing from
the extracted text of the cost sheet, the SRS, the UAT record **and** the
141-page manual. If the repair fails, 405 pages have a corrupt layer and no
twin, and OCR rises to ~$3.46/project — still a 53% cut, but budget it.

**Add 20 screenshots of Thai government CMS screens to the golden set.** These
are images *embedded inside the delivered documents* — nothing to do with
Karant's own interface, which is English (§6.0). They cost nothing extra —
they come out of the same corpus — and they settle the one open model choice:
have a Thai reader score `claude-haiku-4-5` against `gemini-2.5-flash-lite` on
captioning Thai government CMS screenshots. ThaiOCRBench favours the Gemini
family (2.5 Pro 0.777 versus Claude Sonnet 4 0.579), but **neither of those is a
model we would deploy**, so treat that as a prior, not a result. Phase 1 ships
all-Claude; this measurement is what would overturn it.

**Two five-minute checks in the same three days:**

```sql
SELECT show_trgm('ค่าใช้จ่าย');   -- do Thai combining marks survive?
```
```js
new Intl.Segmenter('th', {granularity:'word'})   // in Node, on Windows
  .segment('ผู้รับจ้างต้องออกแบบและเสนอให้กรมทรัพยากรทางทะเลและชายฝั่งเห็นชอบ')
```

---

## 2. Definition of done

A user signs up, lands in their org, uploads a real finished client project and
watches per-file progress. Everything with a text layer becomes queryable
quickly; scanned pages finish in the background and join the index as they
complete.

**The real corpus is `.pdf`, `.docx`, `.xlsx` and one `.zip`** — measured
inventory across all three project folders is 29 / 22 / 9 / 1, with **zero
standalone `.png`/`.jpg` and zero `.md`**. Support the other types because
customers will send them, but build and test against the four that actually
arrive. Images matter as content *embedded inside* documents (1,658 of them in
one project), not as uploads.

For the time-to-queryable number, see §4.2 — the current tick design cannot
deliver ~90 seconds, and the number you publish should be two numbers: per-file
time-to-queryable and per-project time-to-complete.

Every answer either cites a resolvable source, states that the documents are
silent, or names the file that is missing. There is no fourth state.

**One complete slice. Resist building more.**

---

## 3. Explicit non-goals — do not build these in Phase 1

Each was considered and deliberately cut. Do not reintroduce one without a
written reason.

| Cut | Why |
|---|---|
| The checkpoint / stop-decision engine | Table-driven auto-checkpointing is a classification scheme, not a detector. Replaced by four deterministic triggers over the *proposed action*, ~2 days of work, in Phase 2 |
| Auto-resolve of asks | The only signals that could authorise silent auto-apply are the classifier risk flags — which are exactly the flags meaning a human must look |
| Cross-**client** retrieval and pattern mining | Prose generated with two clients' data in context cannot be redacted afterwards. Cross-**project within one client** is in scope and is the real payoff |
| Mode 2 "build from scratch" intake form | Belongs to Phase 3. A form in front of a question box kills adoption |
| Cloudflare Workflows / any step function | ~11k state transitions per month is a `for update skip locked` loop, not a durable-execution problem |
| Next.js on Cloudflare Workers | No ISR requirement, no edge requirement, 3 MiB bundle ceiling, adapter does not guarantee Windows support |
| Stripe checkout | First-year customer count is single digits and they will expect an invoice and a bank transfer. Build `usage_ledger` (already in `0001`) — skip the checkout |
| Turnstile | Invite-only design partners means no public signup form, so no bot surface. One hour to add later |
| Supabase Realtime | Poll the runs table every 3s. Realtime adds a WebSocket per tab against a 500-connection cap and a second isolation surface to test |
| Embeddings via OpenRouter | Moot — OpenRouter exposes no embeddings endpoint. Independently, provider routing risks vector-space drift and a drifting space means a full re-index. Use one stable provider, keep `chunks.embedding_model`, and treat a model swap as a batch job |
| The answer path via OpenRouter | It **works** — `anthropic` is a real BYOK slug, `POST /api/v1/messages` models `citations:{enabled}` end to end, and under BYOK Anthropic bills your own account with OpenRouter's 5% fee waived below 1M requests/month (Karant is ~2.4% of that), so it is **cost parity, not +5.5%**. Keep it direct anyway for two reasons that price does not touch: the text still transits OpenRouter, which remains a processor with model providers as a notification-exempt sub-processor class; and nobody has demonstrated `char_location` fidelity through a proxy **on Thai**, where an off-by-N in offset marshalling returns a schema-valid response with silently wrong highlights. Write against the Messages *shape* so the transport stays a one-line change |
| Estimation / quote-checker | Zero effort or timesheet data exists across all three corpora, and the one costed project contradicts itself |
| An execution sandbox | Functions 8 (Execute) and 9 (Verify) have no compute home on this stack. Karant is advisory. Buying an executor is a separate product decision |
| Frozen `.html` reports | Render on demand from live rows with a generated-at stamp and a "N cited decisions have changed" banner |

---

## 4. Stack — locked, with the reason each was chosen

| Layer | Choice | Rejected, and why |
|---|---|---|
| Hosting | **Vercel Pro, Fluid Compute on** | Cloudflare Workers: no benefit here, real costs. Node container: only wins if extraction is self-hosted |
| Object storage | **Cloudflare R2**, one bucket | Supabase Storage: egress allowance is shared with DB and API traffic. S3: egress cost |
| Database | **Supabase Cloud** (supabase.com), Postgres 17, Pro + Medium compute, pgvector | Local Supabase CLI stack: rejected — it needs Docker Desktop + WSL2 on Windows, and the founder's only WSL distro is `docker-desktop` |
| Database access **from the app** | **PostgREST as the signed-in user**, via `@supabase/ssr`. No connection string in `src/`, ever | **Prisma, Drizzle, or any direct `pg` client: rejected, and this is not a taste question.** They connect as a database ROLE, and a role is not a user — `(select auth.uid())` returns null, so every policy in `0001`–`0006` stops applying, including the agent cage. The app keeps working and quietly starts returning other tenants' documents. This is the same defect that bans Hyperdrive. If an ORM's generated types are wanted, `supabase gen types typescript` produces them from the live schema without opening a connection |
| Vectors | `vector(1024)` — **the HNSW index is deliberately NOT created by `db push`** | `0001` leaves the `create index ... using hnsw` statement commented out on purpose: building it on an empty table is useless, and inserting into a live graph is far slower than building once. Run it after the first project finishes ingesting. Until then every vector query is a sequential scan — correct, and fine at seed scale. `halfvec` and `hnsw.iterative_scan` are deferred until measured, but **`set local hnsw.iterative_scan = relaxed_order` is mandatory from the moment the index exists**, because every query here is project-filtered |
| Extraction | **Azure Document Intelligence `prebuilt-layout`**, S0 tier, $10/1,000 pages — **gated on text-layer absence**, so ~81 pages per project, not ~500 | Only vendor documenting Thai for **both printed and handwritten** text, and the only one returning spans + polygons + per-cell table indices in one call. **Never F0**: the free tier caps the analyze response at the first TWO pages per request, so a 10-page TOR needs five chained calls |
| Embeddings | **Cloudflare Workers AI `@cf/baai/bge-m3`**, 1024 dims, over plain HTTPS — **free tier covers it** | 10,000 Neurons/day at 1,075 Neurons/M tokens = **9.3M tokens/day free**; one project ingest is ~570k. MIRACL Thai nDCG@10: BGE-M3 **82.6** vs OpenAI text-embedding-3-large **65.2** — a 17-point gap, not a rounding error. Second source: DeepInfra at $0.01/M, same model, one endpoint change |
| Reranker | **Still deferred — but the answer is now known and cheap.** Ship bi-encoder ordering, run the 26-clause experiment (§13), and if it fails, switch on `cohere/rerank-v3.5` via OpenRouter's `POST /api/v1/rerank` at **$0.001/search ≈ $10/month** for every query | ⚠ **Do NOT wire `@cf/baai/bge-reranker-base`**: its model card says *"Chinese and English"*, it is not `v2-m3`, and on a 90%-Thai corpus it degrades retrieval with no error and no log line. Self-hosting `v2-m3` on a small box makes it *slower*, not cheaper (~5–7 s versus ~130 ms hosted). Note Cohere's "100+ languages" does **not** name Thai — treat it as a spike against the real corpus, not a settled choice. Voyage `rerank-2.5-lite` bills per token (~$2/mo at 20 chunks × 500 tokens) and may be cheaper; model your real chunk count first |
| Vision captioning · typed-table extraction | **`claude-haiku-4-5`, Anthropic SDK direct** | ~$0.94 and ~$0.30 per project. Gemini 2.5 Flash Lite via OpenRouter is ~$0.86/project cheaper (≈$7/month at this volume), and that saving is **deliberately declined**: one vendor instead of three removes two sub-processors, the whole OpenRouter routing surface, and four silent-failure modes — see §4.2. Cheap to reverse if Week 0 says Thai quality demands it: re-captioning one 363-image corpus costs $0.08 |
| Answers | **Anthropic SDK direct**, `claude-sonnet-5` | Native document citations returning `char_location` / `page_location` with `cited_text` — the feature the product is built on. Routing this through OpenRouter costs ~5.5% **more** for identical tokens, adds a second sub-processor and a disclaimed warranty, and buys nothing. Write against the Messages *shape* so the transport stays a one-line change |
| Orchestration | **Postgres job table + Vercel Cron**, with a **drain loop** — see §4.2 | One step per tick makes the scheduler the bottleneck. Runner-up: Vercel Workflows, which has no tick at all |

### 4.2 Free tier first, and nothing is always on

**Phase 1 spends money in exactly two places**, and both are gated:
OCR on the 78 genuinely scanned pages that survive dedupe (**measured $0.78/project**) and vision captioning on
the ~363 images that survive the free CPU filter cascade (~$0.94/project).
Everything else — embeddings, orchestration, the cascade itself, every
in-process parser — is free or under a dollar a month. **Measured ingest falls
from $9.32 to ~$1.62 per project.**

**There is no always-on server.** Every workload has a serverless or on-demand
home, and two of the numbers once used to argue for one were simply wrong:

- Vercel's **4.5 MB limit is the request/response BODY**, not the bundle. The
  Node deployment limit is 250 MB uncompressed, and Large Functions reach 5 GB.
  A 543 MB model was never "120× the cap".
- The embedder is an **HTTPS call to Cloudflare**, not a self-hosted artifact.
  Under Fluid Compute you are not billed while waiting on that call.
- **LibreOffice is deleted.** Azure DI documents that bounding regions apply
  only to rendered files and that `docx`/`xlsx`/`pptx`/`html` are *not*
  rendered — so there is no bbox to draw for a DOCX no matter what you install.
  The `ooxml_docx` anchor in §8 is not a workaround; it is the only
  representation Azure can support.

### OpenRouter — evaluated, and deliberately not used in Phase 1

It works. `anthropic` is a real BYOK slug, `POST /api/v1/messages` models
`citations:{enabled}` end to end, and under BYOK the provider bills your own
account with OpenRouter's 5% fee waived below 1M requests/month (Karant is
~2.4% of that), so it is **cost parity with calling Anthropic directly** — the
earlier "+5.5%" objection was wrong and is withdrawn.

**It is still out of Phase 1**, because the only workloads it would win are
vision captioning and typed-table extraction, and it wins them by **~$7/month**.
That saving buys back:

- **Two extra sub-processors** (Google and OpenRouter alongside Anthropic) on a
  product whose customers are Thai government agencies that will send a security
  questionnaire asking exactly who processes their documents.
- **The Google AI Studio failover.** Google AI Studio and Google Vertex are two
  commercial relationships to the same models: for **unpaid** services Google's
  terms say *human reviewers may read, annotate and process your API input*. If
  the router fails over because Vertex is saturated, a human at Google may read
  a client's contract — and the failure returns a perfectly good response and
  leaves no trace.
- **`mistral-ocr` as the default PDF engine.** Post a PDF to
  `/chat/completions` with no `engine` specified and it runs, on OpenRouter's own
  Mistral key regardless of BYOK, billed to your OpenRouter account. One careless
  code path sends NDA-bound scans through a vendor nobody chose.
- **Two settings that are wrong by default** — BYOK falls back to OpenRouter's
  *shared* capacity when your key rate-limits (a silent data-path change under
  load), and BYOK spend does not count toward guardrail budgets, so a $200 cap
  reads as untouched while you spend thousands.
- **`provider.order` being unusable** — BYOK endpoints are prioritised
  regardless of your ordering, with no way to change it, so you cannot pin a
  jurisdiction by ordering alone.

**Three things on that page look right and are not.** *Azure* there is 53
inference models — it does **not** reach Document Intelligence. *Cloudflare*
there is a chat provider, not Workers AI embeddings. *Voyage* is rerank-only and
*Cohere* exposes rerankers but not `embed-v3/v4`.

**Revisit it for exactly one thing:** if the 26-clause experiment (§13) says the
bi-encoder is guessing, `cohere/rerank-v3.5` through `POST /api/v1/rerank` at
$0.001/search ≈ $10/month is the cheapest way to add a cross-encoder without a
server. That is the only line item where OpenRouter earns its complexity.

**⚠ The 60-second tick is a real defect, not a detail.** Advancing each row one
step per tick makes the scheduler the clock: 9 steps is 9 minutes for a *single*
file, and 540 transitions ÷ 10 rows per tick is **54 ticks = 54 minutes** of
pure scheduler floor for a 60-file project — against §7's claim of ~90 seconds.
Fix it two ways: let one invocation **drain** a claimed row through consecutive
steps until it blocks or hits a ~240 s budget (well inside Pro/Fluid's 800 s),
and fire the first drain **synchronously from the upload handler**. Claim and
COMMIT before doing work — never hold a transaction open across a call to Azure,
Cloudflare or R2 — with `lease_expires_at`, an attempt counter, and a reaper in
the same route. Every step must be idempotent on a natural key: Vercel documents
cron delivery as best-effort in **both** directions, so a run can be skipped
silently *or* fired twice.

### 4.1 Supabase is hosted. There is no local database.

**Do not run `supabase start`, and do not install Docker.** Every environment is
a real project on supabase.com. This removes a Windows/WSL2 dependency and means
what you test against is what production actually is — but it changes several
workflows, so read this section before touching the database.

**Two projects:**

| Project | Purpose | Who connects |
|---|---|---|
| `karant-stage` | Day-to-day development, seed data, **and `rls-test.mjs`**. Disposable. | Everyone, CI |
| `karant-prod` | Real customer data. Migrations only, never a reset. | Deploy pipeline |

**CORRECTED 2026-08-13.** This table said **three**, adding a dedicated
`karant-test` for `rls-test.mjs`, and instructed that the suite *"must never
point at `karant-dev` or `karant-prod`"*. The dedicated test project was **cut
on 2026-08-01** — see SPRINTS.md S1, where the decision is struck through and
recorded — so that instruction became not merely stale but **backwards**: the
suite now necessarily runs against the project development uses, and a reader
following it would read the correct setup as a misconfiguration.

That is the whole reason the interlocks are FOUR rather than two, and why the
production refusal has no override. With a dedicated test project there was one
right target and two wrong ones; with stage and prod there is exactly one thing
that must never happen. `rls-test.mjs` still inserts into `auth.users` and
deletes orgs — what changed is that ceremony, not caution, is what keeps it off
`karant-prod`.

**Region.** Choose `ap-southeast-1` (Singapore) — the nearest to Thailand. It is
still cross-border, which is open question 4 in §13. Choose deliberately: moving
a project between regions later means a dump and restore.

**Applying schema.**

```bash
supabase link --project-ref <ref>          # once per project
supabase db push                           # applies 0001 → 0004 in order
```

Seed data is **not** applied by `db push`. Apply it explicitly, and only to
`karant-stage`:

```bash
psql "$DIRECT_URL" -f supabase/seed.sql
```

There is no `supabase db reset` in this project. To get a clean dev database,
either create a fresh project or write a `supabase/reset.sql` that drops the
public schema and re-run `db push` + seed. **Never run a reset against
`karant-prod`** — add the guard before you need it.

**Connection strings — pick the right one, this bites people.**

| Use | Port | Notes |
|---|---|---|
| `rls-test.mjs`, `psql`, migrations | **Session pooler, 5432** | The script uses `SET LOCAL ROLE`, which the transaction pooler rejects. The direct connection is IPv6-only unless you buy the IPv4 add-on — the session pooler works over IPv4 |
| App runtime | — | `supabase-js` over HTTPS. No TCP pooling concern |

Put the session pooler string in `DIRECT_URL`. Never put it in anything
prefixed `NEXT_PUBLIC_`.

**Asymmetric JWT signing keys — RESOLVED 2026-07-31. `0010_agent_claims.sql`.**

Hosted Supabase issues JWTs signed with an asymmetric key and publishes a JWKS
endpoint; the legacy shared HS256 secret is on its way out. The agent principal
in `0001` reads a namespaced `karant` object out of `request.jwt.claims`, which
assumes something can mint a token carrying that object. Nothing could.

Measured, `GET /v1/projects/{ref}/config/auth/signing-keys`:

| algorithm | status | |
|---|---|---|
| HS256 | `previously_used` | signs nothing today |
| ES256 | `in_use` | signs every access token |

and `/auth/v1/.well-known/jwks.json` publishes exactly one key — the ES256 one,
`key_ops: ["verify"]`.

**Taken: the user token plus a transaction-local `karant.claims` GUC.** Not a
preference — the alternative is closed twice over. ES256 is asymmetric and
Supabase keeps the private half, so no supported path signs a token PostgREST
will accept. And the legacy HS256 secret is symmetric, so whoever holds it can
mint `{"role":"service_role"}`, which carries `BYPASSRLS` and turns off every
policy including the cage. A secret that mints the banned key is worse than the
banned key, because there is no key left to rotate away from. *(That argument
does not depend on whether PostgREST still accepts HS256: if it does, the secret
is a live escalation path; if it does not, the route does not exist.)*

Operational consequence: `SUPABASE_ACCESS_TOKEN` reads that secret in plaintext
from the Management API. Treat it as sensitively as the service-role key, and
revoke the legacy HS256 signing key once nothing verifies against it.

Two corrections to what this section used to say:

- It said to widen `karant_claims()` to read the GUC **first**. `0010` reads the
  **JWT first**, GUC second. Identical today, because no token carries a
  `karant` object. It differs only in a future where both exist, and there
  JWT-first is what preserves the can-only-narrow property exactly: a GUC can
  fill a vacuum but can never replace claims that were signed.
- "Safe by construction" was an assertion; it is now a measurement. Every
  `is_agent()` use in `0001`–`0007` was enumerated — 14 policies in `0001` plus
  the bootstrap raise, and one or two each in `0003`, `0004`, `0005`, `0006`,
  `0007`. All are RESTRICTIVE and of the form `not is_agent() or <narrower>`.
  Nothing grants a right on the basis of `is_agent()` being true. Invariant 15
  in `rls-test.mjs` forges the best claims an attacker could pick and measures
  that they *lose* access.

The constraint that shapes the implementation: `set_config(…, is_local => true)`
lasts one **transaction**, and PostgREST gives each request its own. So a
standalone `begin()` RPC would cage nothing, and session-level config would be
far worse — PostgREST pools connections, so it would leak one caller's scope
into an unrelated user's next request. The cage is therefore entered *inside*
the function that does the work, and the agent's whole database vocabulary is
the set of functions that do that. A guard (`agent-uses-caged-rpc`) fails the
build if anything under `src/lib/agent/` reaches a table directly.

What it defends against is the model, not the host. A compromised worker could
decline to enter the cage and would then act as the signed-in user. What it does
stop is the exposure this product actually has: a prompt injection in a pasted
transcript telling the model to read another client's corpus, which fails
because the transaction was narrowed before the injected text was ever read.

**Do not** give the worker the service-role key. `service_role` carries
`BYPASSRLS`, so every policy in `0001`–`0004` — including the agent cage —
stops applying, and the isolation story the product is sold on evaporates.

**Compute.** Start on **Medium ($60–85/mo)**, not the Micro free credit. Micro
will not hold an HNSW index over a real corpus, and discovering that at 200k
chunks costs more than the difference.

**Two hard constraints that shape everything:**

1. **Vercel functions cap request *and* response bodies at 4.5 MB.** There is a
   25.5 MB user manual and a 165 MB zip in the target corpus. **No file byte may
   traverse a Vercel function.** The browser PUTs directly to R2 against a
   presigned URL; the function only ever sees the object key.
2. **Hyperdrive is banned.** It authenticates as a database role and bypasses
   RLS. In a product sold on client isolation, that turns a performance refactor
   into a cross-tenant leak.

---

## 5. Flow diagrams

### 5.1 Ingestion

```mermaid
flowchart TB
  subgraph IN["1 · Add knowledge"]
    direction TB
    U0{"How?"}
    U1["Upload files<br/>md · html · docx · xlsx · pptx<br/>pdf · png · jpg · code · eml · zip"]
    UM["Type it<br/>subject · body · tags"]
    U2["SHA-256 in browser<br/>dedupe before uploading"]
    U3["PUT direct to R2<br/>never through Vercel"]
    U4["documents row<br/>status = pending"]
    U0 -->|file| U1 --> U2 --> U3 --> U4
    U0 -->|text| UM --> U4
  end

  subgraph WK["2 · Job queue — Vercel Cron, 60s"]
    direction TB
    W1["claim 10 rows<br/>FOR UPDATE SKIP LOCKED"]
    W2["classify — free,<br/>before any paid call"]
    W3{"text layer,<br/>or a .docx twin?"}
    W4["parse in-process<br/>OOXML / plain text"]
    W5["Azure DI<br/>Thai OCR + bbox"]
    W6["normalise · chunk<br/>· embed BGE-M3"]
    WR["reaper<br/>stuck rows → failed"]
    W1 --> W2 --> W3
    W3 -->|yes| W4 --> W6
    W3 -->|no| W5 --> W6
    W5 -.-> WR
  end

  DB[("Postgres<br/>chunks · vectors<br/>typed rows · coverage")]
  R2[("R2<br/>originals · raw extract<br/>page renders")]

  subgraph QY["3 · Ask"]
    direction TB
    Q1["one question box<br/>+ scope · no form"]
    Q2{"Coverage gate<br/>critical docs present?"}
    Q3["REFUSE<br/>+ name the missing file"]
    Q4{"Ask, or Run?"}
    Q5{"counting, or semantic?"}
    Q6["SQL over typed rows"]
    Q7["hybrid retrieval<br/>+ rerank"]
    Q8["answer with citations<br/>every anchor validated"]
    Q9["background run<br/>emits .md / .html"]
    QA{"hits a trigger<br/>that needs a human?"}
    QB["stop · write handoff<br/>· raise an ask"]
    Q1 --> Q2
    Q2 -->|no| Q3
    Q2 -->|yes| Q4
    Q4 -->|ask| Q5
    Q5 -->|counting| Q6 --> Q8
    Q5 -->|semantic| Q7 --> Q8
    Q4 -->|run| Q9 --> QA
    QA -->|yes| QB
    QA -->|no| Q8
    QB -.->|answer starts a NEW run| Q9
  end

  U4 --> W1
  W6 --> DB
  W6 --> R2
  DB --> Q2
  DB --> Q7
  R2 --> Q8
```

### 5.2 The answer path

```mermaid
sequenceDiagram
  autonumber
  participant U as User
  participant A as Next.js API
  participant P as Postgres
  participant E as BGE-M3
  participant C as Claude
  participant S as R2

  U->>A: question + scope (1 or up to 5 projects)
  A->>P: check_coverage() on sow / contract / tor / cost_sheet
  alt a commercially critical document is not embedded
    A-->>U: refuse, and name the missing file
  else ready
    A->>A: classify — counting or semantic?
    alt counting / aggregate
      A->>P: SQL over typed rows
      Note over A,P: 159 test cases answered by top-k returns 8<br/>and a confidently wrong number
    else semantic
      A->>A: segment query — Intl.Segmenter('th')<br/>SAME segmenter as ingest
      A->>C: bilingual keyword expansion (~40 tokens)
      A->>E: embed query
      A->>P: dense HNSW k=50 + sparse tsvector
      P-->>A: RRF fusion (k=60) → cap 2 chunks per document
      A->>A: rerank bge-reranker-v2-m3 → k=8
    end
    A->>C: answer with citations enabled
    C-->>A: text + char_location / page_location
    A->>A: validate every document_index against the chunks<br/>actually retrieved — DROP what does not resolve
    A-->>U: answer + clickable citation chips
    U->>A: click a chip
    A->>S: short-TTL presigned URL
    S-->>U: original document, scrolled and highlighted
  end
```

---

## 6. Thai language — non-negotiable requirements

### 6.0 The interface is English. The corpus is Thai.

**Decided 2026-07-30 and implemented.** Two different things, and conflating
them breaks one or the other.

| | Language | Why |
|---|---|---|
| Interface chrome — labels, buttons, nav, errors, empty states | **English** | The product is sold to software houses whose engineering vocabulary is already English. `doc_type`, `clearance`, `coverage`, `citable` have no settled Thai equivalents, and inventing them makes the spec and the screen disagree |
| Corpus content — quoted clauses, filenames, citation snippets, project and client names | **Thai, verbatim** | It is evidence. A translated quote is not a citation, and §8's anchor contract resolves to bytes in a real file |
| Queries | **Either** | `karant_search` segments Thai itself and folds `๐-๙` on the query side as well as at ingest, so `เกิน ๕๐๐ เมตร` finds a clause indexed as `500` (§F). Asked in English, `how far can the buoy drift` finds the same Thai clause — the dense leg is cross-lingual. **A bare `500 metres` does not, and that is by design:** the lexical leg requires all query terms (`'500' & 'metres'`), the chunk says `เมตร`, and making terms optional would admit every chunk containing `500`. Two words with no subject carry no topical signal in either leg. Redrafted 2026-08-01 — see SPRINTS.md S3 |
| Answers | **Follows the source** | A Thai clause is quoted in Thai. The prose around it follows the question |

What this constrains, concretely:

- **`layout.tsx` keeps Sarabun's `thai` subset.** Every quoted clause, filename
  and citation snippet on screen comes out of a Thai government document.
  Dropping the subset renders those in a fallback face, or as boxes — and the
  face Sarabun matches is the one embedded in the source PDFs, so a quote looks
  the way the reader saw it.
- **`<html lang="en">` describes the interface**, which is what a screen reader
  uses to pick a voice. A rendered Thai passage carries its own `lang="th"` on
  the element.
- Dates and numbers format `en-GB`. `฿` stays on `contract_value_thb`, which
  genuinely is baht — **never** on a `*Usd` field. One such mix-up was found and
  fixed during the conversion.
- **`npm run guards` fails on any Thai character under `src/`** (rule
  `no-thai-in-ui`). A Thai literal there is a hard-coded label that slipped back
  in — real Thai content arrives at runtime from the database and never appears
  in source. Canary-tested in both directions.
- The rare legitimate Thai literal in `scripts/` or `mcp/` — the `hasThai`
  character class, the U+0E33 explanation, a corpus fixture — carries a
  `guard-allow:no-thai-in-ui` marker at the line saying which it is.

**This is not i18n.** There is no dictionary module, no locale cookie and no
second interface language. If Thai is ever wanted as a *switchable* UI language
that is a separate piece of work, and it starts by extracting the strings this
section deliberately hard-codes.

### 6.1 Correctness requirements

Every item here was measured against the real corpus. Getting any one wrong
fails silently, which is why they are listed rather than left to judgement.

1. **Segmentation.** `new Intl.Segmenter('th', {granularity:'word'})`, ICU,
   built into Node. Write the result to `chunks.text_seg`. Postgres has **no
   Thai text-search configuration** — the default parser splits on whitespace,
   Thai has none, so an entire sentence becomes ONE lexeme and `ts_rank` returns
   0 with no error. The query must be segmented with the **same** segmenter.

2. **NFC exactly once**, in the ingest worker, immediately after extraction and
   **before** chunking, offset computation, hashing, embedding, or storage.
   **NFKC is forbidden**: `ำ` (U+0E33) carries a compatibility decomposition, so
   every NFKC pass shifts all subsequent character offsets. It presents as "the
   highlighter is slightly off on some documents" and drifts further with each
   `ำ`. Audit every text-cleaning package you add.

3. **Thai numerals** `๐-๙` → `0-9` in indexed and embedded text; preserve the
   original for display. The ทุ่นทะเล TOR writes `SIM ๔G/๕G`, `Firefox Version ๖๘`,
   and `เกิน ๕๐๐ เมตร` — that last is the buoy drift alert threshold, the single
   hardest number in the document.

4. **Buddhist Era → CE** (CE = BE − 543). Excel serials → dates
   (`serial − 25569`, minding the 1900 leap-year quirk).

5. **Chunking anchors on characters, not tokens.** The same Thai sentence
   measures 71 tokens on `cl100k` and 31 on `o200k`. Target 900 Thai characters,
   range 600–1,200, hard max 1,600, overlap 150 snapped outward to a word
   boundary, minimum 120 with merge-into-previous. Split priority: clause regex
   (`4.3.1.2.14`, `๔.๖`) → blank lines → `Intl.Segmenter` word boundaries →
   grapheme clusters as the floor. **Never** use a recursive splitter whose
   ladder ends in `''`: on Thai it slices mid-syllable and separates a consonant
   from its vowel.

6. **`<w:br/>` inside a Thai run is a space-less JOIN, never a paragraph break.**
   The four in `SOW-DMCR-MOU.docx` exist purely for visual justification and
   split clause (6) mid-sentence between `แสดงผลได้` and `บนหน้าจอ`.

7. **Never use the regex `/<w:t[^>]*>(.*?)<\/w:t>/` on DOCX.** It also matches
   `<w:tab .../>` and inflated one measured extraction 6× (15,815 characters of
   XML soup against 2,616 correct) — all of which would have been chunked,
   embedded, and cited as contract language.

8. **Glyph corruption is per text run, not per file.** A single PDF embeds up to
   eight subset fonts of the same family with different broken CMaps; in one
   file `่` extracts as `A` in headers and `E` in body text. No normalisation
   table can exist. Detect by the ratio of Thai consonants (U+0E01–U+0E2E) to
   combining marks (U+0E31, U+0E34–U+0E3A, U+0E47–U+0E4E), set
   `chunks.quality_flag = 'glyph_corrupt'` and `citable = false`. Such chunks
   may inform an answer; they must never appear inside quotation marks.

9. **Character offsets are safe for Thai — with one guard.** The Thai block is
   entirely BMP, so JS and Postgres agree. Compute offsets with `Array.from()`
   (codepoints), not `String.length` (UTF-16 units), and assert at ingest that
   `Array.from(text).length === char_length(text)`. **On scanned pages, char
   offsets are the wrong anchor entirely** — they index a string the user has
   never seen. Use `bbox` on the rendered page plus per-region confidence.

10. **Do not index screenshot manuals as prose.** The 141-page GIT user manual
    is 36.3% exact-repeat segments, all glyph-corrupted, with no DOCX twin.
    Classify `doc_type = user_manual` at ingest and route to a **section-level**
    summary index: one chunk per numbered section, built from the heading plus a
    vision summary of that section's screenshots, anchored to a page range.

11. **Add `Noto Sans Thai` / `Sarabun` to the font stack.** Latin-only subsets
    make every Thai title and citation snippet fall back silently.

---

## 7. Ingestion pipeline — the order matters

1. **Hash in browser** — streaming SHA-256 via `hash-wasm`. `SubtleCrypto` has
   no streaming digest and OOMs the tab on a 2 GB file.
2. **Dedupe before paying for anything** — `select 1 from documents where
   org_id=$1 and sha256=$2`. Measured: 56 files collapse to 51 on the GIT corpus.
3. **Presigned upload direct to R2** — single PUT below 16 MiB, multipart above.
   R2 is stricter than S3: minimum part 5 MiB, maximum 10,000 parts, and **all
   parts except the last must be identical in size**. Expose `ETag` in bucket
   CORS or the browser cannot read its own part ETags. Key is
   ~~`org/{org}/project/{project}/{sha256}`~~ **`{org_id}/{sha256}`** —
   content-addressed, so re-upload is idempotent by construction.

   *Corrected 2026-08-01, while implementing it.* The project segment cannot be
   in the key. Dedupe is `documents_sha_unique (org_id, sha256)` — ORG-scoped,
   not project-scoped — so the same file uploaded to a second project in the
   same org would compute a different key, upload a second copy of identical
   bytes, and then have its `documents` row rejected by the unique constraint
   anyway. The segment would cost an upload and buy nothing.
   Org-scoping the key is also the tenant boundary: R2 has no row-level
   security, so the object store sits OUTSIDE what RLS defends, and the prefix
   is the only thing keeping one tenant out of another's namespace. It is built
   server-side from `karant_whoami()`, never from a request parameter.
   Deliberately NOT deduped across orgs: one client deleting a file would remove
   another client's only copy, and the existence of a shared key leaks that a
   second tenant holds the identical document.
4. **Expand archives, hashing the inner entries** — not the zip. The GIT
   `OneDrive_1_19-07-2026.zip` is a verified 100% duplicate of the tree extracted
   beside it. Use a zip library honouring the UTF-8 flag bit (0x800); shelling
   out to `unzip` on Windows mojibakes every Thai entry name.
5. **Classify — free, and before any paid call.** mime, page count, font-object
   presence, Thai-corruption ratio, DOCX-twin match, template detection,
   fragment detection. This step decides every later cost.
6. **Route — PDF is decided PER PAGE, on text-layer presence.** DOCX/XLSX are
   parsed in-process, never sent to a vendor: any path that renders
   DOCX→PDF→OCR reintroduces the exact glyph corruption you are paying to
   escape.
   For PDFs, a page yielding **≥40 characters** of extractable text is parsed
   in-process as `pdf_text` (char offsets *and* bbox), whether or not a twin
   exists. A clean DOCX twin replaces the **text** of a corrupt text layer — it
   is **not** the OCR trigger. Only pages with no text layer
   (`documents.has_text_layer = false`) go to Azure DI.
   **Measured across the three corpora: 29 PDFs, 551 pages, 470 have a text
   layer, 81 do not (14.7%).** Route per page, not per file — the two SOWs are
   wholly scan-only, but the delivery doc, cost sheet, project plan and
   operation guide each hide only 1–3 scan-only pages inside an otherwise
   text-bearing file. Gating on twin-absence instead would bill OCR on ~470
   pages that already carry exact coordinates, and then discard those
   coordinates, because §8 forbids char offsets on a `pdf_ocr` anchor.
   This one rule takes OCR from a **measured $5.51 to a measured $0.78 per project.**

   **OCR does not go through OpenRouter, and there is a trap in not saying so.**
   OpenRouter's parsed-PDF response is a closed two-member union —
   `{type:'text'}` or `{type:'image_url'}` — with no field on any engine at any
   price that can carry a bounding box. Mistral OCR *computes* the geometry and
   OpenRouter discards it. Worse, `mistral-ocr` is the **default** engine when a
   PDF is posted to `/chat/completions` with no engine specified, it uses
   OpenRouter's own Mistral key regardless of BYOK, and it bills your OpenRouter
   account — so one careless code path sends NDA-bound scans through a vendor
   nobody chose. The `cloudflare-ai` engine labelled *Free* is not an OCR engine
   at all; it is Workers AI `toMarkdown`, already disqualified. And `pdf-text` is
   deprecated and **silently redirected** to `cloudflare-ai` while still
   validating as an enum value.
7. **Submit, then poll — Azure DI has no webhook.** It answers `202 Accepted`
   with an `Operation-Location` header that the *client* polls; there is no
   callback URL anywhere in the API. Any route built as an "Azure DI webhook
   receiver" would never fire. Store the operation id on the row in the same
   transaction that marks submit done, leave `status='extracting'`, and poll.
   Polling is nearly free: under Fluid Compute, time spent waiting on I/O is not
   billed as Active CPU.
   **The reaper is still not optional**, and it must cover **both**
   `extracting` and `captioning` — a stalled operation otherwise leaves a
   permanently invisible hole, and the system keeps answering fluently from a
   78%-complete index with no idea.
8. **Persist raw extractor output to R2 before parsing it**, keyed on
   `(sha256, extractor_version)`. Extraction is the largest single ingest cost —
   measured **$5.51 of a ~$9.83 per-project ingest**, falling to **$0.78**
   once the text-layer gate lands. Vision captioning is the other $4.30 and
   becomes the largest line after that, so **cache it on
   `(sha256, page_index, image_index)` too**. Both are irreversible spends that
   a re-chunk must never re-pay, and the chunking strategy will change a dozen
   times.
9. **Do not rasterise server-side for the viewer.** Serve the original PDF by
   short-TTL presigned R2 URL and render it client-side with **pdf.js**, drawing
   the Azure DI polygon as an SVG overlay. `PageViewport` already folds CropBox,
   the viewBox origin and `/Rotate` into its transform, and since
   `pdfjs-dist` 5.4.624 pdf.js decodes JBIG2 with the PDFium decoder compiled to
   WASM — the same C++ that a server-side renderer would have run.
   Server rendering survives only for **export, share, print and thumbnails**,
   in one on-demand Vercel function using `@hyzyla/pdfium` (MIT, pure WASM, no
   native binding). Nothing here needs Python or a subprocess — which matters,
   because §10 states this stack has neither.
   Get embedded images from Azure DI itself by passing `output=figures` on the
   Analyze call you already make, and copy the crops to R2 inside the result
   window. **Never** lift the one-image-per-page XObject: on the ทุ่นทะเล TOR the
   image sits at y-offset 502.4 under a clip path, so XObject-derived bboxes are
   wrong by more than half a page.
10. **Filter first, then caption.** A free CPU cascade in `sharp` +
    `node:crypto` — SHA-256 exact dedupe, minimum dimension and area, aspect
    ratio, colour count and entropy, dHash near-dupe clustering, and a pHash
    seen in ≥3 files flagged as a logo and captioned once — models
    **1,658 → ~363 images (−78%)**. This is the cheapest work in the pipeline:
    no vendor, no model, no GPU, no Thai-language risk, and fewer duplicate
    captions means less retrieval noise.
    Caption the survivors on **`claude-haiku-4-5`, Anthropic SDK direct**
    (~$0.94/project). **Downsample every crop to ~1280px on the long edge before
    sending** — Claude bills images at roughly `(width × height) / 750` tokens,
    so image size, not image count, is what moves this bill.
    Gemini 2.5 Flash Lite through OpenRouter is ~$0.86/project cheaper; §4.2
    explains why that saving is declined. If Week 0's Thai screenshot comparison
    shows Claude materially worse, switch this one line — re-captioning a corpus
    costs $0.08.
    **Meter and cap per project**: vision scales with embedded image count,
    which correlates with nothing visible before opening the file. OCR does not
    — it scales with scan-only page count, which `classify` measures exactly and
    for free, which is why OCR is gated and vision is capped.
11. **Normalise** (section 6).
12. **Chunk** (section 6).
13. **Suppress noise** — strip headers/footers appearing on >20% of pages
    (`โครงการงานพัฒนาปรับปรุง GIT Omni Channel` appears 141 times, once per page),
    MinHash chunk dedup above 0.8 Jaccard, and cap any one document at **2 of
    the final 8** results. The cap is enforced in `search_chunks()`, not in
    application code, so every caller — web app, MCP server, CLI — inherits it.
14. **Embed** — BGE-M3 → `vector(1024)`, batches of 128.
15. **Extract typed tables to SQL, not to chunks** — `corrections`, `defects`,
    `test_cases`, `risks`, `traceability`, `cost_lines`, `payment_milestones`,
    `sla_terms`. Route counting questions to SQL.
    Use **`claude-haiku-4-5` with a JSON schema per table** (~$0.30/project).
    Note this is a **text** task, not a vision one: the input is already-parsed
    cells from the in-process XLSX/DOCX reader, so the Thai-vision benchmark
    that favours Gemini does not apply here at all. Every extracted row must
    carry `document_id` and `anchor` — a count with no resolvable source is not
    an answer this product may give.
    **None of these eight tables exists yet.** `0001` declares 12 tables, `0003`
    adds `project_members`, `0004` adds `permission_audit` — 14 in `public`, and
    not one of them is a typed table. Writing `0005_typed_tables.sql` is Phase 1
    work: same tenancy shape as everything else (denormalised `org_id` and
    `project_id`, `sensitivity`, RLS through `visible_project_ids()`, and the
    `agent_cage` RESTRICTIVE policy). §12E's "answered by SQL over
    `test_cases`" cannot pass until it lands.
16. **Update coverage** — source completeness (outline discontinuity, printed
    page range vs page count) and index completeness per `doc_type`.

**Phase boundary.** Steps 1–8 plus chunk/embed of text-layer content must
complete in **under ~90 seconds** for a 56-file project; 284,696 characters of
already-extractable text is a usable index. Serve answers from there with an
explicit banner. Steps 9–16 run 25–60 minutes. **Never show a single aggregate
ETA** — variance across files is two orders of magnitude.

---

## 8. The answer contract

**The coverage gate runs before retrieval, never after.** A system that searches
first and checks second will always find a reason to answer.

```
check_coverage(project_id) returns FOUR reasons, not two. Handle all of them:

  reason = 'no_documents'
      → nothing uploaded. Say so; offer to ingest.

  reason = 'no_commercial_documents_uploaded'      ← ready = TRUE
      → the gate PASSES because critical_total = 0, and that is the trap.
        Nothing that could answer a contract question was ever uploaded.
        Refuse commercial questions anyway, and say which types are absent.

  reason = 'commercial_documents_not_ready'        ← ready = FALSE
      → refuse, and name missing_files back to the user.

  reason = 'ok'
      → proceed.

Never answer a commercial question from whatever happens to be indexed.
```

**Three answer states. Never collapse them.**

| State | When | Must say |
|---|---|---|
| **Answered** | The documents state it | Verbatim Thai quote + `[S1]` + file and page |
| **Silent** | Relevant documents are indexed but do not address it | "Document X does not cover this — that is silence, not a negative finding" |
| **Absent** | What would answer was never uploaded | Name the missing file, offer to ingest it |

Reporting *absence of a clause* as *absence of an obligation* is the worst
output this product can produce.

**All three states are written in English; the quoted clause and the named file
stay Thai** (§6.0). A refusal reads *"The contract that would answer this was
never uploaded — `สัญญาจ้างทำของ` is missing from this project"*: the sentence is
English so the reader knows what happened, the filename is verbatim so they can
go and find it. Never translate a filename into a refusal — the user has to
match it against what is on their own disk.

**Citation anchors are polymorphic, with a discriminator:**

| Source | Anchor | Rendering |
|---|---|---|
| `pdf_text` | `page_index`, `page_label`, `char_start/end`, `bbox` | scroll and highlight (`page_index` ≠ `page_label`: the manual prints "หน้า 18" on PDF page 21) |
| `pdf_ocr` | `page_index`, `bbox`, per-region confidence | box on the rendered page — **no char offsets** |
| `ooxml_docx` | `part`, `paragraph_index`, `run_index`, `char_start/end` | **no page number**; OOXML has no page model until rendered |
| `xlsx` | `sheet_name`, `sheet_id`, `anchor_cell`, `cell_range`, `header_path`, `record_label` | a resolved table fragment, not a cell reference |
| `image` | `page_index`, `image_index`, `bbox`, `source` | `source` is mandatory — a caption is an inference |
| `ooxml_pptx` | `slide_index`, `shape_index`, `char_start/end` | one chunk per slide + speaker notes |
| `plain` | `char_start/end` | `.md`, `.txt`, `.html`, code, email bodies |
| `manual` | `author`, `written_at` | a typed note — the author *is* the provenance |

`chunks.anchor_kind` admits exactly these **eight** values (see the CHECK in
`0001_init.sql`). A ninth will fail the constraint at insert; a missing branch in
the viewer fails silently and renders nothing.

Why `xlsx` cannot cite a cell: `19.WP-SE-Traceabilities-01` declares 1010 × 30
cells and holds 193 non-empty (0.64% density) with 108 merge ranges. One logical
requirement spans B12:M24, with the column name in row 10. Citing "C17" yields a
bare string with no requirement id, no module, no test result, and no column
meaning.

**Every returned `document_index` is validated against the chunk ids actually
retrieved. Unresolvable citations are dropped, not rendered.**

---

## 9. Roles

```
owner   50   account holder · at least one must always exist · also grants permissions
admin   40   the role whose PURPOSE is granting permissions
manager 30   all projects · contracts · costs · approves high-risk asks
senior  20   answers asks · accepts ADRs
junior  10   reads assigned projects · uploads · drafts
```

Two independent mechanisms, deliberately not merged:

- **Clearance (vertical)** — an integer on the user vs `sensitivity` on the row.
  `contract` and `cost_sheet` are 30; `sow` and `tor` are 20. Denormalised onto
  `chunks` so the predicate stays flat.
- **Assignment (horizontal)** — manager and above see every project; senior and
  junior see only `project_members` rows.

`can_manage_permissions()` is a **named capability, not a rung** — it is
`role in ('owner','admin')`, so owner grants permissions as well. A manager sees
every project, every contract and every cost line, and approves the riskiest
escalations, and still cannot add a person or change a role.

If you later need an admin who manages accounts but cannot read margins, you
change one number in `role_rank()` and **no permission policy text moves** —
but note the behaviour does: every write policy on `org_members` also carries
`role_rank(role) <= karant_clearance(org_id)`, so lowering admin's rank below
manager would stop an admin managing managers. Change the number and re-run
invariants 11 and 12.

**The UI is not the boundary.** Hiding a nav link is presentation; redirecting is
courtesy. Build every page as though the route check did not exist.

---

## 10. Reporting rule — never claim completion

There is no execution environment. Vercel has no filesystem and no subprocess:
nothing can clone a repo, install dependencies, build, or run a test suite.
Functions 8 (Execute) and 9 (Verify) have no home on this stack.

| Never write | Write instead |
|---|---|
| "Built the system" | "Drafted — not run, not tested" |
| "Fixed the bug" | "Proposed one approach; someone must run the tests" |
| "All tests pass" | "Wrote 12 test cases; none have been executed" |
| "Ready for production" | "Ready for review — not built, not deployed" |

Every generated `.md` carries this header, and every completed run card shows it
on screen:

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

When an export leaves the system, embed a **non-removable provenance appendix**.
If an AI-drafted document reaches a client, its accuracy falls under the
warranty clause of the delivery contract.

---

## 11. Pages to build

| Route | Purpose | Notes |
|---|---|---|
| `/login`, `/signup` | Supabase Auth, email + password | No Turnstile in Phase 1 |
| `/onboarding` | Signed in but attached to no org | `bootstrap_org()` |
| `/projects` | Client → project list, per-project coverage summary | Landing page |
| `/projects/[id]/upload` | Drag-drop + manual text entry (subject / body / tags) | Per-file progress, never a single bar |
| `/projects/[id]` | Document list with status, sensitivity, fragment and duplicate states | "skipped, duplicate of X" — otherwise users think files were lost |
| `/ask` | One question box + scope picker | **No form.** Shortcut chips only |
| `/sources/[documentId]` | Source viewer: scroll-and-highlight, or bbox overlay on a rendered page | The citation is the product |
| `/asks/[id]` | Answer an escalation | Options, trade-offs, provenance, cost of waiting, a default |
| `/usage` | Spend by project and by kind | Manager and above |
| `/admin` | ✅ built | Admin and owner only |
| `/agents` | ✅ built | Three lanes, 3s poll |

**Every string on every page above is English (§6.0).** Thai appears only as
content the database returned — a project name, a filename, a quoted clause —
and `npm run guards` fails the build on a Thai literal anywhere under `src/`.

**Cost visibility is a first-class UI concern, not an afterthought.** Free paths
(`.md`, `.html`, `.docx`, `.xlsx`, `.pptx`, code, email, **text-layer PDF pages**,
manual entry) may be uploaded without limit — that is 470 of 551 measured pages.
Paid paths pass through `classifyDocument()` first, are metered against
`usage_ledger`, and are capped per project:

| Paid path | Driver | Measured per project |
|---|---|---|
| OCR — Azure DI | scan-only **page** count · known exactly at classify time | 81 pages, 78 after dedupe ≈ **$0.78** (measured) |
| Vision captioning | embedded **image** count · unknowable before opening the file | ~363 of 1,658 after the cascade ≈ **$0.94** |
| Embeddings | tokens | ~$0 on the free tier |

**Never estimate cost from file size** — `Project_ DMCR MOU.docx` is 300 KB
containing 428 characters of text; 331 KB of it is embedded fonts. Count pages
and images during `classify`, and ask the user to confirm above a threshold.

---

## 12. Acceptance criteria

Phase 1 is done when every box below is checked and demonstrable on a freshly
provisioned `karant-stage` project (`supabase db push` applying `0001`→`0005`,
then `psql -f seed.sql`).

**One caveat about the seed.** `seed.sql` writes `embedding = NULL` throughout,
because SQL cannot call an embedding model. Everything lexical, every coverage
and role criterion, and the whole answer contract are demonstrable on the seed
alone. Anything that depends on **dense** retrieval — hybrid ranking, the
reranker, cross-project semantic questions — requires one real ingest run first.
Mark those boxes as needing a live corpus rather than pretending the seed
covers them.

### A. Foundations

- [ ] `npm run build` — TypeScript strict, zero errors
- [ ] `supabase db push` applies `0001` → `0004` cleanly against a brand-new hosted project, with no manual SQL-editor steps
- [x] `npm run rls-test` — **23/23 pass**, over the session pooler.
      **REDRAFTED 2026-08-04** from *"12/12 pass, run against `karant-test`"*,
      and **CLOSED 2026-08-06**. The suite grew twice since that was written —
      12 → 16 (the agent-cage invariants) → 23 (chunk writer 17–19, coverage
      gate 20–21, classification-as-security 22–23) — and for two days this box
      was open on 7 invariants that had never executed, not merely on a re-run.
      They were run on 2026-08-06: **23/23**, both interlocks supplied
      per-command rather than from `.env.local`, with a before/after census
      showing nothing outside the fixtures was touched. **The evidence for this
      tick is that recorded run — SPRINTS.md §"Invariants 17–23 have now been
      run" — not a reading of the file.** `karant-test` was cut on 2026-08-01;
      the target is `karant-stage`
- [ ] The test script refuses unless all **four** interlocks hold: `DIRECT_URL`
      is not the port-6543 transaction pooler; `KARANT_ALLOW_DESTRUCTIVE_TEST=1`;
      the target ref does **not** equal `KARANT_PROD_PROJECT_REF` (no flag, no
      override, on purpose); and `KARANT_TEST_PROJECT_REF` **equals** the target
      ref rather than merely being present.
      **CORRECTED 2026-08-13.** This box described *three* guards, the third
      being "a *string* check, so a project literally named `karant-test` is the
      only thing that makes it automatic". A Supabase session-pooler string
      carries the project REF and never the project NAME, so that `/test/i` grep
      could never match and renaming a project would not have changed the
      connection string — the check could not pass and its remedy did not exist,
      so the only way through was always the override. Replaced by the ref
      comparisons above. Never infer the target from the URL's text; compare
      refs
- [x] No secret VALUE reaches the client bundle. Grepping for env-var *names* in
      `.next/static` proves nothing — Next.js inlines only `NEXT_PUBLIC_*`, so
      the name never appears anyway.
      **CORRECTION, 2026-07-30.** This box used to say "grep for `sk-ant-`, `eyJ`,
      the R2 access-key pattern". Two of those three are wrong against a correct
      build. `NEXT_PUBLIC_SUPABASE_ANON_KEY` **is** a JWT beginning `eyJ` and is
      inlined on purpose, so grepping `eyJ` fails every correct build; and the R2
      access key is 32 lowercase hex, the same shape as every webpack chunk hash.
      `scripts/guards.mjs --bundle` instead **decodes** each JWT it finds and
      reads `role`: `anon` passes, anything else fails. Proven in both directions
      — a synthetic `role=service_role` key placed behind a `NEXT_PUBLIC_` name
      produced 3 hits and exit 1; the same build with `role=anon` produced
      "50 files, 3 inlined JWTs, all role='anon'" and exit 0.
      It also refuses to report green on a build made with an **empty** anon key,
      because finding no key in a build that inlined no key proves nothing.
      `sk-ant-` and `postgres://` are still literal greps and are still correct.
- [x] Every table in `public` has `relrowsecurity = true` (invariant 1) —
      **26 tables**, all true, 24 also `FORCE`. Note what FORCE does *not* buy
      here: `postgres` owns every table and carries `rolbypassrls`, and BYPASSRLS
      beats FORCE. FORCE matters for a future non-superuser owner; today the
      boundary is that `authenticated` is neither the owner nor BYPASSRLS.
      The same fact is why every SECURITY DEFINER function is a deliberate hole
      in RLS and has to restate what the policies would have enforced
- [x] Hyperdrive appears nowhere in the codebase; a lint rule enforces it —
      `no-hyperdrive`, 44 files
- [x] The service-role key is not imported anywhere under `src/` or `mcp/`; a CI
      grep enforces it — `no-service-role`, 30 files
- [x] The agent-token route is decided, implemented, and written down —
      **user token + transaction-local `karant.claims` GUC**, `0010_agent_claims.sql`,
      reasoning in §12A above. Proven by invariant 3 (JWT claims) *and* by
      invariants 13–16, which exercise the mechanism production actually has.
      Canary-tested: reverting `karant_claims()` to its pre-`0010` body turns
      13, 14 and 15 red and exits 1
- [x] **Nothing `anon` or `PUBLIC` holds in `public` is reachable** —
      `0008` (tables, views, matviews), `0009` (routines), `0011` (the repair
      that `ALTER DEFAULT PRIVILEGES` turned out not to perform). Measured:
      anon grants 189 → 0, `authenticated` TRUNCATE/REFERENCES/TRIGGER 78 → 0,
      routine EXECUTE grants to anon/PUBLIC → 0. `GET /rest/v1/orgs` as anon went
      from `200 []` to `401`. `npm run db-checks` check 7 fails if one returns;
      canary-tested with a function that skipped the lockdown

### B. Week 0 gate

- [ ] 20-page Thai golden set hand-transcribed and committed
- [ ] Azure DI vs Typhoon CER scored and recorded, including seal-occluded regions
- [x] **`show_trgm('ค่าใช้จ่าย')` recorded, 2026-07-31.** Two properties, two answers: pg_trgm DETECTS mark presence (`similarity('ค่าใช้จ่าย','คาใชจาย')` = 0.2) but does NOT distinguish tone marks (`similarity('ค่า','ค้า')` = **1.0** — mai ek and mai tho hash to the same 3-byte bucket, and ค่า is 'cost' while ค้า is 'trade'). `decisions_question_trgm` in `0004` therefore **stands as a FUZZY candidate index only**; nothing may use trigram similarity for exact Thai discrimination. `search_chunks()` over `text_seg` uses no trigrams and is unaffected. No PGroonga migration. See SPRINTS.md S0 for the two checks that each got half of this wrong
- [ ] `Intl.Segmenter('th')` verified in Node on Windows against a real TOR sentence

### C. Ingestion

- [ ] A 25.5 MB PDF uploads successfully; **no file byte passes through a Vercel function** (verify in the network tab: the PUT goes to R2)
- [ ] A 165 MB zip expands; inner entries are hashed individually; the duplicate tree beside it is detected and **skipped, not re-ingested**
- [ ] Re-uploading a byte-identical file returns `deduped: true` and uploads nothing
- [ ] A 56-file project reaches **queryable-from-text-layer in under 90 seconds**
- [ ] Killing the worker mid-run and restarting loses nothing and **re-pays no extraction cost**
- [ ] A document stuck in **`extracting` OR `captioning`** past the timeout is moved to `failed` by the reaper with a distinct reason — the index in `0001_init.sql` already covers both states; the reaper must too
- [ ] A single clean text-layer file is queryable in **one invocation**, not nine cron ticks (§4.2 drain loop), and the first drain is fired synchronously from the upload handler
- [ ] Re-running any pipeline step is idempotent on its natural key — cron delivery is best-effort in both directions, so a step can be skipped silently *or* fired twice
- [ ] Per-file progress distinguishes: processing · deduped · blank template · fragment · failed-and-retryable
- [ ] Manual text entry creates a `documents` row with `source_type='manual'`, skips extraction entirely, and is searchable

### D. Thai correctness

- [x] **The interface is English and stays English (§6.0).** `npm run guards` rule
      `no-thai-in-ui` fails the build on any Thai character under `src/`, and is
      canary-tested in both directions — reintroducing `โครงการ` as a heading
      produced a hit and exit 1; removing it went green. `<html lang="en">`, and
      `/login` and `/signup` render with **zero** Thai characters in the HTML
- [x] **Thai content still renders.** `layout.tsx` keeps Sarabun's `thai` subset,
      because every quoted clause and filename on screen is Thai. Deleting that
      subset is how citations become boxes
- [ ] `to_tsvector('simple', text_seg)` on a real Thai clause yields **more than one lexeme**; the unsegmented form yields exactly one (both asserted in CI).
      **CORRECTED 2026-08-01:** the second half is too strong for a real chunk.
      An unsegmented 200–600 character chunk yields THREE lexemes, because Thai
      documents do use spaces at clause boundaries and `to_tsvector` splits on
      whitespace. "Exactly one" holds only for an unbroken run — measured, a
      **142-character unbroken Thai run → 1 lexeme**. The invariant now asserted
      is the ratio: **1.73× mean**, alarm below 1.4×
- [ ] Thai numerals fold on **both** the document side and the query side, and
      the buoy drift clause is reachable in Thai and in English.
      **REDRAFTED 2026-08-01** from *"Searching `เกิน ๕๐๐ เมตร` and `500 metres`
      both return the buoy drift clause"* — the bare `500 metres` misses on both
      retrieval legs, and closing it meant relaxing the AND in `0002_search.sql`
      at a corpus-wide precision cost. Full reasoning and the four assertions
      that replace it are in SPRINTS.md S3. **Still unproven against the real
      document:** the ทุ่นทะเล TOR is scan-only, so this is measured on a
      hand-written fixture until S4 OCR lands
- [ ] No code path CALLS NFKC normalisation. Grep for the call form —
      `normalize\(['"]NFK` — not the bare string `NFKC`, which legitimately
      appears in the explanatory comment in `mcp/index.mjs` and would fail this
      box forever against a correct codebase
- [ ] `Array.from(text).length === char_length(text)` asserted at ingest; the job fails loudly otherwise
- [ ] A glyph-corrupted chunk is retrievable, is marked `citable = false`, and **cannot be quoted verbatim** in an answer
- [ ] The 141-page user manual contributes **section-level chunks only**, and does not crowd the top 8 for a query containing `ข้อมูล`

### E. The answer contract — the core of the phase

- [ ] Asking about **penalty terms** on the ทุ่นทะเล project **refuses** and names `สัญญาจ้างทำของ` as missing
- [ ] Asking about a topic the documents genuinely do not cover returns **"silent"**, distinct from "absent"
- [ ] Every factual sentence in an answer carries a citation marker
- [ ] Clicking a citation on a **text-layer PDF** opens the page and highlights the exact span
- [ ] Clicking a citation on a **scanned page** draws a bbox on the rendered image and shows OCR confidence
- [ ] Clicking a citation on an **`.xlsx`** shows a resolved record — requirement id, module, header path, test result — not a cell reference
- [ ] A fabricated `document_index` from the model is **dropped**, not rendered
- [ ] "How many test cases failed?" is answered by **SQL over `test_cases`**, returns the true count, and does not go through top-k retrieval
- [ ] Cross-project, same client: "what does DMCR always require of us?" surfaces ThaID SSO, the departmental PDPA form, and the NCSA interconnection standard from **both** DMCR projects
- [ ] Cross-**client** retrieval is blocked **where it is actually reachable**: `karant_search` accepts up to five `project_ids` and nothing today stops those spanning two clients. Assert server-side that every id in one call resolves to a single `client_id`, and cover it with a test — "not reachable from any UI path" is an unbounded negative that exempts the one surface with the hole

### F. Roles

- [ ] A junior cannot see `cost_sheet` **documents or their chunks** (invariant 8)
- [ ] A senior sees only assigned projects; a manager sees the whole org (invariant 9)
- [ ] A `touches_auth` ask can be answered only by a manager (invariant 10)
- [ ] A manager **cannot** change any role or assign any project (invariant 11)
- [ ] An admin cannot promote themselves, or anyone, to owner (invariant 12)
- [ ] Deleting the last owner is rejected by the constraint trigger
- [ ] Every role change and project assignment appears in `permission_audit`, written by trigger, and cannot be edited or deleted

### G. MCP

- [ ] All 7 tools respond correctly through the MCP Inspector
- [ ] The server works in Claude Code **and** one non-Anthropic client (Cursor or Windsurf)
- [ ] A junior's token returns strictly fewer results than a manager's for the identical `karant_search` call — **with no change to the server code**
- [ ] `karant_search` attaches a coverage warning to every result set, whether or not `karant_check_coverage` was called first

### G2. The things §7 and §14 call mandatory

- [ ] **The eval harness exists and runs on every merge** — 100–150 frozen question / answer / expected-source triples, printing recall@8, MRR and an NLI citation-validity delta. §14 says without it every quality decision for six months is made on vibes; a requirement with no box is a wish
- [ ] **The text-layer gate is measured, not assumed** — `pypdf` page probe over the corpus, and the Azure page count reconciled against the actual bill. Expect ~81 of 551, not ~500
- [ ] **Every paid call writes `usage_ledger`** with `idempotency_key = {job_id}:{step_name}`, and `/usage` shows spend per project split by kind
- [ ] **The filter cascade's real reduction is recorded per stage** on the 56-file corpus. Only the 36.3% exact-repeat figure is measured; 78% end-to-end is a model
- [ ] **CI exists at all.** There is no `.github/`, no ESLint config and no test runner in the repo today, yet six boxes above say "a CI grep enforces it". Either stand up the workflow or strike the word CI from those boxes

### H. Honesty

- [ ] No generated artifact or UI string claims a build, a test run, or production readiness
- [x] **The AI-draft banner reads identically everywhere**, in English, matching
      `CLAUDE.md` verbatim: `⚠ AI draft · not run · not tested · not reviewed` /
      `Karant reads documents and proposes approaches. It cannot execute code.`
      The agents dashboard previously carried a Thai paraphrase of it, so the
      banner a user saw and the banner the spec mandated were two different
      texts. They are now one string
- [ ] Every completed run card and every generated `.md` carries the AI-draft header
- [ ] Exports embed a non-removable provenance appendix
- [ ] A document whose internal client name disagrees with its project is **flagged as a conflict**, not silently resolved
- [ ] Infrastructure secrets (production IPs, DB host:port, credential paths, live share links) are detected **before upload**, not flagged afterwards

---

## 13. Open questions — escalate, do not guess

1. **What does a signed Thai government `สัญญาจ้างทำของ` say** about
   confidentiality, IP, sub-contracting, and post-termination return-or-destruction?
   No document in any corpus settles this, and it determines whether Karant is
   legally allowed to hold this material at all. Get one signed contract on disk
   **before** a customer's corpus enters Supabase.
2. **What is Azure DI's measured CER** on seal-occluded Thai? Everything
   downstream rests on a bought dependency never tested on the hardest inputs.
3. **What do M365 Copilot and SharePoint return** for the same twenty questions
   on the same three folders? The files already live in OneDrive. If the delta is
   only scanned Thai and counting questions, the product is narrower and sharper
   than currently scoped — worth knowing before week 2.
4. **Data residency.** Supabase's nearest region is Singapore; R2's jurisdiction
   restrictions cover only `eu` and `fedramp`. If a government-adjacent client
   demands in-country residency, this stack cannot satisfy it. Re-verify
   Cloudflare's current jurisdiction list before any customer-facing DPA.
5. **PDPA sub-processor position.** Karant is a sub-processor under s.40. A
   signable DPA and a named sub-processor list (Supabase, Cloudflare, Anthropic,
   Microsoft/Azure DI, the BGE-M3 host) are launch-blocking for any client that
   asks.

---

## 14. Working agreement

- **Plan before building.** Anything touching more than three files gets a
  written plan first.
- **The eval harness exists from week 1.** 100–150 frozen
  question/answer/expected-source triples with recall@8, MRR, and an NLI
  citation-validity check printed as a delta on every merge. Without it, every
  quality decision for six months is made on vibes — in a product whose only
  differentiator is answer correctness.
- **Never mark a task complete without proving it works**, and never describe
  something as working that has not been run.
- **When something is genuinely blocked or wrong, say so and stop.** A silent
  workaround in this codebase becomes a silent wrong answer in front of a client.
