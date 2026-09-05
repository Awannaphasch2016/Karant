# Register audit — the factory vocabulary that is left

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

**Status: PROPOSAL. Nothing in this document has been applied.** No file was
renamed, no string changed, no migration written. This is preparation for a
human gate.

Written 2026-08-31 on `anak_dev_ui` at `1dcf659`.

---

## 0 · Why this exists, and who asked for it

Two things point here by name.

`CONTEXT.md:600` — **Karant (identity statement)**: *"Karant is
workflow-runtime infrastructure for HITL workflow creation… the founding
'software factory' analogy predates this identity, and **every factory-register
word is audited against this line** (the line→workflow sweep was instance
one)."*

`changes/cut-v1-factory/contract.md:66–72` — the continuation clause of the
V1 deletion: *"`FACTORY.md §§1–16` still describe the deleted machine — the
rewrite is **the semantic-register sweep's**, together with the `v1-*` renames,
the `/api/v1/factory/` path prefix, and the 'production line' register."*

This document is that audit. It classifies; it does not sweep.

Two prior rulings constrain it and are not reopened here:

- **ADR-0007** (`docs/adr/0007-borrowed-vocabulary.md`) — *Workflow* is
  canonical for a kind of work a run performs; *production line* "survives only
  as manufacturing-flavoured prose"; **gate** is deliberately borrowed with its
  departure from BPMN's *gateway* stated. Borrow a word with its definition or
  coin a new one — never borrow and redefine.
- **The identifier rule** (`CLAUDE.md`, "Do not rebuild these") — a column,
  table, function or constant moves only through a migration with a reason of
  its own.

### Scope and exclusions, stated so the counts are reproducible

Measured with `git grep`, which searches **tracked files only**. That matters:
`.claude/worktrees/proto-solver/` is an untracked full second checkout of this
repo on disk, and a naive `grep -r` double-counts every figure below. It is
excluded, and so is `node_modules/`.

Areas covered: `src/`, `scripts/`, `docs/`, `supabase/migrations/`,
`.claude/`, `mcp/`, `CLAUDE.md`, `CONTEXT.md`.

---

## 1 · Inventory — measured, not estimated

### 1.1 Whole-word occurrences, per term per area

`git grep -Iio -E '<pattern>' -- <area> | wc -l`, patterns
`\bfactor(y|ies)\b`, `\bgates?\b`, `\bstations?\b`, `\blines?\b`,
`production line`, `\bassembly\b`, `shop floor`, `workflow_row`, `run rows?`.

| term | src | scripts | docs | migrations | .claude | CLAUDE.md | CONTEXT.md | mcp | **total** |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `factory` / `factories` | 434 | 98 | 219 | 76 | 0 | 27 | 27 | 11 | **892** |
| `gate` / `gates` | 374 | 226 | 294 | 132 | 62 | 20 | 39 | 24 | **1171** |
| `station` / `stations` | 926 | 152 | 152 | 49 | 33 | 12 | 11 | 0 | **1335** |
| `line` / `lines` | 1070 | 378 | 1023 | 95 | 162 | 11 | 37 | 11 | **2787** |
| `production line` | 0 | 4 | 21 | 9 | 0 | 0 | 3 | 0 | **37** |
| `factory floor` | 7 | 0 | 0 | 0 | 0 | 2 | 0 | 3 | **12** |
| `assembly` | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | **2** |
| `shop floor` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | **0** |
| `workflow_row` | 75 | 33 | 22 | 21 | 0 | 2 | 2 | 2 | **157** |
| "run row" | 5 | 2 | 0 | 1 | 0 | 0 | 0 | 0 | **8** |
| "workflow row" (prose) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | **0** |

`assembly` is a false positive both times — `factory-v2/actions.ts:15`
("Context assembly") and `api/chains/package/route.ts:41` ("Pure assembly from
bytes"). Neither is manufacturing register. **`assembly`, `assembly line` and
`shop floor` are not a problem in this repo and are not mentioned again.**

### 1.2 Identifier-form versus bare-word form

Every match was re-classified by the character on either side: if it touches
`[A-Za-z0-9_./-]` it is **identifier-form** (`run_gates`, `factory-v2`,
`stationNumber`, `src/lib/factory/`); otherwise **bare-word** — free prose.

| area | factory (ident/bare) | gate | station | line |
|---|---|---|---|---|
| `src/` | 623 / 116 | 240 / 294 | 501 / 756 | 870 / 699 |
| `scripts/` | 125 / 36 | 223 / 178 | 72 / 113 | 298 / 288 |
| `docs/` | 166 / 101 | 183 / 220 | 39 / 143 | 3393 / 546 |
| `supabase/migrations/` | 69 / 41 | 108 / 93 | 15 / 41 | 72 / 86 |
| `.claude/` | 0 / 0 | 30 / 57 | 3 / 30 | 140 / 118 |
| `CLAUDE.md` + `CONTEXT.md` | 33 / 24 | 33 / 47 | 4 / 20 | 46 / 45 |
| `mcp/` | 0 / 11 | 10 / 23 | 0 / 0 | 14 / 7 |

**Caveat on the `line` identifier column, stated so nobody quotes it wrongly:**
it counts `inline`, `outline`, `underline`, `deadline`, `baseline`, `pipeline`,
`headline` and SVG `<line …>`. The `docs/` figure of 3393 is overwhelmingly
`line-height`, `outline` and SVG in the built diagram sources. Do not read that
cell as register.

### 1.3 The structural footprint

| thing | count | how measured |
|---|---:|---|
| tracked files with `factory` in their **path** | 67 | `git ls-files \| grep -ci factory` |
| of those, under `src/` | 60 | " |
| message keys (en.json) containing factory/gate/station/line | 457 | key walk over `src/messages/en.json` |
| SQL `comment on …` strings holding "production line" (LIVE database text) | 5 | see §2.4 |
| `run_gates` references | 119 | `git grep -Iio run_gates` across all areas |
| `workflow_row` references | 158 | " |
| `WORKFLOW_ROWS` / `WORKFLOW_TYPES` / `karant_workflow_rows` | 116 | " |
| `plan_lines` references | 53 | " |
| `DslLine` / `CompiledLine` | 10 | " |
| DSL `line(` call sites | 15 (10 real + 5 canary) | `src/lib/dsl/lines.ts`, `canary.ts` |

---

## 2 · Classification

Every occurrence lands in exactly one bucket. The buckets are ordered by how
expensive they are to move, cheapest last.

### 2.1 IDENTIFIER — must not change without a migration

**Roughly 2,200 of the ~4,100 register occurrences are identifier-form.** They
are not prose and the sweep must not touch them. Enumerated by kind:

**Database objects (a migration, or nothing).**

| object | where | note |
|---|---|---|
| `runs.workflow_row` + `runs_workflow_row_check` | `0001`, widened by `0055_workflow_rows_ten.sql` | already carries the canonical word; the CHECK is the ten workflow values |
| `karant_workflow_rows()` | `0065_run_chains.sql:70` | "the ten production lines, as an array a CHECK can use" |
| `run_gates` + `run_gates_ins` / `_sel` / `_not_agent` / `_run_idx` | `0047_factory_objects.sql` | the cage with no escape clause |
| `factory_switch`, `factory_switch_audit` and their 7 policies | `0047` | 12 + 7 identifier tokens |
| `run_chains.plan_lines` | `0065`, `0070` | array of workflow names |
| `runs.current_station`, `usage_ledger_run_station_idx` | `0001`, `0060` | |
| `decision_points` vocabulary `<line>.<decision>` | `0060_decision_points.sql:134` | 29 values, kept in step with `v2-model.ts` by `guards` |
| `spend_gate`, `coverage_gate`, `page gate` | `0002`, `0004x` | **not factory register** — see 2.2 |

**TypeScript constants and types.** `WORKFLOW_ROWS`, `GATES`, `GATE_COUNT`,
`STATION_LABEL_KEYS`, `currentGate` (`src/lib/factory/config.ts:45,88,99,102,135`);
`DslLine`, `CompiledLine`, `line()`, `compile()`, `STATIONS`
(`src/lib/dsl/core.ts:95,119,144`); `stationNumber`, `decisionPointId`
(`core.ts`).

**Message KEYS.** 457 of them. `factory.*`, `factoryV2.*`, `thread.station.*`,
`workspace.gateOf`. Six prefixes are built dynamically and cannot be renamed by
find-and-replace at all — `factory.gate.${…}` (`config.ts:103`),
`factory.result.${…}`, `factory.row.${…}`, `factoryV2.ask.${…}`,
`factoryV2.decision.${…}`, `factoryV2.function.${…}`,
`factoryV2.workflow.${…}`. A key rename here that misses the template is a
missing translation that falls back forever and looks like pending work — the
exact failure `messages-checks` was built to catch in the other direction.

**Routes and paths.** 67 files, 60 under `src/`. Three route trees:
`/factory-v2/**`, `/factory/[orgSlug]/**`, `/api/factory-v2/**`, plus
`/api/v1/factory/runs/[runId]/{attachments,builds}` — which the V1 contract
already flags as a **misnomer**: those two routes are V2's, and the `v1` in
their path now means nothing (`contract.md:36–40`).

**Suite and script names.** `factory-checks`, `gate-checks`,
`gate-engine-checks`, `page-gate-checks` in `package.json:52,60,86,91` — and
these are quoted **character for character in `CLAUDE.md`'s command ledger**,
which `guards`' `command-list-is-real` check enforces. Renaming a suite is a
three-file edit, not one.

**Recommendation for this bucket: change nothing.** The identifier layer
already says `workflow_row` and `WORKFLOW_ROWS` — ADR-0007 records that the
schema was *ahead* of the glossary, not behind it. The two genuine identifier
misnomers (`/api/v1/factory/` on two V2 routes; `v1-attach.ts` / `v1-build.ts`,
which are V2's) are worth their own small Change with its own reason, and are
sized in §4.

### 2.2 PROSE, EVOLVED-COMPATIBLE — keep

These words survive the identity change because they still describe what
happens in a workflow runtime. They are not factory residue; they are the
runtime's vocabulary.

**`station` — keep, unreservedly.** 1,335 occurrences. It has already spread
*out* of the product into the agent tooling as the general word for a step in a
walked process: `.claude/skills/semantic-alignment/SKILL.md:89` ("The
stations"), `.claude/skills/shelve/SKILL.md:31`, `.claude/skills/work-graph/sequence.md:26`,
`.claude/skills/map-workflow/SKILL.md:32`. Three skills that have nothing to do
with software manufacturing use it for their own steps. A word that generalised
that far is not a metaphor anyone is still reading literally. `CONTEXT.md:1238`
already logs its one real problem — the `station`/`function` collision, one
concept under two words — and that is a different fix from this audit.

**`gate` — keep, and it is already governed.** 1,171 occurrences, of which the
overwhelming majority are *not* the factory's eight gates:

| sense | count | verdict |
|---|---:|---|
| coverage gate / `check_coverage` | 150 | the answer contract. Not factory register at all |
| spend gate / `spend_gate` | 65 | cost control |
| human gate | 33 | ADR-0007's borrowed-and-narrowed term |
| cost gate | 6 | cost control |
| page gate | 7 | per-page OCR gating |
| PALAD gate, confirm gate, consent gate, naming gate | ~60 in `.claude/` + `CONTEXT.md` | protocol vocabulary, minted after the factory |
| `gate N` / "eight gates" / `run_gates` | 247 | **the only factory sense — see 2.4** |

`CONTEXT.md:1232` already records `gate` as a deliberate borrow with its
departure from BPMN stated, and `CONTEXT.md:775` states the
`gate` ↔ `stop` collision explicitly. The word is governed. Leave it.

**`stop` — keep.** `CONTEXT.md:769` — V2's counterpart of the Factory's gate,
"stops rather than gates" (FACTORY.md §17). This is the evolved word and it
already won.

**`run`, `workflow`, `chain`, `walk`, `decision point` — keep.** Not register.

### 2.3 PROSE, LEGACY — propose a replacement

Words that only made sense under the factory framing. Each with a proposed
replacement and a one-line reason.

| legacy word | occurrences (prose only) | proposed replacement | reason |
|---|---:|---|---|
| **"production line"** | 37, of which **9 are frozen records** | **workflow** | ADR-0007 already ruled it; it survives only as manufacturing-flavoured prose, and the schema never used it |
| **"factory floor"** | 12 (7 `src/`, 2 `CLAUDE.md`, 3 `mcp/`) | **the run list** / **runs across your organisations** | a floor is a physical place where things are assembled; the page is a list of runs across orgs |
| **"the Factory" (proper noun, the machine)** | 112 bare-word in `src/`, 38 in `FACTORY.md`, 16 in `CONTEXT.md` | **the documents machine** where it means V1; **Karant** where it means the product | V1 no longer exists (§2.4). "The documents machine" is already the repo's own phrase — `thread.ts`, `workflows/[runId]/page.tsx:39` |
| **"Software factory" / "Software Factory" as a product title** | `en.json:34`, `en.json:1862`, `th.json:34,1862` (`โรงงานซอฟต์แวร์`) | **Software workflows** | it is the title of a *page*, and the page lists workflow runs |
| **"Documents Factory"** | `en.json:1863`, `th.json:1863` (`โรงงานเอกสาร`) | **Documents workflows** | same |
| **"on the floor" / "onTheFloor" / "onFloor"** | `en.json` metric labels | **running** / **in progress** | the metric counts live runs |
| **"line" meaning a workflow** | see §3 | **workflow** | the 2026-08-29 sweep's rule, applied to what it missed |

Three specific, quotable stragglers the 2026-08-29 sweep left behind, all in
`src/messages/en.json`:

- `en.json:2057` — *"A finished **line** is not a delivered obligation."*
  This is a **direct quotation of the sponsor**, preserved verbatim in
  `CONTEXT.md:797` ("his voice kept"). **Do not sweep it.** A quotation is not
  translated and not modernised; if the wording is to change, the sponsor
  restates it. This is the one line in the table that needs a human ruling
  rather than an edit.
- `en.json:2055` — `"linesCompleted": "lines finished"` — a *label*, not a
  quotation. → `"workflows finished"`.
- `en.json:2158,2190,2191` — *"A plan may name at most {max} **lines**"*, *"no
  **lines** are ticked"*, *"more than {max} **lines**"*. Labels. → workflows.
  Note `en.json:50` already says `"lines": "workflows"` — the key kept, the
  value swept. That is the pattern to follow.

Also flagged: `CONTEXT.md:1189` — the **Procedure** entry says
`_Avoid_: how-to, runbook, workflow (that word belongs to the factory)`. This
is now self-contradicting. ADR-0007 made *workflow* canonical, and the entry
tells the reader to avoid it *on the grounds that it belongs to the factory* —
the framing that this audit is retiring. Proposed: keep the avoid (the
collision with the product term is real) and restate the reason as *"that word
names a product concept"*.

### 2.4 DEAD — describes something that no longer exists

The eight-gate Factory V1 was deleted on 2026-08-30 (`b51a6eb`,
`2bfd2ac`). The prose describing it was deliberately left standing, and the
contract says so. It is now the largest single item here.

**(a) `docs/spec/FACTORY.md` §§1–16 — 849 of 925 lines, 6,681 words.**

`§17` (line 850 onward, 707 words) is the only part still true: it documents
Factory V2, "a second machine, with stops rather than gates". Everything above
it — §3 the six workflows, §4 the eleven stations, §5 the eight gates, §6
multi-org, §7 what the factory can emit, §8 validate, §10 cost and the fuse,
§11 the proposed schema `0046`, §12 routes, §16 what the first real run taught —
describes a machine with no code behind it. §§8, 9 and 10 contain rules that are
still live (`assert.ts`'s honesty limits; "factory output must never become
corpus evidence", now enforced by `0061`); those need lifting out before the
rest is cut, not deleting with it. **This is 90% of a 925-line spec that
`CLAUDE.md`'s reading order still sends every new agent to.**

**(b) A live button pointing at a deleted route.** The sharpest finding in this
audit, because it is not documentation.

`src/app/(app)/projects/[id]/workflows/[runId]/page.tsx:152` builds
`factoryHref = /factory/${org.slug}/${runId}`, and line 196 renders it as a
button labelled `thread.documents.open` — **"Open it in the Factory"**
(`en.json:1921`; TH `"เปิดในโรงงาน"`, `th.json:1921`). That route no longer
exists: `src/app/(app)/factory/[orgSlug]/` now holds only `chains/`, `v2/` and
`attach-actions.ts`. There is no `[runId]` segment and no `page.tsx`. The button
is a 404.

The three strings beside it are dead prose for the same reason —
`en.json:1919` *"the Factory's eight gates, each opened by a person"*,
`en.json:1920` *"the Factory page already draws them"* (it does not exist),
`en.json:1922`.

Whether the block is reachable is a separate question: it renders only when
`meta.machine === "documents"`, and no run can become a documents run any more.
That makes it **unreachable dead code carrying a false promise**, which is the
`CLAUDE.md` "station that verifies nothing" failure in its navigation form.

**(c) 132 candidate-orphan message keys.** Measured: of the 457 keys whose name
contains a register word, 132 appear nowhere in `src/`, `scripts/` or `mcp/`
as a literal *and* are not covered by any of the seven dynamic `${…}` prefixes.
Spot-checked by hand and confirmed absent: `factory.title`, `factory.start.brief`,
`factory.assert.nfc`, `factory.matrix.title`, `factory.building`,
`nav.factory`, `nav.factoryV2`, `thread.station.title`, `factoryV2.current`.

They are the deleted V1 pages' vocabulary: the whole `factory.start.*` form
(18 keys — the brief editor), `factory.help.*` (16 — the eight gates' purpose
and "what you do" text), `factory.error.*` (13), `factory.band.*`,
`factory.metric.*`, `factory.section.*`, the floor's counters. Each exists
twice, EN and TH, so **≈264 dictionary entries**.

**Two of the 132 are not orphans and must be checked before any deletion.**
`nav.factory` / `nav.factoryV2` are unreferenced because the `NAV` array in
`src/components/SidebarNav.tsx:58–74` no longer lists either route — but
`SidebarNav.tsx:132` still carries `"/factory"` inside the `BUILT` set, with a
comment dated 2026-08-06 describing the floor as read-only. That set entry is
stale in the same way. This is a case where deleting the key is right and
deleting the `BUILT` entry is right, but only together.

**(d) Modules with no runtime caller.**

| module | importers |
|---|---|
| `src/lib/factory/sandbox-notice.ts` | **none at all** |
| `src/lib/factory/assert.ts` | only `scripts/s11-gate-engine-checks.mts`, `scripts/s14-bundle-checks.mts` |
| `src/lib/factory/inputs.ts` | only `scripts/s11-gate-engine-checks.mts` |
| `src/lib/factory/read.ts` | only `v1-build.ts` |

`assert.ts`'s 15 `factory.assert.*` message keys are unreachable for the same
reason: nothing in the UI renders an assertion label any more. Two suites —
`gate-engine-checks` (72 checks) and `bundle-checks` (28) — are therefore
testing logic no page calls. **That is not automatically a delete:**
`assert.ts` is named in `CLAUDE.md` as "what Validate can honestly claim", and
V2's Verify station may be its intended future caller. It is flagged as
*unreachable*, not as *dead*, and the distinction is the human's to rule on.

**(e) `run_gates`, `GATES`, `GATE_COUNT` — live schema, unreachable behaviour.**
The contract kept them on purpose (`contract.md:69`: "the table keeps its rows
and its cage; nothing writes it any more"). But two *live* modules still branch
on them: `src/lib/workflow/attention.ts:116` (`if (stage < GATE_COUNT) return
{ waitingReason: "gate" }`) and `src/lib/factory/engine.ts:871`. And
`src/lib/workflow/thread.ts` still infers which machine a run belongs to from
whether gate rows exist — which `contract.md:66` records as *"now answering
correctly by accident"*, with `0069`'s `runs.engine` as the honest fix.
`attention-checks` has 41 checks canaried on the gate-8 rule; it is currently
proving a branch nothing can reach.

**(f) Migration prose.** 37 "production line" occurrences include 9 in
`supabase/migrations/`, and they split two ways:

- **4 are frozen records** — SQL header comments in `0055:3`, `0058:6`,
  `0065:2`, `0070:150`. ADR-0007 already ruled: *"A record is not repaired."*
  Leave them.
- **5 are LIVE `comment on …` strings** in the database —
  `0055:72`, `0058:64`, `0060:134`, `0065:70`, `0070:150`. These are objects a
  reader queries, not history. Changing them is a new migration.

---

## 3 · The "line" ambiguity, and the rule that resolves it

### The problem, in one file

`.claude/skills/map-workflow/SKILL.md` uses both senses in the same charter:

- `:6` — *"Map a workflow onto the Karant **line** model"* — the retired
  register word, used for what ADR-0007 calls a workflow.
- `:55` — *"compile through the REAL DSL — `line()` → `compile()`"* — the
  code construct in `src/lib/dsl/core.ts:119`.
- `:65` — *"an 11th **line** may not join `lines.ts`… so foreign **lines** stay
  JSON callers"* — one sentence, both senses, no signal between them.
- `:90` — the skill *knows*: *"the coinage carried 'line', the legacy
  register's word that the 08-29 sweep retired in favour of 'workflow'"* — and
  a coinage was minted and removed the same day (`f1df926`) for exactly this.

### Why it is genuinely two senses and not one

Because they fail different tests. The register word is untrue if the identity
statement is true — a workflow runtime does not have production lines. The code
construct is untrue only if `src/lib/dsl/core.ts` changes. One is prose subject
to this audit; the other is an identifier subject to the migration rule. They
happen to be homographs because the identifier was minted while the register was
still canonical.

### The rule

> **"Line" is an IDENTIFIER wherever it names something a compiler, a database
> or a filesystem resolves — `line()`, `DslLine`, `CompiledLine`, `lines.ts`,
> `plan_lines`. Everywhere else it is the retired register word, and the
> canonical term is "workflow".**
>
> The test is mechanical: **can you put backticks round it and have the thing
> exist?** If yes, it is an identifier and is out of scope for any prose sweep.
> If no, it is register and reads "workflow".
>
> Two carve-outs, both narrow:
> 1. **Typography and text.** "line 42", "one line each", "a status line",
>    "line-height", "the goal line". Different word entirely; never swept.
> 2. **A quotation.** A sentence attributed to a person keeps the person's
>    words — `en.json:2057`, "A finished line is not a delivered obligation."
>    A record is not repaired.
>
> **Consequence for prose that must talk about the identifier:** write it in
> backticks and say the concept in words around it — *"a workflow, written as a
> `line()` entry in `lines.ts`"*. Never *"a line"* bare. The backtick IS the
> disambiguator, and it is greppable.

Applying that rule to `map-workflow/SKILL.md`: `:6`, `:24`, `:30`, `:47`, `:64`,
`:69`, `:78`, `:82` are register and read "workflow"; `:55` and `:65`'s
`lines.ts` are identifiers and stay; `:73`'s "~100 lines" is typography.
That is **8 edits in one 94-line file**, and the file's own §"The thing outside
Karant has no name yet" already argues for them.

---

## 4 · Sizing

Effort is expressed as *what a person has to decide*, because none of this is
hard to type.

| bucket | items | mechanical? | estimate |
|---|---:|---|---|
| **IDENTIFIER** — leave alone | ~2,200 occurrences | n/a | **0** — the decision is "no" |
| **IDENTIFIER** — the two real misnomers (`/api/v1/factory/` prefix on 2 V2 routes; `v1-attach.ts` / `v1-build.ts`) | 4 files + 2 OpenAPI fragments + `guards` one-door markers | **no** — a route rename is an API break, and `openapi.json` is published | **half a day**, its own Change, its own reason |
| **EVOLVED-COMPATIBLE** — `station`, `gate`, `stop` | ~2,500 occurrences | n/a | **0** — the decision is "keep", and it is worth writing down so it is not re-litigated |
| **LEGACY PROSE** — "production line" → workflow, "factory floor" → run list, floor metrics | ~40 prose sites + 5 live `comment on` strings | **partly**: the grep is mechanical, each rewrite is a sentence | **1 day** + 1 migration for the column comments |
| **LEGACY PROSE** — "the Factory" as a machine name | ~150 bare-word sites, concentrated in 6 files | **no** — each needs deciding whether it means V1, V2, or the product | **1–2 days**, and it is the judgement-heavy half |
| **DEAD** — `FACTORY.md` §§1–16 | 849 lines / 6,681 words | **no** — §§8–10 hold live rules that must be lifted out first | **1–2 days**. Biggest single item |
| **DEAD** — the 404 button + 4 strings ×2 languages | `workflows/[runId]/page.tsx:149–199`, 8 dictionary entries | **yes**, once the ruling is "delete" | **1 hour** |
| **DEAD** — 132 orphan keys ×2 languages ≈264 entries | `en.json` + `th.json` | **yes**, but only with a *checked-in orphan check* to prove it | **half a day** incl. writing the check |
| **DEAD** — unreachable modules (`sandbox-notice`, `assert`, `inputs`, `read`) + `run_gates` branches | 4 modules, 2 branch sites, 2 suites (100 checks) | **no** — delete vs. keep-for-V2-Verify is a product call | **judgement only; 0 typing** |

### The three biggest single items

1. **`docs/spec/FACTORY.md` §§1–16 — 849 lines, 6,681 words describing a
   deleted machine, still first in `CLAUDE.md`'s reading order.** Not
   mechanical: §§8, 9 and 10 carry rules that outlived V1 and have to be lifted
   somewhere before the rest is cut.
2. **"The Factory" as a proper noun — ~150 prose sites.** Each occurrence
   means one of three different things (V1's machine, V2's machine, the whole
   product) and only a reader can tell which. This is the bulk of the judgement
   cost in the whole audit.
3. **The dead-key sweep — 132 keys × 2 languages ≈ 264 dictionary entries,
   plus the 404 button.** Mechanically easy and the only item with a *user*
   consequence today: a person on a documents run is shown a button that 404s.
   It should not wait for the rest.

### What is mechanical versus what needs judgement

**Mechanical** (a script can do it, a check can prove it):
the `production line` → `workflow` grep in prose; the orphan-key deletion, if
an orphan check is written first; the `map-workflow` disambiguation once §3's
rule is ratified; the `SidebarNav.tsx:132` `BUILT` entry.

**Needs judgement** (no script should attempt it):
which sense "the Factory" carries at each of ~150 sites; what survives of
`FACTORY.md` §§8–10; whether `assert.ts` is dead or waiting for V2's Verify;
whether `run_gates` is dropped or kept; whether `en.json:2057`'s quotation is
restated — which only the sponsor can answer; whether the `/api/v1/factory/`
prefix is worth an API break.

**Must not be attempted at all** without a separate migration and its own
reason: every identifier in §2.1.

---

## 5 · What this document asks the gate to decide

Six rulings, in the order they unblock each other.

1. **Keep `station`, `gate` and `stop`** — evolved-compatible, and record the
   ruling in `CONTEXT.md` so it is not re-opened. *(0 work)*
2. **Delete the 404 button and its four strings in both languages** —
   `workflows/[runId]/page.tsx:149–199`. The only item with a live user
   consequence. *(1 hour)*
3. **Sweep the ~40 legacy prose sites** ("production line", "factory floor",
   the floor metrics) and write the one migration for the 5 live `comment on`
   strings. *(1 day + 1 migration)*
4. **Ratify §3's backtick rule for "line"** and apply it to
   `map-workflow/SKILL.md` — 8 edits. *(1 hour)*
5. **Rule on the 132 orphan keys**, and require an orphan check in
   `messages-checks` before any deletion — because a hand-counted list of dead
   keys is exactly the kind of check this repo has been wrong about before.
   *(half a day)*
6. **Commission the `FACTORY.md` rewrite as its own Change**, with the explicit
   first step of lifting §§8–10's live rules out. *(1–2 days)*

Not asked for here, and deliberately: any identifier rename, `run_gates`'
fate, and `assert.ts`' fate. Each needs a reason of its own.
