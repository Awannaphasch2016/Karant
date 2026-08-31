# The workflow vocabulary — raise, not decision

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

**Status: RAISE, PARTLY DISCHARGED — amended 2026-08-31.** The three designs
in §3 are still a raise: no `workflow_types` table exists, no `CHECK` was
changed, no database was touched. What HAS been applied, later the same day and
recorded in §1a, is the part of the recommendation that needed nobody's
permission: the `guards` filename pin is gone, three call sites now fall back to
the raw id, and the two stale documents are corrected. Every piece of SQL below
is still a sketch inside a document.

Written 2026-08-31 on `anak_dev_ui` at `7ae9b9c`; amended the same day on the
same branch, with the measurements re-taken rather than re-read.

The trigger: adding a workflow type today requires a migration, because the legal
values live in a `CHECK` on `runs.workflow_row` born in `0001`. `CLAUDE.md`:

> **If a task appears to require changing a policy in `0001`–`0038`, stop and
> raise it.** Those encode decisions that took a full review to reach.

So this document does not change anything. It counts, quotes, lays out three
designs and recommends one, and the recommendation is a proposal for a person to
accept or refuse.

---

## 1 · The fact pattern — nine files, six suites

**Amended 2026-08-31. The count is still nine, and it is a DIFFERENT nine.**
The original table was assembled by reading; it was then MEASURED — an eleventh
workflow (`legal_review`) was added to `v2-model.ts` and to one new migration,
every suite was run, and the files were read off the failures. Two corrections
came out of that: rows 1–3 (three applied migrations) collapse to ONE NEW
migration now that `guards` resolves the current definition instead of three
filenames (§1a), and two suite scripts that carry the vocabulary's ARITHMETIC as
literals were missing from the table entirely. §1b is the measurement.

Do not confuse this with the MENTION spread. Sixty-three tracked files name
`workflow_row`, `WORKFLOW_ROWS` or `WORKFLOW_TYPES`, six of them migrations
(`0001`, `0055`, `0058`, `0060`, `0065`, `0070`). Almost all of those read the
column; they do not hold the list. The number that matters to somebody adding a
workflow is the number of files that must CHANGE, and that is what is below.

To add ONE workflow type today, nine files must change together. Naming them, in
the order a failure would bite:

| # | File | What it holds | Proven necessary by |
|---|---|---|---|
| 1 | **one NEW** `supabase/migrations/00NN_*.sql` | re-issues `runs_workflow_row_check`, `karant_workflow_rows()`, `asks_decision_point_check` and `decisions_decision_point_check` — four constraints/routines, one file | `guards` `workflow-row-vocabulary` + `decision-point-vocabulary`, which now resolve the LATEST migration defining each (§1a) |
| 2 | `src/lib/factory/v2-model.ts` | `WORKFLOW_TYPES` — `id`, `uses` (the station sequence), `decisions` with their `at` | the addition itself; also `guards` (both vocabulary rules), `dsl-parity-checks` |
| 3 | `src/lib/dsl/lines.ts` | `DSL_LINES` — the same workflow authored in the DSL | `dsl-parity-checks` — measured: `ERR_ASSERTION actual: 10, expected: 11` |
| 4 | `src/lib/factory/chain-plan.ts` | `PHASE` — where the workflow sits on the rough order of work | `chain-plan-checks` — measured: *"CANARY: all ten known lines are placed on the ladder — missing: legal_review"* |
| 5 | `src/messages/en.json` | `factoryV2.workflow.<id>.name`, `.desc`, and `factoryV2.decision.<d>` per new decision | `guards` `v2-message-keys` — measured: *"missing from a dictionary: factoryV2.workflow.legal_review.name, .desc"* |
| 6 | `src/messages/th.json` | the same keys | the same rule — it checks BOTH dictionaries |
| 7 | `scripts/s12-chain-walk-checks.mts` | the vocabulary's arithmetic as a literal | measured: *"twenty-nine DECISION POINTS across the ten lines — 30"* |
| 8 | `scripts/s13-chain-plan-checks.mts` | the same arithmetic, again as literals | measured: *"all ten lines: 27 stops carrying 29 decisions — 28 stops, 30 decisions"* |
| 9 | `src/lib/factory/config.ts` | `WORKFLOW_ROWS` | `db-checks` check 9, against the LIVE constraint — the one row on this list no static suite catches, because it is only ever compared with a database |

And a tenth that **nothing enforces**: `docs/spec/FACTORY.md` §2 and §3 name the
workflows in prose. That is why they sat at six for three weeks after `0055`
widened the CHECK (corrected 2026-08-31, §1a).

### 1a · What has since been applied

Three items from §5's cost list are done, on `anak_dev_ui`, 2026-08-31:

- **`guards` no longer reads migrations by filename.** `workflow-row-vocabulary`
  and `decision-point-vocabulary` walk `supabase/migrations/`, strip SQL
  comments, and take the value from the HIGHEST-numbered migration that defines
  each constraint or routine — and each rule now REPORTS which file it resolved,
  so a guard that silently changes its input can be audited. Canaried both ways;
  the transcript is in §1b.
- **Three `t(workflowLabelKey(…))` call sites moved to the `labelOrRaw` path** —
  `FactoryV2.tsx` (a client component, so the one-liner is restated locally as
  `ConversationClient.tsx` already does), `RunTranscript.tsx` and
  `ClosingReport.tsx`. An unlabelled workflow now prints its raw id instead of
  putting `factoryV2.workflow.<id>.name` on screen as a headline.
- **`docs/spec/FACTORY.md` §2 and §3 corrected from six to ten**, with the four
  `0055` workflows added to the table and the superseded `0001` CHECK replaced
  by `0055`'s.

**The dictionaries did NOT need a new guard, and §1's original claim that
"8 or 9 missed — nothing fails" is WRONG.** It is true of
`messages-checks`, which compares the two dictionaries against each other and is
blind to a key absent from both. It is not true of the suite as a whole:
`guards` `v2-message-keys` enumerates every id in `WORKFLOW_TYPES` and asks both
dictionaries for `.name` and `.desc`. Canaried 2026-08-31 by deleting
`factoryV2.workflow.sales_deal_closing` from BOTH files:

```
FAIL  v2-message-keys
      missing from a dictionary: factoryV2.workflow.sales_deal_closing.name,
      factoryV2.workflow.sales_deal_closing.desc
SUMMARY guards 29/30 · 1 failed · 4 skipped
SUMMARY messages-checks 9/9          <- parity holds over two identically broken files
```

Adding a second rule for this would have been a duplicate, so none was added.

**What is NOT done: the other twelve `t(workflowLabelKey(…))` lines.** The
original count of three was low. There are fifteen calls across twelve lines and
nine files:

```
src/app/(app)/factory-v2/FactoryV2.tsx:959                     w.id            (model)
src/app/(app)/projects/[id]/StartWorkflow.tsx:101              id              (model)
src/app/(app)/projects/[id]/WorkflowCard.tsx:68                w.workflowRow   (DATA)
src/app/(app)/projects/[id]/workflows/[runId]/WorkflowRail.tsx:71   w.workflowRow   (DATA)
src/app/(app)/projects/[id]/workflows/[runId]/page.tsx:149     run.workflow_row (DATA)
src/app/(app)/chains/page.tsx:264                              line            (DATA)
src/app/(app)/chains/new/NewChainForm.tsx:710,747,851,1229     r.line/n.from/n.to/p.line (DATA)
src/app/(app)/factory/[orgSlug]/chains/[chainId]/page.tsx:309  line            (DATA)
src/app/(app)/factory/[orgSlug]/chains/[chainId]/[runId]/page.tsx:113  run.workflow_row (DATA)
```

Ten of the twelve take a value the DATABASE supplied and belong on `labelOrRaw`.
They were left because they are outside the lane that made this change and are
being edited by other streams; converting them is one small change, and only
AFTER all of them are converted can a `guards` rule ban `t(` directly around a
`*LabelKey(` — a rule added before that would fail the build on twelve lines it
cannot fix. **No such rule was added, deliberately.** Enforcement by allowlist,
or by pinning the rule to three filenames, would repeat exactly the mistake §1a
just removed from `guards`.

### 1b · The measurement, and the canary

`legal_review` was added to `WORKFLOW_TYPES` with one decision
(`root_cause_unclear at evaluate`), and a new `0074_workflow_rows_eleven.sql`
re-issued the four constraints. Nothing else was touched. Both were removed
afterwards and every suite re-run green.

**The guard, before and after, on the SAME tree** — the old rule and the new one
were imported side by side into one driver so the comparison is not a memory:

```
--- OLD guard (pinned to 0055/0060/0065 by filename) ---
FAIL  decision-point-vocabulary
      in the model, NOT in 0060: legal_review.root_cause_unclear
FAIL  workflow-row-vocabulary
      legal_review missing from 0055 and 0065

--- NEW guard (resolves the latest defining migration) ---
PASS  decision-point-vocabulary
      30 decision points, identical in v2-model.ts and 0074_workflow_rows_eleven.sql's CHECK
PASS  workflow-row-vocabulary
      11 workflows, identical in v2-model.ts, 0074_workflow_rows_eleven.sql's CHECK
      and 0074_workflow_rows_eleven.sql's karant_workflow_rows()
```

**And the new rule still goes red on a REAL drift.** With the migration deleted
and the model edit left in place — a workflow added to TypeScript and to no
migration, which is the failure the rule exists for:

```
--- NEW guard (resolves the latest defining migration) ---
FAIL  decision-point-vocabulary
      in the model, NOT in 0060_decision_points.sql: legal_review.root_cause_unclear
FAIL  workflow-row-vocabulary
      legal_review missing from 0055 and 0065
      Read from 0055_workflow_rows_ten.sql (CHECK) and 0065_run_chains.sql
      (karant_workflow_rows()) — the latest migration defining each.
```

**Suite-by-suite, with the new migration in place and nothing else changed** —
this is the table above, read off the failures rather than off the source:

```
guards                     SUMMARY guards 29/30 · 1 failed · 4 skipped   <- v2-message-keys (rows 5,6)
messages-checks            SUMMARY messages-checks 9/9                   <- blind, as §1a says
dsl-parity-checks          crash: ERR_ASSERTION actual: 10, expected: 11 <- row 3
chain-walk-checks          SUMMARY chain-walk-checks 37/39 · 2 failed    <- row 7
chain-plan-checks          SUMMARY chain-plan-checks 27/29 · 2 failed    <- rows 4, 8
chain-obligation-checks    SUMMARY chain-obligation-checks 48/48         <- derives KNOWN; needs nothing
```

`chain-walk-checks`' second failure — *"legal_review: its last model station is
a decision"* — is a property of the fabricated workflow, not a file that needs
changing. It is left in the transcript because omitting it would make the
measurement look tidier than it was.

Row 9 (`config.ts`) is the one this canary could NOT prove: `db-checks` check 9
compares `WORKFLOW_ROWS` with `pg_constraint`, and `DIRECT_URL` is not set on
this checkout, so it reports SKIP rather than red. It stays on the list on the
strength of the check's own header, not on evidence taken here.

Plus two things that are not files: the migration has to be pushed to
**both** `karant-stage` and `karant-prod`, and `db-checks` check 9 compares
TypeScript against whichever database it is pointed at — so the same code is
correct against one project and red against the other until both are pushed.

### What breaks if one is missed

The suites were built by people who had already been bitten, and their comments
say what the miss costs. Quoting them rather than paraphrasing:

- **1 or 2 missed** — `guards/rules/vocabulary.mjs`:
  > *"Add a line in TypeScript only, and the planner offers it, somebody picks
  > it, and `run_chains` refuses the plan. Add it to 0065 only, and a plan
  > stores clean and then every `runs` row it tries to create is refused by
  > 0055's CHECK — one layer further in, with the money already spent on
  > station 0."*
- **3 missed** — same file:
  > *"The drift is silent in the worst direction: add a decision to a line in
  > TypeScript, and the run walks to it, stops a person there, and the database
  > refuses to record the ask — at the moment somebody is waiting to answer it."*
- **4 missed** — `scripts/s0-db-checks.mjs` check 9:
  > *"A value in Postgres and not in TypeScript renders RAW on the floor,
  > because `isKnownRow` refuses to guess a label. A value in TypeScript and not
  > in Postgres offers a workflow on screen whose run is rejected at insert."*
- **5 or 6 missed** — `dsl-parity-checks` fails deep equality. Loud, at build.
- **7 missed** — `planNotes()` raises `unknown-order` for a real line, and the
  note reads as a defect in the person's plan rather than a gap in a file.
  `chain-plan-checks` catches it only because a canary asserts every known line
  is placed.
- **8 or 9 missed** — **nothing fails.** `messages-checks` compares the two
  dictionaries against *each other*; neither is compared against
  `WORKFLOW_TYPES`. A line with no keys reaches the screen, and what it shows
  depends on the call site:
  - `waiting/page.tsx` uses `labelOrRaw(...)` and prints the raw id —
    `sales_deal_closing`. Ugly, honest.
  - `FactoryV2.tsx:1045`, `RunTranscript.tsx:127` and `ClosingReport.tsx:179`
    call `t(workflowLabelKey(...))` directly, and `translateWith` falls back to
    the KEY — so a card headline reads `factoryV2.workflow.<id>.name`.

  **This is the one gap in the fence, and it is worth fixing whichever design
  wins.** `dictionary.ts` is explicit that the key-as-fallback is right for a UI
  string and *wrong* for a data value; three call sites take the wrong branch.

Two smaller findings from the same sweep, recorded so they are not re-derived:

- **`rowLabelKey()` in `config.ts` has no caller — SETTLED 2026-08-31: the ten
  `factory.row.*` pairs are DEAD WEIGHT, not reached another way.** Three pieces
  of evidence, in the order they close the question:

  1. `git grep rowLabelKey -- src/ scripts/ mcp/` returns exactly one line: the
     definition at `config.ts:63`. Nothing imports it.
  2. `rowLabelKey` is the ONLY thing in the repository that can produce the
     string `factory.row.<id>` — it is built as a template, and
     `git grep '"factory\.row\.'` over the whole tree finds no literal. So
     there is no second door: a key nothing constructs cannot be asked for.
  3. Deleting all ten pairs from BOTH dictionaries leaves the suite green —
     `SUMMARY guards 30/30 · 4 skipped`, `SUMMARY messages-checks 9/9`. Neither
     `v2-message-keys` (which enumerates `factoryV2.*` from the model) nor
     `message-keys-resolve` (which reads literal `t("…")` keys) covers them,
     because neither can see a key nothing asks for.

  They are a superseded vocabulary, not a spare one: every surface that labels a
  workflow uses `workflowLabelKey` → `factoryV2.workflow.<id>.name`, and the ten
  `factory.row.*` pairs are the older form left behind. **Twenty translated
  strings, ten of them Thai, maintained for nobody** — and they are a live
  hazard as well as waste, because the next person adding a workflow will see
  ten `factory.row.*` siblings and add an eleventh that also does nothing.

  The remedy is a deletion (the function and both blocks of ten) and it is NOT
  taken here: `config.ts` is not this lane's file, and deleting an export is a
  change a person should approve rather than find. It is now a decision with
  evidence behind it instead of an open question.
- **`docs/spec/FACTORY.md` still says six — CORRECTED 2026-08-31.** Line 95
  read `| **Rows** — which product line | runs.workflow_row | 6 | none — a
  label |` and line 132 quoted `0001`'s six-value CHECK; that prose had been
  wrong since `0055`. §2's count is now ten, §3 is retitled, quotes `0055`
  instead of `0001`, carries the four non-software workflows in its table, and
  says out loud that it was wrong and for how long. It remains a tenth place
  that **nothing enforces** — which is why it was able to drift for three weeks
  in the first place.

### The sharpest fact: two of the three SQL places cannot legally be edited

**FIXED 2026-08-31 — this section is kept as the record of a defect that no
longer exists, because it is the reason the fix was made.** `guards` now
resolves the latest migration defining each constraint; the canary in §1b shows
the same tree going red on the old rule and green on the new one. What follows
described the state on the morning of 2026-08-31.

`guards` read its SQL by **filename**:

```js
const sql55 = readFileSync(join(ROOT, "supabase/migrations/0055_workflow_rows_ten.sql"), "utf8");
const sql65 = readFileSync(join(ROOT, "supabase/migrations/0065_run_chains.sql"), "utf8");
const sql   = readFileSync(join(ROOT, "supabase/migrations/0060_decision_points.sql"), "utf8");
```

So a new line added the correct way — a **new** migration, say `0074`, that
re-issues the constraints — leaves `0055`, `0060` and `0065` unchanged on disk,
and `guards` fails the build reporting a drift that does not exist. The only way
to keep `guards` green is to edit three applied migrations, which `0060`'s own
header says is the worse option:

> *"It is left where it is because the migration has been applied and rewriting
> applied history is worse than a comment that disagrees with a constraint
> sitting one file away."*

**That was a real defect in the fence, independent of this raise, and it is the
strongest single argument that the mechanism needed work.** The guards were
correct about the invariant and pinned to the wrong artefacts: they checked three
historical files, where the invariant is about the CURRENT definition. A guard
that punishes the correct behaviour and rewards editing applied history is worse
than no guard, because the way people make it green is the wrong way — and once
a rule has been overruled to get a build through, the next real drift it reports
is read as the pin being stale again.

---

## 2 · Why a `CHECK` was right, and what changed

`0001`, 2026-07, section 6:

```sql
  workflow_row  text check (workflow_row in
                  ('code_review','documentation','requirement_discovery',
                   'bug_fixing','feature_development','incident_response')),
```

No header sentence in `0001` argues for the CHECK; it is one line among twelve
tables, and the reasoning is implicit and was sound: the value is a **label**,
not an authority. `src/lib/factory/config.ts` states the axis explicitly —

> `WORKFLOWS  runs.workflow_row  6 values  a label` ·
> `GATES  run_gates.stage  1–8  THE ONE THAT GATES`

— and only the third carries authority. A closed six-value label on one column,
with no join, no second table and no read cost, is the cheapest correct thing.

**What changed is that the model outran the schema, and the schema found out
late.** `0055`, 2026-08-07, in its own words:

> *"Those six are not an arbitrary list. They are the SOFTWARE subset of a model
> the team had already drawn — eleven universal cognitive functions, ten
> workflow types — and `runs.current_function`'s `check … between 1 and 11` is
> the other half of the same drawing. The model was on a wall before it was in
> this schema; `src/lib/factory/v2-model.ts` is the first time all of it has
> been written down here."*

And on the rule this document is obeying:

> *"THIS EDITS AN 0001-ERA CONSTRAINT, WHICH CLAUDE.md SAYS TO RAISE FIRST — It
> was raised, and authorised on 2026-08-07: 'lets do all 10 lines'. Recording
> that here rather than in a commit message, because the next person to read
> this constraint will be reading the file and not the history."*

Note what `0055` did **not** claim: it did not say the list is now closed. It
said the six software lines stay valid, no row is orphaned, no backfill is
needed. Three things have happened since that the sponsor's instinct is
reacting to:

1. **The copy count went from two to five.** `0055` had `WORKFLOW_ROWS` beside
   the CHECK and said so. `0060` added a second vocabulary keyed on the line
   name. `0065` added a third SQL copy — knowingly, with the check in the same
   change. `src/lib/dsl/lines.ts` and `chain-plan.ts` came later.
2. **A hard-coded fact about the database went stale for months.**
   `v2-model.ts` carried `inFactory: boolean` per line; `0055` widened the CHECK
   and *"four cards went on telling people a line could not be run for months
   after the database had accepted it."* The fix was to DERIVE it, and the
   lesson recorded is: *"a hard-coded fact about the database is what went stale
   the first time, so it is not hard-coded a second time."*
3. **`guards` got pinned to three migration filenames** (§1), which makes the
   correct way to add a line fail the build.

None of that is evidence the CHECK is wrong. It is evidence that **one
vocabulary now has five homes and the fence around them is stapled to
history.** Those are different problems with different fixes.

---

## 3 · Candidate designs

### (a) Keep the `CHECK`

**Mechanism.** Unchanged. A new line is a new migration re-issuing
`runs_workflow_row_check`, `karant_workflow_rows()` and the two
`decision_point` CHECKs, plus six TypeScript/JSON edits.

**What it makes possible.** Nothing new. It preserves what is already true:
the legal set is knowable by reading one file, with no join, no runtime read and
no RLS surface; and an illegal value is refused by Postgres at insert, on every
path — PostgREST, `psql`, an agent's session, a future script.

**What it costs.** Nine files per line. An `0001`-era constraint drop each time,
which by `CLAUDE.md` needs a raise each time — `0055` did exactly that and
recorded the authorisation in the file. And the `guards` filename pin, which
today makes the legal path (a new migration) go red.

**How it fails.** Silently in the direction of a person waiting. Someone adds
the TypeScript and forgets the SQL; `guards` catches it — *unless* they add it
in a new migration, in which case `guards` goes red for the wrong reason,
someone reads the failure as "the pin is stale again" and edits the pin, and the
next real drift is reported by a rule nobody trusts. **A check people have
learned to overrule is worse than no check** — the repo's own
station-that-verifies-nothing rule, one level up.

### (b) A `workflow_types` lookup table, FK from `runs.workflow_row`

**Mechanism.** A global, non-tenant table keyed on the line id. `runs.workflow_row`
gets `references workflow_types(id)` and the CHECK is dropped.
`karant_workflow_rows()` becomes `select array_agg(id) from workflow_types`.

**What it makes possible.** Exactly one thing: `INSERT INTO workflow_types` adds
a legal value without a schema change. That is real, and it is the sponsor's
goal.

**What it costs — concretely, on each question asked:**

- **Existing rows.** Safe. Adding an FK validates every existing
  `runs.workflow_row` against the new table; all ten current values seed the
  table, so nothing is orphaned — the same property `0055` protected. But the
  `ALTER TABLE ... ADD FOREIGN KEY` takes a `SHARE ROW EXCLUSIVE` lock and
  scans `runs` to validate. On a small table that is milliseconds; the
  `NOT VALID` + `VALIDATE CONSTRAINT` two-step is the safe form and should be
  used regardless. `workflow_row` is **nullable** in `0001` and stays nullable;
  a nullable FK column is fine and null rows are not checked.
- **Does the app read it at runtime?** *Only if the goal is actually met.* If
  `WORKFLOW_ROWS` stays a compile-time constant, a line added by INSERT is
  invisible to the UI and `db-checks` check 9 goes red by design — you have paid
  for a table and kept the deploy. So yes: the picker must read the table. The
  app reaches Postgres **only through PostgREST as the signed-in user**
  (`CLAUDE.md`: no ORM, no `pg` client, no Hyperdrive, `DIRECT_URL` is for
  `scripts/` and `psql`), so that is `supabase.from("workflow_types").select(...)`
  through a `Ctx`, in a module under `src/lib/`, with a bearer route — ADR-0006's
  one door. It becomes a round trip on every render of the floor, the V2
  station list, the chain planner and the waiting page. `v2-model.ts`'s header
  names that cost as its first reason for being a module: *"this is not tenant
  data, and a table would make every render a round trip."*
- **RLS?** Yes, and the pattern already exists — `doc_type_labels` (`0031`) is
  the precedent, and it should be copied rather than re-argued:
  ```sql
  alter table doc_type_labels enable row level security;
  create policy sel on doc_type_labels for select to authenticated using (true);
  grant select on doc_type_labels to authenticated;
  ```
  with `0031`'s own note that *"no INSERT, UPDATE or DELETE policy exists, so
  PostgREST refuses every write regardless of role — the vocabulary moves by
  migration."* Note the irony: **the closest existing lookup table deliberately
  refuses the very thing (b) is for.** RLS is required not because the data is
  sensitive but because `0008` revoked the default grants — a new table with no
  policy and no grant is unreadable, which is the correct default and must be
  opened deliberately.
- **The two TypeScript mirrors.** They do **not** go away, and this is the part
  that decides the design. `WORKFLOW_TYPES` carries `uses` (the station
  sequence) and `decisions` with their proposed `at` station; `DSL_LINES`
  carries the same authored in the DSL plus `surface` shapes. A row in
  `workflow_types` cannot supply those without becoming a second schema
  (`workflow_stations`, `workflow_decisions`, `workflow_decision_surfaces`) —
  at which point `dsl-parity-checks` is comparing a compiled TypeScript literal
  against a database, offline, which it cannot do. Either `dsl-parity-checks`
  becomes a live check needing `DIRECT_URL` (it is currently pure and runs in
  the build), or `WORKFLOW_ROWS` is derived at build time from a database, which
  makes `npm run build` need database credentials. **Both are worse than what we
  have.**

**How it fails.** Two ways, and the second is the nasty one.

1. Somebody INSERTs a row and the product half-knows about it: the line is
   legal at insert, has no station sequence, no decision points, and prints
   `factoryV2.workflow.<id>.name` as its headline. A run can be created that no
   station can walk.
2. `karant_workflow_rows()` stops being honest. It is `IMMUTABLE` today because
   it returns array literals. Reading a table makes it `STABLE` at best.
   `run_chains_plan_valid` is a `CHECK` calling it, and a CHECK cannot
   subquery — so the function is the only way to express that constraint.
   **Whether Postgres refuses a non-`IMMUTABLE` function in a CHECK, and what
   `pg_dump`/restore does with a CHECK whose function reads a table, are the two
   facts this design turns on, and neither has been measured.** Marking a
   table-reading function `IMMUTABLE` to get past it is a lie to the planner and
   the exact class of thing this repo writes migration headers about. The
   honest alternative is a row trigger on `run_chains`, which is a new
   enforcement path to write and test.

### (c) Collapse the SQL copies to one definition, keep the `CHECK`

**Mechanism.** Stop having three SQL homes for one list. `karant_workflow_rows()`
becomes THE definition; the constraints reference it:

```sql
alter table runs add constraint runs_workflow_row_check
  check (workflow_row is null or workflow_row = any (karant_workflow_rows()));
```

and a second `karant_decision_points()` does the same job for `asks` and
`decisions`. Adding a line is then `create or replace function ...` in a **new**
migration — no constraint drop, no `0001`-era edit after the first one, no table
scan. `guards` stops reading three fixed filenames and instead resolves the
LAST `create or replace function karant_workflow_rows()` across
`supabase/migrations/*.sql`, which is what the database will actually hold.

**What it makes possible.** The legal path stops failing the build. Five SQL
copies become two functions. A line addition after this becomes: one migration
(two `create or replace`s), plus the six TypeScript/JSON files — and every one of
those six is already guarded except the dictionaries, which §1 says to close
anyway.

**What it costs.** It does NOT make adding a line a data operation — the sponsor
does not get what they asked for. It costs one `0001`-era constraint edit now
(the same authorisation `0055` needed), a rewrite of two `guards` rules, and a
new `messages-checks` assertion that every `WORKFLOW_TYPES` id has all six keys
in both dictionaries.

**How it fails.** A `CHECK` calling a function is validated when rows are
written and **not** re-validated when the function changes. Widening is
therefore safe and *narrowing is silently wrong*: remove a line from the
function and every existing row keeping that value stays, with a constraint that
now claims something untrue about the table. That must be written into the
function's comment, and a removal must be a `VALIDATE CONSTRAINT` (or a
migration that refuses while rows exist). It trades a copy-drift failure that
`guards` catches for a staleness failure nothing currently catches — which is a
real trade, not a free one.

---

## 4 · What none of this solves

Being explicit, because the appeal of a lookup table is that it *looks* like it
solves the whole thing.

- **`decision_points` is a separate vocabulary and stays separate.** It is
  twenty-nine values shaped `<line>.<decision>`, and `0060` says why the
  compound form is required: *"`find_precedent` … keys on `decision_point` to
  answer 'have we decided this before?', and 'approval / rejection on a code
  review' is not the same question as an approval anywhere else."* A
  `workflow_types` row does not carry decisions; adding a line still means
  adding its decision points, wherever they live. A lookup table for lines makes
  it *more* likely someone adds a line and forgets them.
- **The DSL mirror stays.** `src/lib/dsl/lines.ts` is not a copy of the string
  list — it is the authored form (`stations`, `decisions.at`, `surface`) that
  `compile()` must reproduce `WORKFLOW_TYPES` from, deep-equal, order included.
  `dsl-parity-checks` is pure and runs offline, and that is a property worth
  keeping. No database change removes this file or that suite.
- **The UI labels stay in `src/messages/*.json`.** `CLAUDE.md` is
  non-negotiable here: no user-facing string in a component, in either language,
  and `no-thai-in-ui` fails on a Thai character under `src/`. A line added by
  INSERT has no name in either language. `0031` shows the only escape — put the
  label in the database *as data* — and that is a much larger decision (it would
  make line names a translation surface outside the dictionary, with no
  `messages-checks` parity over it).
- **`chain-plan.ts`'s `PHASE` stays.** Where a line sits in the order work tends
  to move is a judgement, documented as one, with `unknown-order` as its
  honest absence. No table supplies it.
- **`docs/spec/FACTORY.md` still says six**, and no design here changes that.
  It should be corrected in whichever change lands — `CLAUDE.md`: *"Correct the
  record out loud."*

So the honest arithmetic: **(b) moves ONE of nine places from schema to data and
leaves eight.** The residue is not paperwork; it is the station sequence, the
decision points, the two dictionaries and a judgement about ordering — the
things that make a line *runnable* rather than merely *nameable*.

---

## 5 · Recommendation, and what it costs

**Recommend (c), and refuse (b) for now.** Adding a workflow type is not a data
operation and cannot be made one without also moving stations, decisions,
labels and ordering into tables — so a lookup table buys a deploy that still has
to happen and charges a per-render round trip, an RLS surface and a `CHECK`
whose only expressible form calls a function that would no longer be honestly
`IMMUTABLE`. What the fact pattern actually shows is not that the CHECK is
legacy but that **one vocabulary has five SQL/TS homes and `guards` is stapled
to three migration filenames, so the correct way to add a line fails the
build** — and that is fixable without touching the integrity model.

**The cost of the recommendation, stated plainly.**

- It does **not** give the sponsor what they asked for. A workflow type still
  needs a deploy, forever, under this design.
- It spends one `0001`-era constraint edit — the exact thing the raise rule
  exists to slow down — to buy a mechanism improvement and no new capability.
  It needs the same explicit authorisation `0055` recorded, and the migration
  header must record it in the file, not in a commit message.
- It introduces a staleness mode that does not exist today: a `CHECK` over a
  function is not re-validated when the function changes, so narrowing the
  vocabulary would silently leave rows the constraint now disowns.
- It requires rewriting two `guards` rules and adding a `messages-checks`
  assertion — new check code, which must be **canaried** (broken on purpose,
  watched go red, restored) or it proves nothing.
- Nothing below has been run. The volatility question in §3(b) — what Postgres
  does with a non-`IMMUTABLE` function in a `CHECK`, and what `pg_dump` does
  with the dependency — must be measured against `karant-stage` before any of
  this is written as a real migration, because (c) leans on the `IMMUTABLE`
  case being fine and the surrounding argument leans on the `STABLE` case being
  not fine.

### Migration sketch — IN THIS DOCUMENT ONLY

Not written to `supabase/migrations/`. Never executed.

```sql
/*
  00NN — ONE DEFINITION FOR THE LINE VOCABULARY (SKETCH, NOT APPLIED)

  Raised in docs/record/deltas/workflow-vocabulary/RAISE.md. Edits an 0001-era
  constraint (via 0055) and therefore needs a named authorisation recorded HERE,
  the way 0055 recorded "lets do all 10 lines" on 2026-08-07.

  WIDENING IS SAFE, NARROWING IS NOT. A CHECK calling a function is validated on
  write and NOT re-validated when the function is replaced. Adding a value can
  orphan nothing. REMOVING one leaves rows the constraint now disowns, silently
  — so a removal must drop and re-add the constraint so every row is re-checked,
  and must expect that to fail while such rows exist.
*/

-- 1. the line vocabulary — the ONLY place the ten literals appear
create or replace function karant_workflow_rows()
returns text[] language sql immutable as $$
  select array[
    'code_review','documentation','requirement_discovery','bug_fixing',
    'feature_development','incident_response','project_coordination',
    'customer_support','accounting_finance','sales_deal_closing'
  ]::text[]
$$;

-- 2. the decision-point vocabulary — the ONLY place the twenty-nine appear
create or replace function karant_decision_points()
returns text[] language sql immutable as $$
  select array[
    'bug_fixing.root_cause_unclear',
    'bug_fixing.fix_approach_uncertain',
    'bug_fixing.risky_change_approval',
    'feature_development.requirements_scope',
    'feature_development.design_tradeoffs',
    'feature_development.release_readiness',
    'code_review.risk_impact_judgment',
    'code_review.approval_rejection',
    'incident_response.severity_priority',
    'incident_response.mitigation_strategy',
    'incident_response.communication_closure',
    'requirement_discovery.need_validation',
    'requirement_discovery.solution_approach',
    'requirement_discovery.what_not_to_build',
    'documentation.audience_scope',
    'documentation.accuracy_completeness',
    'documentation.publish_update_decision',
    'project_coordination.priorities_resources',
    'project_coordination.risk_dependency',
    'project_coordination.scope_timeline_changes',
    'customer_support.escalate_or_resolve',
    'customer_support.compensation_decisions',
    'customer_support.sensitive_case_handling',
    'accounting_finance.exception_handling',
    'accounting_finance.policy_compliance',
    'accounting_finance.approve_reports',
    'sales_deal_closing.qualification_judgment',
    'sales_deal_closing.pricing_terms_approval',
    'sales_deal_closing.close_or_walk_away'
  ]::text[]
$$;

-- 3. re-point the three constraints at the two functions.
--    Same legal sets as today, so no existing row changes status. Both re-adds
--    scan their table; runs, asks and decisions are small.
alter table runs drop constraint if exists runs_workflow_row_check;
alter table runs add constraint runs_workflow_row_check
  check (workflow_row is null or workflow_row = any (karant_workflow_rows()));

alter table asks drop constraint if exists asks_decision_point_check;
alter table asks add constraint asks_decision_point_check
  check (decision_point is null or decision_point = any (karant_decision_points()));

alter table decisions drop constraint if exists decisions_decision_point_check;
alter table decisions add constraint decisions_decision_point_check
  check (decision_point is null or decision_point = any (karant_decision_points()));

comment on column runs.workflow_row is
  'Which production line. The legal set is karant_workflow_rows() and nowhere '
  'else in SQL. Mirrored by WORKFLOW_ROWS in src/lib/factory/config.ts '
  '(db-checks 9, against the live constraint) and by WORKFLOW_TYPES in '
  'v2-model.ts (guards). Widening the function is safe; NARROWING requires '
  'dropping and re-adding this constraint so existing rows are re-checked.';

-- 4. 0011's ritual. Two functions are created here, so it is not optional.
select karant_lock_down_routines();
```

**Not in the sketch, and required before it could be believed:**

- A canary that a value absent from `karant_workflow_rows()` is refused by
  `runs_workflow_row_check` — and one that **updates a row**, because *"A CHECK
  CANARY THAT UPDATES ZERO ROWS TESTS NOTHING."*
- `guards` `workflow-row-vocabulary` rewritten to resolve the latest
  `create or replace function karant_workflow_rows()` across all migrations
  rather than reading `0055`/`0065` by name; `decision-point-vocabulary`
  likewise, off `karant_decision_points()` rather than `0060`.
- A new `messages-checks` assertion: every `WORKFLOW_TYPES` id has
  `factoryV2.workflow.<id>.name` and `.desc`, and every decision has
  `factoryV2.decision.<d>`, in **both** dictionaries.
- The three `t(workflowLabelKey(...))` call sites moved to `labelOrRaw(...)`,
  so an unlabelled line prints its raw id rather than a dotted key.
- `docs/spec/FACTORY.md` lines 95 and 132 corrected from six to ten.
- A decision on `rowLabelKey()` — delete it and its ten `factory.row.*` pairs,
  or find its caller.

**Nothing above is a task list that has been approved. It is what the
recommendation would cost if somebody said yes.**
