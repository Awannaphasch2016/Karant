# Issue #18 — diagnosis

> ⚠ AI draft · not tested · not reviewed
> This is a **record of measurements**, taken read-only against the live
> `karant-stage` database. No code was changed, no migration was touched, no
> repair was attempted. A client demo runs Thursday 2026-09-03 10:00 BKK and a
> freeze is in force; the fix is proposed in prose at the end and is not built.

**Dated** 2026-08-31 · branch `anak_dev_ui` @ `b34b4f6` · target
`karant-stage` (`exdhpltvkxgimdgvzagv`), reached through
`doppler run --project ai-pilot --config dev`.

Nordize/karant#18 — *"A project with documents in it answers nothing"*.
This corrects and extends the layer-2 comment of 2026-08-06, which was written
from reading and got the shape right; three of its statements are now measured
rather than inferred, one is corrected, and two conditions it did not have are
added.

---

## 0. The short answer

**All four statements on the reporter's screen are true.** None is a lie and none
is a bug. They are four different facts about four different stages, printed
side by side with nothing saying so.

The refusal has **nothing to do with any of them**. The gate never looked at
whether the document was indexed, searchable, embedded or chunked. It refused on
one fact alone: the project holds no document typed `sow`, `contract`, `tor` or
`cost_sheet`. That is `critical_total = 0`, and `src/lib/answer/gate.ts` treats
that reason as **absent — nothing was uploaded**, for *every* question, including
questions that need no commercial document at all.

The database disagreed with it, in the same call, on this exact project.

Three separate faults arrived on one screen. They are separable and only one of
them produces the sentence the reporter could not make sense of.

---

## 1. The project still exists, and is in the reported state

```
$ doppler run --project ai-pilot --config dev -- \
    psql "$DIRECT_URL" -c "set default_transaction_read_only=on;" \
      -c "select id, slug, name, created_at from projects order by created_at desc;"

 0a06d783-f077-4e3c-8a58-e47c33ce363c | hello-workflow | hello-workflow | 2026-08-06 05:22:55+00
 64b602a3-…                           | git-conf       | GIT Conf       | 2026-08-03 04:14:57+00
 edf9e7af-…                           | dmcr-mou       | DMCR MOU       | 2026-08-03 04:10:51+00
 8f5dcbb5-…                           | project        | ทุ่นทะเล          | 2026-08-03 03:51:33+00
 d51a007e-…                           | disney-cruise  | Disney Cruise  | 2026-08-01 07:54:13+00
```

Its one document, in full:

```
$ … psql "$DIRECT_URL" -x -c "select * from documents where project_id='0a06d783-…';"

id                    | 25eae2e0-9349-4075-bba5-531059157f49
source_type           | manual
storage_key           | (null)
filename              | project specification
mime                  | text/plain
size_bytes            | 75
doc_type              | note
status                | chunked
attempts              | 0
last_error            | (null)
embedded_at           | (null)
origin                | uploaded
sensitivity           | 0
```

Its one chunk, in full:

```
id             | 14170
citable        | t
quality_flag   | (null)
embedding_null | t
tlen           | 75
text           | I want to type in NAME and I want created workflow to output 'Hello {NAME}'
text_seg       | I want to type in NAME and I want created workflow to output 'Hello {NAME}'
fts            | 'and':7 'created':10 'hello':14 'i':1,8 'in':5 'name':6,15 'output':13
                 'to':3,12 'type':4 'want':2,9 'workflow':11
anchor_kind    | manual
```

The 75-byte file is the reporter's own sentence, entered through the manual-entry
path. It is not Thai, not scanned, not OCR'd, not quarantined and not generated.

---

## 2. Which of the four statements is true — all of them, and here is what each measures

| On screen | Where it comes from | What it actually measures | True? |
|---|---|---|---|
| **Indexed** — *"Searchable by keyword; vectors still to come"* | `documents.status = 'chunked'` → `project.status.chunked` (`DocumentsTab.tsx:51`) | the lexical index exists | **TRUE — and it is the operative one** |
| **DOCUMENTS SEARCHABLE 0 / 1** | `check_coverage.docs_embedded / docs_total` (`DocumentsTab.tsx:289`) | how many documents have **vectors** | TRUE of vectors; the *word* is wrong |
| **1 still processing** | `["pending","extracting","extracted","captioning","chunked"].includes(status)` (`DocumentsTab.tsx:252`) | the pipeline has a step left | TRUE |
| **CHUNKS INDEXED 1** | `sum(chunkCount)` (`DocumentsTab.tsx:291`) | rows in `chunks` | TRUE |
| **COMMERCIAL SEARCHABLE 0 / 0** · `no_commercial_documents_uploaded` | `check_coverage.critical_embedded / critical_total` | commercially critical documents held | TRUE, and **this is the one that caused the refusal** |

The only genuine defect in this table is a **vocabulary collision**: the row says
"searchable by keyword" and the panel above it says "0 / 1 **searchable**". Both
are using the same word for two different indexes. The reporter read them as
contradicting each other because, in English, they do.

### Measured: the document really is searchable, right now

`search_chunks` reads the `chunks` table directly. It does not consult
`documents.status`, so `chunked` is genuinely searchable on the lexical leg.
Run as the reporter's own user (`eee24d33-…`), `set local role authenticated`,
inside `begin; set transaction read only; … rollback;`:

```
--- q1: "how many documents are there in the project?" ---
 chunk_id |       filename        | citable |   score
    14170 | project specification | t       | 0.0163934

--- q2: "what is the project spec?" ---
 (0 rows)

--- q3: "workflow output hello name" ---
 chunk_id |       filename        | citable |   score
    14170 | project specification | t       | 0.0163934
```

**So retrieval works on this project.** Had the gate let the questions through,
question 1 would have retrieved the chunk and question 2 would have landed on
**Silent** — *"the document is here and does not address it"* — which for a
75-byte note is the honest answer, and is the answer the reporter said they
would have accepted.

---

## 3. The actual condition that makes the gate answer "not uploaded"

### 3.1 The database allowed it

`check_coverage`, live:

```
ready             | t
reason            | no_commercial_documents_uploaded
missing_files     | {}
docs_total        | 1
docs_embedded     | 0
critical_total    | 0
critical_embedded | 0
```

`coverage_gate`, live, as the reporter's user, both branches:

```
-- coverage_gate(project, p_needs_commercial => false)
allowed          | t
reason           | no_commercial_documents_uploaded
message          | No commercially critical documents are held. Non-commercial
                   questions can be answered from the 0 indexed document(s).
absent_doc_types | {contract,cost_sheet,sow,tor}

-- coverage_gate(project, p_needs_commercial => true)
allowed | f
message | This project holds 1 document(s), but none of them is a contract,
          cost_sheet, sow, tor. Nothing here can answer a commercial question —
          upload the contract, SOW, TOR or cost sheet first.
```

**`allowed = true`.** Migration `0017` decided this case explicitly
(`0017_coverage_gate.sql:127`, `allowed := not p_needs_commercial`) and wrote a
message for it. That message has never been shown to anybody.

### 3.2 The application refused anyway

`src/lib/answer/gate.ts:85`:

```ts
const ABSENT_REASONS = new Set(["no_documents", "no_commercial_documents_uploaded"]);
```

`classify()` never reads `allowed`. Any row carrying this reason becomes
`state: "absent"` whatever the database decided, and `answer.ts:355` returns on
`state === "absent"` before retrieval is ever called. The sentence the reporter
saw is `gate.ts:153`, word for word.

### 3.3 Neither question asked for a commercial document

`requiredDocTypesFor()` matches against `question_triggers` (0034). The full
seeded vocabulary, live:

```
 contract   | en | 13 | breach | contract | contractual | indemnity | late delivery |
                        liability | liquidated damages | payment terms | penalties |
                        penalty | terminate | termination | warranty
 contract   | th | 10 | ความรับผิด | ค่าปรับ | เงื่อนไขการชำระเงิน | บอกเลิกสัญญา | …
 cost_sheet | en |  7 | budget | contract value | cost breakdown | how much does |
                        pricing | quotation | unit price
 sow        | en |  6 | deliverable | deliverables | milestone | milestones |
                        scope of work | statement of work
 tor        | en |  4 | bidder | evaluation criteria | procurement | terms of reference
 …
```

*"how many documents are there in the project?"* and *"what is the project
spec?"* match nothing. So `requiredDocTypes = []`, so `answer.ts:283` passed
`p_needs_commercial: false`, so the database returned `allowed = true` — and
`gate.ts` refused on the reason regardless.

**This is the fault.** A project holding notes and no contract answers **no
question at all, ever**, including questions about the notes.

### 3.4 Why both test suites are green while this is live

The layer-2 comment said "a green `rls-test` and the running application
currently disagree". That is nearly right, and the precise version matters more:

- `scripts/rls-test.mjs:1302` asserts the **database's** position —
  `r.notesOnly.reason === 'no_commercial_documents_uploaded' && r.notesOnly.allowed === true`.
- `scripts/s5-gate-checks.mts:168` calls `coverage_gate($1, **true**)` — always,
  for every live project. Measured on this run:

```
$ doppler run --project ai-pilot --config dev -- npm run gate-checks
…
  PASS  live project "hello-workflow" classifies — reason=no_commercial_documents_uploaded allowed=false -> absent
  PASS  live "hello-workflow": a penalty question REFUSES — …Contract (สัญญาจ้างทำของ), which has not been uploaded.
SUMMARY gate-checks 34/34
```

The suite that guards the gate **has no live check with
`p_needs_commercial = false`**. It exercises only the commercial half, where the
two layers agree. The reporter's case — a non-commercial question on a
notes-only project — is the one case neither suite covers, and it is the case
that shipped broken. Both files are green because no test asserts that
`0017`'s `allowed` and `gate.ts`'s verdict agree on the same row.

---

## 4. A second, independent defect: a manual document can never be embedded

This is **not** in the issue, not in the layer-2 comment, and is why the
"0 / 1" and "1 still processing" will never clear on their own.

`0013_manual_entry.sql:133-140` writes `status = 'chunked'` and says:

> "'chunked' is the honest state: the lexical leg of `search_chunks()` works on
> `text_seg` immediately, and **S3's embedder picks the row up by looking for
> exactly this status**."

`0019_resume_embedding.sql:82-84`, written later, is the claim function that
embedder uses — and it excludes exactly this row, twice:

```sql
where d.attempts < karant_max_attempts()
  and d.source_type <> 'manual'          -- manual entries are already chunked
  and d.storage_key is not null
```

Measured, read-only, reproducing that predicate verbatim:

```
filename             | project specification
source_type          | manual
status               | chunked
storage_key_null     | t          <- fails `storage_key is not null`
under_attempts       | t
passes_manual_filter | f          <- fails `source_type <> 'manual'`
has_unembedded_chunk | t

claimable | 0
```

Corpus-wide, this is the only such row and it is 100% of its class:

```
 source_type | status   | count
 file        | embedded |    56
 manual      | chunked  |     1

 slug           | chunks | embedded_chunks
 disney-cruise  |      1 |               1
 dmcr-mou       |      5 |               5
 git-conf       |   3096 |            3096
 hello-workflow |      1 |               0
 project        |     21 |              21
```

`0013` described an intention; `0019` implemented a dead end — which is, word
for word, the failure `0019`'s own header was written to fix. It reintroduced
it for `source_type = 'manual'` in the same statement.

**There is a manual escape.** `src/lib/projects/recalibrate.ts` selects
`chunks … where embedding is null` directly, without `claim_next_document` and
without any `source_type` filter, and calls `write_chunk_embeddings`, which
flips `documents.status` to `embedded` (`0016:115`). So a human pressing
Recalibrate would clear it. Nothing automatic ever will.

**And it would not have fixed the reporter's problem.** Counterfactual, run
read-only against the real row with `status` forced to `'embedded'`:

```
docs_total         | 1
docs_embedded      | 1
critical_total     | 0
ready              | t
reason_if_embedded | no_commercial_documents_uploaded
```

The reason is unchanged, because `critical_total = 0` is decided before
`docs_embedded` is looked at (`0002_search.sql:52-58`). **Embedding this
document would have changed three of the four counters on screen and not the
refusal.** Any repair that only chases the counters leaves the reported bug
intact.

---

## 5. A third condition: nobody can choose `doc_type`, and nothing infers it

`create_manual_document` hard-codes it, deliberately —
`0013_manual_entry.sql:142-145`:

> "`doc_type 'note'` maps to sensitivity 0 via `sensitivity_for_doc_type()`, so
> a manual note is visible to every clearance. That is right for a note and
> would be wrong for anything commercial, **which is why `doc_type` is not an
> argument here**."

So the reporter's "One thing I was never asked" is not an oversight in the UI —
it is a security decision in the database that nothing on screen explains. There
is no `doc_type` parameter to expose. The reasoning is sound (a person typing a
note must not be able to mint a sensitivity-bearing `contract` row) and its
consequence — *manual entry can never satisfy the coverage gate* — is written
nowhere the reporter could see it.

---

## 6. Candidates: supported or eliminated

| Candidate | Verdict | Evidence |
|---|---|---|
| **Commercial-document requirement is a separate gate from document presence** | **SUPPORTED — this is the cause** | `critical_total = 0` → `no_commercial_documents_uploaded`; `gate.ts:85` maps it to `absent` unconditionally; DB returned `allowed = true` on the same row |
| **Indexed for keyword but no embeddings** | **TRUE of the data, NOT the cause** | `embedding is null`, `docs_embedded = 0`; but lexical search returns the chunk, and the counterfactual shows the reason is unchanged when embedded |
| **Manual documents are unreachable by the embedder** | **SUPPORTED — new, separate defect** | `claim_next_document` predicate returns 0 claimable rows; 1 of 1 manual docs stuck corpus-wide |
| **Quarantined by `ocr_no_transcription` (0036)** | **ELIMINATED** | `quality_flag` is `null`; `extractor = 'manual'`; no OCR ran on this project |
| **Un-citable by the provenance trigger (0061)** | **ELIMINATED** | `citable = t`, `origin = 'uploaded'` |
| **Thai segmentation failure → `ts_rank = 0`** | **ELIMINATED** | the text is ASCII English; `text_seg` is byte-identical to `text`; `fts` holds 11 lexemes; `search_chunks` returned the row with a real score |
| **The `retrieve.ts` `chunk_id`/`id` cast bug (2026-08-13 comment)** | **ELIMINATED as the cause here** | fixed in `retrieve.ts` — `SearchRow` is written down, mapping is explicit, a row without `chunk_id` is reported. It is also downstream of a gate that returns first, so it could never have produced this symptom |
| **Four counters measuring four different things** | **TRUE, and a real defect — but not the refusal** | see §2; fixing the panel would not have changed a single answer |

The 2026-08-13 comment asked whether the cast fix had already closed this. **It
had not.** The cast bug and this issue shared a symptom description and nothing
else; the gate returns before retrieval is called, so no change inside
`retrieve.ts` can reach this path. That comment's third branch is the correct
one: **this is live, and it was two bugs, not one.** It is in fact three.

---

## 7. What I could not measure

- **The screen itself.** I read `DocumentsTab.tsx` and the message keys; I did
  not run the browser and did not see the rendered panel. The mapping in §2 is
  read from source, not observed. The reporter's screenshots never landed on the
  issue.
- **The answer path end to end.** `answerQuestion` reaches a model vendor. I
  traced the refusal to the exact `return` at `answer.ts:355-358` by reading, and
  measured every input to it live, but I did not execute the function.
- **Whether the reporter's two questions were routed exactly as I computed.**
  `requiredDocTypesFor` is pure and I checked the full trigger vocabulary against
  both question strings by inspection; I did not run the function.
- **Question 1 is unanswerable in principle, and I did not pursue it.** *"How
  many documents are there in the project?"* is a question about the project,
  not about any document's contents. Even with the gate fixed it would retrieve
  the note and be answered from the note's text, or land on Silent. Nothing in
  this product answers questions about its own corpus. That is a product gap,
  not a bug, and it belongs in its own issue.
- **`karant-prod`.** It does not exist. Everything here is `karant-stage`.

---

## 8. The proposed fix, in prose — NOT implemented

Nothing below was built. This is a freeze.

### 8.1 The refusal (the reported bug) — a code bug, and it needs a decision first

Two files hold opposite intentions and the conflict is real:
`0017_coverage_gate.sql:36-39` built `allowed` specifically so callers would have
something safe to branch on; `gate.ts:16` refuses to branch on it, with a
measured table showing that `ready` lies. **Both headers are right about what
they were defending against.** `gate.ts` was defending against `ready`, and
`allowed` is not `ready` — it is the answer to a question the caller was forced
to ask. `gate.ts`'s own table lists `allowed` beside `ready` as if they were the
same kind of field. They are not, and that conflation is the bug.

The change I would propose: **`no_commercial_documents_uploaded` stops being an
unconditional absent reason.** When the router asked for no commercial type,
that reason should classify as `proceed`, and a question the notes cannot answer
should land on **Silent** after retrieval — which is the honest state and the
one the reporter said they would have accepted. `no_documents` stays absent
unconditionally; a project holding literally nothing has nothing to be silent
about. The commercial half does not move: `p_needs_commercial = true` still
refuses and still names the four missing types.

`CLAUDE.md` forbids overturning a decision in `0001`–`0038` without raising it,
and this touches the intent of `0017`. **This is the raise, and it is the second
time it has been raised** — the 2026-08-06 comment raised it and it was never
answered. Whichever way it is decided, the resolution belongs in the losing
file's header, next to the argument it overrules.

Two things must land with it, or the same hole reopens:

1. `s5-gate-checks.mts` must run its live probe with **both** values of
   `p_needs_commercial`, not only `true`. The suite passed 34/34 over a live
   project exhibiting the reported bug.
2. Something must assert that `coverage_gate.allowed` and `classify()` agree on
   the same row, in both directions. Today no test compares them, which is why
   two green suites hold opposite positions.

### 8.2 The stuck embedding — a code bug, narrow and low-risk

`claim_next_document`'s `source_type <> 'manual'` was correct when the claim
meant *extraction*, and became wrong when `0019` widened the same claim to
include *embedding resumption*. The exclusion should apply to the `pending`
(extraction) branch only, not to the `chunked`-with-unembedded-chunks branch;
`storage_key is not null` needs the same split, since a manual row legitimately
has none. This is a migration, and it lands **after** the demo.

Until then the workaround is real and already shipped: press **Recalibrate** on
the project. Say so out loud rather than letting it look automatic.

### 8.3 The four counters — a UI defect, independent of both

The panel and the row use the word "searchable" for two different indexes. The
smallest honest change is to stop doing that: the panel's `docsSearchable`
should say what it counts — documents with **vectors** — and `chunked` should
not be listed under "still processing" without saying what step is outstanding.
No behaviour changes and no answer changes. This is the only one of the three
that is safe to consider before Thursday, and even it is copy in
`en.json`/`th.json` and therefore still a runtime change under the freeze.

### 8.4 The unlearnability — not a bug at all, and the reporter's actual complaint

> "How would anybody learn to use this, except walk a thin line with your toe on
> a string across a mountain…"

Nothing on the upload screen says some document types unlock answers and others
do not. Nothing says manual entry is always a `note`, and `0013` guarantees it
always will be. A refusal that names the four missing types would be readable —
`coverage_gate` already builds that sentence and the product throws it away.
This wants its own issue; it will survive every fix above.

---

## 9. So: bug, data, UI, or several at once?

**Several at once — three, and they are independent.**

1. **A code bug**, in `gate.ts`, and the one that produced the reported
   sentence. A project holding non-commercial documents answers nothing. The
   database said `allowed = true` and the application refused anyway.
2. **A second code bug**, in `0019`'s claim predicate, which is why the document
   was still at `chunked` three weeks later and would have stayed there forever.
   Invisible, and it does not cause the refusal.
3. **A UI that reports four different things without saying so** — all four
   statements true, one word used for two indexes, and no ordering to tell the
   reader which one mattered.

And one **data condition** underneath all three, which is by design and
undocumented on screen: manual entry always produces `doc_type = 'note'`, and a
`note` can never satisfy the commercial gate.

The reporter's report is correct in every particular. The screen was not lying
to them; it was telling them four true things in a language that made them look
like a contradiction, while the one fact that decided the outcome —
*"nothing here is a contract, SOW, TOR or cost sheet"* — was on screen as a
counter reading `0 / 0` that nothing explained.
