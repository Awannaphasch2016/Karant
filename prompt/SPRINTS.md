# Karant Phase 1 — Sprint Plan

`PHASE-1.md` is the reference specification: what to build and why every decision
went the way it did. **This file is the execution order.** It says which slice to
build next, and what must be true before that slice counts as done.

Nothing here restates `PHASE-1.md`. Every sprint points into it by section.

---

## Honest sizing before you commit to a date

Seven sprints, **~12 weeks solo**. An earlier review priced the same scope at
16–20 weeks and the full original spec at 45–60 weeks; 12 is achievable only
because extraction is **bought** (Azure DI), rendering moved **client-side**
(pdf.js), and the checkpoint engine, Mode 2 intake, cross-client retrieval and
Stripe are all **cut** (`PHASE-1.md` §3).

Durations below are working estimates, not commitments. If a sprint overruns,
the correct response is to cut its stretch items — never to skip its acceptance
criteria.

| Sprint | Name | Est. | Ships |
|---|---|---|---|
| **S0** | The gate | 3 days | A go/no-go decision, not code |
| **S1** | Foundations | 1.5 wk | Signed-in user in an org, isolation proven |
| **S2** | Bytes land safely | 1.5 wk | 165 MB of real files in R2, rows in Postgres |
| **S3** | Free extraction | 2 wk | **The corpus becomes queryable, at ~$0** |
| **S4** | Paid extraction | 2 wk | Scanned pages and images join the index |
| **S5** | The answer contract | 2.5 wk | **The product** — cited answers, and refusals |
| **S6** | Surfaces and trust | 2 wk | MCP, spend, exports, pre-upload gates |

**Demoable after S3. Sellable after S5.** S6 is what makes it safe to put a real
client's corpus in.

---

## S0 — The gate
**3 days. Output is a decision, not code.**

Karant's value on this corpus rests on reading Thai out of scanned government
documents. Three days here is the cheapest way to find out if that works.

Spec: `PHASE-1.md` §1

### Do
1. Measure the text-layer split with `pypdf` over every PDF page. **Half a day,
   and worth more than the bake-off** — it decides whether OCR costs $0.78 or
   $5.51 per project. **✅ MEASURED 2026-07-30, both figures are now real:**
   81 of 551 pages are scan-only (14.7%), 78 after dedupe.
   See `artifacts/s0-text-layer.json`.
2. Hand-transcribe a 20-page Thai golden set from the hardest files, plus 20 Thai
   UI screenshots.
3. Score Azure DI `prebuilt-layout` (**S0 tier, never F0**) against Typhoon OCR
   1.5 for character error rate, including the seal-occluded regions.
4. Score `claude-haiku-4-5` against `gemini-2.5-flash-lite` on the screenshots.
5. Build and score the per-font-subset ToUnicode repair table. 15 of 28 PDF stems
   have a clean Office twin — free supervision.
6. Two five-minute checks: `show_trgm('ค่าใช้จ่าย')` and `Intl.Segmenter('th')`
   in Node on Windows.

### Done when
- [x] The text-layer count is measured and written down. **81 of 551 (14.7%)**,
      pypdf 6.14.2, `scripts/s0-text-layer.py` → `artifacts/s0-text-layer.json`.
      Corroborated by 76 pages carrying no font object at all. After dedupe:
      **78 pages, $0.78**. The prior estimate of 68 / $0.68 was wrong.
- [x] **The corpus inventory and dedupe are measured.** Not originally a box; it
      changed a headline number, so it is one now. `scripts/s0-inventory.py` →
      `artifacts/s0-inventory.json`: **61 files, 56 unique by SHA-256, 5
      byte-identical groups**, 334 MB. `.pdf 29 · .docx 22 · .xlsx 9 · .zip 1`,
      zero standalone images, zero `.md`. The redundancy count of 5 matches the
      figure in `0001_init.sql`'s dedupe comment; the denominators differ because
      that count was taken over a narrower slice.
- [x] **`Intl.Segmenter('th')` verified in Node on Windows.**
      `scripts/s0-thai-checks.mjs`, **6/6 pass**, zero dependencies, and it now
      runs in CI on every push. ICU Thai locale resolves; a real TOR sentence
      segments to 18 words; an unsegmented DMCR clause of 89 characters with 0
      spaces becomes 22 tokens; NFC is length-stable while NFKC shifts offsets by
      1–2; Thai numerals fold; `Array.from` offsets are safe where
      `String.length` is not (`ค่าใช้จ่าย` = 10 codepoints, 7 graphemes).
- [ ] Azure CER is recorded **separately for seal-occluded regions** — an average
      over clean pages hides the only case that matters.
      **Blocked:** needs `AZURE_DOCINTEL_*`, and the `ocr` component is
      deliberately held at `readiness: "not_ready"`.
- [ ] The ToUnicode repair verdict is recorded as go/no-go with a CER number. If
      no-go, the OCR budget rises to ~$3.46/project and that is written into the
      plan, not discovered in S4.
- [x] **`show_trgm` recorded. VERDICT: `decisions_question_trgm` stands as a
      FUZZY index. No PGroonga migration — but the limit is now on the record.**

      Measured 2026-07-31 against the live schema. There are **two** properties
      here and they have different answers:

      | | Test | Result | |
      |---|---|---|---|
      | **A. presence** | `similarity('ค่าใช้จ่าย', 'คาใชจาย')` | **0.2** | ✅ a mark changes the trigrams |
      | **B. identity** | `similarity('ค่า', 'ค้า')` | **1.0** | ❌ two tone marks **collide** |
      | control | `similarity('ค่า', 'คา')` | 0.167 | |

      pg_trgm packs a trigram into three bytes, so any multibyte trigram is
      **hashed** — `0x92fe68` — and mai ek (U+0E48) and mai tho (U+0E49) land in
      the same bucket. It is a hash collision, not stripping. It matters because
      Thai tone marks are lexical: **ค่า is "cost", ค้า is "trade"**, and pg_trgm
      scores them identical.

      **What that permits and forbids.** `decisions_question_trgm` is a fuzzy
      index over `decisions.question` — a candidate generator. Over-inclusion is
      survivable there. Nothing may use trigram similarity for *exact* Thai
      discrimination. The primary retrieval leg, `search_chunks()` over
      `text_seg`, does not use trigrams and is unaffected.

      **Two checks in this repo got this wrong, in opposite directions**, and
      both are fixed:
      - `s0-db-checks.mjs` originally compared only marks-present vs
        marks-absent, measured 0.2, and declared *"marks survive, no migration
        needed"* — true but incomplete, and it missed the collision entirely.
      - `rls-test.mjs` t7 scanned `show_trgm`'s output for literal U+0E48,
        never found it because of the hashing, and declared *"MARKS STRIPPED —
        pg_trgm is actively misleading, do not use it as a retrieval leg"* on
        every database, forever.

      Both now measure the behaviour, report **both** properties, and agree.
- [x] **The rest of `db-checks` — 6/6 against the live schema.** Extensions
      present (`vector`, `pg_trgm`); segmented Thai 17 lexemes vs unsegmented 1;
      `ts_rank` 0.268 vs 1e-20; **24 tables, all `relrowsecurity = true`, 22 also
      FORCE** (invariant 1, at runtime, not just in the DDL); all 9 functions the
      app calls exist.
- [ ] The golden set and its scoring script are **committed** — they become the
      permanent regression harness, and that harness is the real deliverable.
      Hand transcription; no tool substitutes for it.
- [ ] The vision comparison is recorded. Phase 1 ships all-Claude unless this
      says otherwise.

### 🛑 Exit criterion
**If Azure's CER on seal-occluded pages is unusable and Typhoon cannot be paired
with a coordinate source — stop and report. The product does not work.** Do not
start S1 to feel productive.

> **S0 is NOT closed.** Two of six boxes are measured and two more are blocked on
> credentials. The exit criterion above is untested — nothing here has run Azure
> DI. S1 was started anyway because S1 touches no OCR path and is expensive to
> retrofit; that is a deliberate decision, not a claim that the gate passed.

---

## S1 — Foundations
**1.5 weeks. Everything that is expensive to retrofit.**

Spec: `PHASE-1.md` §4.1, §9, §12A, §12F

### Do
1. Three Supabase Cloud projects: `karant-dev`, `karant-test`, `karant-prod`.
   Region `ap-southeast-1`. **No Docker, no local stack.**
2. `supabase db push` applies `0001` → `0005`. Seed `karant-dev` only.
3. Next.js on Vercel Pro with Fluid Compute, deployed day one.
4. Auth wiring: `@supabase/ssr`, middleware, `getUser()` never `getSession()`.
5. **Decide and implement the agent-token route** — user token plus a
   `karant.claims` GUC, or legacy HS256. Write down which and why.
6. Pages: `/login`, `/signup`, `/onboarding`, `/projects`. **Interface strings in
   English** — see `PHASE-1.md` §6.0 for the interface/corpus split, which is a
   decision with a CI guard, not a default.
7. Stand up CI. There is no `.github/` today, yet six criteria say "a CI grep
   enforces it".
8. `usage_ledger` writes with `idempotency_key`, even though nothing spends yet.

### Done when

Boxes are ticked only where something was **run** and its output read. Nothing
below is ticked from having read the code.

**Applied, 2026-07-31:**
- [x] `supabase db push` applies `0001`→`0006` cleanly against a **brand-new**
      hosted project, with zero manual SQL-editor steps.
      **It did not, the first time.** `0001` failed at statement 9:
      `is_org_member()` was defined in Section 1 with the other principal
      helpers, but reads `org_members`, which Section 2 creates 33 lines later.
      Postgres validates a `LANGUAGE sql` body at CREATE time
      (`check_function_bodies` on by default), so a forward reference is a hard
      error — and `0001`–`0006` had been reviewed but never *executed*.
      Fixed by moving the function, its `revoke` and its `grant` verbatim to
      immediately after `create table org_members`. Same body, same
      `SECURITY DEFINER`, same `search_path`; only the position changed.
      The failed push rolled back completely — 0 tables, 0 extensions, no
      partial state. A static sweep of all six migrations for `LANGUAGE sql`
      functions reading a later-created table found this one and no others.

**Needs `karant-test` — blocked on a second project:**
- [ ] `npm run rls-test` — **12/12**, against `karant-test`, over the session
      pooler
- [ ] The test script refuses a port-6543 URL, refuses without
      `KARANT_ALLOW_DESTRUCTIVE_TEST=1`, and refuses a non-test connection string
- [x] Every table in `public` has `relrowsecurity = true` (invariant 1) —
      **confirmed at runtime**: 24 tables, all with `relrowsecurity = true`,
      22 of them also `FORCE`. `npm run db-checks` check 4.
- [ ] A junior cannot see a `cost_sheet` **document or its chunks** (invariant 8)
- [ ] A senior sees only assigned projects; a manager sees the whole org (9)
- [ ] A `touches_auth` ask is answerable only by a manager (10)
- [ ] A manager **cannot** change a role or assign a project (11)
- [ ] An admin cannot promote anyone to owner (12); deleting the last owner is
      rejected by the trigger
- [ ] An agent principal is proven caged by invariant 3

**Proven against the real hosted project (`karant-dev`), 2026-07-30:**
- [x] **The browser reaches Supabase and authenticates.** `POST
      /auth/v1/token?grant_type=password` returned **400
      `{"error_code":"invalid_credentials"}`** for a deliberately wrong
      password. That is the decisive distinction: a bad key returns 401
      `invalid_api_key`. The key is accepted, the auth path is live, and the
      app maps the failure to "Incorrect email or password."
- [x] **Both Supabase public-key formats are read.** Supabase is mid-migration;
      `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`) is preferred
      and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (legacy JWT) still works.
      `src/lib/supabase/public-env.ts` resolves both and throws naming the
      variable rather than letting `undefined` reach the client, which reports
      "Invalid API key" and names nothing

- [ ] **`supabase db push` has NOT been run against this project.** Probed
      2026-07-30: `GET /rest/v1/orgs` → `PGRST205 Could not find the table
      'public.orgs' in the schema cache`, same for `projects`, `ai_settings`,
      `karant_whoami` and `check_coverage`. The database behind the working URL
      and key is **empty**. Sign-in reaches Supabase, but anything past it has no
      schema to read. This is the next action, and it needs `DIRECT_URL`.

**Generated types — DONE, 2026-07-31:**
- [x] `npm run db:types` wrote `src/lib/supabase/database.types.ts` from the live
      schema — 1,838 lines, 34 type blocks, all 24 tables plus every function's
      `Args` and `Returns`. **Committed on purpose**, not gitignored: it is the
      contract every query is checked against, and a fresh clone must typecheck
      without database credentials.
- [x] **The types demonstrably bite.** Canary-tested three ways, each caught:
      a misspelled column (`naem`), a non-existent table (`clientz`), and a wrong
      RPC argument (`p_projekt_id` — TypeScript even suggested `p_project_id`).
      "Zero errors" on its own would not have proved this; the first run of the
      real types produced **39 errors**, and the reason mattered.
- [x] **`@supabase/ssr` 0.5.2 → 0.12.4.** Those 39 errors were all
      `Property 'x' does not exist on type 'never'`, uniformly, across every
      table and RPC — the shape of a type that is not being applied at all
      rather than one being violated. Cause: 0.5.2 pins peer
      `@supabase/supabase-js ^2.43.4` and predates the `__InternalSupabase` /
      `PostgrestVersion` key the current generator emits, so `Database["public"]`
      failed its `GenericSchema` constraint and silently degraded to `never`.
      The generated types were correct the whole time. The **client** was two
      years behind the CLI that produced them.
- [x] `@supabase/supabase-js` floor raised `^2.45.0` → `^2.111.0`. The old floor
      resolved fine today but documented a version that cannot read these types,
      so a pinned or restored lockfile would reintroduce the silent `never`.
- [x] `supabase` CLI pinned as a devDependency (2.110.0) instead of floating
      through `npx`, so CI and local runs agree.

**How it got there — kept because the refusals are the useful part:**
- [x] `npm run db:types` (`scripts/gen-types.mjs`) prefers
      `SUPABASE_PROJECT_REF` + `SUPABASE_ACCESS_TOKEN` over the Management API,
      because `--db-url` starts a **Docker container** to run `pg_dump` and this
      project has no Docker. It also translates the two failures that cost real
      time: `error running container: exit 1` (Docker not running) and a 403
      *"necessary privileges"* — which is almost never a scope problem. On that
      403 it lists the projects the token **can** see, which is how an access
      token generated from the wrong Supabase account was identified in seconds
      rather than by reading the access-control docs.
      It **refuses to write an empty `Database`**, which is what generating
      against an unmigrated project would produce — every table would resolve to
      `never` and the build would fail far from the cause
- [x] `client.ts`, `server.ts` and `middleware.ts` already pass `<Database>`, so
      regenerating is the only remaining step — no call site changes
- [x] `database.types.ts` no longer holds the placeholder. Guard
      `db-generated-types` now reports **PASS** — ~34 type blocks, queries
      type-checked against the real schema.

**Provable without a database — done:**
- [x] No secret **value** reaches the client bundle.
      `node scripts/guards.mjs --bundle` decodes every inlined JWT and reads
      `role`. Proven in both directions: a synthetic `role=service_role` key
      behind a `NEXT_PUBLIC_` name → 3 hits, exit 1; `role=anon` → "50 files,
      3 inlined JWTs, all role='anon'", exit 0. It reports **SKIP**, not PASS,
      against a build made with an empty public key.
      **Extended 2026-07-30** for Supabase's non-JWT key format, which the
      decoder could not see at all: `sb_publishable_…` passes (browser-safe by
      design), `sb_secret_…` fails. Canary-tested — a secret key behind a
      `NEXT_PUBLIC_` name produced 2 hits and exit 1. The two differ by one word
      and sit next to each other in the dashboard.
      *(The original wording said grep for `eyJ`. That fails every correct
      build — see `PHASE-1.md` §A.)*
- [x] Service-role key imported nowhere under `src/` or `mcp/` — `no-service-role`,
      30 files
- [x] Hyperdrive appears nowhere — `no-hyperdrive`, 44 files
- [x] `getSession()` appears nowhere; `getUser()` throughout — `no-get-session`
- [x] No `normalize('NFK*')` call in any code path — `no-nfkc`. The single
      deliberate NFKC call in the S0 measurement carries a `guard-allow:no-nfkc`
      marker at the line, with the reason
- [x] `npm run build` — TypeScript strict, **zero errors**, 10 routes
- [x] CI runs on every push and can actually fail the build — `.github/workflows/ci.yml`.
      Every guard exits non-zero on a violation; canary-tested
- [x] Pages `/login`, `/signup`, `/onboarding`, `/projects` exist, build, and
      render. Screenshotted at 1280×900 and 390×844
- [x] **The middleware never lets an unauthenticated request reach a protected
      page.** `npm run http-checks` — `/projects`, `/admin`, `/agents`,
      `/onboarding` and `/` all 307 to `/login?next=<path>`; `/login` and
      `/signup` return 200. Runs against a dev server with an unreachable
      Supabase URL, so it needs no credentials
- [x] **`?next=` is not an open redirect.** Five hostile forms (absolute URL,
      protocol-relative, single-slash scheme, `javascript:`, bare host) all
      resolve to `/projects`; same-site paths survive. Canary-tested: reverting
      `safeNext` to a pass-through turns 5 of 8 red and the script exits 1
- [x] The sign-in error path maps a dead Supabase to a sentence a user can act
      on, not "something went wrong" — verified in the browser
- [x] **The interface is English; the corpus is Thai** (`PHASE-1.md` §6.0).
      216 strings converted across 15 files — auth, projects, admin, agents,
      sidebar, and the 26 output strings the MCP server hands back to an AI
      client. `<html lang="en">`, `en-GB` dates and numbers, Sarabun's `thai`
      subset kept so quoted clauses still render. A new guard `no-thai-in-ui`
      fails the build on any Thai character under `src/`; canary-tested both
      ways. Found and fixed one real defect on the way: the AI cost column
      rendered a USD field as `฿0`

**Not started:**
- [ ] Three Supabase Cloud projects created in `ap-southeast-1`
- [ ] Deployed to Vercel Pro with Fluid Compute
- [ ] The agent-token route decided, implemented, and written down (S1 item 5)
- [ ] `usage_ledger` writes with `idempotency_key` (S1 item 8)

### Cut first if late
The `/projects` coverage summary. A plain list is enough to prove auth works.

---

## S2 — Bytes land safely
**1.5 weeks. The upload path, and nothing downstream of it.**

Spec: `PHASE-1.md` §7 steps 1–4, §12C

### Do
1. Streaming SHA-256 in the browser via `hash-wasm` — **not** `SubtleCrypto`,
   which has no streaming digest and OOMs the tab on a 2 GB file.
2. `POST /api/uploads/init` — dedupe check before anything is paid for.
3. Presigned direct-to-R2. Single PUT below 16 MiB, multipart above. **All parts
   except the last must be identical in size** — R2 is stricter than S3. Expose
   `ETag` in bucket CORS.
4. Archive expansion, hashing the **inner entries**. UTF-8 flag bit (0x800) aware
   — shelling out to `unzip` on Windows mojibakes every Thai filename.
5. Manual text entry: subject, body, tags.
6. Per-file progress UI.

### Done when
- [ ] A 25.5 MB PDF uploads, and **no file byte passes through a Vercel
      function** — verified in the network tab: the PUT goes to R2
- [ ] A 165 MB zip expands; inner entries hashed individually; the duplicate tree
      beside it is detected and **skipped, not re-ingested**
- [ ] Thai filenames survive archive expansion intact
- [ ] Re-uploading a byte-identical file returns `deduped: true` and uploads
      nothing. On the real corpus: 56 files collapse to 51
- [ ] Per-file progress distinguishes: processing · deduped · blank template ·
      fragment · failed-and-retryable
- [ ] "skipped, duplicate of X" is shown by name — otherwise users believe files
      were lost
- [ ] Manual entry creates a `documents` row **and persists the body**, skips
      extraction, and is searchable
- [ ] R2 bucket location hint is `apac`, set at creation — **it cannot be changed
      later**

### Cut first if late
Resume-after-refresh on multipart. Losing a 165 MB upload is annoying, not fatal.

---

## S3 — Free extraction
**2 weeks. The sprint where the product starts working — at roughly zero cost.**

470 of 551 measured pages have a text layer. This sprint indexes all of them and
spends nothing.

Spec: `PHASE-1.md` §6.1, §7 steps 5–6 and 11–16, §12D

### Do
1. `classifyDocument()` — pure code, no model. mime, page count, font objects,
   Thai corruption ratio, Office twin, blank template, fragment.
2. **The page router**: per page, ≥40 characters of extractable text goes
   in-process. Twin presence is *not* the OCR trigger.
3. In-process parsers: DOCX, XLSX (merge-aware), PPTX, text-layer PDF, code,
   email. **Never** the regex `/<w:t[^>]*>(.*?)<\/w:t>/`.
4. Normalise: **NFC once**, Thai numerals, Buddhist era, Excel serials,
   catchwords.
5. Chunk: 900 Thai characters, clause regex first, `Intl.Segmenter` word
   boundaries, grapheme floor.
6. Noise suppression: headers/footers on >20% of pages, MinHash above 0.8,
   2-per-document cap in `search_chunks()`.
7. Embed via **Cloudflare Workers AI free tier**.
8. The queue: claim-and-commit, **drain loop** (§4.2), reaper, idempotency on a
   natural key.
9. Coverage tracker.

### Done when
- [ ] A 56-file project reaches **queryable from text-layer content** — publish
      the real number, per-file and per-project, not the aspirational ~90 s
- [ ] A single clean text-layer file completes in **one invocation**, not nine
      cron ticks, and the first drain fires synchronously from upload
- [ ] Killing the worker mid-run loses nothing and **re-pays no extraction cost**
- [ ] `to_tsvector('simple', text_seg)` on a real Thai clause yields **more than
      one lexeme**; the unsegmented form yields exactly one. Both asserted in CI
- [ ] Searching `เกิน ๕๐๐ เมตร` **and** `500 metres` both return the buoy drift
      clause — Thai numerals folded on **both** sides
- [ ] No code path **calls** NFKC. Grep the call form, not the bare string
- [ ] `Array.from(text).length === char_length(text)` asserted at ingest; the job
      fails loudly otherwise
- [ ] The 141-page manual contributes **section-level chunks only** and does not
      crowd the top 8 for a query containing `ข้อมูล`
- [ ] A glyph-corrupted chunk is retrievable, `citable = false`, and cannot be
      quoted verbatim
- [ ] `check_coverage()` returns the right reason for all four states
- [ ] **The eval harness runs on every merge** — recall@8, MRR, citation validity
      as a delta

### Cut first if late
PPTX. Zero `.pptx` files exist in the real corpus.

---

## S4 — Paid extraction
**2 weeks. The 81 pages and the 1,658 images. Every call is metered and capped.**

Spec: `PHASE-1.md` §7 steps 7–10, §11

### Do
1. Azure DI on text-layer-absent pages only. **Submit then poll — there is no
   webhook.** Store the operation id in the same transaction that marks submit
   done.
2. **Persist raw extractor output to R2 before parsing it**, keyed on
   `(sha256, extractor_version)`.
3. Reaper covering **both** `extracting` and `captioning`.
4. The free CPU filter cascade: SHA-256, size, aspect, entropy, dHash, pHash logo
   detection. Record the reduction **per stage**.
5. Vision captioning on survivors — `claude-haiku-4-5`, downsampled to 1280px.
   Cached on `(sha256, page_index, image_index)`.
6. Typed-table extraction into the eight tables from `0005`. Every row carries
   `document_id` and `anchor`.
7. Per-project spend caps, surfaced before the spend happens.

### Done when
- [ ] Only text-layer-absent pages reach Azure. **Reconcile the page count
      against the actual bill** — expect ~81 of 551, not ~500
- [ ] A document stuck in `extracting` **or** `captioning` past its timeout is
      failed by the reaper with a distinct reason
- [ ] Re-chunking re-pays **neither** extraction **nor** captioning
- [ ] The filter cascade's real reduction is recorded per stage on the 56-file
      corpus. Only 36.3% exact-repeat is measured; 78% end-to-end is a model
- [ ] Vision spend is capped per project and the cap is enforced, not logged
- [ ] Every paid call writes `usage_ledger` with
      `idempotency_key = {job_id}:{step_name}`
- [ ] "How many test cases failed?" is answered by **SQL over `test_cases`**,
      returns the true count, and reports **both** total and distinct-ref counts
- [ ] Measured cost per project is recorded. Target ~$1.92; the number that
      matters is the one on the invoice

### Cut first if late
Typed-table extraction for `traceability` and `sla_terms`. `defects`,
`test_cases`, `risks` and `corrections` carry the three demo answers.

---

## S5 — The answer contract
**2.5 weeks. This sprint is the product. Do not compress it.**

Spec: `PHASE-1.md` §8, §12E

### Do
1. **Coverage gate first**, before retrieval. Four reasons, not two.
2. Question router: counting → SQL, semantic → retrieval.
3. Query preparation: same segmenter as ingest, static bilingual glossary.
4. Hybrid retrieval: dense + lexical, RRF, 2-per-document cap.
5. Answer generation with Anthropic **native citations**.
6. **Citation validator** — every `document_index` checked against the chunks
   actually retrieved; unresolvable ones dropped, not rendered.
7. `/sources/[documentId]` — client-side pdf.js with an SVG overlay. Pin
   `pdfjs-dist >= 5.4.624` and **wire `wasmUrl` as a build step**.
8. `/ask` — one question box, scope picker, shortcut chips. **No form.**
9. **Answer and refusal prose in English; quoted clauses and named files verbatim
   Thai** (`PHASE-1.md` §6.0, §8). A translated filename is useless — the user
   has to match it against what is on their own disk. Accept a question in
   either language.

### Done when
- [ ] Asking about **penalty terms** on the ทุ่นทะเล project **refuses** and names
      `สัญญาจ้างทำของ` as missing — refusal sentence in English, filename verbatim
- [ ] A topic the documents genuinely do not cover returns **"silent"**, distinct
      from "absent"
- [ ] **`ready` ALONE IS NOT THE GATE.** `ready` is
      `critical_total = 0 or critical_embedded = critical_total`, so it is
      **TRUE whenever no commercial document exists at all** — including on a
      brand-new empty project. Measured 2026-07-31 on a real project with zero
      documents: `ready = true, reason = 'no_documents'`.

      | reason | ready | must the answer path refuse? |
      |---|---|---|
      | `ok` | true | no |
      | `no_documents` | **true** | **YES** |
      | `no_commercial_documents_uploaded` | **true** | **YES** |
      | `commercial_documents_not_ready` | false | yes |

      Two of the four refusing states return `ready = true`. An answer path that
      branches on `ready` answers commercial questions about a project holding
      nothing — which is exactly *"reporting absence of a clause as absence of
      an obligation"*. **Branch on `reason === 'ok'`.**

      `/projects` already does: `CoverageCell` tests
      `cov.ready && cov.reason === "ok"` and renders "No documents yet" rather
      than "Ready".
- [ ] Every factual sentence carries a citation marker
- [ ] Clicking a citation on a **text-layer PDF** highlights the exact span
- [ ] Clicking one on a **scanned page** draws a bbox on the rendered image with
      OCR confidence
- [ ] Clicking one on an **`.xlsx`** shows a resolved record — requirement id,
      module, header path, result — not a cell reference
- [ ] A fabricated `document_index` is **dropped**, not rendered
- [ ] Cross-project, same client: "what does DMCR always require of us?" surfaces
      ThaID SSO, the departmental PDPA form and the NCSA standard from **both**
      DMCR projects
- [ ] Cross-**client** retrieval is blocked server-side — `karant_search` asserts
      all `project_ids` in one call resolve to a single `client_id`, with a test
- [ ] The CI canary renders page 1 of each JBIG2 SOW headlessly and asserts
      non-blank pixel variance. **A confident highlight over a blank white page
      is the worst bug this product can ship**
- [ ] The CropBox fixture passes: MediaBox and `page.view` both stored, any file
      where they differ flagged

### Cut first if late
Shortcut chips on `/ask`. The box works without them.

---

## S6 — Surfaces and trust
**2 weeks. What makes it safe to put a real client's corpus in.**

Spec: `PHASE-1.md` §10, §11, §12G, §12H

### Do
1. MCP polish. Phase 1 stays **stdio**; remote + OAuth when a customer pays.
2. `/asks/[id]` — answer an escalation, with options, trade-offs, provenance and
   a default.
3. `/usage` — spend per project by kind, manager and above.
4. Contradiction surfacing as a first-class UI state.
5. **Pre-upload** gates: cross-client contamination, infrastructure-secret scan.
6. Export with a non-removable provenance appendix.
7. The correlation-id spine: `{ingest_id, file_id, step, attempt}` on every log
   line, external ids persisted onto the job row.

### Done when
- [ ] All 7 MCP tools respond correctly through the Inspector
- [ ] The server works in Claude Code **and** one non-Anthropic client
- [ ] A junior's token returns strictly fewer results than a manager's for an
      identical `karant_search` call — **with no change to server code**
- [ ] `karant_search` attaches a coverage warning on **any** reason other than
      `ok`, not only when `ready` is false
- [ ] No generated artifact or UI string claims a build, a test run, or
      production readiness
- [ ] Every completed run card and every generated `.md` carries the AI-draft
      header — **the same English string as `CLAUDE.md`, verbatim.** The agents
      dashboard used to carry a Thai paraphrase, so the banner on screen and the
      banner in the spec were two different texts; they are now one
- [ ] Exports embed the provenance appendix and it cannot be removed
- [ ] A document whose internal client name disagrees with its project is
      **flagged as a conflict**, never silently resolved
- [ ] Infrastructure secrets are detected **before** upload — production IPs,
      DB host:port, credential paths, live share links
- [ ] The INSEE/EEC sheet inside GIT's own workbook is caught by the
      cross-client check. **Bulk-uploading that project is a confidentiality
      event on day one if it is not**
- [ ] `/usage` shows real numbers from `usage_ledger`

### Cut first if late
`/asks/[id]`. Nothing raises an ask until Phase 2 — but build the read-only view
so the escalation path is not a surprise later.

---

## Standing rules for every sprint

**Never mark a criterion done without running it.** A checkbox ticked from
reading the code is worse than an unticked box, because it stops anyone looking
again.

**When a sprint's exit criteria cannot be met, say so and stop.** Do not carry a
silent failure into the next sprint. In this codebase a silent workaround becomes
a silent wrong answer in front of a client.

**Cut stretch items, never criteria.** Each sprint names what to cut first. If
that is not enough, the sprint gets longer — the bar does not get lower.

**The eval harness is not a sprint item.** It starts in S3 and runs on every
merge from then on. `PHASE-1.md` §14: without it, every quality decision for six
months is made on vibes.

**Do not modify `0001`–`0005` without saying why.** Those policies encode
decisions that took a full review. If a sprint appears to require changing one,
stop and raise it.
