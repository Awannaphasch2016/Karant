# Concurrency-control vocabulary for ChangeWork — 2026-09-02

> ⚠ AI draft · not run · not tested · not reviewed
> Karant reads documents and proposes approaches. It cannot execute code.

Reconnaissance pull for the sponsor's gate: precise semantic borrows from the
concurrency-control domain for the ChangeWork paradigm. His intuition,
verbatim-faithful: *"any change is isolated in itself, so it doesn't matter
who's working on what — when there's a clash it's CLEAR who is doing the same
thing, and you resolve the conflict rather than deadlock. Similar to
optimistic concurrency but not exactly that."*

The house borrow rule applies throughout (semantic-alignment station 4, the
same discipline `docs/record/coordination-patterns-2026-0901.md` ran on
organization theory): **a borrow you cannot quote is a coinage wearing a
borrowed name.** Every tradition below is quoted from a primary source or a
canonical doc; a paraphrase is flagged as one. House context read first:
coordination pattern 10 (dispatch-and-continue with a homecoming junction —
absorb · escalate · adjudicate), the LIFECYCLE CONSTITUTION gap
(`docs/record/gaps.jsonl` g-20260901-daef9b: Builder · Verifier · Narrator ·
Approver, LANDING_LINE as the first-executed-DSL-line candidate), and
`CONTEXT.md`'s Change vocabulary (Change, admission criteria, Changework —
"work organized as reviewable Changes rather than task lists … a landing
decision a person makes on verdicts").

What the ChangeWork unit is, for every mapping below: an isolated
branch-plus-worktree carrying one Change, its contract (admission criteria
written before work), merged at a **landing rite** where machine verdicts are
read and a human decides. Branches are wide siblings, never stacked
(CLAUDE.md: "two hops deep and wide at the leaves"); the human gate is in the
substrate (0047: "a gate is opened by a human, or it is not opened").

---

## 1 · Optimistic Concurrency Control — Kung & Robinson 1981

**The tradition, quoted.** H.T. Kung & J.T. Robinson, "On Optimistic Methods
for Concurrency Control," *ACM TODS* 6(2), 1981, pp. 213–226.

> "The methods used are 'optimistic' in the sense that they rely mainly on
> transaction backup as a control mechanism, 'hoping' that conflicts between
> transactions will not occur." (abstract)

> "It is required that any transaction consist of two or three phases: a
> *read phase*, a *validation phase*, and a possible *write phase* … During
> the read phase, all writes take place on local copies of the nodes to be
> modified. Then, if it can be established during the validation phase that
> the changes the transaction made will not cause a loss of integrity, the
> local copies are made global in the write phase." (p. 215)

> "If validation does fail, the transaction will be backed up and start over
> again as a new transaction. Thus a transaction will have a write phase only
> if the preceding validation succeeds." (p. 215)

And the motivating complaint against locks (p. 214): "locking may be
necessary only in the worst case," and "(4) To allow a transaction to abort
itself when mistakes occur, locks cannot be released until the end of the
transaction. This may again significantly lower concurrency."

**What it assumed.** A database of objects; a scheduler that can *abort* a
transaction at zero moral cost and replay it mechanically; conflicts rare;
transactions short; validation cheap and automatic (set intersections of read
sets and write sets).

**What maps.** This is the closest single frame to the sponsor's sentence.
The read phase IS the isolated branch: "all writes take place on local
copies" is a worktree, word for word — no lock taken, nobody blocked, "it
doesn't matter who's working on what." The validation phase IS the landing
rite: work is judged at the boundary, after the fact, against what else
landed — exactly where LANDING_LINE's verifier machinery sits. The write
phase is the merge to the parent branch: local copies made global.

**What breaks.** The resolution policy. OCC's only verb on conflict is
*abort-and-retry* — "backed up and start over again as a new transaction."
That is affordable when the transaction is a mechanical replay; a Change
carries hours of human-and-agent work and a contract, so throwing it away and
regenerating is neither cheap nor faithful (the retry would not reproduce the
judgement embedded in it). The sponsor's "you resolve the conflict" is
precisely the verb OCC lacks. Also: OCC validation is automatic and
syntactic; the landing rite's validation is machine verdicts read by a
person, because admission criteria prove the machine-checkable half only.

---

## 2 · MVCC — snapshots, readers never blocking writers

**The tradition, quoted.** Canonical doc: PostgreSQL, "Introduction"
(Concurrency Control chapter), current docs:

> "each SQL statement sees a snapshot of data (a *database version*) as it
> was some time ago, regardless of the current state of the underlying data."

> "the main advantage of using the MVCC model of concurrency control rather
> than locking is that in MVCC locks acquired for querying (reading) data do
> not conflict with locks acquired for writing data, and so reading never
> blocks writing and writing never blocks reading."

Paper-grade anchor: Berenson et al. 1995 (§4.2) defines Snapshot Isolation,
the MVCC-family level, as one in which "each transaction reads … data from a
snapshot of the (committed) data as of the time the transaction started,
called its Start-Timestamp … A transaction running in Snapshot Isolation is
never blocked attempting a read as long as the snapshot data from its
Start-Timestamp can be maintained."

**What it assumed.** Cheap copies of versions; a garbage collector for old
versions; a single system holding all versions and able to stamp them.

**What maps.** A worktree is a snapshot: the branch forked at a
Start-Timestamp (the merge-base) and sees the world as of that commit,
"regardless of the current state" of the parent. Two sessions running in
parallel on branches that each have a worktree (CLAUDE.md's `family` rule) is
MVCC's promise operationalized: reading never blocks writing. The
Start-Timestamp also gives the clash test its anchor — what landed on the
parent *since my fork point* is exactly OCC's "execution interval."

**What breaks.** MVCC alone guarantees nothing at commit — Snapshot Isolation
is famously "non-serializable because a transaction's Reads come at one
instant and the Writes at another" (Berenson §4.2). Snapshots give isolation
during work; they say nothing about the landing. And a snapshot that lives
too long drifts: the rebase burden grows with the interval, which is a cost
MVCC's garbage-collection framing hides.

---

## 3 · Serializability and the clash definition

**The tradition, quoted.** The primary source is Eswaran, Gray, Lorie &
Traiger, "The Notions of Consistency and Predicate Locks in a Database
System," *CACM* 19(11), 1976 — the dependency relation that makes "clash"
formal (p. 626):

> "Informally, if (T₁, e, T₂) is in DEP(S) then entity e is an output of T₁
> and an input of T₂ and T₁ gives e to T₂."

with the read-only refinement in the same column: "if one distinguishes
'read-share' actions, then the dependency relation must be modified so that
entities which are only read by a transaction are not recorded as outputs" —
i.e. **two operations clash only when they touch the same entity and at least
one writes it**; two reads never clash. (Bernstein, Hadzilacos & Goodman,
*Concurrency Control and Recovery in Database Systems*, 1987, ch. 2, states
the now-standard form — same data item, at least one a write — and the
serializability theorem over the acyclic conflict graph; standard-form
wording not independently re-quoted here, the 1976 primary above is the
citation that is.) Equivalence and correctness, verbatim (Eswaran p. 626):
"Two schedules, S₁ and S₂ are *equivalent* if DEP(S₁) = DEP(S₂) and a
schedule S₁ is *consistent* if it has an equivalent serial schedule."

Kung & Robinson's validation conditions restate the clash as set arithmetic
(p. 218): a later transaction Tⱼ is admissible against an earlier Tᵢ if,
among the alternatives, "The write set of Tᵢ does not intersect the read set
of Tⱼ, and Tᵢ completes its write phase before Tⱼ starts its write phase."

**What it assumed.** Operations on named data items, so footprints (read set,
write set) are mechanically extractable and exact.

**What maps.** This is the "it's CLEAR who is doing the same thing" half of
the sponsor's sentence, made precise: the clash between two Changes is
computable from their footprints — the files (or finer: exported symbols,
tables, message keys) each read and wrote — and a clash exists only where the
write set of one intersects the read or write set of the other. Two Changes
reading the same spec never clash. Git's textual merge conflict is a crude
write-write footprint intersection at line granularity; the concept is the
footprint, not the diff hunks.

**What breaks.** Footprints of a Change are not exact the way a
transaction's are: a code edit's *semantic* read set (the invariants it
assumed) is larger than the files it opened, which is exactly where write
skew lives (§8). And serializability is the wrong bar to enforce wholesale —
Ellis & Gibbs (§6) say out loud that for collaborative work "the behavior
desired in many of these systems is non-serializable."

---

## 4 · Two-phase locking and deadlock — what the sponsor is rejecting

**The tradition, quoted.** Eswaran et al. 1976 again — 2PL is this paper's
principal result:

> "The principal result is that consistency requires that a transaction must
> be constructed to have a growing and a shrinking phase. During the growing
> phase it can request new locks. However, once a lock has been released, the
> transaction cannot request a new one." (p. 625)

> "If each transaction in the set of transactions T = {T₁, …, Tₙ} is
> well-formed and two-phase then any legal schedule for T is consistent." (8c, p. 628)

And deadlock, in the same paper (p. 625): "If T₁ waits and then T₂ attempts
to lock an entity e₂ locked by T₁ then T₂ must wait or preempt. If both T₁
and T₂ wait, then deadlock arises."

**What it assumed.** That waiting is acceptable and preemption ("the
preempted transaction must be backed up") is affordable; that the lock
manager can see every acquisition; that transactions know, or discover
incrementally, what they will touch.

**Why pessimistic locking maps badly to agent lanes — named.** Four reasons,
each grounded above. (1) *Locks serialize the common case to protect the
rare case* — Kung & Robinson's complaint 5, "locking may be necessary only
in the worst case"; agent lanes are cheap and many, so the common case is
the whole economics. (2) *A lock demands a held resource plus a wait, and
two waits are a deadlock* — an agent lane that blocks on a lock held by a
stalled sibling lane is dead work with nobody watching; the repo's own
0056 exists because "a stalled loop raises its OWN ask" — stall must surface
as an ask, never as a silent wait. (3) *Locks require declaring the
footprint up front*, and an exploratory Change discovers its footprint by
doing the work — pattern 10's whole premise ("the unknown is scoped enough to
brief" but not to lock). (4) *Lock discipline is a protocol every party must
obey* ("unless all transactions are well-formed and two-phase, it is possible
to construct a legal but inconsistent schedule" — 8b/8e), and unreliable
invocation is a standing agent property (coordination-patterns constraint
table): a cage that depends on every agent taking locks correctly is a
prompt-enforced cage. The sponsor's "resolve the conflict rather than
deadlock" is a rejection of the wait-graph entirely: in ChangeWork nobody
ever *waits* on a peer's lane — divergence is discovered at landing and
resolved there.

---

## 5 · CRDTs — conflict-free by construction

**The tradition, quoted.** Shapiro, Preguiça, Baquero & Zawirski,
"Conflict-free Replicated Data Types," SSS 2011; overview form quoted from
Preguiça, Baquero & Shapiro, "Conflict-free Replicated Data Types (CRDTs),"
arXiv:1805.06358 (2018), abstract: a CRDT is

> "an abstract data type, with a well defined interface, designed to be
> replicated at multiple processes" where "any replica can be modified
> without coordinating with another replicas" and "when any two replicas
> have received the same set of updates, they reach the same state,
> deterministically" — "adopting mathematically sound rules to guarantee
> state convergence."

**What it assumed.** That the data type's operations can be made commutative
(or the states given a join-semilattice merge), so that *order does not
matter* and there is, by construction, nothing to resolve.

**What maps — which ChangeWork classes are CRDT-shaped.** The question a
CRDT forces is the valuable import: **for which classes of work is landing
order irrelevant?** Candidates in this repo: append-only ledgers
(`gaps.jsonl` — one line per gap, ids unique, any interleaving of appends is
the same set; `usage_ledger` with `idempotency_key` is a grow-only set by
construction), dated records under `docs/record/` (each file written once,
no shared cell), new i18n message *keys* (set-union of disjoint keys; the
messages-checks parity suite is the join's guard). These can land without a
rite in either order — the clash set is empty by construction, and making a
work class CRDT-shaped (append, don't edit; one file per record; namespaced
keys) is a *design move that deletes coordination cost*.

**What breaks.** Code edits are not commutative and cannot be made so: two
edits to one function compose differently in each order, and "convergence"
of text (a merged file both sides' hunks apply to) is not convergence of
*meaning* — a git merge with no textual conflict can still break the build.
CRDT convergence guarantees same state, never *correct* state; the
correctness judgement is exactly what the landing rite exists to hold. So
the borrow is a classifier, not a mechanism: CRDT-shaped classes bypass the
rite's queue; everything else goes through it.

---

## 6 · Operational Transformation — transform-on-conflict

**The tradition, quoted.** C.A. Ellis & S.J. Gibbs, "Concurrency Control in
Groupware Systems," *ACM SIGMOD* 1989, pp. 399–407, abstract:

> "The advantages of this algorithm are its simplicity of use and its
> responsiveness: users can operate directly on the data without obtaining
> locks. The algorithm must know some semantics of the operations."

> "We note that the behavior desired in many of these systems is
> non-serializable."

(The mechanism — Google-Docs-lineage — transforms a remote operation against
concurrently executed local operations before applying it, so every site
converges without locking; the paper's dOPT algorithm and transformation
matrix carry it.)

**What it assumed.** Fine-grained operations (insert char at i, delete at j)
with *known semantics*, cheap to transform algebraically; real-time
propagation, so divergence windows are milliseconds.

**What maps.** Two things. First, the license: the 1989 SIGMOD crowd being
told that the desired behavior "is non-serializable" is the citation-grade
warrant for ChangeWork's refusal to force one serial order on collaborative
work — what matters is that the landed state is right, not that it equals
some serial schedule. Second, rebase-as-transform: `git rebase` IS an OT in
the large — replaying my operations, transformed onto your landed state —
and "the algorithm must know some semantics of the operations" names exactly
why automatic rebase is trustworthy for textual non-overlap and nothing
more.

**What breaks.** OT's transforms are total and automatic because the
operation vocabulary is tiny. A Change's operations have open-ended
semantics; no transformation matrix exists, so the transform step (rebasing
a Change over a landed clash) is *work*, done by the lane's own
builder-and-verifier, re-validated at the rite. OT also assumed divergence
windows of milliseconds; ChangeWork lanes diverge for days, so transforms are
large and the burden must be assigned (§8, first-lander advantage).

---

## 7 · Software Transactional Memory — compose + retry

**The tradition, quoted.** Harris, Marlow, Peyton Jones & Herlihy,
"Composable Memory Transactions," *PPoPP* 2005:

> "A particular source of concern is that even correctly-implemented
> concurrency abstractions cannot be composed together to form larger
> abstractions." (abstract)

> "Using transactional memory (implemented by optimistic synchronisation)
> instead of locks brings well-known advantages: freedom from deadlock and
> priority inversion, automatic roll-back on exceptions or timeouts, and
> freedom from the tension between lock granularity and concurrency." (§1)

> "the programmer does not have to identify the condition under which the
> transaction can run to completion: `retry` can occur anywhere within the
> transaction, blocking it until an alternative execution path becomes
> possible." (§1, on the `retry` construct; `orElse` then composes such
> transactions "as *alternatives*, so that the second is run if the first
> retries")

> "Our main war-cry is *compositionality*: a programmer can control
> atomicity and blocking behaviour in a modular way that respects
> abstraction barriers." (§1)

**What it assumed.** Side-effect-free re-execution — a memory transaction
can be rolled back and rerun invisibly, any number of times. (STM's known
boundary: I/O inside a transaction breaks it, because launching missiles
twice is not idempotent.)

**What maps.** Two imports. *Compositionality*: a Change should compose with
other Changes without knowing their internals — the reason lanes must not
stack (a Change built atop an unlanded Change is lock-style coupling wearing
a branch name; CLAUDE.md's "none stacks on another … it merges up first" is
the STM war-cry as branch policy). *`retry` as declarative blocking*: a lane
that discovers it cannot proceed until the world changes should park itself
against a named condition — which this repo already builds as an **ask**
(0056: a stalled loop raises its own ask) — rather than poll or wait on a
peer. `orElse` is the homecoming junction's shape: try the incumbent path,
and on retry, the alternative — with the chooser being the junction, not the
scheduler.

**What breaks.** Automatic roll-back. STM may abort-and-rerun because rerun
is free and invisible; a Change's execution has side effects (spent tokens,
human attention consumed, recorded evidence) and its rerun is not
byte-identical. So ChangeWork keeps STM's composition discipline and its
declarative-blocking construct, and drops its abort semantics — the same cut
made against OCC in §1.

---

## 8 · Resolution policies: first-committer-wins vs last-writer-wins — and write skew

**The tradition, quoted.** Berenson, Bernstein, Gray, Melton, O'Neil &
O'Neil, "A Critique of ANSI SQL Isolation Levels," *SIGMOD* 1995.
First-committer-wins (§4.2):

> "The transaction successfully commits only if no other transaction T2 with
> a Commit-Timestamp in T1's execution interval [Start-Timestamp,
> Commit-Timestamp] wrote data that T1 also wrote. Otherwise, T1 will abort.
> This feature, called *First-committer-wins* prevents lost updates
> (phenomenon P4)."

Last-writer-wins, quoted from DeCandia et al., "Dynamo: Amazon's Highly
Available Key-value Store," *SOSP* 2007, §6: "In case of divergent versions,
Dynamo performs simple timestamp based reconciliation logic of 'last write
wins'; i.e., the object with the largest physical timestamp value is chosen
as the correct version." Note what LWW is: silent discard of one side —
lost update adopted as policy. It has no place at a landing rite; it is
listed to be named and refused.

Write skew, the subtle-failure class (Berenson, A5B):

> "**A5B Write Skew** Suppose T1 reads x and y, which are consistent with
> C(), and then a T2 reads x and y, writes x, and commits. Then T1 writes y.
> If there were a constraint between x and y, it might be violated."

And the concrete instance (§4.2): "Consider a constraint that says a set of
job tasks determined by a predicate cannot have a sum of hours greater than
8. T1 reads this predicate, determines the sum is only 7 hours and adds a
new task of 1 hour duration, while a concurrent transaction T2 does the same
thing. Since the two transactions are inserting different data items … this
scenario is not precluded by First-Committer-Wins and can occur in Snapshot
Isolation."

**What maps.** First-committer-wins is what a merge queue already does: the
first Change to land wins the state, and the second discovers the clash at
its own validation. The *departure* is the same one made twice above: the
loser is not aborted — it inherits the **rebase burden** (transform per §6,
re-validate per §1) and proceeds to reconciliation. Order of landing decides
who carries the burden, never whose work survives.

**Write skew is the load-bearing warning.** It is the class where the clash
detector reports *no clash* — disjoint write sets, "each fine alone" — and
the landed state is wrong *together*, because both lanes read the same
invariant and each invalidated the other's read. This is the
coordination-catalog's correlated-blindness cousin restated on state instead
of judgement: two clean verdicts, one broken join. Repo-shaped instances:
two Changes each adding a migration numbered `0062`; two lanes each adding a
suite and neither updating the command ledger (the exact drift
`command-list-is-real` now guards); two edits satisfying a guard separately
while their union re-introduces what the guard bans. Consequence for the
rite: footprint intersection is a *filter*, never a verdict — an empty clash
list is not "these compose" (the house rule "an empty finding list is not
'this builds'", `src/lib/factory/buildability.ts`, applied to pairs of
Changes) — and the joint state owes its own validation: run the criteria on
the MERGED state, which is what admission criteria running post-merge on the
parent already do when they are actually run there.

---

## 9 · Happened-before and vector clocks — ordering lane events

**The tradition, quoted.** Lamport, "Time, Clocks, and the Ordering of
Events in a Distributed System," *CACM* 21(7), 1978:

> "In a distributed system, it is sometimes impossible to say that one of
> two events occurred first. The relation 'happened before' is therefore
> only a partial ordering of the events in the system." (p. 558)

> "*Definition.* The relation '→' on the set of events of a system is the
> smallest relation satisfying the following three conditions: (1) If a and
> b are events in the same process, and a comes before b, then a → b. (2)
> If a is the sending of a message by one process and b is the receipt of
> the same message by another process, then a → b. (3) If a → b and b → c
> then a → c. Two distinct events a and b are said to be *concurrent* if
> a ↛ b and b ↛ a." (p. 559)

> "Another way of viewing the definition is to say that a → b means that it
> is possible for event a to causally affect event b. Two events are
> concurrent if neither can causally affect the other." (p. 559)

Lamport's scalar clocks satisfy "if a → b then C⟨a⟩ < C⟨b⟩" but he notes "we
cannot expect the converse condition to hold as well" (p. 560) — a scalar
timestamp cannot *detect* concurrency. Vector clocks (Fidge 1988; Mattern,
"Virtual Time and Global States of Distributed Systems," 1989) strengthen
the clock to make the converse hold as well — paraphrase, flagged as such —
so concurrency becomes decidable from the clocks alone. Dynamo, quoted, is
the deployed form (§4.4): "Dynamo uses vector clocks in order to capture
causality between different versions of the same object… One can determine
whether two versions of an object are on parallel branches or have a causal
ordering, by examine their vector clocks" — ancestor versions "can be
forgotten. Otherwise, the two changes are considered to be in conflict and
require reconciliation." And the term ChangeWork should steal outright:
when the system cannot reconcile automatically, "the client must perform the
reconciliation in order to collapse multiple branches of data evolution back
into one (**semantic reconciliation**)." (Dynamo §4.4)

**What maps.** Git's commit DAG is a materialized happened-before relation:
ancestry is "→", and two branch tips neither of which is an ancestor of the
other are Lamport-concurrent — which is precisely when a landing rite has
something to rule on. Dynamo's ancestor test is `git merge-base
--is-ancestor` verbatim-in-spirit: fast-forward = causal ordering = nothing
to resolve; divergence = concurrent = reconciliation owed. For lane *events*
off the DAG (asks raised, gates opened, homecomings), the ledger's rows
already carry process order and message edges; what matters is the
discipline, not new machinery: **never infer "who was first" from wall-clock
timestamps across lanes** — LWW's error generalized — only from recorded
causal edges, and treat causally concurrent reports as *concurrent*, i.e.
neither may be narrated as reacting to the other.

**What breaks.** Nothing structural — this is the cleanest borrow in the
catalog; the DAG is already the vector. The only inversion: Lamport's
processes never pause for judgement, while a lane blocks at a human gate, so
long causal chains through a person are the expensive edges — which is the
attention-rationing argument (coordination patterns §1) restated in clock
terms.

---

## The sponsor's intuition, named precisely

The prior going in was: *OCC's validation phase + first-committer-wins + a
human resolver replacing abort-retry.* **Confirmed in shape, corrected in
two places.**

Confirmed: the isolation half of his sentence is OCC's read phase, verbatim
("all writes take place on local copies … it doesn't matter who's working on
what"), running on MVCC snapshots (worktrees; "reading never blocks writing").
The "it's CLEAR who is doing the same thing" half is the conflict definition
— same entity, at least one a write, computed from footprints over the
interval since fork (Eswaran's DEP; Kung & Robinson's read-set/write-set
intersection). "Rather than deadlock" is the rejection of 2PL's wait-graph:
no lane ever waits on a peer; divergence surfaces at landing.

Correction one: the resolution policy is **not first-committer-wins**. FCW
is an abort policy — "Otherwise, T1 will abort" — and aborting the second
lane discards judgement-bearing work. What order-of-landing decides in
ChangeWork is only *who carries the rebase burden*. The right borrowed name
for what happens instead is Dynamo's **semantic reconciliation**: divergent
branches are collapsed back into one by a party that understands the
content — here a human at the homecoming junction (absorb · escalate ·
adjudicate), the Approver of the four powers. So the precise name for his
intuition is:

**Optimistic concurrency in which the validation phase is a human rite and
validation failure routes to semantic reconciliation instead of abort** —
OCC's three phases with the third verb replaced: read (isolated worktree) →
validate (landing rite: footprint clash filter + criteria on the merged
state + human decision) → write (merge), and on clash: reconcile, never
back up and rerun. "Similar to optimistic concurrency but not exactly that"
is exactly right, and the not-exactly is one substitution: Kung &
Robinson's "backed up and start over again" becomes Dynamo's "collapse
multiple branches of data evolution back into one."

Correction two, the caveat his sentence doesn't cover: **write skew**. "When
there's a clash it's CLEAR who is doing the same thing" is true of
write-write and read-write clashes and FALSE of A5B — two lanes with
disjoint footprints, each fine alone, wrong together. The clash detector is
a filter, not a verdict; the rite owes a joint-state validation pass that no
per-lane check can supply.

---

## Proposed mint list (for the sitting — 5 terms, tradition lines ready)

1. **Landing validation** — the rite's checking half. *Tradition:* Kung &
   Robinson 1981: "if it can be established during the validation phase that
   the changes the transaction made will not cause a loss of integrity, the
   local copies are made global in the write phase." *Departure:* performed
   by verdicts-plus-a-person, and failure routes to reconciliation, never to
   "backed up and start over again."
2. **Clash** (write-set clash) — the computable conflict between two
   Changes. *Tradition:* Eswaran et al. 1976's DEP relation ("entity e is an
   output of T₁ and an input of T₂"); same item, at least one a write.
   *Departure:* footprints are approximate for code, so a clash list filters
   — an empty one is never "these compose."
3. **Write skew** — borrowed name unchanged, on purpose. *Tradition:*
   Berenson et al. 1995, A5B: "If there were a constraint between x and y,
   it might be violated." *Departure:* none in meaning; widened from
   database rows to any shared invariant two lanes each read and jointly
   break. The correlated-blindness cousin, on state.
4. **Semantic reconciliation** — what happens on clash. *Tradition:* Dynamo
   (DeCandia et al. 2007): "the client must perform the reconciliation in
   order to collapse multiple branches of data evolution back into one
   (semantic reconciliation)." *Departure:* the reconciler is the homecoming
   junction's human (or its adjudicate exit once wired), never a timestamp —
   LWW is the named anti-pattern.
5. **First-lander burden** — what landing order decides. *Tradition:*
   Berenson et al. 1995's First-committer-wins ("Otherwise, T1 will
   abort"). *Departure:* inverted from a kill rule to a cost-assignment
   rule — the later lane is not aborted; it inherits the rebase-and-
   revalidate burden and proceeds to reconciliation.

---

*Written 2026-09-02 on `anak_dev_ui`. A **record** by the age test: dated
readings of named, quoted sources against the ChangeWork frame; what would
make it untrue is a source misquoted or a mapping misread, not the repo
moving. Every naming decision — which of the five to mint, and under what
words — is the sponsor's, at the sitting; this file only supplies the
material his gate rules on.*

### Sources

- Kung & Robinson, "On Optimistic Methods for Concurrency Control," ACM TODS 6(2), 1981 — https://www.eecs.harvard.edu/~htk/publication/1981-tods-kung-robinson.pdf
- Eswaran, Gray, Lorie & Traiger, "The Notions of Consistency and Predicate Locks in a Database System," CACM 19(11), 1976 — https://jimgray.azurewebsites.net/papers/on%20the%20notions%20of%20consistency%20and%20predicate%20locks%20in%20a%20database%20system%20cacm.pdf
- Berenson, Bernstein, Gray, Melton, O'Neil & O'Neil, "A Critique of ANSI SQL Isolation Levels," SIGMOD 1995 — https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/tr-95-51.pdf
- PostgreSQL documentation, "Concurrency Control — Introduction" — https://www.postgresql.org/docs/current/mvcc-intro.html
- Bernstein, Hadzilacos & Goodman, *Concurrency Control and Recovery in Database Systems*, Addison-Wesley, 1987 (standard conflict definition; named, not quoted)
- Shapiro, Preguiça, Baquero & Zawirski, "Conflict-free Replicated Data Types," SSS 2011; quoted via Preguiça, Baquero & Shapiro, arXiv:1805.06358 — https://arxiv.org/abs/1805.06358
- Ellis & Gibbs, "Concurrency Control in Groupware Systems," SIGMOD 1989 — https://www.lri.fr/~mbl/ENS/CSCW/2012/papers/Ellis-SIGMOD89.pdf
- Harris, Marlow, Peyton Jones & Herlihy, "Composable Memory Transactions," PPoPP 2005 — https://www.microsoft.com/en-us/research/wp-content/uploads/2005/01/2005-ppopp-composable.pdf
- Lamport, "Time, Clocks, and the Ordering of Events in a Distributed System," CACM 21(7), 1978 — https://lamport.azurewebsites.net/pubs/time-clocks.pdf
- Fidge 1988; Mattern, "Virtual Time and Global States of Distributed Systems," 1989 (vector clocks; characterized, flagged paraphrase)
- DeCandia et al., "Dynamo: Amazon's Highly Available Key-value Store," SOSP 2007 — https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf
- House: docs/record/coordination-patterns-2026-0901.md (pattern 10) · docs/record/gaps.jsonl g-20260901-daef9b (LIFECYCLE CONSTITUTION) · CONTEXT.md (Change vocabulary)
