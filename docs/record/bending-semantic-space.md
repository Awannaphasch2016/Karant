# Bending semantic space — Karant's own findings

*A running literature of what this harness has discovered about **managing,
compressing and reshaping the space of concepts an agent and a human work in**.
Not a design doc and not a plan: each entry is a **finding**, with the evidence
that produced it, its status, and its relation to prior art outside this repo.*

**Why it exists.** Karant keeps arriving at results about vocabulary, naming,
abstraction and truth that are not about Karant — they are about how reasoning
systems and people share a concept space at all. Those results were scattering
across gap records and chat. This file is their shelf, and it grows as new ones
land. Findings are **numbered and append-only**; a finding shown wrong gets a
correction beneath it, never a deletion.

**Standing caveat.** These are findings from *practice in one system with one
sponsor*, not controlled results. Evidence strength is stated per entry, and
"observed once" is written as such. → see the epistemics entry (F-009), which is
itself one of the findings.

---

## F-001 · Naming is what makes properties travel together

**Claim.** When a bundle of properties recurs (state + baseline + diff +
subscriber), giving it a *name* is not labelling — it is the mechanism that
makes the properties arrive **together** next time. Un-named, each instance is
rediscovered piecemeal and one property is silently dropped.

**Evidence.** The label-notifier, the email watcher and the seat-profile were
built as three separate ideas over one day; each time, the *subscriber* half was
the piece nearly omitted. Once named `watch`, the fourth instance (the poke
ledger) arrived with all four properties intact by construction.
*Strength: four instances, one system, observed directly.*

**Prior art.** Borrowed: etcd/Kubernetes `watch`. The general claim is the
Sapir-Whorf-adjacent design folklore that vocabulary shapes what gets built —
here narrowed to a testable form: *naming reduces property-drop across
instances.*

**Status.** Coined 2026-09-04, in `CONTEXT.md`.

---

## F-002 · The generativity test: a real primitive set produces concepts you did not add

**Claim.** A named set of primitives earns the word "primitive" only when
*composition* yields concepts you did not separately design. If every new concept
requires a new name, you have a glossary, not an algebra.

**Evidence.** After naming `watch` and `authorizer`, two further concepts fell out
as compositions rather than needing invention: **a communication channel =
watch + authorizer + transport-adapter**, and **a reach-out protocol** = the same
pair parameterised by audience. Neither was designed; both were derived when the
question was asked.
*Strength: two derivations, same day, unprompted by the framework's author.*

**Prior art.** Combinator bases in functional programming; the "generative"
criterion in design-pattern literature.

**Status.** Open — a third independent derivation would strengthen it; a concept
that *resists* composition would be the more informative result.

---

## F-003 · Scope-relativity: nothing is true absolutely; everything is true relative to a declared scope

**Claim.** The load-bearing invariant of this whole space. Three apparently
separate problems are one law wearing three costumes:
- a **term** means what it means inside a project (bounded context), not globally;
- an **identity/equivalence** claim holds only *up to a declared set of
  observations*, never absolutely;
- a **truth claim** holds in a declared *environment* and for a declared
  *purpose*, not unconditionally.

**Evidence.** Three independent failures in one day, each repaired the same way:
"DR" read with its global meaning (disaster recovery) inside a client scope where
it meant depositary receipt; a login claimed "verified" from localhost that was
false on the real host; and a sameness claim that held on some layers and not
others. The repair in all three cases was *attach the scope to the claim*.
*Strength: three independent instances, one day, different domains.*

**Prior art.** DDD bounded contexts; contextual/observational equivalence in
programming-language theory; the environment/purpose framing has no single
source we could cite.

**Status.** The strongest finding here. Candidate for promotion from record to
rule.

---

## F-004 · A DSL is a reification engine, and reification is a third verb after naming

**Claim.** The pipeline is **discover → name → reify**. Naming makes a concept
*referable*; reifying (compiling it into an artefact a machine checks) makes it
*executable, composable and checkable*. A DSL is the machine that performs the
second arrow.

**Evidence.** `delegable` was the first concept in this system to make the full
trip and become a codified rung. `dsl-parity-checks` — which asserts the compiled
form is byte-identical to the model — is the guarantee that the reified concept
*is* the named one.

**Prior art.** Compiler correctness / semantic preservation; "reification" in
reflective language design.

**Status.** Named 2026-09-04. A fourth verb was proposed the same day (**deploy**
— see F-005).

---

## F-005 · Meta-objects as agents: the actor model rediscovered from the naming side

**Claim.** If each named meta-object is cast as an agent (private state, mailbox,
behaviour), a DSL composition compiles not just to code but to an **agent
topology** — and agents typed as *formal primitives* have checkable contracts,
unlike agents typed as *anthropomorphic roles* (planner, reviewer, coder).

**Evidence.** Arrived at independently from the naming work, then found to
coincide with Hewitt's actor model (1973). The novelty is not the actor idea but
the inversion of the usual multi-agent framing: coordination-pattern catalogues
type agents by human job title; typing them by primitive gives each a contract
that can be verified.

**Prior art.** Actor model (Hewitt); MetaGPT-style SOP assembly lines type agents
by role, which is the contrast case.

**Status.** Candidate pattern; not in the coordination literature audited here.
**Caution recorded:** agentify only what needs autonomy, longevity or
concurrency — a derivation at point-of-use beats a stateful service.

---

## F-006 · Legal personhood is the right borrow for agenthood

**Claim.** The lifecycle of "a conceptual object permitted to act" is already
solved in law, and the vocabulary transfers with its semantics intact: **charter**
(the grant), **registration** (standing), **licence** (scoped, expiring,
revocable capability), **liability** (blast radius with an owner), **dissolution**
(revocation). Each word is a compressed bundle of {criteria, process,
consequences} that would otherwise take a paragraph.

**Evidence.** Every term mapped onto an artefact that already existed unnamed:
the seat registry was the census, MCP connection expiry was a licence,
revoke-on-exit was dissolution. The borrow *renamed nothing new* — it revealed
that the structure was already present and unnamed.

**Departure stated.** One sovereign: no separation of powers, no rights against
the sovereign.

**Status.** Coined 2026-09-04, in `CONTEXT.md`.

---

## F-007 · False compression is the vocabulary form of a station that verifies nothing

**Claim.** Collapsing genuine *siblings* into one superset is not simplification —
it is an assertion that two things are the same, which stops readers from seeing
the difference. Compression must be earned by a difference-check, not by the
strength of a similarity.

**Evidence — a self-instance.** The agent stated this rule, then hours later
committed exactly it: seeing that RLS and a conceptual authorizer share the law
"capability is derived, not stored", it framed one as a near-replacement for the
other and missed that they govern **different object types** (concrete rows vs
conceptual acts). The human saw the difference immediately.
*Strength: one clean self-instance with a human control.*

**Mechanism identified.** Analogy compresses along the *matched* dimension and
silently drops unmatched ones; sameness fires in pattern-matching, difference
only fires when explicitly hunted. Session priming (hours of rewarded
compression) increased the effect.

**Repair.** Every "A is B" claim owes an "and here is where A is *not* B" pass —
the Delta half of a four-layer sameness test.

---

## F-008 · Stating a rule does not install it

**Claim.** An agent can hold a rule, articulate it correctly, and violate it in
the same session. Self-knowledge is not self-enforcement. The corrective is not a
better-worded rule but an **independent check**, and independence means *fresh
context with an adversarial objective* — a verifier sharing the primed context is
primed identically.

**Evidence.** F-007's self-instance (rule written, then broken hours later);
separately, a documented case of a capability existing, being known, and not
being invoked — five-plus instances of this class across two days.

**Refinement.** Two different failure modes need two different mechanisms: a
**verifier** asks *is this claim true* (runs on outputs, catches falsehood); a
**judge of value** asks *does an existing mechanism apply here* (runs at the
decision, catches omission). Verification would not have caught either instance
above, because nothing was false — something was merely unused.

**Climbing rule.** Verifiers are earned **per rule-class, by recorded
self-violation** — not bolted onto everything, which is both costly and
Goodhartable.

---

## F-009 · Truth has units, and they are scope-bearing

**Claim.** Evidence forms a hierarchy — **test → trial → experiment** — where a
*test* is meaningful only given an environment and a purpose, a *trial* is tests
grouped by purpose, and an *experiment* is trials against a hypothesis. The
output is not "X is true" but **"X is true, in environment E, for purpose P, by
evidence of strength S."** Strength is a partial order, not a scalar: some
evidence is strictly better, some is incomparable.

**Evidence.** The existing artefacts already implement fragments: an answer
contract that resolves to a page or names the missing file; a canary discipline
(*a test that cannot fail is not evidence*); an `/invariant` operator in a
year-old metacognition kernel. The claim is that these are one layer.

**Prior art.** Hierarchy-of-evidence (medicine); the falsifiability criterion.

**Caution.** Do not collapse strength into a single number — that is Goodhart in
epistemics.

---

## F-010 · Adapt the delivery, never the substance

**Claim.** Personalisation splits cleanly along the invariant/variant line.
**Variant:** language, register, formality, depth, examples, channel, what the
person already knows. **Invariant:** the honesty spine — measured vs inferred,
not-run/not-tested, absent-is-not-zero, admitting error. Substance that varies by
audience is *a different truth per person*, which is strictly worse than the
scope-relative *meaning* problem of F-003.

**Evidence.** The same day, the harness told one recipient "I read your acronym
wrong" and told the sponsor "the research says your plan is not step one." A
per-audience character tuned to please would have delivered neither.

**Corollary.** Personalise by **memory** (per-person context), not by **mask**
(per-person character). Same colleague, better informed.

---

## F-011 · Authority follows substrate, not position — for facts; sovereignty governs values

**Claim (Anak, 2026-09-04).** Generalise *lex superior*: when two claims
conflict, the winner is not the one held by the higher-ranked party but the one
resting on the **substrate with the higher truth value** — the more direct
observation. Physical flow of data (what the bytes actually did) is highest;
agentic judgement, being inference, is lowest.

**The ordering.** observed reality (logs, git history, HTTP status, row counts)
→ deterministic derivation from it (a compiler, a hash chain, a check that can
fail) → human declaration → agent judgement. A lower layer may *narrow* a higher
one; it may never *overrule* it.

**Evidence — already proven locally before it was named.** Three standing rules
in `CLAUDE.md` are special cases: *"only a file can say what a file contains"*
(file > model's belief), *"reviewed is not runs"* (execution > reading), and
*"PostgREST reports a refused write as SUCCESS"* (row count > absence of an
error). Each was written as its own warning; all three are one law.
*Strength: three independent pre-existing instances, retro-fitted cleanly.*

**Refinement (agent, accepted into the finding).** The hierarchy is correct for
**descriptive** claims and wrong for **normative** ones. Two orderings, not one:

- **Descriptive authority — ordered by substrate.** Even the sponsor does not
  outrank a log. "The test passed" loses to a log saying it failed. This is the
  entire value of the idea.
- **Normative authority — ordered by sovereignty.** The sponsor is top and no
  substrate outranks him, because data cannot hold a preference.

Collapsing them fails in one of two directions: data begins dictating goals
(Goodhart with extra steps), or a person's say-so begins overriding observation
— the exact honesty failure the system exists against. This is Hume's is/ought,
load-bearing.

**Consequence.** The supremacy rule becomes *computable* rather than a judgement
call: **whichever claim rests on the more direct substrate wins on facts; the
sovereign wins on values.** It also supplies what F-009 left underspecified —
**substrate is what determines evidence strength**.

**Prior art.** *Lex superior derogat legi inferiori*; hierarchy of evidence;
Hume on is/ought. The substrate framing applied to an agent-human system appears
to be ours.

**Status.** Stated 2026-09-04. Candidate for promotion to rule, alongside F-003.

---

## How this file grows

New findings are appended by the `/semantic-findings` unit, which reads the gap
ledger and this session's records, and proposes entries that meet the bar:

1. It is a claim about **concept space** — naming, abstraction, compression,
   equivalence, truth — not about Karant's features.
2. It has **evidence from practice in this repo**, cited to the moment.
3. Its **relation to prior art** is stated: borrowed (and from where), or
   genuinely ours, or unknown.
4. Its **evidence strength** is stated honestly, including "observed once".

A candidate failing any of the four is left in the gap ledger, not promoted here.

```
⚠ AI draft · findings from practice in one system, not controlled results.
Evidence strength is stated per entry; nothing here has been independently
replicated.
```
