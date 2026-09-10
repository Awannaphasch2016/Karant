# The Karant Software Factory

> **READ THIS BEFORE THE REST. THE MACHINE §§1–16 DESCRIBE NO LONGER EXISTS.**
>
> Factory V1 — the eight-gate document machine — was **CUT on 2026-08-30**,
> commit `2bfd2ac` ("Cut Factory V1: the eight-gate document machine deleted;
> V2 keeps the field"). Sections 1 through 16 are a **dated record of a deleted
> subsystem**, kept because the reasoning in them (what a gate is, what
> "validate" can honestly claim, why factory output must never become corpus
> evidence) outlived the code. They are **not** a description of anything
> running today, and nothing in them should be used to orient in the codebase.
>
> **Start at [§17](#17-factory-v2-is-a-second-machine-and-this-document-did-not-know-it-existed).**
> That is where the machine that still exists — Factory V2, eleven stations,
> stops rather than gates — is described. Read §§1–16 only when you want the
> history behind a decision §17 inherited.
>
> This warning was added 2026-09-01. The document below it is left as it was
> written: a record is not repaired.

A production workflow for the documents a software house delivers, with a human at
every gate.

**Two thirds of what this document describes is already running.** The six
workflows and the eleven stations have been in `0001_init.sql` since the
schema was written and are rendered on `/agents` today. Neither appears in
`PHASE-1.md` or `SPRINTS.md` — grepped 2026-08-06, zero hits in both. This file
exists first to write down what is already true, and only then to propose what
is missing.

---

## Provenance of this document

| claim class | how it was established |
|---|---|
| Six production lines, eleven stations, `runs`/`asks`/`run_events` columns | read from `supabase/migrations/*.sql` on 2026-08-06 |
| The four `whoami?.[0]` sites, the two union counts, no org switcher | grepped `src/` on 2026-08-06, paths cited inline |
| Output formats Karant can and cannot emit | read `package.json` deps and `src/lib/ingest/zip.ts` exports on 2026-08-06 |
| Everything under **Proposed** | **not built, not run, not tested** |

Nothing in the Proposed sections has been applied to a database or executed.
Treat every schema fragment below as a draft for review, not as a migration.

---

## 1. What "software factory" means, and which meaning Karant can honour

The term carries three lineages and they disagree.

**Greenfield & Short (2004)** — a factory is a *product line*: templates and
viewpoints that assemble a family of similar deliverables rather than one-offs.
The unit of reuse is the schema of the work, not the automation.
**Karant qualifies.** `runs.workflow_row` is literally a product-line column.

**The accredited-pipeline sense (Platform One and its descendants)** — build,
test, scan, sign, deploy, with evidence at each step. **Karant cannot qualify
and never will.** Vercel has no filesystem and no subprocess. This is not a
gap to close; it is a property of where the product runs.

**The agentic sense (2025-)** — agents take a requirement and emit working
software. **Karant qualifies for documents only.**

So the honest position, and the one every piece of copy in the product must
hold to:

> **Karant is the front half of a software factory.** Requirement discovery,
> specification, planning, acceptance criteria — the documents a client signs.
> The back half runs in the client's own CI, on the client's own hardware.

> **AMENDED 2026-08-09.** That is still the honest position for the deployed
> product, and the paragraph above about Vercel is still literally true. But
> **Factory V2 emits a repository and compiles it**, which is the back half, and
> it does so by running in Karant's own process in development rather than by
> closing the gap this section calls unclosable. The sentence "Karant cannot
> qualify and never will" was written about the environment and has been read
> since as a statement about the product. §17 says what actually exists.

For a Thai government software house that is not a consolation prize. The front
half is where these projects lose money: a TOR clause nobody traced becomes a
dispute eighteen months later, and no CI pipeline in the world catches it.

### What makes it a factory rather than a chat wrapper

Four things, and all four already exist:

| property | where it lives |
|---|---|
| Raw-material inspection — refuse to start when the material is absent | the coverage gate, `check_coverage`, before retrieval |
| Provenance on every unit | `cite.ts` — five drop reasons, unresolvable citations are never rendered |
| A fuse | `runs.budget_usd`, `runs.no_progress_iterations`, `runs.open_items` |
| Scoped material | RLS. A junior's run draws on a junior's inventory |

Most products in this category have the conveyor and none of these. The
conveyor is the easy half.

### Where the metaphor will hurt you

A factory implies interchangeable output and no judgement in the middle. Every
artifact here needs a human to read it, and nothing can be executed to check
it. **If "factory" ever comes to mean "unattended", it produces exactly the
failure this product exists to prevent** — a confident document asserting
something no clause says.

That is why the human gates and the draft banner are not UX preferences.

---

## 2. Three axes, and why three columns rather than one

| axis | column | values | authority |
|---|---|---|---|
| **Rows** — which product line | `runs.workflow_row` | 10 | none — a label |
| **Stations** — what the machine last did | `runs.current_function` | 1–11 | **none, by explicit design** |
| **Gates** — what a human has approved | `run_gates.stage` (0047) | 1–8 | **yes — the only one that gates anything** |

`0001_init.sql:410` says it in capitals about the station column:

> LABEL ONLY. Drives the 11-dot function ribbon in the UI. It authorises
> nothing: it is derived from what a segment produced, and anything the model
> writes about itself cannot gate a safety decision.

`asks.reason` carries the same principle in its own comment: every reason is
"computed by orchestrator code from an observable property of the run… None is
a field the model wrote about itself."

**The gate column exists only because it breaks that pattern deliberately.**
It is the one place where authority lives, and therefore the one place the
model must never write. Hence the governing rule of this entire document:

> ### A gate is opened by a human, or it is not opened.
>
> A gate is a row in `run_gates`, and its INSERT policy refuses an agent
> unconditionally, refuses below clearance 20, refuses a run the caller cannot
> see, and refuses while the factory is closed. `opened_by` must equal
> `auth.uid()`, so nobody opens one in another person's name.
>
> This was going to be `runs.stage` until the grants were read: `0008` grants
> table-level UPDATE on `runs` and that table's cage lets an agent write its own
> run, so the column would have been model-writable — `current_function` with
> fewer values, and decoration. §11.1.

---

## 3. The ten workflows — **live, undocumented until this file**

**Corrected 2026-08-31: this section said SIX, and had done since `0055` was
applied on 2026-08-07.** `0001` opened with six; `0055` widened the CHECK to
ten, `0065` added `karant_workflow_rows()` holding the same ten, and the prose
here went on quoting the superseded constraint. The current definition is
`supabase/migrations/0055_workflow_rows_ten.sql` — and "current" is now what
`guards`' `workflow-row-vocabulary` resolves, rather than a filename it was
pinned to.

`supabase/migrations/0055_workflow_rows_ten.sql`

```sql
alter table runs
  add constraint runs_workflow_row_check
  check (workflow_row in (
    /* the original six — software delivery */
    'code_review','documentation','requirement_discovery',
    'bug_fixing','feature_development','incident_response',
    /* 0055 — the four the model always had, and the schema did not */
    'project_coordination','customer_support',
    'accounting_finance','sales_deal_closing'
  ));
```

Rendered as a chip on `/agents` at `src/app/(app)/agents/page.tsx:169`, raw,
with underscores swapped for spaces — correct per the "data values are not
labels" rule, since an unlisted value must print as stored.

| line | what it produces | corpus-grounded? |
|---|---|---|
| `requirement_discovery` | acceptance criteria, requirement registers, gap lists | **yes** — this is the flagship |
| `documentation` | specs, handovers, README, user guides | usually |
| `code_review` | review notes against a standard | sometimes |
| `bug_fixing` | reproduction notes, proposed approaches | rarely |
| `feature_development` | build plans, sprint plans | yes — `blueprint.ts`, `sprint-plan.ts` already do this |
| `incident_response` | timelines, post-incident write-ups | sometimes |
| `project_coordination` | 0055 — not software work; nothing has run one | not yet |
| `customer_support` | 0055 — not software work; nothing has run one | not yet |
| `accounting_finance` | 0055 — not software work; nothing has run one | not yet |
| `sales_deal_closing` | 0055 — not software work; nothing has run one | not yet |

**No eleventh value is needed for v1.** The `Hello {NAME}` example and every
document-generating workflow discussed so far belong to `documentation` or
`requirement_discovery`. Adding a value still means re-issuing a CHECK an
`0001`-era migration created, and must be raised, not slipped in — the raise is
`docs/record/deltas/workflow-vocabulary/RAISE.md`, which counts the nine files
one addition touches.

*(Correcting an earlier statement of mine: I previously said none of the six
values fits a generative workflow. That was wrong — I had read the list as
output types when they are product lines. `documentation` fits.)*

---

## 4. The eleven stations — **live, undocumented until this file**

`src/app/(app)/agents/page.tsx:11`

```
1 trigger    2 perceive   3 interpret   4 reconstruct
5 evaluate   6 decide     7 plan        8 execute
9 verify    10 confirm   11 continue
```

A label derived from what a segment produced. Drives the dot ribbon and
`run_events.function_id`. **Authorises nothing.**

~~Also referenced but never defined anywhere in the repo: `asks.decision_point`~~
**Written down and enforced, 2026-08-09 — `0060`.**

`0001` described it as "the closed 17-value vocabulary from the
workflow/decision-point table". Two things were wrong with that. The table did
not exist; and **it is not seventeen, it is twenty-nine** — counted from the
source model itself and independently from `src/lib/factory/v2-model.ts`, which
encodes it. The two agree value for value.

The stored form is `<line>.<decision>`, which is what
`supabase/seed.sql` has always written and what `find_precedent` needs: it keys
on this column to answer "have we decided this before?", and an approval on a
code review is not the same question as an approval anywhere else. Each
decision belongs to exactly one line, so the compound form adds no ambiguity.

NULL stays legal and means "no decision point applies" — `karant_raise_loop_ask`
leaves it null because a stalled Execute loop is not one of the twenty-nine
decisions a person makes on a workflow, and picking the nearest would be
inventing a classification to satisfy a column.

`0001`'s comment is left as it was: rewriting applied history is worse than a
stale comment one file away from the constraint that corrects it. The
correction lives on the column, where anybody reading the live schema meets it.
`npm run guards` keeps the CHECK and `v2-model.ts` in step.

---

## 5. The eight gates — **proposed**

Each gate groups stations. Gate 7 is the only one with no station behind it.

| gate | stations | what the machine did | what the human decides | costs money |
|---|---|---|---|---|
| 1 Draft | 1 trigger | nothing yet | what to build, which project, which line | no |
| 2 Review | 2–4 perceive · interpret · reconstruct | read the material, written back its understanding | is that what you meant | yes |
| 3 Prebuild | 5–7 evaluate · decide · plan | proposed an approach, listed open questions | answer them, or accept the defaults | yes |
| 4 Build | 8 execute | produced the artifact | nothing — this gate opens on completion | **yes, the most** |
| 5 Validate | 9 verify | asserted properties of the artifact | accept, or send it back | no |
| 6 Release | 10 confirm | put the file in R2, signed a URL | publish it | no |
| 7 Document | — | assembled a git-ready folder and a README | ship or amend | no |
| 8 Monitor | 11 continue | nothing | close the run | no |

### Gates 2 and 3 are `asks`, not new machinery

A run at gate 2 or 3 is `status = 'blocked_ask'` with a row in `asks`. That
table already carries `headline`, `options` jsonb, `recommended_option_id`,
`precedent`, `body_r2_key`, `answered_by` and `answer`. The `/asks` queue
already renders them. **Do not build a second question mechanism.**

Two consequences worth deciding before code:

- `asks.deadline` defaults to **72 hours** and `state` includes `expired`. A
  run parked at gate 2 over a long weekend will have an expired ask. Either the
  factory re-raises it, or a stalled run needs its own visible state. Today
  nothing handles this; it is not a factory-specific bug but the factory is
  where it will first be noticed.
- `asks.reason` has a closed seven-value `CHECK`. Gate questions map onto
  `ambiguous_scope` and `missing_document` cleanly. If they do not, that is a
  `CHECK` change in `0001` — raise it.

### Validate failing is a fork, not a wall

Gate 5 failing sends the run **back to gate 3**, not to `status = 'failed'`.
The card shows which assertion failed, the actual value against the expected
one, and two actions: *fix the input* (gate 3) or *let it try again* (gate 4).

A junior who meets a red screen with no next action files a ticket. A junior
who meets two buttons learns the system. This is the single highest-value piece
of the whole interface and it is mostly copy, not code.

---

## 6. Multi-org is the prerequisite, and it is not a page

`/factory` lists the orgs you belong to. `/factory/[orgSlug]` shows the runs
inside one, grouped by project.

### What is already true

- `org_members` has primary key `(org_id, user_id)` — one row per membership,
  so a person can belong to many orgs.
- `karant_whoami()` (`0003_roles.sql:433`) has **no `LIMIT`**. It returns one
  row per membership.
- `role` comes from `m.role`, per-org. Someone can be `owner` in one org and
  `junior` in another, and every clearance function reads the right one.

**The database has supported this since `0001`. Nothing needs changing there.**

### What is not true

`karant_whoami()` had **no `ORDER BY`**, and **twelve** call sites took row
zero. *(This section first said six. That count came from a grep with `| head`
on it, which truncated at ten lines — see §14.)* All twelve were converted on
2026-08-06; the table records what each one was doing.

| file | consequence with three orgs |
|---|---|
| `src/app/(app)/layout.tsx` | the whole app shell — nav and permissions — showed an arbitrary org |
| `src/app/(app)/admin/ai-actions.ts` ×2 | resolved the org whose **AI settings it then changed** |
| `src/app/(app)/admin/page.tsx` | permission dashboard |
| `src/app/(app)/admin/members/page.tsx` | member list |
| `src/app/(app)/mcp/page.tsx` | connection list header |
| `src/app/(app)/mcp/actions.ts` | **stamped `org_id` onto a new MCP connection** |
| `src/app/(app)/projects/actions.ts` | **created the project in an arbitrary org** |
| `src/app/(app)/projects/page.tsx` | project list |
| `src/app/(app)/upload/page.tsx` | project picker |
| `src/app/api/uploads/init/route.ts` | **chose the R2 key prefix** |
| `src/app/api/uploads/complete/route.ts` | **wrote `documents.org_id`** |
| `src/app/api/ingest/drain/route.ts` | **signed every R2 GET** |

The `ai-actions.ts` one is not cosmetic. A three-org owner changes the model on
`/admin` and it lands wherever Postgres happened to order the rows, and
`0006`'s append-only audit records it faithfully as a deliberate act.

### The three routes do not use the cookie, and must not

`uploads/init`, `uploads/complete` and `ingest/drain` take their org from the
**project or document row**, read under RLS — not from `getCurrentOrg()`.

A request naming a project is a request about that project's org. That is a
fact; the cookie is a preference, and they can disagree. `init`'s own header
already explained why the org must not be a request parameter — an R2 prefix is
a capability and the object store has no RLS to appeal to — and reading it off
the database row preserves exactly that property while fixing multi-org.

`uploads/complete` still reads the membership, because `created_by` needs the
caller and belonging to no org at all is a 403.

Two more of the same class:

- **`visible_project_ids()` is not org-scoped** (`0003_roles.sql:139`). It
  aggregates across every org you belong to, so `whoami` returns N rows that
  each report the same union count. A 5+7+2 owner sees `14` on all three.
  `/mcp` renders that number today.
- `layout.tsx:20` counts open asks with no org filter — the sidebar badge is
  also a union.

**There is no org switcher anywhere in `src/`.** Grepped for every spelling on
2026-08-06: `current_org`, `currentOrg`, `karant-org`, `orgSlug`, `activeOrg`,
`switchOrg`. Zero hits.

### The fix, modelled on something that already works

The locale switch is the precedent: a cookie, read once on the server, narrowed
against a closed set, carrying no authority. `src/lib/i18n/config.ts`'s
`asLocale()` is the shape to copy.

```
karant-org        cookie, not httpOnly, holds an org slug
getCurrentOrg()   reads it, resolves against karant_whoami()'s rows,
                  falls back to the first row when absent or unrecognised
```

**The cookie carries no authority and must not be trusted.** It selects among
memberships the database already returned. A forged value resolves to nothing
and falls back — exactly as `asLocale()` narrows anything unexpected to `en`.
RLS remains the boundary; this is presentation.

### This touches `0003`, so it needs your approval

Two changes fall inside the `0001`–`0038` range that `CLAUDE.md` says to raise
rather than edit:

1. **`karant_whoami()` needs a deterministic `ORDER BY`** (org name, say).
   Without it "the first row" is undefined and the fallback above is unstable
   between requests.
2. **`visible_project_ids()` reporting a union is at best misleading.** The
   safe fix is an org-scoped *overload* — `visible_project_ids(uuid)` — leaving
   the existing zero-argument function untouched, because it is referenced by
   policies and changing its meaning would change what those policies admit.

I have not written either. Both are listed under **Proposed** in §11 and
neither should be applied without a decision.

---

## 7. What the factory can actually emit

| tier | formats | status |
|---|---|---|
| **Free** | `.txt` `.md` `.html` | ship now — they are strings. `renderExport` (md) and `renderBlueprintHtml` / `renderSprintPlanHtml` (html) are the precedent, and `doc-style.ts` is the one stylesheet |
| **Needs a ZIP writer** | `.docx` `.xlsx` `.pptx` | `src/lib/ingest/zip.ts` exports `readZipEntries` and `extractZipEntry` only. OOXML is a ZIP of XML; the writer does not exist |
| **Needs a PDF writer and a font** | `.pdf` | `pdfjs-dist` is a reader. Thai output requires embedding Sarabun and owning glyph correctness — the minefield `quality_flag` and `citable = false` exist because of |

**v1 is the free tier.** It is the entire pipeline end to end with zero new
dependencies, and it proves the eight gates before anyone spends a week on
OOXML. `.docx` second. `.pdf` last, or never — `.html` already prints to PDF
from a browser and the build plan does this today.

---

## 8. What "validate" can honestly mean

Karant cannot execute. It can do something more useful than a smoke test.

**Assert properties of the artifact.** For the free tier this is exact:

- contains the required substrings
- no unsubstituted `{PLACEHOLDER}` survives
- valid UTF-8
- NFC applied exactly once — **never NFKC**, which shifts every offset after a
  `ำ` (U+0E33)
- `Array.from(text).length` equals `char_length(text)`
- Thai numerals `๐-๙` normalised where the text will be indexed

**Round-trip through the ingest extractors.** When the ZIP tier lands, a
generated `.docx` is validated by `extractDocx()` — the same parser that reads
the real corpus. If the text does not survive that round trip, the file is
wrong *in the way that matters to this product*. `extractPdf()` and
`extractDocument()` give the same for the other formats.

**What it can never mean:** running the artifact, running a test suite,
compiling anything, or confirming a claim is true. Formats and claims Karant
cannot verify must say so in the generated `README.md`.

> **AMENDED 2026-08-09 — compiling is no longer on that list, in development.**
> `src/lib/factory/local-build.ts` runs `npm install` and `npm run build` in
> Karant's own process, at Factory V2's station 9 and at the Factory's gate 5.
> It refuses on Vercel and says why, so the paragraph above is still true of
> everything in production — but it is false of a development run, and this
> section stated it as a property of the product rather than of the
> environment. **Running a test suite and confirming a claim is true remain
> off the list, permanently.** §17.

Every generated `.md` and every completed run card carries, unmodified:

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

The assertion runner returns a **structured result per check**, not a boolean.
The interface has to name the failing assertion and show actual against
expected, or gate 5's fork is unimplementable.

---

## 9. Factory output must never become corpus evidence

This risk has not been discussed before and it is the sharpest one in the file.

A factory artifact is a document. Documents get uploaded into projects. Once
ingested it is chunked, embedded and retrievable — and `cite.ts` will quote it
back as a source with a resolvable anchor, indistinguishable from a clause in a
client's TOR.

**That is the product's worst failure mode arriving through a new door.** An
AI-drafted sentence, cited as evidence, in an answer about contractual
obligation.

The factory must therefore mark what it produces, and retrieval must respect
the mark. `documents` already carries the machinery for this pattern —
`0036_quarantine` excludes `ocr_no_transcription` chunks from retrieval on
exactly this principle: material that may inform but must never be quoted.

Concretely, and for review rather than as a decision:

- factory artifacts ingested back into a project are flagged at ingest, not at
  query time
- flagged chunks are `citable = false` — they may inform an answer, never be
  quoted
- the flag is set from the R2 key prefix and the artifact row, both of which
  the factory controls, never from anything a model wrote

If this is not solved before `.docx` output ships, do not ship `.docx` output.

> **SOLVED 2026-08-09, in `0061` — and it had already shipped.** Factory V2 has
> been handing over a ZIP of six to ten AI-written `.md` files for weeks while
> `citable = false` was set for OCR-without-coordinates and captions and
> nothing else. The sentence above was written as a condition and read as a
> plan.
>
> The mechanism is not the one proposed here. "Set it from the R2 key prefix
> and the artifact row" cannot reach the real route: nobody ingests by R2 key —
> a person downloads the archive, unzips it and uploads `docs/06-decide.md` as
> an ordinary file, and by then the only evidence is in the bytes. **The bytes
> carry it**, because every `.md` Karant composes opens with the AI-draft
> banner. The hash rule is kept as a second, narrower one; it does not fire on
> the archived copy, because `composeRepo` prepends the banner and that changes
> the digest.
>
> An AFTER INSERT **statement** trigger on `chunks` — so the decision sees every
> chunk at once and does not depend on chunk 0 arriving first — sets
> `documents.origin = 'karant_generated'` and forces `citable = false` on every
> chunk of that document. `cite.ts` already drops an uncitable chunk with the
> reason `not_citable`. Existing rows were reclassified in the same migration.
> `npm run provenance-checks` — 16, behavioural, rolled back, and canaried by
> disabling the trigger and watching the same document come back quotable.

---

## 10. Cost, the fuse, and idempotency

`runs` already holds `tokens_in`, `tokens_out`, `spend_usd`,
`budget_usd` (default `5.0000`) and `segment_no`, with a comment warning that
counters must be read and written from the table inside every step and never
held in worker closure state across a suspend.

Gates 2, 3 and 4 call models. Every call is metered to `usage_ledger` with an
idempotency key. **The key must be derived from persisted state** —
`{run_id}:{stage}:{attempt}` — because `usageKey()` refuses timestamps and
random values, and because a user pressing Continue twice must not be billed
twice.

`no_progress_iterations` and `open_items` are the loop detector: the model may
close an open item but may never edit or remove one. That belongs to gate 3 and
gate 5, where a run can cycle.

Cost is on screen throughout, not in a settings page. A junior needs to learn
that Build costs money and Draft does not *before* running something expensive.

---

## 11. Proposed schema — `0046`

**Not written, not applied.** Every fragment below is a draft.

### 11.1 New objects only — **applied in `0047` on 2026-08-06**

Two things in the plan below could not be built as written, and both were caught
by reading the grants rather than the DDL.

**`runs.stage` does not exist, and must not.** `0008` grants table-level UPDATE
on `runs` to `authenticated`, and that table's agent cage is *conditional* —
`not is_agent() or (org_id = agent_org() and id = agent_run())` — so an agent
may update its own run, by design. Any column added there inherits that,
including one whose whole purpose is to be beyond the model's reach. §2 says a
gate the model can advance should be deleted rather than kept as decoration, so
the gate moved to its own table:

```sql
create table run_gates (
  id bigint generated always as identity primary key,
  org_id uuid not null, run_id uuid not null,
  stage smallint not null check (stage between 1 and 8),
  opened_by uuid not null references auth.users(id),
  detail jsonb not null default '{}'::jsonb,
  opened_at timestamptz not null default now(), …);

-- No escape clause. Every other cage in this schema has one; this is the
-- difference that made a separate table worth it.
create policy run_gates_not_agent on run_gates
  as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());
```

The INSERT policy also requires `opened_by = auth.uid()`, `karant_clearance >=
20`, a visible run, and `factory_is_open(org_id)` — so **maintenance refuses in
the database**, not in the UI. `grant select, insert` only: a gate that was
opened is a fact about a person and there is no path to edit or delete it.

Append-only with **no unique key on `(run_id, stage)`**, because §5 sends a
failed Validate back to gate 3 and a unique key would make the second visit an
error. Double-pressing Continue writes two log rows; double-*billing* is
prevented by `usage_ledger`'s `{run_id}:{stage}` idempotency key, which is a
different mechanism for a different fact.

**`profiles.guidance` does not exist either.** `0007` ends with `revoke insert,
update, delete on profiles from authenticated` — it is a mirror of `auth.users`
maintained by a trigger, and granting UPDATE back would reopen a door that was
closed deliberately. The preference lives in `user_preferences` instead.

The rest was applied as planned:

```sql

create table workflow_artifacts (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references orgs(id) on delete cascade,
  run_id      uuid not null references runs(id) on delete cascade,
  stage       smallint not null check (stage between 1 and 8),
  filename    text not null,
  media_type  text not null,
  byte_size   bigint not null check (byte_size >= 0),
  sha256      text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  r2_key      text collate "C" not null,
  -- One entry per assertion: {key, ok, expected, actual}. Never a bare boolean,
  -- or gate 5 cannot name what failed.
  validation  jsonb not null default '[]'::jsonb,
  validated_ok boolean,
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  foreign key (org_id, run_id) references runs (org_id, id) on delete cascade,
  unique (org_id, id)
);

create table factory_switch (
  org_id     uuid primary key references orgs(id) on delete cascade,
  is_open    boolean not null default true,
  note       text check (note is null or length(note) <= 500),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
create table factory_switch_audit ( … same shape as ai_settings_audit … );

create table user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  guidance text not null default 'full' check (guidance in ('full','brief')),
  updated_at timestamptz not null default now()
);
```

RLS on all five: `enable` **and** `force`, per-command policies never `FOR ALL`,
`is_org_member(org_id)`, plus the `AS RESTRICTIVE` agent exclusion.

`workflow_artifacts` grants **column-level UPDATE** on `(validation,
validated_ok)` only. A table-level grant would leave the policy as the only
thing between a caller and rewriting `sha256` on an artifact already validated
and released — `0041`'s lesson, stated the other way round: the protected
columns are safe by never having been granted, not by a revoke that cannot
subtract.

`factory_is_open(uuid)` is `SECURITY DEFINER` with its own `SET search_path`,
and is read by `run_gates`' INSERT **policy**. A red band that only recolours
lets a stale tab start a run mid-maintenance; a policy cannot be forgotten.
Absence of a row means open, so no existing org needed a backfill.

The migration ends with `select karant_lock_down_routines();`. Not optional —
`db-checks` check 7 fails without it.

Verified by `npm run factory-checks`: **16 passed**, behavioural rather than a
reading of the DDL — a real senior, junior, agent and stranger attempt the
insert against a real run inside a transaction that is always rolled back. Two
are canaries: a senior *can* open a gate, and a gate *can* be opened again once
the factory reopens. Without those, every refusal in the suite would be
satisfied by a policy that denies everything.

### 11.2 Touches `0001`–`0038` — **approved and applied in `0046` on 2026-08-06**

| change | why | risk |
|---|---|---|
| `run_events.type` — add `gate.opened` | the gate audit trail had nowhere to live; the `CHECK` is closed | low, additive |
| `karant_whoami()` — add `ORDER BY o.name, o.id` | "row zero" was undefined | low, but it is `0003` |
| `visible_project_ids(uuid)` — org-scoped **overload** | the count was a union across orgs | the zero-arg version is referenced by policies and was left untouched |

`karant_whoami()` also now calls `visible_project_ids(o.id)`, so each membership
row reports its own project count rather than the union repeated N times.

No `SET search_path` was added to `karant_whoami()`. It is not `SECURITY
DEFINER`, so it already runs with the caller's privileges and the hazard `0044`
fixed for `is_agent()` does not apply — and adding one would defeat inlining,
which `0044` measured at +2.0% to +5.4% rather than assuming it was free.

Verified by `npm run org-checks`: **15 passed**, of which the six live checks
were red before the push and green after.

### 11.3 Not needed

`runs.workflow_row` needs no new value for v1. `documentation` and
`requirement_discovery` cover every workflow discussed.

### R2 keys

```
workflow-output/{org_id}/{run_id}/{filename}
```

Org-scoped, mirroring `objectKey()`'s refusal discipline in
`src/lib/r2/sign.ts` — malformed org id or run id throws rather than building a
key. Never a bare filename: a flat prefix is a cross-tenant collision waiting
for two orgs to generate `report.md`.

---

## 12. Routes

| route | what it shows |
|---|---|
| `/factory` | every org you belong to, with per-org counts: on the floor, waiting on you, spent today |
| `/factory/[orgSlug]` | the floor — six workflows, runs grouped by project |
| `/factory/[orgSlug]/[runId]` | one run: the gate card, the station ribbon, the artifact, the assertions |

**Runs, grouped by project — not projects.** `runs.project_id` is many-to-one;
a project can hold many runs. Counting projects works until the first person
starts a second run, and then the number is quietly wrong.

"On the floor" means the union of `queued`, `running` and `blocked_ask` —
`agents/page.tsx:32` already defines exactly this set as `LIVE_STATES`. Reuse
it rather than re-deriving it.

### Amendment 2026-08-21 — the routes a person uses now live under the project

The workspace redesign (`docs/ui-redesign/plan.html`, branch `anak_dev_ui`)
put both machines behind one hierarchy: **Company → Project → Workflow →
Conversation.** The three routes above still answer, but nothing in the
sidebar points at them any more.

| route | what it shows |
|---|---|
| `/projects/[id]` | the workspace: a **Workflows** tab with three bands — waiting on you · in progress · completed — a **Documents** tab (the old project page, intact) and an **Ask** tab |
| `/projects/[id]/workflows/[runId]` | one run as a conversation, rebuilt on every load from `run_events`, `asks`, `run_gates` and `workflow_artifacts`. A software-line run is walkable here; a document-line run shows a card that opens `/factory/[orgSlug]/[runId]`, which keeps its gate cards |
| `/waiting` | every run in the org that is waiting on a person, grouped by project. Replaces `/asks`, which redirects |
| `/factory-v2/[runId]` | **kept**, linked from the conversation header as "the station view" — the test matrix and build panel are not in the thread yet |
| `/agents/[runId]` | redirects into the conversation |

**"Waiting on you" has one definition now**, `src/lib/workflow/attention.ts`:
an open ask; **or** a document-line run whose next gate is unopened; **or** a
software-line run whose current station carries a decision point with no
`gate.opened` event naming it. The first was the only one the sidebar badge
counted before, so the count goes UP the day this ships. The state is derived
in TypeScript from rows the user can already read — storing it would put a
column within the agent role's reach, which is what `run_gates` exists to
prevent. One thing it found: `gate.opened` payloads carry the BARE decision id
(`v2-run.ts` writes `decisionId` verbatim) while `0060` spells
`<line>.<decision>`; the helper accepts both.

### The band must not lie

Nothing runs unattended. There is no daemon and no cron; a user pressing
Continue is the engine.

| band | means |
|---|---|
| green | the factory is open; N runs on the floor |
| amber | nothing open |
| red | an admin has closed the factory; starting a run is refused in the database |

Green means *a run is open and waiting on you*, never *work is happening right
now*. No spinner, no "agent thinking…", no elapsed-time counter ticking between
presses. Animating as though something were happening is the same class of
dishonesty as an expired token returning no rows.

### One correction to the approved mockup

The per-line dot ribbon in the floor summary rows is wrong when a line holds
more than one run — two runs sit at two stations and one ribbon can only show
the furthest, the nearest, or a fiction. **Drop the ribbon from the summary
rows**; keep it on individual run cards where it means exactly one thing. The
summary row carries line name, run count and gate chip, which is all a floor
overview needs.

---

## 13. Guidance density

`profiles.guidance`, `'full'` by default, and **every role can change it,
juniors included**.

Verbose is the default for everyone: each gate states its own purpose, what the
machine just did, what the human decides, and what happens next. Roughly 40–60
new keys in `en.json` and `th.json`, policed both directions by
`messages-checks`.

`'brief'` collapses the explanatory prose and keeps the actions.

This deliberately **grants no new authority**. It is a personal preference on
your own `profiles` row, not org policy. Letting a manager set what juniors see
would create a fourth thing rank-20 seniors can do, and `0003` built that ladder
on purpose: `can_manage_people` is `can_manage_permissions()`, admin and owner
only. If org-level guidance policy is ever wanted, it is a separate change and
must be raised as one.

A junior can also turn guidance down. Forcing a permanent tutorial on someone
experienced is patronising, and people learn a system faster when they control
how much of it talks to them.

---

## 14. Corrections to earlier statements

Recorded here because `CLAUDE.md` requires the record be corrected out loud
rather than in conversation.

1. **`runs.workflow_row` does fit.** I said none of its six values suited a
   generative workflow. I had read them as output types; they are product
   lines, and `documentation` fits.
2. **`ai_settings` is the wrong home for the maintenance switch.** I proposed
   it for the free audit trail. Its `CHECK` constraints require
   `model_id ~ '^[a-z0-9][a-z0-9._-]{1,63}$'` — it is a component-to-model map,
   and storing `'off'` there would be a lie the shape check happens to permit.
   Hence `factory_switch` in §11.1.
3. **The per-line ribbon in my own floor mockup is wrong.** §12.
4. **"Six call sites take `whoami?.[0]`" was wrong — there are twelve.** The
   grep behind that number ended in `| head`, which truncated at ten lines and
   silently dropped everything below `src/app/(app)/mcp/`. The four it hid were
   the four that matter most: two write `org_id` into a row, and two choose an
   R2 key prefix. A truncated search reads exactly like an exhaustive one.
5. **"Karant cannot qualify and never will" was about the ENVIRONMENT, and has
   been read as being about the product.** §1. Factory V2 emits a repository
   and compiles it — the back half — by running in Karant's own process in
   development. Vercel is unchanged and the refusal there is explicit. §17.
6. **§8's "validate can never mean compiling anything" is false in
   development.** Corrected in place, 2026-08-09. Running a test suite and
   confirming a claim is true remain permanently off that list.
7. **This document did not know Factory V2 existed.** Two live subsystems
   sharing the word "factory", and no paragraph reconciling them, for as long
   as V2 has been running. §17. That is the same failure this file was written
   to fix one level up — `runs.workflow_row` and `runs.current_function` were
   live, encoded in `0001`, wired to a UI, and undocumented.

---

## 15. What this document does not decide

- **Whether Factory V2's stops should become real gates.** §17. It needs a
  `run_gates.stage` that can express 11 stations, and that is a schema change
  to a table whose cage has no escape clause.
- Whether `.docx` ships at all, and if so whether §9 is solved first.
- What happens to a run whose gate ask hits its 72-hour `deadline`.
- ~~The 17-value `decision_point` vocabulary: write it down or drop the reference.~~
  **Done, `0060`** — and it is twenty-nine, not seventeen. See section 4.
- Whether every role gets all six workflows. `incident_response` and
  `code_review` on a live client system are not obviously junior work, and
  `runs` has no clearance column today. Gating them would be new policy.

---

## Build order

1. ~~**This document, reviewed.**~~ Written 2026-08-06.
2. ~~**The org switcher.**~~ Done 2026-08-06 — `karant-org`, `getCurrentOrg()`,
   all twelve row-zero sites, the four union counts (`asks` badge, `projects`
   list, `clients` list, `mcp_connections` list). `npm run org-checks`: 15/15.
3. ~~**`0046` §11.2 and `0047` §11.1.**~~ Both applied 2026-08-06.
   `run_gates`, `workflow_artifacts`, `factory_switch` + audit,
   `user_preferences`, `factory_is_open()`. `npm run factory-checks`: 16/16.
4. ~~**`/factory` and `/factory/[orgSlug]`**~~ Done 2026-08-06, **read-only**.
   The floor renders the band, the counts, runs grouped by project, and the six
   lines. It shows where each run is and offers no way to advance it, because
   the gate pages are step 5 — a Continue button that did nothing would be
   worse than no button. `/factory` redirects when you belong to one org: a
   list of one teaches nothing.
5. ~~**The gate pages and the assertion registry.**~~ Done 2026-08-06.
   `/factory/[orgSlug]/[runId]`, a Continue button per gate, the start form,
   and `src/lib/factory/{engine,assert,formats,key,inputs}.ts`. Gates 2 and 4
   call a model; 3, 5, 6, 7 are free. `npm run gate-engine-checks`: 30/30.
6. ~~**`factory-checks`**, and a canary for each.~~ Two suites, 52 checks,
   canaried: `factory-checks` broke `WORKFLOW_ROWS` on purpose and watched it
   go red; `gate-engine-checks` carries five CANARY-prefixed assertions whose
   whole job is to fail if the predicate above them starts refusing everything.
7. ~~**The ZIP writer.**~~ Done 2026-08-06 — `src/lib/factory/zip.ts`, STORE
   only, no dependency, verified by reading its output back with
   `src/lib/ingest/zip.ts`. Gate 7 now emits a git-ready folder as a `.zip`:
   `README.md`, `.gitignore`, `validation-report.md`, `output/<artifact>`,
   `docs/spec.md`, `docs/plan.md`. `npm run zip-checks`: 15/15.
8. **`.docx` output** — the writer exists now, so this is OOXML scaffolding
   plus round-trip validation through `extractDocx()`. **Do not start it before
   §9 is solved:** a generated `.docx` ingested back into a project is an
   AI-drafted document that `cite.ts` would quote as evidence.

### Not yet verified in a browser

Nothing built on 2026-08-06 has been rendered. `npm run build` compiles it and
`org-checks` proves the narrowing and the migration, but no human has seen the
switcher, and a single-org account cannot exercise the case it exists for — the
control renders as plain text below two memberships.

---

---

## 16. What the first real run taught

A `documentation` run on 2026-08-06 produced `greeting .html` and walked all
eight gates. Everything below was found by that one run, and every item has a
regression check carrying the exact input.

| what broke | why | where |
|---|---|---|
| The download did nothing | R2 stores no Content-Type unless set, defaults to `application/xml`, and `<a download>` is ignored cross-origin | `downloadUrl()` now signs `response-content-type` and `response-content-disposition` |
| `greeting .html` was accepted | a space is a legal filename character, and nobody ever means it | `isSafeArtifactName` refuses whitespace, with its own message naming the character |
| "Download folder" returned `README.md` | the button keyed on the STAGE, and a run finished before the archive existed has a stage-7 README | `isFactoryArchive()` — one predicate, used by the page and the action |
| Repacking that run threw a crash page | the derived archive name inherited the space, and the newly tightened rule refused it | `toSafeStem()` sanitises derived names; the stage is wrapped so a throw is a message |

**None of these were storage failures.** Every object was written correctly and
readable the whole time. Three of the four were the interface describing
something other than what it held, which is the failure mode this document opens
by naming — a label that describes the button rather than the file will
eventually lie.

The binary PUT behind gate 7 was proved separately before a run reached it:
build an archive, store it through a presigned PUT, read it back, parse it with
`src/lib/ingest/zip.ts`, delete it. Byte-for-byte identical.

---

## 17. Factory V2 is a second machine, and this document did not know it existed

Written 2026-08-09, prompted by a question that should have been asked months
earlier: *does Factory V2 align with the concept of a Software Factory?*
Grepping this file for `Factory V2`, `factory-v2` or `local-build` returned
**nothing**, in 772 lines that own the word "factory". Two live subsystems, one
vocabulary, and no paragraph reconciling them.

### They are not the same machine

| | **the Factory** (§§1–16) | **Factory V2** |
|---|---|---|
| route | `/factory/[orgSlug]` | `/factory-v2` |
| unit of progress | 8 **gates** | 11 **stations** |
| authority | `run_gates` — agent cage, clearance ≥ 20, `opened_by = auth.uid()` | none. `run_events`, typed `gate.opened` |
| emits | documents — `.md`, `.html`, and the ZIP tier | **a repository**, plus `docs/` |
| verification | assert properties of the artifact (§8) | `buildability.ts` reads the files, then `npm install && npm run build` actually runs |

### V2 has stops, not gates, and the word is load-bearing

§2 spends its whole length distinguishing a LABEL from an AUTHORITY, and ends:

> A gate is opened by a human, or it is not opened.

**Factory V2 never writes `run_gates`.** `recordDecision` inserts a `run_events`
row and its header says why: writing a gate from that page would mean a
demonstration surface could open a Factory gate, and 0047 gave that table the
only agent cage in the schema with no escape clause.

That was the right call and it has a consequence nobody wrote down: **by this
document's own definition, a V2 run passes through no gates at all.** Its stops
are real — RLS refuses the advance below clearance 20, and the refusal is
reported rather than swallowed — but they are on the label side of §2's line.

So: **the interface may say a person decided; it may not say a gate was
opened.** The delivered `README.md` said "a person decided at every gate the
line carries" until this section was written, and now says decision point. If
V2's stops are ever to become gates, `run_gates.stage` is 1–8 and V2 has 11
stations — the mapping does not exist, and inventing one would corrupt the
Factory's own audit meaning. That is a schema decision, not a copy change.

### What V2 does have, measured against §1's four properties

| property | the Factory | Factory V2 |
|---|---|---|
| raw-material inspection | the coverage gate, before retrieval | **no.** The raw material is a sentence somebody typed. `v2-requirements.ts` quotes obligations verbatim from the brief or drops them — there is no document behind a brief |
| provenance on every unit | `cite.ts` | partial. Every station note is stored and travels in the archive, and since 2026-08-09 each one says whether a model or a person wrote it |
| a fuse | budget, `no_progress_iterations`, `open_items` | yes — plus `MAX_REWORK_LAPS` on the Execute↔Verify loop |
| scoped material | RLS | yes |

Three of four. The missing one is the first, and it is the one §1 calls the
thing that makes this a factory rather than a chat wrapper.

### §9 was unsolved for V2, which ships more of what §9 is about

§9 says a factory artifact ingested back into a project becomes quotable
evidence, and ends: *"If this is not solved before `.docx` output ships, do not
ship `.docx` output."* V2 ships a ZIP containing six to ten AI-written `.md`
files, and nothing linked a factory artifact to `citable = false` — grepped
2026-08-09, the flag was set for OCR-without-coordinates and captions and
nothing else.

**Closed the same day, in `0061`.** The signal is the AI-draft banner in the
text, because that is what survives the download-unzip-upload route a person
actually takes. See the amendment in §9.

### The honest one-line position

**The Factory is a document line with human authority. Factory V2 is a
software line with human stops.** Both are real, neither is the other, and
until this section existed the product used one word for both.

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```
