# RECON-PULL — leaderboards that motivate, and whether a chain earns its keep

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

**For** Anak · **Date** 2026-09-04 · **Kind** territory scan of outside
evidence. Record, not rule. Nothing here was tested on our community; every
claim carries its own evidence grade.

**Situation.** ~7 people each drive their own seat (a harness session) —
colleagues and clients, mixed Thai/Western, very small and high-trust. Anak is
building a **leaderboard** (turns, tokens, cost spend) to make active members
feel seen. Stated end goal: **rewards proportional to effort/impact — someone
who contributes more impact to the codebase gains more reward** — and the open
question is whether **blockchain governance** is evidence-backed for that.
Live relationship context: Robert Grant's DAO/proportional-reward vision is
recorded in `docs/outreach/robert/mastermind-pack.md` §3.

**Evidence grades used below**
`RESEARCH` — peer-reviewed or arXiv paper · `PRIMARY` — the system's own
published words (site, forum post, docs) · `PRACTITIONER` — named, experienced
practitioner writing from experience · `WEAK` — vendor blog or secondary
summary, used only where nothing better exists and marked as such.

All URLs accessed **2026-09-04**.

---

# QUESTION 1 — What metrics motivate, and which backfire

## 1.1 Leaderboards: the finding is conditional, not "leaderboards are bad"

The literature does **not** say leaderboards demotivate. It says **absolute
public rank demotivates the people not near the top**, and that the specific
design choice — absolute vs relative, rank vs personal-best — is what flips the
sign.

- **Macro/absolute leaderboards accumulate failure for the bottom.** A JMIR
  Serious Games development study on leaderboard design principles reports that
  an overall ranking harms lower performers by producing repeated perceptions of
  failure, while only mid-to-upper ranks experience success; **relative**
  leaderboards (showing only a local window of near neighbours) let a low-ranked
  person aim at an attainable goal instead of an unreachable top
  ([JMIR / PMC8097522](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8097522/)).
  `RESEARCH`
- **Position determines the sign of the effect, and it is not monotonic.** A
  study of leaderboard position in fully online learning found that **relative**
  leaderboards produced *similar intrinsic motivation across all positions*,
  whereas absolute ones did not
  ([Computers & Education, S0360131521001743](https://www.sciencedirect.com/science/article/abs/pii/S0360131521001743)).
  `RESEARCH`
- **Being at the top is its own failure mode.** The same literature reports
  high-ranked participants adopting complacent behaviour — choosing easy routes
  to *defend* position rather than doing the work
  ([Computers & Education, ibid.](https://www.sciencedirect.com/science/article/abs/pii/S0360131521001743);
  corroborated in
  [Internet Research 33(7)](https://www.emerald.com/intr/article/33/7/1/178330/How-leaderboard-positions-shape-our-motivation-the)).
  `RESEARCH` **This matters here specifically**: Anak will be at the top of a
  turns/tokens board by construction, and the board will therefore be teaching
  the wrong lesson at both ends at once.
- **Competence frustration is the mediator.** The Internet Research study of a
  gamified crowdsourcing task frames it as competence *satisfaction* vs
  competence *frustration* — the leaderboard motivates only where it can be read
  as evidence of growing competence
  ([Emerald, Internet Research 33(7), 2023](https://www.emerald.com/intr/article/33/7/1/178330/How-leaderboard-positions-shape-our-motivation-the)).
  `RESEARCH`
- **Rank comparison has a measurable psychological cost.** In a leaderboard-only
  condition, **31.3%** of participants reported negative psychological effects
  from rank comparison and **43.8%** engaged in upward comparison that amplified
  inadequacy
  ([Education and Information Technologies, 2022 — via the survey in](https://www.researchgate.net/publication/392798239_How_different_gamified_leaderboards_affect_individual_students'_learning_engagement_strategies_performance_and_perceptions_in_online_classes)).
  `RESEARCH` (numbers reported second-hand through the survey; treat the exact
  percentages as indicative rather than quoted from the primary PDF)
- **Stress is measurable from position alone.** An experimental study on
  leaderboard positions and stress found position effects on stress independent
  of task difficulty
  ([Sustainability 13(12):6608, MDPI](https://www.mdpi.com/2071-1050/13/12/6608)).
  `RESEARCH`

**The design conclusion the evidence actually supports:** *relative window +
personal-best framing motivates; absolute public rank across a small named group
does not.* At n≈7 an "absolute" and a "relative" board are nearly the same
object — which is exactly why the framing has to do the work instead.

## 1.2 Goodhart in practice — the named cases

> "When a measure becomes a target, it ceases to be a good measure."
> — Charles Goodhart, 1975.

- **Lines of code.** The canonical documented case: teams rewarded on LOC wrote
  verbose code and copy-pasted to inflate the count. LOC rewards verbosity and
  penalises leverage — a deletion that removes a bug scores negative
  ([Hillel Wayne, *Goodhart's Law in Software Engineering*](https://buttondown.com/hillelwayne/archive/goodharts-law-in-software-engineering/)).
  `PRACTITIONER`
- **Commits and PRs.** Where git analytics feed individual performance review,
  the documented gaming is artificial PR splitting and story-point inflation
  ([Keypup](https://www.keypup.io/blog/goodharts-law-in-action-why-your-dev-metrics-are-being-gamed-and-how-to-fix-it/)).
  `WEAK` (vendor blog; the behaviour is widely attested but this source sells
  the tool)
- **Bug-ticket counts.** Target of "close 100 bugs this month" produces tickets
  closed unresolved and single bugs split into several. `WEAK`, same source.
- **Stack Overflow reputation — the strongest peer-reviewed case.** A study of
  **1,697 posts** from meta Stack Exchange identified **four distinct types of
  reputation-fraud scenario**, including **voting rings** that reciprocally
  upvote; **60–80%** of users flagged suspicious by detection had reputation
  reduced by the platform
  ([Mazloomzadeh & Uddin, arXiv:2111.07101](https://arxiv.org/abs/2111.07101)).
  `RESEARCH` This is the closest analogue to a contribution score with money
  behind it, and it was gamed **hard** and needed an ML detector plus human
  review to police.
- **GitHub contribution graph.** A shadow industry of streak-maintenance apps
  and auto-commit bots exists purely to keep squares green; the graph measures
  neither productivity nor skill; and the people best able to fake it are the
  ones who understand git best
  ([clairecodes, *What a green GitHub graph doesn't show*](https://www.clairecodes.com/blog/2018-10-12-what-a-green-github-graph-doesnt-show/);
  [GitHub community discussion #170848 on automating commits](https://github.com/orgs/community/discussions/170848)).
  `PRACTITIONER` + `PRIMARY`

**Direct read-across to Anak's three proposed metrics.** *Turns*, *tokens* and
*cost spend* are all **volume** metrics of exactly the LOC/commit family. Each
is trivially gameable by a person who wants to look active — a chattier prompt
style, a longer context, a more expensive model. Worse, **two of the three
reward spending Anak's own money**, which is a perverse incentive with a real
invoice attached. If a leaderboard makes token spend a status good, spend goes
up and nothing else does.

## 1.3 What correlates with value, not volume

- **DORA is explicitly not for individuals.** The four keys (deployment
  frequency, lead time, change-failure rate, time to restore) are **team- and
  organisation-level**; applying them to individuals is called out as producing
  perverse incentives and distorted behaviour, and DORA's own scope excludes
  "the amount and quality of individual work"
  ([Atlassian's DORA guide](https://www.atlassian.com/devops/frameworks/dora-metrics);
  [Datadog](https://www.datadoghq.com/knowledge-center/dora-metrics/)).
  `WEAK`–`PRACTITIONER` (both are vendor knowledge-base pages restating the DORA
  research programme; the underlying position is Forsgren/Humble/Kim's
  *Accelerate*)
- **SPACE exists because one number cannot do this.** Forsgren, Storey et al.
  (2021) define five dimensions — **S**atisfaction and well-being,
  **P**erformance, **A**ctivity, **C**ommunication and collaboration,
  **E**fficiency and flow — and the framework's stated purpose is that
  productivity **cannot** be captured by a single metric or dimension, and that
  activity metrics in isolation mislead
  ([*The SPACE of Developer Productivity*, ACM Queue / research record](https://www.researchgate.net/publication/349868268_The_SPACE_of_Developer_Productivity_There's_more_to_it_than_you_think)).
  `RESEARCH` Note that "A" is Activity — SPACE does not forbid counting; it
  forbids counting **alone**.
- **The strongest published position against individual measurement.** Kent Beck
  and Gergely Orosz's two-part response to McKinsey's "Yes, you can measure
  software developer productivity" argues the framework is **"wrong-headed and
  certain to backfire"**, will "do far more harm than good", and could take
  years to undo the damage to engineering culture
  ([Pragmatic Engineer, part 1](https://newsletter.pragmaticengineer.com/p/measuring-developer-productivity);
  [part 2](https://newsletter.pragmaticengineer.com/p/measuring-developer-productivity-part-2);
  [Kent Beck's newsletter](https://newsletter.kentbeck.com/p/measuring-developer-productivity)).
  `PRACTITIONER` — and about as authoritative as `PRACTITIONER` gets: Beck has
  40 years and Orosz 15 including 5 managing teams.

**The synthesis is uncomfortable and worth stating plainly.** The best-evidenced
position in the field is that *individual* developer productivity measurement is
harmful. Anak's leaderboard is, structurally, individual productivity
measurement. The way out is **not** to find a cleverer individual metric — it is
to change what the board is *for*: from **ranking people** to **surfacing
artefacts and making people visible to each other**. A board that says "Kob
shipped the Yuanta workflow map" is not a productivity metric; a board that says
"Kob: 412 turns" is.

## 1.4 The Thai/cultural layer — and it is load-bearing

Cross-referencing `docs/record/recon-community-activation-2026-0904.md` §(c),
which established from `RESEARCH` sources that *kreng jai* and high power
distance produce documented reluctance to speak or question in front of an
authority figure; that Thai learners describe **"silent participation"** as
attentive engagement expressed as deliberate quietness to maintain harmony and
avoid negative judgement; and that **a public act costs a Thai member more than
a Western one, and costs more still when the founder is the one prompting it**
([Journal of Education and Training Studies](https://files.eric.ed.gov/fulltext/EJ1111356.pdf);
["We Participate, Silently"](https://www.researchgate.net/publication/352815289);
["Hierarchy, Kreng Jai and Feedback"](https://www.researchgate.net/publication/345991467)).

**Three consequences the evidence supports for a leaderboard, stated as
inference — no study measured a Thai engineering leaderboard specifically, so
these are reasoned from the cited findings, not read off them:**

1. **A public board that ranks colleagues against their boss's own usage is the
   worst case this literature describes.** It makes the power gradient numeric
   and permanent. Anak is at the top by construction; the gap is not a challenge
   to close, it is a fact about the hierarchy, rendered weekly. The competence-
   frustration mechanism (§1.1) and the kreng-jai face mechanism point the same
   way here.
2. **Low position is itself a face cost, not just a motivation cost.** In a
   context where being seen to underperform in front of an authority figure risks
   the authority's face as well as one's own, a bottom position is not a neutral
   data point. The predicted response is **withdrawal**, which is
   indistinguishable from the inactivity the board was built to cure.
3. **The mitigation is the same one §(c) already recommended for questions:
   private over public.** A **private** personal dashboard ("your own last four
   weeks") carries none of this cost. A **public** board carries all of it. And a
   public board that names *artefacts* rather than *ranks* carries most of the
   benefit with little of the cost — it makes someone visible without making
   someone else last.

**Exclude the founder's own row from any public board.** That single change
removes the numeric power gradient and costs nothing.

## 1.5 Candidate metrics for THIS situation

Ten candidates, each marked **motivating / neutral / risky**.

| # | Metric | Verdict | Why |
|---|---|---|---|
| 1 | **Turns this week** | **risky** | Pure volume, LOC-family. Gameable by chattier prompting; rewards talking to the harness over using it. Rankable, so it inherits every §1.1 failure. Fine as a *private* personal-best line; bad as a public rank |
| 2 | **Tokens consumed** | **risky** | Same as #1 **plus** it rewards spending Anak's money. A status good attached to an invoice is a perverse incentive with a bill |
| 3 | **Cost spend (USD)** | **risky** | Worst of the three. Ranking by spend means the winner is whoever cost the most. Show it privately for *budget awareness*; never rank it |
| 4 | **Artefacts landed** (a workflow mapped, a doc shipped, a run completed, a PR merged) | **motivating** | Closest available proxy for value rather than volume, and it is *nameable* — "Kob mapped the Yuanta HFT line" reads as recognition, not as a score. Weakly gameable (trivial artefacts) but the group is small enough that a trivial artefact is visible as one |
| 5 | **First-time-this-week actions** (first run, first workflow, first MCP connection) | **motivating** | Rewards *breadth of the harness explored*, which is what Anak actually wants and which cannot be farmed — you can only do a first once. Naturally kind to newcomers: a new seat can top this board on day one |
| 6 | **Personal best / own trend** ("your busiest week yet", "3 weeks running") | **motivating** | Directly what §1.1 says works: absolute self-comparison, no rank, no bottom. Also the only design where **everyone can be winning simultaneously**, which suits a 7-person high-trust group |
| 7 | **Streak / consecutive active weeks** | **neutral** | Motivating for habit, and the GitHub green-squares case (§1.2) is exactly the documented failure mode — bots and midnight token-burns to defend a streak. Safe only if a streak is *reported to the person* and never ranked, and only if breaking one costs nothing visible |
| 8 | **Helped-someone-else count** (answered a question, reviewed a run, unblocked a seat) | **motivating** | Rewards the collaboration dimension SPACE's "C" names, and it is the behaviour a small community most needs. Caveat: Stack Overflow's voting rings (§1.2) are precisely the reciprocal-credit attack on this metric — at n=7 mutual back-scratching is trivially easy and trivially visible, so it survives here and would **not** survive at n=200 |
| 9 | **Seat uptime / days the session ran** | **neutral** | Cheap to compute, weakly informative, boring to game and boring to win. Harmless context on a private dashboard; nothing to say publicly |
| 10 | **Self-reported "what I got done"** (one line, weekly) | **motivating** | Not a metric at all, which is the point — it is un-Goodhartable because there is no number, and it produces exactly the *artefact record* a later proportional-reward layer would need. It is also the **lowest-cost rung** for a kreng-jai member: written, private-ish, one line, no ranking |

**Composite advice.** Build the board out of **4, 5, 6 and 10**, keep **1, 2, 3**
on a *private* per-person page for budget awareness, and put **7** in the
person's own view only. Do not rank anyone against anyone.

---

# QUESTION 2 — Is there evidence for blockchain/DAO governance of contribution rewards?

## 2.1 The systems, and whether they are still alive

Checked 2026-09-04. **Two of the seven named are dead or partly dead**, which is
itself the most useful finding in this section.

### Coordinape — **SUNSET** (dead)

Peer-allocation: each circle member gets GIVE tokens and distributes them to
peers; the distribution decides the payout split. It was adopted quickly and
widely — Gitcoin, Bankless, Olympus, Index Coop.

Its own homepage now reads **"The app is now sunset"** and describes the project
in the past tense — *"We made DAOs thrive from 2021–2025"* — with a timeline
entry "The Coordinape app closes. The contracts are wound down." What persists is
"the record — attestations onchain that can't be erased", plus CoDAO holding the
IP and history ([coordinape.com](https://coordinape.com/), accessed 2026-09-04).
`PRIMARY`

**Read this carefully.** The single most-cited "reward contributors
proportionally, on-chain, without a boss" product **shut down**, and what it
says survived is *the ledger*, not the mechanism. That is the whole argument of
this document in one sentence.

### SourceCred — **organisation wound down 2022**; algorithm open source

Graph-based: contributions (GitHub, Discourse, Discord) flow "Cred" through a
PageRank-style graph, and Cred converts to "Grain" payouts. The organisation
wound down in 2022 — its own governance forum carries "Proposal: Organizational
Wind Down Pay", allocating **$30,150** of retroactive March 2022 compensation to
**12 contributors** who had gone ~6 weeks unpaid, with Grain sales concluding
**1 May 2022** and a wind-down town hall **9 May 2022**
([discourse.sourcecred.io](https://discourse.sourcecred.io/t/proposal-organizational-wind-down-pay/1391)).
`PRIMARY`

**The honest post-mortem exists and it is good.** Ellie Rennie's ethnography of
the CredSperiment reports: for **GitHub** contributions the algorithm was
"relatively unproblematic"; things "started to go awry" once Discourse and
Discord plugins tried to reward *other* forms of contribution, requiring people
to post into `#props` and `#didathing` so the algorithm could see emoji
reactions; the components intended to mitigate this were never finished; and —
decisively — **managing the reward system consumed resources that were supposed
to go into the product**, inverting the original promise that rewards would be
automated in the background
([Rennie, *An ethnography of SourceCred's CredSperiment*](https://ellierennie.medium.com/an-ethnography-of-sourcecreds-credsperiment-396a81efe355)).
`RESEARCH` (ethnographic, by an academic researcher)

That last point is the strongest single argument against building this at n=7:
**the measurement apparatus ate the thing it was measuring.**

### Gitcoin / quadratic funding — **protocol alive, software unit shut**

QF matches many-small-donations more than few-large ones, approximating
"breadth of support = value". Gitcoin **wound down Grants Stack and the Grants
Labs business unit by end of May 2025**, citing lack of profitability, and
sunset the Allo Protocol; Gitcoin itself was acquired by Holonym in Feb 2025
([Gitcoin's own announcement, X, Apr 2025](https://x.com/gitcoin/status/1915778356815016277);
[The Block](https://www.theblock.co/post/352055/ethereum-public-goods-funding-protocol-gitcoin-winding-down-its-software-division)).
`PRIMARY` + `PRACTITIONER`

**Sybil resistance is an unsolved arms race, published in the open.** QF is
attacked by sybils (many fake accounts) and by collusion (splitting grants,
coordinated donations) — and because QF *disproportionately rewards number of
donors over size of donation*, both attacks pay well. Defences deployed: a
BlockScience ML sybil detector retuned each round with human evaluators in the
loop; a "pairwise" algorithm that discounts matching between highly correlated
donors; Gitcoin Passport verifiable-credential stamps; MACI for cryptographic
privacy; and a flag-the-briber reporting route (**~35 flags in round 8**)
([BlockScience, *How to Attack and Defend Quadratic Funding*](https://blog.block.science/how-to-attack-and-defend-quadratic-funding/);
[Gitcoin Grants Round 11 Anti-Fraud Evaluation & Results](https://blog.block.science/gitcoin-grants-round-11-anti-fraud-evaluation-results/)).
`PRACTITIONER` / `PRIMARY`

Note what that defence stack *is*: **machine learning plus human reviewers**.
The chain settled payments; humans decided who was real.

### Optimism RetroPGF (Retro Funding) — **alive, the biggest one**

Pays retroactively for demonstrated impact. Four rounds completed, **>$100M**
allocated, **$1.3B** reserved. Round 4's public dataset: **108 badgeholders
allocating 8 million tokens across 229 projects**; votes were published after
close specifically to reduce social pressure during voting. Mechanisms have
changed round to round — quadratic, mean, and median voting have all been used
([Marmolejo et al., *A Social Choice Analysis of Optimism's Retroactive Project
Funding*, arXiv:2508.16285](https://arxiv.org/html/2508.16285);
[*Evaluating Voting Design Vulnerabilities for Retroactive Funding*,
arXiv:2505.16068](https://arxiv.org/html/2505.16068)). `RESEARCH`

**Be careful what you take from this.** The social-choice paper identifies
limitations in the current election system but does **not** supply numbers on
badgeholder concentration or agreement — its results are largely **simulated**
(Mallows' model), with Round 4 as the only real dataset. So "RetroPGF works" is
**not** an established finding; "RetroPGF is large, iterated four times, and
still changing its voting mechanism every round" is.

And the founding critique is Vitalik's own: **"it's easier to agree on what was
useful than what will be useful"** — but he also called measuring impact "an
incredibly complicated problem" and said "I don't claim to have very good
solutions", with Floersch adding that governance design for the results oracle
is among the harder problems
([Protocol Labs transcript, Funding the Commons](https://www.protocol.ai/blog/transcription-vitalik-buterin-funding-the-commons/)).
`PRIMARY`

### Protocol Guild — **alive, and the one that works**

Funds ~190 Ethereum L1 core contributors; **>$100M** distributed. Allocation is
**time-weighted, not impact-weighted**: `time_weight = SQRT((start_date −
months_inactive) × full_or_part_time)`, normalised to a percentage split,
updated on-chain quarterly, donations vesting over 4 years
([protocol-guild.readthedocs.io — membership](https://protocol-guild.readthedocs.io/en/latest/01-membership.html);
[Splits, *Protocol Guild funds Ethereum core developers*](https://splits.org/blog/protocol-guild/)).
`PRIMARY`

**This is the most important comparison in the document.** The *successful*,
still-running, largest-by-longevity proportional-reward system **does not try to
measure impact at all.** It measures **time on the job**, square-rooted to
compress the range, with membership decided by humans who know who is doing the
work. The chain does splitting and vesting — bookkeeping — and nothing else.

### Drips — **alive**

Streams funds through a Drip List (up to 200 recipients with percentage shares),
splitting monthly, and lets maintainers forward a share upstream to their own
dependencies. Recent "Wave" sprints: **$255K across 4 Stellar Waves, Jan–Apr
2026** ($60K + $60K + $60K + $75K), with **782 contributors** in the latest
wave; the top of the leaderboard takes a few percent (single-digit-thousand
USDC) and the long tail earns **under $100**
([drips.network](https://www.drips.network/);
[Drips Wave programs](https://www.drips.network/wave)). `PRIMARY` (Wave figures
partly via [gigs.sh](https://gigs.sh/p/drips-wave), `WEAK`)

**The distribution is the lesson.** 782 contributors sharing $75K means almost
everyone earns pocket change. Proportional reward over a large contributor set
does not produce meaningful income for the long tail; it produces a very long
list of very small payments. At n=7 that inverts — the shares are large enough
to matter, and therefore large enough to fight about.

### Colony — **operating, low signal**

Reputation-based, non-transferable: reputation is earned by contribution and
**decays** over time, and weights voting. On Gnosis Chain; v3 added ZK proofs
for porting verified contribution history between colonies. Adoption is
described as small-to-medium DAOs, and **no case studies with outcome data are
publicly documented as of 2026**
([blog.colony.io on reputation-based voting](https://blog.colony.io/what-is-reputation-based-voting-governance-in-daos/)).
`WEAK` — this is the vendor's own blog, and the absence of independent outcome
data is itself the finding.

The **decay** idea is worth stealing without any chain: reputation that fades
unless renewed means the board reflects *now*, not *2024*.

## 2.2 The critiques, taken seriously

- **Voter apathy is empirically severe.** Reviews of DAO governance find average
  participation around **10% or less of token holders** on significant
  decisions, with turnout as low as **1.77%** measured in some DAOs
  ([*DAO Governance: Voting Power, Participation, and Controversy — A Review and
  an Empirical Analysis*, ACM DLT](https://dl.acm.org/doi/10.1145/3777416);
  [*Analyzing voting power in decentralized governance: Who controls DAOs?*,
  ScienceDirect](https://www.sciencedirect.com/science/article/pii/S2096720924000216)).
  `RESEARCH`
- **Concentration is the norm, not the exception.** In many DAOs **fewer than
  ten actors hold over half the voting power**; token-weighted voting produces
  de facto plutocracy, and the futility of voting against whales feeds the
  apathy above — a self-reinforcing loop
  ([ScienceDirect, ibid.](https://www.sciencedirect.com/science/article/pii/S2096720924000216);
  [*Fairness in Token Delegation*, arXiv:2510.05830](https://arxiv.org/pdf/2510.05830)).
  `RESEARCH`
- **Anti-plutocratic governance may be structurally impossible.** *Concave is
  the New Linear: The Impossibility of Anti-Plutocratic DAO Governance*
  ([arXiv:2605.18990](https://arxiv.org/html/2605.18990v1)) argues the class of
  concave voting-weight functions (quadratic voting among them) cannot escape
  plutocracy without an identity layer. `RESEARCH`
- **Sybil resistance is the identity problem wearing a hat.** Every mechanism
  above that tries to be permissionless imports a sybil problem and solves it
  with… humans and ML (Gitcoin, §2.1), or by not being permissionless at all
  (Protocol Guild's human membership committee; RetroPGF's 108 hand-picked
  badgeholders). See also
  [*Graph Deep Learning on Anonymous Voting Networks to Identify Sybils*,
  arXiv:2311.17929](https://arxiv.org/pdf/2311.17929). `RESEARCH`
- **"Measuring impact is the hard part; the chain is the easy part."** This is
  not a slogan — it is what the primary sources say when you line them up.
  Vitalik: measuring impact is "incredibly complicated", no good solutions
  claimed. SourceCred: the algorithm worked on GitHub, broke on everything else,
  and running it ate the team. Coordinape: shut down; the ledger survived, the
  mechanism did not. Protocol Guild: succeeds **by declining to measure impact**.
  Gitcoin: the chain settled, humans adjudicated.

## 2.3 The decisive question — 7 people, high trust

**Does a blockchain add anything a spreadsheet and a trusted human cannot do,
for a 7-person high-trust team? No.**

A chain buys exactly four things, and it is worth being specific about which:

1. **Trustless settlement** — payment without a trusted payer. Anak *is* the
   trusted payer and pays the vendor bills already.
2. **Tamper-evident record** — nobody can rewrite history. Anak already has
   this: `git` is a hash-chained, tamper-evident log, and
   `docs/record/poke-ledger.jsonl` and `gaps.jsonl` are append-only ledgers
   inside it. The property is already held; the chain would only *publish* it.
3. **Credible exit / portability** — a contributor can leave and take their
   claim. This is the one thing a spreadsheet genuinely cannot do, and at n=7
   with colleagues and clients, exit is a conversation, not a protocol.
4. **Governance without a decider** — decisions when no one is trusted to
   decide. There is a decider. He is the one asking the question.

Against that, a chain adds: key management for seven non-crypto people (some
Thai, some clients), tax and legal exposure on token issuance in two or more
jurisdictions, an oracle problem for "impact" that the best-funded attempts in
the field have not solved, and — per SourceCred's own ethnography — **an
administrative load that competes with the product**.

**The honest threshold — where on-chain starts to earn its complexity.** All
four should hold, not one:

| Dimension | Threshold | Anak today |
|---|---|---|
| **Group size** | ~50+ contributors, where no one person can hold who-did-what in their head | **7** |
| **Trust** | Contributors who do *not* all know and trust the payer — strangers, pseudonyms, adversaries | **high trust, all known** |
| **Value at stake** | Enough per-person that disputes are worth formalising — Protocol Guild's ~$500K/head over years, not Drips' sub-$100 long tail | **not yet defined** |
| **Exit / portability** | Contributors need to carry a verifiable claim to a place Anak does not control | **no such need** |

**What would change the answer**: the community crossing ~50 active
contributors *who do not all know each other*; or Karant taking outside money
where an auditable, non-repudiable split matters to a third party; or Robert's
funnel actually producing pseudonymous contributors from the mastermind cohorts
who need portable proof of what they built. Any one of those makes item 3 real;
two of them make the whole thing real.

## 2.4 What to build instead, so the option is preserved

The measurement is the asset. **Every dead system above left a ledger behind and
lost the mechanism** — so build the ledger, in the format that survives.

- **An append-only contribution ledger, in the repo.** One JSONL line per
  contribution event: `{ts, seat, actor, kind, artefact, ref, note, weight?}`.
  Anak already runs this exact pattern twice (`poke-ledger.jsonl`,
  `gaps.jsonl`), so the shape is proven in-house and the tooling exists.
- **Store the human judgement, not just the counter.** Because impact is the
  unsolved half, the ledger's most valuable field is the one a person wrote:
  what this was and why it mattered. Metric #10 from §1.5 feeds this directly.
- **Content-address it.** Every line committed to git is already inside a hash
  chain. Periodically writing the tree hash somewhere public (or simply signing
  the commits) gets ~90% of "tamper-evident" for ~0% of the chain complexity —
  and a later on-chain attestation can anchor those same hashes **without
  redoing a single measurement**.
- **Decide weights out loud, in a document, versioned.** SourceCred's failure was
  that weights were contested and there was no legitimate way to steer them. A
  markdown file with a changelog beats an algorithm nobody can argue with.
- **Copy Protocol Guild's shape, not its stack.** Time-weighted (or
  artefact-weighted) shares, square-rooted to compress the range, membership
  decided by a human who knows the work, reviewed quarterly. That is a
  spreadsheet. It has distributed $100M+ in its on-chain form; the allocation
  logic fits in one line.
- **Copy Colony's decay, not its chain.** Weight recent contribution over old.
- **Preserve the option explicitly.** Anything that later wants to be on-chain
  needs: stable per-person identifiers, timestamped events, immutable history,
  and public weights. A JSONL file in git has all four.

---

# (a) Recommended leaderboard design for THIS group

**Name it wrong on purpose.** Not a leaderboard — a **"what happened this week"**
board. The word "leaderboard" imports the ranking frame the evidence warns
about; the artefact does not have to.

**Show, publicly (in the Discord / a shared page):**

- **Artefacts landed**, named, with the person named — "Kob mapped the Yuanta HFT
  line", "P'Tar shipped the three BDMS exports". Unordered or ordered by *time*,
  never by count.
- **Firsts this week** — anyone's first run, first workflow, first MCP
  connection. A new seat can appear here on day one.
- **One line each, self-written**, from anyone who wants to write one.
- **Community totals** — "the seven of us ran 1,240 turns this week" — so effort
  is visible in aggregate without anyone being last.

**Show, privately (each person's own page only):**

- Their **own** turns / tokens / spend, with **their own** trend and personal
  best.
- Their **own** streak. Breaking it is visible to nobody.

**Never show:**

- **Ranked columns of people.** No 1st/2nd/7th, no implicit order by number.
- **Anak's own row on any public surface.** He tops every volume metric by
  construction, and §1.4 says that gradient is the specific harm.
- **Cost spend, ranked, ever.** Ranking spend rewards spending.
- **A "bottom" of anything.** No "least active", no red, no absence highlighted.
  In a kreng-jai context, being seen at the bottom in front of the founder
  predicts withdrawal, not effort.

**Framing rules:**

- Second person and past tense — "you ran your busiest week yet" — not
  comparative.
- Everyone can be winning at once. That is a feature, not a weak design.
- Recognition is **specific and named**: §1.4 and the prior recon both point at
  *specific + addressed to one named person*.
- **Opt-in for the public half.** A member who does not want to appear should be
  able to say so without explaining, which is precisely the affordance a
  kreng-jai member needs and will not ask for.
- Ship it **as Anak's weekly note first**, hand-written, before automating. If
  the hand-written version does not land, the automated one will not either —
  and the hand-written one costs nothing to stop.

# (b) The blockchain verdict — five lines

1. **Not yet, and not close.** For 7 known, trusted people the chain solves a
   problem you do not have; the problem you *do* have — measuring impact — is the
   part no on-chain system has solved.
2. **The field's own scoreboard says so.** Coordinape is **sunset**; SourceCred's
   org **wound down in 2022** and its ethnographer's verdict is that running the
   reward system ate the product; Gitcoin shut Grants Labs in **May 2025**.
3. **The one that works avoids the hard problem.** Protocol Guild has moved
   **>$100M** to ~190 people using **time-weighted shares** and a human
   membership decision — it does not measure impact at all.
4. **The threshold is four-part and you meet none of it:** ~50+ contributors ·
   who do not all trust one payer · with per-person stakes worth formalising ·
   and a real need for portable exit.
5. **Build the ledger instead.** Append-only JSONL in git — the pattern
   `poke-ledger.jsonl` already proves — is tamper-evident today and can be
   attested on-chain later **without redoing the measurement**. Every dead system
   above left its ledger behind; that is the part worth having.

# (c) The three-rung ladder

### Rung 1 — **See the work** (now)

*What:* the "what happened this week" board of §(a) — public artefacts and firsts,
private volume metrics, no ranks, founder excluded from the public half. Ship it
hand-written by Anak for 4 weeks before writing any code.

*Proof to climb:* **four consecutive weekly notes published**, and **at least
half the seats appear in the public half at least once** without Anak having to
ask them privately first. If people only appear when prompted, the board is not
working and rung 2 will make it worse.

*Risk if climbed early:* none — this rung is reversible and costs a person's
weekly attention.

### Rung 2 — **Record the work** (once rung 1 holds)

*What:* the append-only contribution ledger — `docs/record/contribution-ledger.jsonl`
or the equivalent — one line per contribution event, with the human "why it
mattered" field, weights declared in a versioned markdown file, signed commits.
The board of rung 1 is then *derived from* the ledger rather than typed.

*Proof to climb:* **eight+ weeks of ledger with no gaps**; the derived board
matches what a human would have written unaided; **the weights document has
survived at least one real disagreement** and been amended out loud; and the
ledger reconstructs a month nobody remembers correctly. That last test is the
one that matters — SourceCred's failure was a measurement nobody could steer.

*Risk if climbed early:* moderate — a ledger with contested weights and no
legitimate amendment path is exactly the SourceCred failure, and it will make
people feel *scored* rather than *seen*.

### Rung 3 — **Reward the work** (only if the thresholds move)

*What:* proportional payout, **off-chain first** — a Protocol-Guild-shaped split
(time- or artefact-weighted, square-rooted, human membership decision, quarterly
review), paid by ordinary means. On-chain **only** if §2.3's four-part threshold
is met, and then only as settlement over a ledger that already exists.

*Proof to climb:* **a real pot of money exists** and its size per person is worth
formalising; the rung-2 ledger has run **two full quarters**; a **dry-run split
was computed and shown to every contributor, who each agreed it was fair
before any money moved**; and — for the on-chain step specifically — at least
two of {50+ contributors, contributors who do not all trust the payer, a
third party who needs the split auditable, a real portability need} now hold.

*Risk if climbed early:* highest of the three, and it is not recoverable. Money
attached to a metric converts every §1.2 gaming case from theoretical to paid.
A group of seven colleagues who fall out over a payout formula does not go back
to being seven colleagues.

---

**Sources are linked inline; all accessed 2026-09-04.** Where a claim rests on a
vendor blog or a second-hand summary it is marked `WEAK` at the point of use.
The three inferences in §1.4 are marked as inferences: no study in this pull
measured a Thai engineering team's leaderboard, and that gap should be treated as
a real one rather than papered over.
