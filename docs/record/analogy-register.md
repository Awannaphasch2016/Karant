# The analogy register — the domains this repo reasons in

The glossary in `CONTEXT.md` reasons **word by word**: each entry states where
its word came from, what tradition it belongs to, and where we depart. Nothing
reasons **domain by domain**. But a word is almost never borrowed alone — it
arrives with a whole source field attached, and the field keeps supplying
structure long after the entry that opened the door was written.

This file is the missing layer. It names every analogical domain the glossary
is live in, what each has supplied, how far each has been extended, and
whether each still fits. The last part is a test, not an opinion:
[§4, the feasibility test](#4--the-feasibility-test).

Two entries in `CONTEXT.md` are this file's parents and are not restated here:

- **Narrative borrow** (`CONTEXT.md`, *Briefs and pages* neighbourhood) — an
  analogy used as a load-bearing abstraction transmits structure by recruiting
  the reader's knowledge, "and why it fails precisely: the UNMAPPED parts of the
  source complete themselves into the target anyway. A load-bearing analogy
  therefore owes `_Where we depart_` exactly as a borrowed word does." That
  sentence is the licence for this file.
- **The two registers** (a vocabulary-governance rule) — the racing/RPG split,
  one term per family, intersection terms carry both provenances. This file
  generalises that rule from two families to every live domain, and gives it a
  falsifiable stopping condition it did not have.

The procedure that reads and writes this file is
`.claude/skills/semantic-alignment/SKILL.md`, station 4 (**evaluate**: extend →
borrow → coin) and station 9 (**continue**).

---

## 0 · The constraint that decides what this file is for

**An analogy propagates into STRUCTURE, not just prose.** By the time a domain
is wrong, its words are column names, CHECK constraint values, route segments
and message-key prefixes — and a word in a CHECK constraint does not move
without a migration, a type regeneration, and every file that reads the column.

Two measured instances, both in this repository, both from a domain that has
never had a `_Tradition_` line written for it:

| the word | the structure it reached | measured blast radius |
|---|---|---|
| **production line** → the ten `workflow_row` values | `runs.workflow_row` + `runs_workflow_row_check`, `0001` widened by `0055_workflow_rows_ten.sql`; `karant_workflow_rows()` in `0065_run_chains.sql` | **38 tracked files** name `workflow_row` or `WORKFLOW_ROWS`, of which 6 are migrations |
| **lap** (racing) → the rework ceiling | `orgs.rework_laps`, `orgs_rework_laps_range check (rework_laps between 0 and 5)`, `rework_laps_audit`, `0071_rework_laps.sql` + `0072_set_rework_laps.sql` | **22 tracked files**, of which 2 are migrations |

The second one is the interesting one, because nobody has named it before. The
glossary defines **lap** as *one compact of a working session's context life*.
`orgs.rework_laps` uses the same word for *one Verify→Execute cycle inside a
Factory V2 run*. One racing word, two referents, and one of them is already
inside a CHECK constraint with an append-only audit table beside it.

So the feasibility test's real job is **not** to adjudicate a mature analogy.
It is to fire while the analogy is still only prose — because after that, the
test's verdict and the repo's ability to act on it come apart, and the honest
outcome of a review may be "the domain does not fit, and we are keeping it
anyway". That is a legitimate outcome; it just has to be a recorded decision
rather than an unnoticed default. §4's **pre-identifier trigger** is the part
that fires early, and it is the only signal with no threshold at all.

---

## 1 · How everything below was measured

Every count is a grep over `CONTEXT.md` **at commit `dd762da`** (1,737 lines),
extracted with `git show HEAD:CONTEXT.md` so a concurrent edit cannot move the
numbers under the reading. Reproduce with:

```bash
git show dd762da:CONTEXT.md > /tmp/CTX.md
grep -c '^_Tradition_:'        /tmp/CTX.md   # 10
grep -c '^_Where we depart_:'  /tmp/CTX.md   # 10
grep -c '^_Not a departure_:'  /tmp/CTX.md   # 1
grep -c '^_Provenance_:'       /tmp/CTX.md   # 75
grep -c '^\*\*[^*]'            /tmp/CTX.md   # 167 bold openers (see caveat)
```

**Caveats, stated so nobody quotes these wrongly.** The 167 bold openers
include roughly a dozen bold lines inside entry bodies that are not entry
headings — the term total is *about* 155, and no argument below rests on the
exact figure. The **terms supplied** column in §2 is a *judgement*, assigned by
reading each entry, not a grep: a term that draws on two domains (Move Board is
Eisenhower + GTD + cockpit order; Visual algebra is grammar-of-graphics +
algebra) is assigned to one domain only, so the columns sum to the glossary
without double-counting but a different reader would shift two or three
entries. **Departure and Tradition counts are exact** — every one of the ten of
each is attributed to a named entry in §2, and the two lists sum to 10.

The identifier footprints in §0 are `git grep -Iil` over tracked files;
untracked worktrees under `.claude/worktrees/` are excluded, which matters
because a naive `grep -r` double-counts a full second checkout of this repo.

Larger register-word inventories already exist and are not repeated here:
`docs/record/deltas/register-audit/PROPOSAL.md` (2026-08-31) counts the
manufacturing register occurrence by occurrence, splits identifier-form from
bare-word form, and sizes the sweep. Where this file needs a factory number it
cites that document rather than re-measuring.

---

## 2 · The register

Fifteen live domains. **Terms** is how many glossary entries the domain
supplies. **Trad** and **Depart** are exact counts of `_Tradition_:` and
`_Where we depart_:` lines on those entries. **Ident** is whether the domain's
words have reached an identifier — a column, CHECK value, table, route segment
or message-key prefix.

| domain | terms | trad | depart | ident | signals firing (§4) |
|---|---:|---:|---:|:--:|---|
| Project management & scheduling | 14 | 2 | **4** | no | — |
| Graph & order theory | 12 | 1 | 0 | partly | — |
| Testing & verification | 11 | 0 | 0 | yes | unexamined mass |
| Motor racing | 10 | **0** | **0** | **yes** | unexamined mass · register collision · pre-identifier |
| Manufacturing / the factory | 8 | **0** | **0** | **yes** | unexamined mass · coinage under a live domain · register collision · pre-identifier |
| BPM & organization theory | 8 | 0 | 0 | no | unexamined mass |
| Display & graphics | 7 | 1 | 1 | no | — |
| Psychology (instrumental) | 6 | 1 | 1 | no | — |
| Event-driven / CloudEvents | 4 | 1 | 1 (+1 *not*) | no | — |
| Internal controls & audit | 3 | 1 | 1 | no | — |
| Argumentation & proof | 3 | 1 | 0 | no | — |
| Linguistics | 3 | 0 | 0 | no | — |
| Mathematics / algebra | 2 | 1 | 1 | no | — |
| Telecommunications | 1 | 0 | 1 | no | — |
| Analogy theory (Gentner) | 1 | 1 | 0 | no | — |

### Project management & scheduling — 14 terms · 2 traditions · 4 departures

Not one field but a braid of five, and the glossary names each: **OKR** (Grove,
Doerr's formula), **Scrum**, **Theory of Constraints**, **Critical Chain**,
**GTD**, plus Gantt and Eisenhower for mechanism.

*Supplies*: Move · Conversion · Constraint · Preemption · Goal · Banked ·
Dissolve · Delivery pin · Slack · Velocity factor · Buffer · Horizon · Charter ·
Opportunistic.

*Extended to*: the lens's board arithmetic — the cardinality-1 constraint band,
slack-vs-buffer affordability, the velocity factor drifting goal markers.

*Departures*: **Constraint** (an override or a deadline can move which
constraint binds; ToC's moves only when elevated) · **Goal** (no review
ceremony, no cascading, no grading ritual) · **Dissolve** (returned items carry
their attainment scores) · **Charter** (binds behaviour per run, not
authorisation at start).

*Reading*: the highest departure count in the file, and the only domain where
that count is doing what CONTEXT.md's *the departures are the measurement*
sentence describes — four separate places where Karant argued with the source
and won. Density 4/14 ≈ 0.29, below the 1-in-3 line but closer to it than
anything else. **This is the healthiest domain in the register and it should be
read as the reference shape**: heavily used, repeatedly checked, still fitting.

### Graph & order theory — 12 terms · 1 tradition · 0 departures

*Supplies*: Work graph · Edge · Layer · Frontier · Knot · Bootstrap cut ·
Chain · Walk · Lineage · Spine · Family · Fork point.

*Extended to*: branch topology (spine/family/fork point are the same graph
vocabulary applied to git), and to coordination deadlock (Knot is a strongly
connected component; Bootstrap cut is the move that cuts it).

*Tradition*: Knot — "graph theory — a strongly connected component. Condensing
each knot to a single node always yields an acyclic graph, so the ordering was
never the hard part; choosing the cut inside the knot is."

*Reading*: zero departures with a tradition written is a genuine clean fit, not
an unexamined one — the difference between this row and the racing row. Order
theory is mathematics; there is very little to depart from, and the entries say
so by having nothing to say. `Family`'s `_Avoid_` on **subtree** is the one
place the domain's own vocabulary was got wrong and corrected (2026-08-23).

### Testing & verification — 11 terms · 0 traditions · 0 departures

*Supplies*: Canary · Refuse-canary · Answer key · Read-time validation ·
Carrier · Region · Tripwire · Arm · Dogfood · Parity · Migration trigger.

*Extended to*: far beyond software testing. `Canary` governs how any check is
believed at all ("a check never seen failing is not a check"); `Refuse-canary`
is a canary inverted to prove *inability*; `Arm` and `Tripwire` move the domain
into governance, where a rule watches for its own trigger condition.

*Ident*: yes — `src/lib/dsl/canary.ts`, `src/lib/inngest/canary.ts`, and the
`*-checks` suite names quoted character-for-character in `CLAUDE.md`'s command
ledger and enforced by `guards`' `command-list-is-real`.

*Reading*: **unexamined mass** fires (11 terms, no tradition). The domain looks
healthy and probably is, but nobody has written down what the tradition even is
— canaries come from mining by way of deployment practice, and this repo uses
the word in a third sense again (a planted defect, not a leading indicator).
That third sense is exactly the kind of silent redefinition `_Provenance_`
exists to catch.

### Motor racing — 10 terms · 0 traditions · 0 departures · REACHED SCHEMA

*Supplies*: Lap (and race, box, stint) · Piloting vs telemetry · Traction ·
Pace panel (with fuel) · Move Board's cockpit order · Glory sweep · Track walk ·
Radio call · Push · The two registers (the governance rule that names it).

*Extended to*: four distinct subject areas, in this order —

1. **session-context accounting** (lap/race/box/stint; the founding use, grown
   out of a measured display defect that read 616%),
2. **instrument design** (piloting vs telemetry; the split deciding what a
   statusline may show),
3. **change review** (Track walk — "drivers walk the circuit before racing",
   narrowed to changes),
4. **queue ordering** (Push, 2026-08-31 — "the racing register's own word … this
   is the same act applied to a queue").

Plus `Radio call`, which converts the register into an invocation surface: a
spoken phrase that triggers a defined computation.

*Departures*: **none**, across ten terms and four subject areas. The register
has been extended four times without once being asked what it does not fit.

*Register collisions already standing*: **runway** is banned from the lens
because the cockpit's token gauge owns it ("a false friend by construction");
**lab** was renamed `dials` because it sat one letter from `lap`; **sweep**
must always be two words as *glory sweep* because work-graph's `sweep` mode owns
the bare word; and **lap** now carries two unrelated referents, one of them in
`orgs_rework_laps_range`.

*Reading*: this is the file's sharpest finding. The racing register is the most
enthusiastically extended domain in the glossary, it has produced four standing
disambiguation rules, it has reached a CHECK constraint in `0071` with a
22-file footprint — **and it has never had a single `_Tradition_` line
written.** Under CONTEXT.md's own reading of departures, that means the source
field still owns it entirely. Three signals fire.

### Manufacturing / the factory — 8 terms · 0 traditions · 0 departures · REACHED SCHEMA

*Supplies*: The two factories · Workflow · Station · Decision point · Run ·
Ask · Gate (factory sense) · Stop (V2 sense). Plus *factory floor* in prose and
67 tracked files with `factory` in their path.

*Extended to*: the whole product surface — two machines, eleven stations, eight
gates, ten workflow rows, twenty-nine decision points.

*Departures*: none written. But four entries contain departure-shaped
statements that were never filed as departures, all pointing the same way:

- **Station** — "coined (the manufacturing metaphor; BPM would say *activity*
  or *task*, neither of which carries the fixed-position sense)"
- **Run** — "coined — BPM would say *process instance*"
- **Ask** — "coined — the nearest borrowed terms are BPMN's *user task* and the
  workflow literature's *work item*, both of which name assigned work rather
  than a question raised by the machine"
- **Gate** — "coined. **Not BPMN's *gateway*, which means branching and carries
  no authority**"

Four coinages inside the domain's own subject matter, each recording that the
source field's word did not carry the sense. That is the *coinage under a live
domain* signal at four times its threshold.

*Register collisions already standing*: **gate** has three referents needing a
prefix (Factory gate · PALAD gate · the coverage gate of the answer contract);
**stop** likewise (V2 stop · PALAD stop · chain stop); **station** and
`function` are one concept under two words (`FUNCTION_IDS`,
`runs.current_function`, `factoryV2.function.*`); and **line** is ambiguous
enough that `register-audit/PROPOSAL.md` devotes a whole section to resolving
it. Four standing disambiguation rules, all sourced from this one domain.

*Reading*: the domain named in the identity statement as historical —
`CONTEXT.md`'s **Karant (identity statement)** says "the founding 'software
factory' analogy predates this identity, and every factory-register word is
audited against this line". Four signals fire, and the domain reached a CHECK
constraint in `0001`. This is what the feasibility test exists to have caught
earlier; it cannot catch it now, only describe the bill.
`register-audit/PROPOSAL.md` is the sizing, and its recommendation for the
identifier layer is *change nothing*, which this register agrees with — the
review's outcome here is prose and a `_Tradition_` line, not a migration.

### BPM & organization theory — 8 terms · 0 traditions · 0 departures

*Supplies*: Capability · Process · Operating model · Actor · Authority ·
Authority pattern · Design space · Organizational Pattern Language (Alexander's
*pattern language*, applied to organizations).

*Reading*: **unexamined mass** fires. Every one of these is marked
`_Provenance_: borrowed`, and none states a departure — the field is being taken
wholesale, deliberately, as the vocabulary of the layer the DSL expresses. The
risk is not strain but the opposite: a reader completes the gaps from BPMN and
gets branching semantics for `gate` (which is exactly what Gate's entry
pre-empts by hand, term by term, because the domain has no departure line to do
it once).

### Display & graphics — 7 terms · 1 tradition · 1 departure

*Supplies*: Visual algebra · Split-surface · Storyboard · Grammar panel ·
Shared view (🧭) · Decision surface · the stable/page-scoped ID split.

*Tradition*: grammar of graphics — Wilkinson's scales. *Departure*: "the domain
is meaning-classes (defect, held control, …)" rather than data values. Healthy
shape: one tradition, one departure, at the same altitude.

### Psychology, read instrumentally — 6 terms · 1 tradition · 1 departure

*Supplies*: Lever · Stance · Captured open · Priming · Seed · Reconstruction.

*Departure*: Stance — "**the mechanism does not transfer.** Zeigarnik is a
memory effect, and an agent has none between sessions … What transfers is the
framing, not the forgetting." The section carries a domain-level departure in
prose above the entries ("It departs at the substrate"), which is the only
place in the glossary where a departure is stated for a *domain* rather than a
term. **That is the shape §4 asks the firing domains to adopt.**

### Event-driven / CloudEvents — 4 terms · 1 tradition · 1 departure · 1 not-a-departure

*Supplies*: Occurrence · Event · Touch · Cadence.

*Reading*: the best-documented domain in the file and the only one carrying the
`_Not a departure_` marker — "broker, dead letter, retry, delivery and ordering
guarantees", components absent without meaning anything. That marker is what
prevents the departure ("initiative — nothing is routed") being read at the
wrong altitude. One instance in the whole glossary; the altitude signal in §4
exists because this pattern is not yet repeated anywhere.

### The small domains (five at the 2026-09-01 census; six since 2026-09-05)

**Internal controls & audit** (3 · 1 · 1) — Override, Held·Finding (ISO 19011),
Verdict; the departure is that an override is also *the curriculum*.
**Argumentation & proof** (3 · 1 · 0) — Proof-shaped note (Toulmin, plus
proof-carrying code for the cheap-verifier asymmetry), Evidence grammar,
Admission criteria. **Linguistics** (3 · 0 · 0) — Naturalised, False friend,
Drift; the domain the glossary uses to reason about *itself*, which is why it
has no departures: it is not being applied to Karant, it is being applied to
the file. **Mathematics / algebra** (2 · 1 · 1) — Substrate algebra, Merge type;
departs by weighting refused operations equally with permitted ones.
**Telecommunications** (1 · 0 · 1) — Out-of-band, alone, carrying a departure
without a tradition. **Analogy theory** (1 · 1 · 0) — Narrative borrow
(Gentner's structure-mapping), the meta-domain that licenses this file.
**Agency law / scribal** (2 · 2 · 3, added 2026-09-05) — Amanuensis (ratified
by Anak after an INDEPENDENT permutation walk — creator ≠ verifier's first
full exercise; the walk found five required repairs, all now in the entry:
two trait inversions as departures, two Avoid rules, one scope line) and,
retroactively counted here, Agenthood's legal-personhood borrow. Adjacent
candidate parked un-minted: "delegable vs non-delegable gate" (*delectus
personae*) — proposed 2026-09-05 in the CAPTCHA/delegation exchange, awaits
its own walk. Watch signal: the walk's verdict was survives-with-departures
at an unusually heavy repair price; a third heavy-repair borrow from this
domain is a feasibility flag per §4.

---

## 3 · Reading a departure count in both directions

`CONTEXT.md` says **the departures are the measurement**: a term with none is
one its source field still owns entirely; a term with real departures is
somewhere Karant is doing work of its own. That reading is correct and this
file does not overturn it. But it is one-directional, and at the domain level
the same number carries a second meaning:

| departure count | first reading (CONTEXT.md) | second reading (strain) |
|---|---|---|
| **zero, few terms** | the field owns it | fine — nothing to check yet |
| **zero, many terms, tradition written** | the field owns it | **clean fit** — checked and nothing to say |
| **zero, many terms, NO tradition** | the field owns it | **unexamined** — the check never happened |
| **moderate** | Karant is doing work of its own | the analogy is being used and tested |
| **high, relative to terms** | Karant is doing a lot of work | **the analogy is being fought** — each departure is a patch on a mapping that stopped transmitting structure |

The count alone is therefore ambiguous, which is why §4 is five signals and not
a threshold on one number. The `_Tradition_` line is what disambiguates the
zero: **a zero with a tradition is a verdict; a zero without one is a blank.**

---

## 4 · The feasibility test

An analogy is feasible while it can supply the next word without a departure at
the wrong altitude. The test runs on a **domain**, not a term, and it is
falsifiable: every signal below names what to count and where.

### The five signals

**1 · Density.** `departures ÷ terms supplied`, read only on a domain
supplying **five or more** terms (below that, one departure on one term is
noise, not a rate). **Fires above 1 in 3.** Above that line the domain is being
corrected more often than it is being used, and the borrow has stopped saving
the reader work — every reader now has to load the source field *and* the
corrections. Measure: the §2 table.
*Today: nothing fires. Highest is project management at 4/14 ≈ 0.29.*

**2 · Unexamined mass.** Terms supplied **≥ 5** and `_Tradition_` lines **= 0**.
Fires. This is not a verdict against the domain — it says the check has never
been run, so the domain's zero-departure row means nothing. **What it obliges is
one line, not a rewrite**: a `_Tradition_` line, on any one of the domain's
entries or in the section's prose the way the psychology section does it, before
the domain supplies its next word.
*Today: fires on **motor racing** (10 terms), **testing & verification** (11),
**manufacturing** (8), **BPM & organization theory** (8).*

**3 · Altitude fault.** A departure that names a **missing component** when the
tradition named is a **way of thinking** — CONTEXT.md's own altitude rule.
One instance fires. Its meaning is narrow and worth keeping narrow: the domain
was borrowed at the wrong grain, and the fix is re-stating the tradition, never
replacing the analogy. `/semantic-alignment` station 7 already checks this per
entry; this signal is the same check aggregated per domain, so a pattern of
them across one domain is visible where a single entry's pass would hide it.
Measure: reading, not grep. The `_Not a departure_` marker on **Event** is the
worked example of getting it right.
*Today: none found. One domain (Event-driven) is explicitly protected against
it; the rest have too few departures for the question to arise.*

**4 · Coinage under a live domain.** A new concept sits squarely inside a live
domain's subject matter and the domain supplies no usable word, so the entry
lands as `_Provenance_: coined` with a note saying which source word was
rejected and why. One coinage is a normal gap in any vocabulary. **Three inside
one domain's own subject fires** — at three, the domain has stopped covering
its own ground, and every later reader is being pointed at a field that will
not answer their question.
Measure: `_Provenance_: coined` entries whose subject is the domain's, counted
per domain; the rejection note is the evidence that the domain was actually
consulted.
*Today: fires on **manufacturing**, at four — Station, Run, Ask and Gate, each
recording that BPM's word (activity/task · process instance · user task ·
gateway) did not carry the sense.*

**5 · Register collision.** Two live domains supply contradictory structure for
the same object, and the repo is paying for it with a standing disambiguation
rule — a banned word in an `_Avoid_` list, a mandatory prefix, a `_Collision_`
marker, or a rename. **Two or more standing rules sourced from one domain
fires**: the domain's words no longer arrive unambiguous, and every future
borrow from it costs a naming argument.
*Today: fires on **manufacturing** (four — `gate` needs a prefix three ways,
`stop` three ways, `station`/`function` are one concept under two words, `line`
needs a whole section of `register-audit/PROPOSAL.md` to resolve) and on
**motor racing** (four — `runway` banned, `lab` renamed to `dials`, `sweep`
must be two words, and `lap` now names both a session compact and a
Verify→Execute cycle).*

### The firing rule

- **One signal is an observation.** Record it in this file's table; take no
  other action.
- **Two signals on one domain is a REVIEW.** Open it as a `/semantic-alignment`
  **audit** whose subject is the *domain*, not a term. It goes to station 8, the
  human gate, like any other entry.
- **Any signal on a domain that has reached an identifier is a review
  immediately**, at one signal. Not because the finding is worse, but because
  the cost of acting on it rises with every commit while the cost of recording
  it does not.

A review has three legitimate outcomes and they are all recorded decisions:
**refit** (write the tradition and the departures the domain has earned),
**fence** (keep the domain, declare it closed to new terms, name what supplies
the next word instead), or **replace** (a new domain, with the old words left
where they are — a record is not repaired, and an identifier is not renamed
without a migration of its own).

### The pre-identifier trigger — the one that fires early

Everything above is a rate, and a rate is only readable once a domain is large.
By then the words are in the schema. So there is one signal with no threshold,
no counting, and no judgement:

> **A domain's word may not become an identifier — a column, a CHECK value, a
> table, a route segment, or a message-key prefix — until that domain has at
> least one `_Tradition_` line written.**

One line of prose before one line of DDL. It costs a sentence at the moment it
is cheapest and it is the only part of this test that can act before the bill
is fixed. It is also the part this repository has failed twice, and the failures
are the argument for it: `runs.workflow_row` took the manufacturing register
into a CHECK constraint in `0001` and `0055` widened it from six values to ten,
and `orgs.rework_laps` took the racing register into a CHECK constraint in
`0071` — and as of `dd762da` **neither domain has a `_Tradition_` line**.

This trigger is **not enforced by any check today.** It is a rule a person or an
agent applies at station 5 of `/semantic-alignment`, where placement is decided.
Whether `scripts/guards.mjs` could enforce it — by requiring a new migration
introducing an enumerated-word CHECK to name a domain present in this file — is
an open design question and nothing has been built.

### What would falsify the test itself

Stated so this file can be wrong in a way someone can notice:

- **Two signals fire on a domain, a review runs, and the review finds nothing to
  change — twice.** Then the thresholds are tuned too tight and the test is
  generating work rather than catching strain.
- **A domain has to be replaced and none of the five signals had fired on it.**
  Then the signal set is incomplete, and the missing signal is whatever that
  replacement turned on.
- **A signal fires on every domain in the register.** A test that always fires
  is `/semantic-alignment`'s own *station that verifies nothing*: it reports a
  check as done and the reader stops looking.

---

## 5 · What the test says today, in one place

| domain | verdict | what it obliges |
|---|---|---|
| **Manufacturing / the factory** | **review** — 4 signals, reached schema | Nothing mechanical. The identifier layer stays (`register-audit/PROPOSAL.md` §2.1 recommends change nothing, and this register agrees). What is owed is a `_Tradition_` line saying what the manufacturing metaphor supplied and where Karant left it, so the four coinages read as one decision rather than four independent notes. |
| **Motor racing** | **review** — 3 signals, reached schema (`orgs.rework_laps`) | A `_Tradition_` line for the register, and a ruling on `lap`'s two referents — the session compact and the Verify→Execute cycle. The column does not move; the glossary has to say the collision exists, the way `Gate` does for PALAD. |
| **Testing & verification** | **observation → review** (1 signal, but reached identifiers) | One `_Tradition_` line. The specific thing worth stating: this repo's `canary` is a *planted defect watched being caught*, which is not the mining sense or the deployment sense. |
| **BPM & organization theory** | **observation** — 1 signal, no identifiers | One `_Tradition_` line at the section level would replace the per-term pre-emption `Gate`, `Run`, `Ask` and `Station` are each doing by hand. |
| everything else | **no signal** | — |

None of these is urgent and none is a migration. Three of the four are one
sentence each, and the reason to write them now rather than later is the only
argument this file makes: **the sentence is cheap exactly until the word is in a
CHECK constraint, and two of these domains are already past that point.**

---

## 6 · What is not verified

- **The "terms supplied" column is a judgement**, not a measurement. The
  Tradition and Departure counts are exact and attributed; the term totals would
  shift by two or three under a different reader. No signal above changes state
  under that much drift, but *density* on project management (4/14 ≈ 0.29 against
  a 0.33 line) would cross if the domain's term count were read as 11 or fewer.
- **The sponsor's figure of "nine files plus a migration" for unwinding the
  factory analogy was not reproduced.** The closest measured figures are 38
  tracked files naming `workflow_row`/`WORKFLOW_ROWS` (6 of them migrations),
  20 tracked files containing the literal phrase "production line" (5 of them
  migrations), and 22 tracked files naming `rework_laps` (2 migrations). The
  direction of the claim holds and is understated; the exact figure is not one
  this file can source.
- **No guard enforces anything here.** The pre-identifier trigger, the firing
  rule and the five thresholds are all applied by a person or an agent walking
  `/semantic-alignment`. Nothing has been built and no check has been canaried.
- **The thresholds are first guesses.** 1-in-3 density, 5 terms for unexamined
  mass, 3 coinages, 2 collisions — each is chosen so that today's register
  produces the findings a reading of it produces by hand, which is calibration
  against a single sample. The falsification conditions in §4 are how they get
  corrected.

---

Written 2026-08-31 on `anak_dev_ui`, measured at `dd762da`. This is a **record**
by the age test — dated, and what would make it untrue is the glossary moving,
not an argument changing. Re-measure rather than edit in place; the commands are
in §1.
