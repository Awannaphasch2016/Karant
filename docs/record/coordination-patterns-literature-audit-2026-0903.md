# Literature-backing audit of the coordination-patterns catalog — 2026-09-03

> ⚠ AI draft · not run · not tested · not reviewed
> Karant reads documents and proposes approaches. It cannot execute code.

**Findings for discussion — nothing adopted, nothing changed.** This audit rules
on the ten patterns in `docs/record/coordination-patterns-2026-0901.md` (which is
NOT edited here) against high-trust literature, and then proposes a short list of
crystallized-with-agent-evidence patterns the catalog does not yet hold. Anak's
gate applies to every line: a pattern earns its place only if it is crystallized
in the literature WITH evidence it works — ideally with agents, not only humans.

The frame is `docs/record/maturity-ladders.md`: a pattern with literature
backing is an EARNED rung; one we coined without backing is legitimate but
speculative and must be LABELLED as ours. "Sounds plausible" is not backing.

Verdict grades:
- **BACKED** — a real, crystallized coordination mechanism with a verifiable
  primary source, AND agent/LLM effectiveness evidence. Keep and trust.
- **PARTIAL** — solid backing on one axis (usually the human mechanism) with a
  named caveat: either no agent-specific evidence, a citation that needs
  tightening, or an independence premise that agents break.
- **OURS-UNBACKED** — we coined it (possibly assembling real traditions). No
  literature crystallizes the specific mechanism. Legitimate, label it
  speculative.

---

## Part 1 — Per-pattern verdicts

| # | Pattern | Human-mechanism backing | Agent/LLM evidence | Verdict |
|---|---|---|---|---|
| 1 | Hierarchical approval / chain of command | BACKED — Fayol 1916, Weber 1922 | Delegation yes; "approval-up as a check" is engineering convention, not a validated finding | **BACKED** (agent caveat) |
| 2 | Separation of duties | BACKED — COSO 1992/2013 | None specific; rests on the human collusion/error assumption | **PARTIAL** |
| 3 | Dual authorization / four-eyes | BACKED — but citation needs tightening (see below) | None specific | **PARTIAL** |
| 4 | Peer review | BACKED — Fagan 1976; Knight–Leveson 1986 caveat verified | STRONG — CriticGPT 2024, multiagent debate 2023, Self-Refine | **BACKED** |
| 5 | Consensus / equal-weight voting | Condorcet 1785 BACKED; Quaker citation is a MISCITE | Self-consistency (Wang 2022) yes; correlated-error floor breaks the independence premise | **PARTIAL** |
| 6 | Master–apprentice | Lave & Wenger 1991 real, but it is a *learning* theory, not coordination | Skill-transfer/curriculum analogue exists, does not cite LPP, is single-agent | **PARTIAL** (weak) |
| 7 | Quality circles | BACKED — Ishikawa, JUSE 1962 / 1985 | None found | **PARTIAL** (human-backed, agent-unproven) |
| 8 | Red teams | BACKED — UFMCS 2004; adversarial-review doctrine | STRONG — Perez et al. 2022 (LLM-on-LLM red teaming) | **BACKED** |
| 9 | RACI | BACKED — PMI PMBOK RAM/RACI | Yes — PMI + arXiv apply RACI to human+LLM-agent teams | **BACKED** |
| 10 | Dispatch-and-continue + homecoming junction | Parents real (SBCE 1995; recon-pull FM 3-98) | General async dispatch-with-supervisor yes; the three-exit junction no | **OURS-UNBACKED** (assembled from backed parents) |

**Tally: BACKED 4 (patterns 1, 4, 8, 9) · PARTIAL 5 (patterns 2, 3, 5, 6, 7) ·
OURS-UNBACKED 1 (pattern 10).**

### Notes per pattern

**1 · Hierarchical approval — BACKED, agent caveat.** Fayol (*Administration
industrielle et générale*, 1916) genuinely establishes Unity of Command (orders
from one superior only) and the Scalar Chain; Weber (*Wirtschaft und
Gesellschaft*, 1922) the hierarchy of supervised offices. All correctly
attributed and uncontested as human coordination. Two honest caveats: (i) the
catalog's gloss "split power to decide from power to do; work flows down,
approval up" is a modern re-reading — Fayol's Unity of Command is about avoiding
conflicting orders, and "approval up" is not a Fayol/Weber phrase (that reading
is closer to pattern 2). (ii) Supervisor→worker LLM orchestration is
well-established engineering (LangGraph supervisor pattern; OrchVis,
arXiv:2510.24937), but it validates downward decomposition + human-in-the-loop
approval, not "approval flowing up a chain of agents" as a verified
check-and-balance. That direction is borrowed from human org theory.

**2 · Separation of duties — PARTIAL.** COSO's *Internal Control — Integrated
Framework* (1992, rev. 2013) is real and correctly attributed; the
authorization/custody/recording three-way split is its purest control form ("no
one individual can both create and conceal an error or a fraudulent
transaction"). But no peer-reviewed or canonical work validates SoD *among LLM
agents* as a control that prevents an agent-team failure — it rests on reasoning
by analogy from human incentives. The catalog's own constraint check already
half-anticipates this (deterrence replaced by *capability*), which is the right
adaptation; it just has no agent evidence behind it yet.

**3 · Dual authorization / four-eyes — PARTIAL, tighten the citation.** The Basel
documents are real (*Sound Practices…*, BCBS 96, 2003; *Principles for the Sound
Management of Operational Risk*, BCBS 195, 2011) and call for "segregation of
duties." But the named "four-eyes / Vier-Augen-Prinzip" (two authorized
individuals approving independently) is more precisely a **German KWG / EU CRD**
dual-management requirement than a verbatim Basel phrase. The catalog's
attribution conflates the two: Basel supplies the broad segregation/dual-control
principle; German/EU regulation supplies the named four-eyes rule. No
agent-specific evidence.

**4 · Peer review — BACKED (strongest of the ten).** Fagan (*IBM Systems
Journal* 15(3), 1976) is genuine and foundational. Knight & Leveson (*IEEE TSE*
12(1), 1986) is genuine and the catalog uses it CORRECTLY: 27 independently
written versions, ~1M test cases, versions failed together far more than
independence predicts; the independence hypothesis was rejected at the 99%
confidence level. (One caveat on our own evidence chain: the primary PDF would
not render as text for the subagent, so "99% confidence" is corroborated across
three references, not quoted from the paper directly — worth a human confirming
the exact wording before it is leaned on hard.) Agent evidence is strong and
direct: CriticGPT ("LLM Critics Help Catch LLM Bugs," arXiv:2407.00215) —
critics preferred over baseline in 63% of cases, beat human contractors on
inserted bugs — plus multiagent debate and Self-Refine. CriticGPT's own caveat
(critics still hallucinate problems) echoes the Knight–Leveson correlation
warning. This is the model the other patterns should imitate.

**5 · Consensus / equal-weight voting — PARTIAL, one citation is wrong.**
Condorcet's Jury Theorem (1785) is real and its statement does carry the
independence premise. Agent evidence exists and *verifies the limit*: Wang et al.
2022, "Self-Consistency Improves Chain-of-Thought Reasoning" (arXiv:2203.11171)
is majority voting over sampled reasoning paths and it works — but LLM errors are
strongly correlated (more accurate models, if anything, more correlated),
hitting an error floor rather than driving error to zero. That is Condorcet's
independence assumption failing empirically, exactly as the catalog's constraint
check argues. **However: the Quaker "sense of the meeting" citation is a
miscite.** The Quaker business method is explicitly a *non-voting* discernment
process that rejects majority voting — it cannot back "equal-weight voting." It
belongs under "consensus" but contradicts "voting." Recommend Anak rule on
splitting or re-citing.

**6 · Master–apprentice — PARTIAL (weak).** Lave & Wenger, *Situated Learning*
(Cambridge UP, 1991) is real and foundational — but it is a *learning /
identity-formation* theory (legitimate peripheral participation), NOT a
check-and-balance or task-coordination mechanism. It does not allocate work,
arbitrate decisions, or provide oversight. The genuine agent analogue
(curriculum / in-context skill transfer, e.g. progressive skill-context
withdrawal) is about training one model, does not cite Lave & Wenger, and is not
team coordination. The catalog's adaptation ("apprenticeship transferred to the
harness") is a good insight, but honestly this is a learning theory relabelled
as coordination — weakest fit of the ten.

**7 · Quality circles — PARTIAL (human-backed, agent-unproven).** Ishikawa /
JUSE (QC Circle Headquarters, 1962; *What Is Total Quality Control? The Japanese
Way*, 1985) solidly backs it as a bottom-up quality-coordination structure — a
real, named, decades-studied mechanism. But NO established literature frames LLM
agents as quality-circle participants surfacing *process* defects upstream. Do
not imply agents have been shown to function as a quality circle; the catalog's
"replace the meeting with the ledger" adaptation is ours, unproven for agents.

**8 · Red teams — BACKED.** Real doctrine: the U.S. Army's University of Foreign
Military and Cultural Studies (UFMCS, Fort Leavenworth, est. 2004) as
institutionalized adversarial review against groupthink. And a verified canonical
agent paper: Perez et al., "Red Teaming Language Models with Language Models,"
EMNLP 2022 (arXiv:2202.03286) — "we automatically find cases where a target LM
behaves in a harmful way, by generating test cases ('red teaming') using another
LM." Backed on both axes.

**9 · RACI — BACKED.** PMI's PMBOK documents the Responsibility Assignment Matrix
with RACI as its named example and the single-Accountable rule. Direct (if young)
agent literature applies RACI to human+LLM-agent teams (PMI's own guidance;
arXiv:2505.04251 "Trustworthy Human-Agent Collaboration"). The catalog already
adopts it deliberately in `src/lib/dsl/core.ts` with compile-time enforcement the
human version never had. Backed on both axes.

**10 · Dispatch-and-continue + homecoming junction — OURS-UNBACKED (assembled
from backed parents).** Both parent traditions are real and citable: set-based
concurrent engineering (Ward, Liker, Cristiano, Sobek, "The Second Toyota
Paradox," *MIT Sloan Management Review*, 1995) and reconnaissance pull (U.S. Army
FM 3-98 — recon "pulls the main body to positions of tactical advantage"). Async
dispatch-with-supervisor is a documented agent orchestration pattern. But **no
source crystallizes the specific "homecoming junction" with three exits
(absorb / escalate / adjudicate)** — that synthesis is the sponsor's coinage over
two genuine doctrines. This is consistent with how the catalog already labels it
("the sponsor's coin"). Correctly ours; keep it labelled speculative, cite the
parents, claim the junction as ours.

### Cross-cutting finding

The same fault line runs through patterns **2, 3, and 5**: all three inherit
their credibility from *human* control/aggregation literature and assume agents
fail independently. Knight–Leveson (1986) and the LLM-ensemble-correlation
results both say that assumption is false — independently produced agents make
**correlated** errors. Any pattern whose safety rests on independence (SoD,
four-eyes, equal-weight voting) should carry that caveat explicitly. Pattern 4
is the model because it already does. The catalog's standing constraint table
("correlated errors when same-model — N copies is 1 lens") is exactly this
finding, so the patterns are internally consistent with it; the audit just
confirms it holds against the primary sources.

---

## Part 2 — Shortlist: crystallized-with-agent-evidence patterns we do NOT have

Four clear the bar. Not padded — Mixture-of-Agents, Reflexion, stigmergy, and
orchestrator-worker were each investigated and rejected (below). Each of the four
occupies a coordination axis none of the ten covers, and the rejection reasons
are strict: a re-label of peer review, red team, hierarchy, or voting does not
count.

### S1 · Multiagent debate
- **Source.** Du, Li, Torralba, Tenenbaum, Mordatch, "Improving Factuality and
  Reasoning in Language Models through Multiagent Debate," arXiv:2305.14325 (2023;
  ICML 2024). The paper is itself the crystallization; debate also has
  argumentation-theory pedigree.
- **Agent evidence (same paper).** "multiple language model instances propose and
  debate their individual responses and reasoning processes over multiple rounds
  to arrive at a common final answer… significantly enhances mathematical and
  strategic reasoning… improves the factual validity… reducing fallacious
  answers and hallucinations." The evidence IS the LLM result.
- **Why it earns a place / distinct.** Distinct from peer review (#4, *asymmetric*
  — reviewer judges an author's artifact) and from consensus voting (#5,
  *independent aggregation* — votes cast without cross-influence, then tallied).
  Debate is *symmetric, iterative, convergent*: every agent sees the others' full
  reasoning and **revises its own answer over rounds**. Mutual revision-under-
  scrutiny is the check-and-balance, and neither #4 nor #5 has it.

### S2 · Contract Net Protocol
- **Source.** Reid G. Smith, "The Contract Net Protocol: High-Level Communication
  and Control in a Distributed Problem Solver," *IEEE Transactions on Computers*
  C-29(12):1104–1113, Dec. 1980. Among the most canonical mechanisms in
  multi-agent systems: announce → bid → award → (subcontract).
- **Agent evidence.** MAS-DecStream (arXiv:2608.12371) runs LLM agents through CNP
  and measures it: LLM-assisted multi-round CNP reduces latency violations to 3%,
  raises conflict-resolution rate to 0.91, improves utility up to 22%. **Honest
  caveat (weakest agent leg of the four):** the paper's own conclusion is that the
  multi-round *protocol* carries most of the gain, with the LLM adding value for
  qualitative/uncertain runtime context — the LLM enhances a protocol that wins,
  it is not the sole cause.
- **Why it earns a place / distinct.** A *market/auction* allocation mechanism:
  the allocation decision is decentralized to competitive bids from the performers
  themselves. Hierarchy (#1) assigns top-down; RACI (#9) labels responsibility
  statically; dispatch-and-continue (#10) is pull, not competitive bidding. The
  check-and-balance is that no manager unilaterally assigns — capability is
  revealed through bids.

### S3 · Blackboard architecture
- **Source.** Erman, Hayes-Roth, Lesser, Reddy, "The Hearsay-II
  Speech-Understanding System," *ACM Computing Surveys* 12(2), 1980; and Barbara
  Hayes-Roth, "A Blackboard Architecture for Control," *Artificial Intelligence*
  26(3), 1985. Founding MAS references. Agents (knowledge sources) coordinate
  *indirectly* through a shared, incrementally-accumulated workspace — no direct
  agent-to-agent messaging and no coordinator that must know each agent's
  expertise.
- **Agent evidence.** "LLM-Based Multi-Agent Blackboard System for Information
  Discovery in Data Science," arXiv:2510.01285 (2025): a central agent "posts
  requests to a shared blackboard" and "autonomous subordinate agents volunteer to
  respond based on their capabilities," removing the need "for a central
  coordinator to know each agent's expertise." Measured 13%–57% relative
  improvement in end-to-end success and up to 9% relative data-discovery F1 gain
  across KramaBench, DSBench, DA-Code.
- **Why it earns a place / distinct.** Indirect coordination via a single shared
  source-of-truth is in none of the ten. Its check-and-balance is architectural: a
  single authoritative shared state prevents agent-state divergence, contributions
  visible to all. This is Karant's own home turf — the shared-artifact discipline
  (`0061`, the ledger regime) is already a blackboard in spirit.

### S4 · SOP-structured assembly line
- **Source.** Sirui Hong et al., "MetaGPT: Meta Programming for a Multi-Agent
  Collaborative Framework," arXiv:2308.00352 (ICLR 2024, Oral): "MetaGPT encodes
  Standardized Operating Procedures (SOPs) into prompt sequences… allowing agents…
  to verify intermediate results and reduce errors," on "an assembly line
  paradigm." SOPs are a heavily established operations/quality construct (ISO,
  manufacturing); MetaGPT crystallizes porting them into agent teams.
- **Agent evidence (same paper).** With GPT-4, Pass@1 of 85.9% on HumanEval and
  87.7% on MBPP, ahead of GPT-4 alone and prior code LLMs. ChatDev (Qian et al.
  2023) is corroborating evidence for the same family.
- **Why it earns a place / distinct from RACI.** RACI (#9) is a static
  *responsibility* matrix (who owns what). SOP fixes a different axis: the
  *sequence of operations and the schema of the hand-off artifacts between
  stations*, each stage's output verified before the next consumes it. The
  check-and-balance is error-containment at each staged handoff. Also distinct
  from #10 (SOP is sequential staged handoff, not concurrent + homecoming).
  Karant's eleven-station line is arguably already an instance of this — which
  makes it worth naming so the catalog holds the pattern its own product embodies.

### Rejected (with the leg each fails)
- **Mixture-of-Agents** (Wang et al. 2024, arXiv:2406.04692, ICLR 2025; 65.1% on
  AlpacaEval 2.0). Real and measured, but a layered proposer/aggregator
  *capability-enhancement* architecture with no accountability relation — largely
  a re-label of ensemble aggregation. Fails "governance character + distinct."
- **Reflexion** (Shinn et al. 2023, NeurIPS 2023, arXiv:2303.11366; 91% Pass@1 on
  HumanEval). Crystallized and strong, but *single-agent* verbal self-
  reinforcement; where it becomes generator-critic it collapses into peer review
  (#4). Fails "team coordination pattern."
- **Stigmergy.** Correct principle with LLM instances, but not crystallized as its
  own standing-team mechanism the way its cousin Blackboard is — folds into S3.
  Fails "crystallized as its own mechanism / redundant with S3."
- **Orchestrator-worker / manager-agent** (Anthropic's multi-agent research
  system). An engineering blog, not a canonical mechanism, and mechanically it is
  dynamic hierarchical delegation — a re-label of chain of command (#1) plus
  fan-out. Fails "distinct + canonical source."

---

## Sources

Verified/fetched during the audit. arXiv is accepted where it is the canonical
paper for LLM-agent work; foundational human-side sources are books/journals.

**Pattern sources (Part 1)**
- Fayol, *Administration industrielle et générale* (1916); Weber, *Wirtschaft und
  Gesellschaft* (1922).
- COSO, *Internal Control — Integrated Framework* (1992, rev. 2013).
- Basel Committee: BCBS 96 (2003), BCBS 195 (2011) — https://www.bis.org/publ/bcbs96.pdf ,
  https://www.bis.org/publ/bcbs195.pdf ; four-eyes named rule = German KWG / EU CRD.
- Fagan, "Design and code inspections…," *IBM Systems Journal* 15(3):182–211
  (1976) — https://dl.acm.org/doi/10.1147/sj.153.0182 .
- Knight & Leveson, "An experimental evaluation of the assumption of independence
  in multiversion programming," *IEEE TSE* 12(1):96–109 (1986) —
  https://dl.acm.org/doi/10.1109/TSE.1986.6312924 (primary PDF did not render;
  99%-confidence wording corroborated across secondary refs, confirm before hard use).
- Condorcet, *Essai…* (1785); Quaker "sense of the meeting" — non-voting method
  (miscite flag for pattern 5).
- Lave & Wenger, *Situated Learning: Legitimate Peripheral Participation*
  (Cambridge UP, 1991).
- Ishikawa, *What Is Total Quality Control? The Japanese Way* (1985); JUSE QC
  Circle Headquarters (1962) — https://www.juse.jp/ishikawa/e/man/Ch10_Ver2_150717.pdf .
- UFMCS Fort Leavenworth (est. 2004) — https://usacac.army.mil/organizations/ufmcs-red-teaming/about-us .
- PMI PMBOK — Responsibility Assignment Matrix / RACI.
- Ward, Liker, Cristiano, Sobek, "The Second Toyota Paradox," *MIT Sloan
  Management Review* (1995) — https://sloanreview.mit.edu/article/the-second-toyota-paradox-how-delaying-decisions-can-make-better-cars-faster/ ;
  U.S. Army FM 3-98 (reconnaissance pull).

**Agent/LLM evidence**
- Perez et al., "Red Teaming Language Models with Language Models," EMNLP 2022 —
  https://arxiv.org/abs/2202.03286 .
- Wang et al., "Self-Consistency Improves Chain-of-Thought Reasoning" (2022) —
  https://arxiv.org/abs/2203.11171 .
- "LLM Critics Help Catch LLM Bugs" (CriticGPT, 2024) — https://arxiv.org/abs/2407.00215 .
- Du, Li, Torralba, Tenenbaum, Mordatch, "Improving Factuality and Reasoning…
  through Multiagent Debate" (2023, ICML 2024) — https://arxiv.org/abs/2305.14325 .
- Smith, "The Contract Net Protocol…," *IEEE Trans. Computers* C-29(12) (1980) —
  https://dl.acm.org/doi/10.1109/TC.1980.1675516 ; MAS-DecStream (LLM CNP) —
  https://arxiv.org/html/2608.12371 .
- Erman/Hayes-Roth/Lesser/Reddy, Hearsay-II (1980); Hayes-Roth, "A Blackboard
  Architecture for Control," *AI* 26(3) (1985); LLM blackboard —
  https://arxiv.org/abs/2510.01285 .
- Hong et al., "MetaGPT" (2023, ICLR 2024) — https://arxiv.org/abs/2308.00352 ;
  Qian et al., ChatDev (2023).
- Rejected: Wang et al. MoA — https://arxiv.org/abs/2406.04692 ; Shinn et al.
  Reflexion — https://arxiv.org/abs/2303.11366 .
- LLM-ensemble correlated-error floor (independence-premise break) —
  corroborating the catalog's same-model caveat.

---

*Written 2026-09-03 on `anak_dev_ui`. A **record** by the age test — dated
readings of named sources against the existing catalog; what would make it
untrue is a source misquoted or a verdict misjudged, not the repo moving. Nothing
here is adopted: the catalog file is unchanged, and every promotion, correction
(the Quaker miscite, the four-eyes citation tightening, the four shortlist
additions) is the sponsor's gate to rule on.*

**Applied 2026-09-03 (Anak approved):** four changes landed in the catalog — the
Quaker miscite corrected (pattern 5, Condorcet + self-consistency kept), the
four-eyes citation tightened to KWG/EU CRD vs Basel (pattern 3), and S1
(Multiagent debate) and S4 (SOP assembly line) added as patterns 11 and 12 with
the same-model-correlation caveat; S2 (Contract Net) and S3 (blackboard) held.
