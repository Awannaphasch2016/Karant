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

On disk, reviewed, correct:

```
supabase/migrations/0001_init.sql       12 tables, RLS on all, the agent cage
supabase/migrations/0002_search.sql    check_coverage, search_chunks, find_precedent
supabase/migrations/0003_roles.sql     5-role ladder, clearance vs assignment
supabase/migrations/0004_admin.sql     permission management, last-owner guard
supabase/migrations/0005_typed_tables  8 typed tables, sensitivity inheritance
scripts/rls-test.mjs                   12 isolation invariants
mcp/index.mjs                          MCP server, 7 tools
src/app/(app)/admin/                   permission dashboard
src/app/(app)/agents/                  running-agent dashboard
```

**If a task appears to require changing a policy in `0001`–`0005`, stop and
raise it.** Those encode decisions that took a full review to reach.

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
3b. **`pg_trgm` cannot tell Thai tone marks apart.** Measured: `similarity('ค่า',
   'ค้า') = 1.0` — mai ek and mai tho hash into the same 3-byte bucket, and those
   are different words ("cost" vs "trade"). It *does* detect mark presence
   (`0.2` vs the stripped form). So `decisions_question_trgm` is a **fuzzy
   candidate index only** — never use trigram similarity for exact Thai
   matching. Also: `show_trgm` renders every multibyte trigram as `0x…`, so
   reading its output for literal marks always reports a false negative.
4. **Chunk on characters, not tokens.** The same Thai sentence is 71 tokens on
   `cl100k` and 31 on `o200k`. Never a splitter whose ladder ends in `''`.
5. **`<w:br/>` in a Thai run is a space-less JOIN**, not a paragraph break.
6. **Never** `/<w:t[^>]*>(.*?)<\/w:t>/` on DOCX — it matches `<w:tab/>` too and
   inflated one measured extraction 6×.
7. **Offsets via `Array.from()`**, not `String.length`. Assert
   `Array.from(text).length === char_length(text)` at ingest.
8. **Glyph corruption is per text run**, not per file. One PDF embeds up to eight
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

Paid, and gated: OCR on text-layer-**absent** pages only (~81/project), vision
captioning after the free filter cascade (~363 of 1,658). Both metered to
`usage_ledger` with `idempotency_key`.

**Never estimate cost from file size.** `Project_ DMCR MOU.docx` is 300 KB
holding 428 characters of text; 331 KB is embedded fonts.

---

## Never claim completion

There is no execution environment. Vercel has no filesystem and no subprocess —
nothing here can clone a repo, install dependencies, build, or run a test suite.

| Never write | Write instead |
|---|---|
| "Built the system" | "Drafted — not run, not tested" |
| "Fixed the bug" | "Proposed one approach; someone must run the tests" |
| "All tests pass" | "Wrote 12 test cases; none have been executed" |
| "Ready for production" | "Ready for review — not built, not deployed" |

Every generated `.md` and every completed run card carries:

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

---

## Commands

```bash
npm run build          # TypeScript strict, zero errors
npm run verify         # thai-checks + guards + typecheck + build + bundle scan
npm run env-check      # validate .env.local — shape, then live read-only probes
npm run db:push        # supabase db push — applies 0001 → 0006
npm run db:types       # regenerate src/lib/supabase/database.types.ts
npm run db:seed        # psql -f supabase/seed.sql — karant-dev ONLY
npm run rls-test       # 12 isolation invariants — karant-test ONLY
npm run mcp:inspect    # MCP Inspector, before wiring into any AI client
node tools/build-flow-doc.mjs prompt/karant-flow.src.html
```

**Supabase is hosted. No Docker, no local stack.** Three projects:
`karant-dev` (seeded, disposable) · `karant-test` (the isolation suite only —
it inserts into `auth.users` and deletes orgs) · `karant-prod` (migrations only,
never a reset).

`DIRECT_URL` must be the **session pooler, port 5432**. The transaction
pooler on 6543 rejects `SET LOCAL ROLE`, which every policy test depends on.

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
