# R&D budget recon — 2026-09-20

**Question**: how organisations structure budgets; where an R&D budget sits
inside that structure; and how R&D spend is judged worthwhile after the fact.
Asked because Karant runs as *a company as an agent* — an always-running R&D
loop spending real money unattended — and needs a budget with a ceiling, a
refusal that names itself, and a way to judge the spend afterwards.

**Deliberately out of scope**: tax credits and R&D incentive regimes (IRC §41,
UK RDEC, Thai BOI); transfer pricing of R&D; grant administration; the
econometrics of estimating returns to R&D at national level beyond the two
papers cited for the private/social gap.

**Method**: primary sources only — the standard-setter, the manual, the
published paper, the filed document. Where a text was paywalled and no primary
copy could be reached, it is named in *What I could not establish* rather than
quoted from a summary of it. Every verbatim quotation was pulled from the
fetched source file, not from a search snippet.

---

## 1. Budget structure, and where R&D sits in it

### 1.1 The IFRS treatment: research expensed, development capitalised on six tests

IAS 38 splits an internal project into a research phase and a development
phase, and the two are treated in opposite directions.

**Definitions, IAS 38 ¶8, verbatim:**

> Research is original and planned investigation undertaken with the prospect
> of gaining new scientific or technical knowledge and understanding.

> Development is the application of research findings or other knowledge to a
> plan or design for the production of new or substantially improved materials,
> devices, products, processes, systems or services before the start of
> commercial production or use.

**Research phase, IAS 38 ¶54, verbatim:**

> No intangible asset arising from research (or from the research phase of an
> internal project) shall be recognised. Expenditure on research (or on the
> research phase of an internal project) shall be recognised as an expense when
> it is incurred.

¶55 gives the reason: *"In the research phase of an internal project, an entity
cannot demonstrate that an intangible asset exists that will generate probable
future economic benefits."*

**The six criteria, IAS 38 ¶57, verbatim and in full:**

> An intangible asset arising from development (or from the development phase
> of an internal project) shall be recognised if, and only if, an entity can
> demonstrate all of the following:
>
> (a) the technical feasibility of completing the intangible asset so that it
> will be available for use or sale.
>
> (b) its intention to complete the intangible asset and use or sell it.
>
> (c) its ability to use or sell the intangible asset.
>
> (d) how the intangible asset will generate probable future economic benefits.
> Among other things, the entity can demonstrate the existence of a market for
> the output of the intangible asset or the intangible asset itself or, if it is
> to be used internally, the usefulness of the intangible asset.
>
> (e) the availability of adequate technical, financial and other resources to
> complete the development and to use or sell the intangible asset.
>
> (f) its ability to measure reliably the expenditure attributable to the
> intangible asset during its development.

**Disclosure, IAS 38 ¶126, verbatim:** *"An entity shall disclose the aggregate
amount of research and development expenditure recognised as an expense during
the period."*

Source: IFRS Foundation, *IAS 38 Intangible Assets*, 2021 issued Part A PDF —
https://www.ifrs.org/content/dam/ifrs/publications/pdf-standards/english/2021/issued/part-a/ias-38-intangible-assets.pdf
(¶¶8, 54–57, 126–127 read directly from the fetched document).

Two structural facts follow, and they matter more than the accounting:

1. **"Development" in ¶57 is not "we think this will work."** Four of the six
   criteria (a, b, c, e) are about *capability and commitment*, not expected
   value; only (d) is about return. (f) is about **measurement** — an entity
   that cannot attribute spend to the asset fails ¶57 regardless of how good
   the asset is.
2. **The test is `if, and only if` and `all of the following`.** It is a
   conjunctive gate with no partial credit. Failing one criterion sends the
   whole spend to expense.

### 1.2 The US GAAP treatment: both phases expensed

FASB Statement No. 2 (1974), codified as ASC 730, defines research and
development at ¶8 and disposes of both at ¶12.

**FAS 2 ¶8, verbatim:**

> a. Research is planned search or critical investigation aimed at discovery of
> new knowledge with the hope that such knowledge will be useful in developing a
> new product or service (hereinafter "product") or a new process or technique
> (hereinafter "process") or in bringing about a significant improvement to an
> existing product or process.
>
> b. Development is the translation of research findings or other knowledge into
> a plan or design for a new product or process or for a significant improvement
> to an existing product or process whether intended for sale or use. It includes
> the conceptual formulation, design, and testing of product alternatives,
> construction of prototypes, and operation of pilot plants. It does not include
> routine or periodic alterations to existing products, production lines,
> manufacturing processes, and other on-going operations even though those
> alterations may represent improvements and it does not include market research
> or market testing activities.

**FAS 2 ¶12, verbatim, in full:**

> All research and development costs encompassed by this Statement shall be
> charged to expense when incurred.

**FAS 2 ¶13, verbatim:** *"Disclosure shall be made in the financial statements
of the total research and development costs charged to expense in each period
for which an income statement is presented."*

Source: FASB, *Statement of Financial Accounting Standards No. 2, Accounting for
Research and Development Costs* — https://storage.fasb.org/fas2.pdf

Note ¶11(a): materials, equipment and facilities acquired for R&D **that have
alternative future uses** are capitalised as tangible assets; the same items
with **no alternative future use** are R&D cost at the time incurred. The
alternative-use test, not the R&D label, decides capitalisation of the *inputs*.

**The divergence, stated plainly.** IFRS says development may become an asset
when six demonstrable conditions hold. US GAAP says R&D is an expense, full
stop, and buys uniformity at the price of information. FAS 2 ¶15 is evidence of
how strongly FASB meant it: the rule was applied **retroactively by prior period
adjustment**, restating earlier statements.

### 1.3 Capital versus operating expenditure

The capital/operating split is the same question in a different vocabulary: does
the spend create something with future service potential (capitalise, then
depreciate/amortise against future periods) or is it consumed now (expense)?
IAS 38 ¶57 and FAS 2 ¶11(a) are both instances of that one test. GAO's federal
glossary carries the consumption side of it:

> **Expense** — Outflow or other depletion of assets or incurrences of
> liabilities (or a combination of both) during some period as a result of
> providing goods, rendering services, or carrying out other activities related
> to an entity's programs and missions, the benefits from which do not extend
> beyond the present operating period.

Source: GAO, *A Glossary of Terms Used in the Federal Budget Process*,
GAO-05-734SP — https://www.gao.gov/assets/gao-05-734sp.pdf

The operative clause is **"the benefits from which do not extend beyond the
present operating period."** That is the whole capital/operating boundary in one
subordinate clause, and it is the clause R&D straddles.

UK central government runs the same split as two separate delegated budget
lines — *Managing Public Money* A2.2 refers to proposals being "above the
applicable **resource or capital delegation**" — so the two are distinct
authorities with distinct ceilings, not one pool split by note (HM Treasury,
*Managing Public Money*, April 2026,
https://assets.publishing.service.gov.uk/media/69e0b17861d2e8e9b9e42e13/Managing_Public_Money_-_April_2026.pdf).

### 1.4 Responsibility centres

The four-rung taxonomy — cost centre, revenue centre, profit centre, investment
centre — distinguishes units by **what the unit's manager is held answerable
for**:

| centre | accountable for | not accountable for |
|---|---|---|
| cost centre | costs incurred | revenue, capital employed |
| revenue centre | revenue generated | the cost of generating it |
| profit centre | revenue *and* cost (i.e. profit) | capital employed |
| investment centre | profit *and* the capital employed to make it | — |

**This is reported without a verbatim primary.** The taxonomy is textbook
canon (Anthony & Govindarajan, *Management Control Systems*) and is examined by
CIMA, but the CIMA *Official Terminology* PDF could not be retrieved (the
cimaglobal.com document path returns an HTML page, not the PDF) and every
readily-available wording is a tutorial provider's restatement. See §6.

The load-bearing point survives the missing quote: **R&D is conventionally a
cost centre.** It is given a spending allowance and judged on staying inside it,
because the revenue its work eventually produces is booked by somebody else
years later and cannot be attributed back. Everything in §4 about why per-project
ROI fails is downstream of that structural placement.

---

## 2. Spending authority without per-transaction approval

### 2.1 The public-finance model: appropriation → obligation → outlay

GAO's glossary gives the canonical chain, verbatim:

> **Budget Authority** — Authority provided by federal law to enter into
> financial obligations that will result in immediate or future outlays
> involving federal government funds.

> **Appropriations.** Budget authority to incur obligations and to make payments
> from the Treasury for specified purposes. […] Appropriations do not represent
> cash actually set aside in the Treasury for purposes specified in the
> appropriation act; they represent **amounts that agencies may obligate** during
> the period of time specified in the respective appropriation acts.

> **Apportionment** — The action by which the Office of Management and Budget
> (OMB) distributes amounts available for obligation […] An apportionment
> divides amounts available for obligation by specific time periods (usually
> quarters), activities, projects, objects, or a combination thereof. **The
> amounts so apportioned limit the amount of obligations that may be incurred.**
> An apportionment may be further subdivided by an agency into allotments,
> suballotments, and allocations.

> **Commitment** — An administrative reservation of allotted funds, or of other
> funds, in anticipation of their obligation.

> **Obligation** — A definite commitment that creates a legal liability of the
> government for the payment of goods and services ordered or received, or a
> legal duty on the part of the United States that could mature into a legal
> liability by virtue of actions on the part of the other party beyond the
> control of the United States. Payment may be made immediately or in the future.
> An agency incurs an obligation, for example, when it places an order, signs a
> contract, awards a grant, purchases a service, or takes other actions that
> require the government to make payments […]

> **Expenditure** — The actual spending of money; an outlay.

All verbatim from GAO-05-734SP.

The chain has **four distinct states for one dollar**, and they are not
interchangeable: *authority to obligate* (appropriation) → *a reservation in
anticipation of obligating* (commitment) → *a legal liability* (obligation) →
*cash out the door* (expenditure). Apportionment is the mechanism that slices
the authority by time and by purpose so that the ceiling binds before the money
is gone, and the glossary says the apportionment process exists *"to prevent the
obligation of amounts available within an appropriation or fund account in a
manner that would require deficiency or supplemental appropriations."*

**Encumbrance** is the state-and-local equivalent of *commitment*. GAO's federal
glossary does not use the word at all (grep: zero hits). GASB Statement No. 54
¶24 requires that *"For governments that use encumbrance accounting, significant
encumbrances should be disclosed in the notes to the financial statements"* but
pointedly refuses to make encumbrance a fund-balance classification — ¶97 records
the Board's reason: *"an encumbrance does not represent any further constraint on
the use of amounts than is already communicated by classification as restricted,
committed, or assigned […] None of those classifications are based on a budgetary
availability notion in the way encumbrances are."* Source:
https://storage.gasb.org/GASBS%2054.pdf

That is a real and transferable distinction: **an encumbrance is a budgetary
availability fact, not an ownership-of-purpose fact.** A reservation against a
ceiling and a restriction on what money may be used for are different objects.

### 2.2 Delegated authority: a standing grant with a ceiling and a named refusal

HM Treasury's *Managing Public Money* is the cleanest primary source for the
exact shape the brief asks about — authority to spend a pool, without
per-transaction approval, with a ceiling and an enumerated refusal.

**Glossary definition, verbatim:**

> **Delegated Authority** — A standing authorisation by the Treasury under which
> a body may commit resources or incur expenditure from money voted by Parliament
> without specific prior approval from the Treasury. Delegated authorities may
> also authorise commitments to spend (including the acceptance of contingent
> liabilities) […]

**The refusal, verbatim — Box A2.2C, "Where authority is never delegated":**

> ● items which are novel, contentious or repercussive, even if within delegated
> limits
>
> ● items which could exceed the agreed budget and Estimate limits
>
> ● contractual commitments to significant spending in future years for which
> plans have not been set

And the conflict rule, verbatim: *"Where an item of expenditure may be subject to
multiple delegations – **the lower limit shall always apply**."* (A2.2.15).

Elsewhere the same annex requires Treasury approval for *"all expenditure which
is novel, contentious or repercussive, **irrespective of size, even if it appears
to offer value for money taken in isolation**"*, for *"any proposals outside the
department's delegated limits"*, and for *"guarantees, indemnities or letters of
comfort creating contingent liabilities"*; and: *"Where Treasury approval has
been overlooked, the case shall immediately be brought to the Treasury's
attention."*

A2.2.43 names three failure modes the auditor looks for, verbatim — a body that
*"has ignored or wrongly interpreted a Treasury ruling"*, that *"is attempting to
rely on a mistaken delegated authority, for example where the delegation has been
changed or where consent was given orally only"*, or that *"has committed
resources or incurred expenditure which the Treasury might not have approved had
it been consulted."*

Source: HM Treasury, *Managing Public Money*, April 2026, Annex 2.2.

**Four design rules are extractable from that text, and all four transpose:**

1. Delegation is **standing and impersonal** — a body holds it, not a decision.
2. The ceiling is **not the only stop.** A category test (novel / contentious /
   repercussive) overrides the amount test in both directions — *irrespective of
   size, even if within delegated limits.*
3. **Lowest applicable limit wins** when delegations overlap. No max(), no
   "the more specific one."
4. A delegation that was **changed, or granted orally**, is not a delegation.
   Reliance on a mistaken one is itself the finding.

Corporate practice calls this an *authorisation matrix* / *delegation of
authority (DoA) schedule* — signature thresholds by amount band and spend
category. I could not reach a published corporate DoA schedule as a primary
artifact in this pass (see §6); the public-finance version above is the
better-evidenced statement of the same mechanism.

---

## 3. Funding shapes for uncertain work

### 3.1 Stage-Gate (Robert Cooper)

Cooper's own commercial body describes the system this way (all verbatim from
the fetched page):

> a widely employed product development process that divides the effort into
> distinct time-sequenced Stages separated by management decision Gates.

A **gate** is *"An explicit decision point where the business must choose whether
and how to continue investing"*, placed *"preceding each Stage."* Gate inputs are
*"Defined outputs from the previous Stage – such as research findings, technical
results, financial analyses, and updated project plans."* Gate criteria assess
*"project readiness"* and *"project value"* — *"whether the project is
sufficiently mature for the next Stage"* plus *"the attractiveness of the
opportunity."*

Gate outputs, verbatim and important:

> A clear decision and an agreed plan. Typical outcomes are Go, Kill, Hold, or
> Recycle […] resourcing for the next Stage (budget, headcount, and person-days),
> timeline, key deliverables, and the date of the next Gate.

Source: Stage-Gate International (Cooper's own organisation),
https://www.stage-gate.com/blog/the-stage-gate-model-an-overview/

Two properties worth keeping: **the gate output is a resource commitment for
exactly one stage, plus the date of the next gate** — funding is never granted
past the next decision point; and **the decision set has four values, not two.**
Hold and Recycle are the states that make a gate honest, because a
two-valued gate under pressure is always Go.

### 3.2 Tranche / milestone funding

The canonical empirical treatment is Gompers (1995), *Optimal Investment,
Monitoring, and the Staging of Venture Capital*, **Journal of Finance** 50(5),
1461–1489. The Wiley page 403'd, so the abstract is not quoted here; the
mechanism as reported across the indexing records: venture capitalists
*"periodically gather information and maintain the option to discontinue funding
projects with little probability of going public"*, and monitoring frequency
rises as assets become less tangible, growth options increase, and R&D intensity
rises. **Treat the wording as UNVERIFIED** — the citation, journal, volume and
pages are confirmed via RePEc (https://ideas.repec.org/a/bla/jfinan/v50y1995i5p1461-89.html);
the abstract text is not, and RePEc records "No abstract is available for this
item."

The structural claim needs no paper: staging converts one irreversible decision
into a sequence of reversible ones, and pays for that with monitoring cost. This
is §3.1 and §3.3 restated in a financing contract.

### 3.3 Real options applied to R&D

**The case for.** Schwartz (2003), *Patents and R&D as Real Options*, NBER
Working Paper 10114, abstract verbatim:

> This article develops and implements a simulation approach to value patents and
> patent-protected R&D projects based on the Real Options approach. It takes into
> account uncertainty in the cost-to-completion of the project, uncertainty in the
> cash flows to be generated from the project, and the possibility of catastrophic
> events that could put an end to the effort before it is completed. It also
> allows for the possibility of abandoning the project when costs turn out to be
> larger than expected or when estimated cash flows turn out to be smaller than
> anticipated. **This abandonment option represents a very substantial part of the
> project's value when the project is marginal or/and when uncertainty is large.**

Source: https://www.nber.org/system/files/working_papers/w10114/w10114.pdf

The emphasised sentence is the finding that matters: **the right to stop is worth
most precisely where the project is marginal and the uncertainty is high** — i.e.
exactly where a naive NPV says don't start.

**The case against, from a peer-reviewed primary.** Adner & Levinthal (2004),
*What Is Not a Real Option: Considering Boundaries for the Application of Real
Options to Business Strategy*, **Academy of Management Review** 29(1), 74–85,
abstract verbatim:

> We argue that the greater the extent to which choice sets evolve as a
> consequence of firms' exploration activities, the less structured the firms'
> abandonment decisions become and, in turn, the less distinguishable a real
> option is from more generic notions of path dependence — **a sequential stream
> of investment in and of itself does not constitute a real option.** While
> organizational adaptations can extend the applicability of real options, they
> impose tradeoffs that may lead to the underutilization of discoveries made in
> the course of exploration.

Source: https://faculty.wharton.upenn.edu/wp-content/uploads/2012/05/AMR-Real-Options.pdf

**This is the most directly applicable warning in the whole recon.** Calling
staged spending "an option" does not make it one. The option story requires a
*pre-specified* abandonment criterion and a *bounded* choice set; if the target
keeps redefining itself as you explore, you have path dependence with option
vocabulary painted on, and the vocabulary makes it harder rather than easier to
stop.

### 3.4 Portfolio management and horizon balancing

**Cooper/Edgett/Kleinschmidt's goals**, as stated on Stage-Gate International's
own page (verbatim fragments): *"allocate resources so as to maximize the value
of your portfolio"*; *"develop a balanced portfolio – to achieve a desired
balance of projects"*; *"ensure that, regardless of all other considerations, the
final portfolio of projects truly reflects the business's strategy"*; plus a
fourth, a balance between resources required for Go projects and resources
available. The page names balance dimensions (long- vs short-term, high- vs
lower-risk, across markets/technologies/project types) but **prescribes no fixed
allocation percentages** — that absence is itself worth recording, given how
often a 70/20/10 split is attributed to this literature.
(https://www.stage-gate.com/blog/portfolio-management-fundamental-for-new-product-success/)

**Three horizons, and the criticism.** Steve Blank, on his own site — *The Fatal
Flaw of the Three Horizons Model* (2019-01-08), the author-hosted version of the
HBR piece, which is paywalled. Verbatim:

- H1: *"continuous innovation to a company's existing business model and core
  capabilities"*
- H2: *"extend a company's existing business/model and core capabilities to new
  customers, markets or targets"*
- H3: *"creation of new capabilities to take advantage of or respond to
  disruptive opportunities"*
- the traditional time-boxing: *"Horizon 1 as new features that could be
  delivered in 3-12 months; Horizon 2 as business/mission model extensions 24-36
  months out; and Horizon 3 as creating new disruptive products/business/mission
  models 36-72 months out."*
- the flaw: *"Today, disruption – Horizon 3 ideas – can be delivered as fast as
  Horizon 1 ideas."* Because *"Horizon 3 disruptions can be rapidly implemented
  by repurposing existing Horizon 1 technologies into new business/mission
  models."*
- his remedy: focus on *"speed of delivery and deployment across all three
  horizons."*

Source: https://steveblank.com/2019/01/08/the-fatal-flaw-of-the-three-horizons-model/

The criticism lands on the *time-boxing*, not on the *category scheme*. H1/H2/H3
remain a useful classification of what a spend is FOR; the claim that H3 needs
36–72 months is the part the evidence killed. A budget that reserves a slice for
"long-horizon" work and then treats slowness as proof of ambition has adopted
exactly the broken half.

---

## 4. Why per-project ROI fails for R&D

### 4.1 The outcome distribution is skewed enough to break the average

Scherer & Harhoff (2000), *Technology policy for a world of skew-distributed
outcomes*, **Research Policy** 29(4–5), 559–566. RePEc records no abstract, and
ScienceDirect 403'd. The finding as indexed: across eight datasets of inventions
and innovations, the return distributions are all highly skewed, with **the top
10% of sample members capturing 48–93% of total sample returns**, and the authors
conclude that programmes advancing technology *should not be judged negatively
for producing numerous economic failures.* **Flagged UNVERIFIED** — I could not
read the article text; only the citation is confirmed
(https://ideas.repec.org/a/eee/respol/v29y2000i4-5p559-566.html).

Griliches (1990) supplies the same shape from a primary source I *did* read, on
patent values — verbatim:

> The distribution of these values, however, is very dispersed and skewed. One
> percent of patent applications in France and the UK had values in excess of
> $70,000 while in Germany one percent of patents granted had values in excess of
> $120,000. Moreover, **half of all the estimated value of patent rights accrues
> to between five and ten percent of all the patents.**

Source: Griliches, *Patent Statistics as Economic Indicators: A Survey*, NBER
WP 3301 — https://www.nber.org/system/files/working_papers/w3301/w3301.pdf

**What this does to per-project ROI.** If half the value sits in 5–10% of the
items, then the *median* project has a return near zero and the *expected*
return is set by a tail you cannot identify in advance. A per-project hurdle rate
therefore rejects the portfolio: every individual bet fails the test that the
collection passes. The unit of judgement has to be the portfolio, because that is
the smallest unit at which the distribution's mean is the thing being sampled.

### 4.2 Option value does not show up in the project's own P&L

§3.3. Schwartz: the abandonment option *"represents a very substantial part of
the project's value when the project is marginal or/and when uncertainty is
large."* A post-hoc ROI on a killed project scores the kill as a total loss —
which is precisely backwards, since the kill is the option being exercised
correctly. Adner & Levinthal's boundary condition applies: this defence is only
available where the abandonment criterion was specified in advance.

### 4.3 Absorptive capacity — the return that is never on the project

Cohen & Levinthal (1990), *Absorptive Capacity: A New Perspective on Learning and
Innovation*, **Administrative Science Quarterly** 35(1), 128–152. Abstract,
verbatim from the article:

> In this paper, we argue that the ability of a firm to recognize the value of
> new, external information, assimilate it, and apply it to commercial ends is
> critical to its innovative capabilities. We label this capability a firm's
> absorptive capacity and suggest that it is largely a function of the firm's
> level of prior related knowledge. […] We argue that the development of
> absorptive capacity, and, in turn, innovative performance are history- or
> path-dependent and argue how lack of investment in an area of expertise early on
> may foreclose the future development of a technical capability in that area. We
> formulate a model of firm investment in research and development (R&D), in which
> R&D contributes to a firm's absorptive capacity […]

The mechanism, verbatim from the body:

> […] a firm's ability to exploit external knowledge is often generated as a
> byproduct of its R&D. **We may therefore consider a firm's R&D as satisfying two
> functions: we assume that R&D not only generates new knowledge but also
> contributes to the firm's absorptive capacity.**

> This implies that absorptive capacity may be created as a byproduct of a firm's
> R&D investment.

And the asymmetry that makes it a budgeting problem, verbatim:

> Absorptive capacity is more likely to be developed and maintained as a
> byproduct of routine activity when the knowledge domain that the firm wishes to
> exploit is closely related to its current knowledge base. When, however, a firm
> wishes to acquire and use knowledge that is unrelated to its ongoing activity,
> then the firm **must dedicate effort exclusively to creating absorptive capacity
> (i.e., absorptive capacity is not a byproduct). In this case, absorptive capacity
> may not even occur to the firm as an investment alternative.**

And the failure mode, verbatim — the authors' term is **"lockout"**:

> […] once a firm ceases investing in its absorptive capacity in a quickly moving
> field, it may never assimilate and exploit new information in that field,
> regardless of the value of that information.

Source: Cohen & Levinthal 1990, ASQ 35(1):128–152, read from the article PDF.

**This is the single most important finding in the recon for Karant's case.** The
second function of R&D — building the capacity to *use* what someone else
published — produces a return that by construction never appears on the
project's own line, appears only later, and appears as *speed on some other
project*. A budget that measures each project against its own output is
structurally blind to it, and the penalty for that blindness is not a bad quarter
but lockout: a domain you can no longer enter at any price.

### 4.4 Private return ≠ social return

Bloom, Schankerman & Van Reenen (2013), *Identifying Technology Spillovers and
Product Market Rivalry*, **Econometrica** 81(4), 1347–1393; read from the NBER
working-paper version (WP 13060). Abstract, verbatim:

> Support for R&D subsidies relies on empirical evidence that R&D "spills over"
> between firms. But firm performance is affected by two countervailing R&D
> spillovers: positive effects from technology spillovers and negative business
> stealing effects from R&D by product market rivals. […] Using panel data on
> U.S. firms between 1980 and 2001 we show that both technology and product market
> spillovers operate, but **technology spillovers quantitatively dominate.**

The magnitude, verbatim from the body:

> To a first approximation, this finding for productivity suggests that the
> **social returns to R&D are about 3.5 times larger than the private returns**
> […] Furthermore, the positive amplification effect for market value suggests
> that the private sector will under-invest in R&D.

Source: https://www.nber.org/system/files/working_papers/w13060/w13060.pdf

The same logic operates *inside* a firm between units. If a team's R&D raises
another team's productivity, a per-team ROI understates it by the same kind of
factor — and the predicted consequence is the same: **under-investment**, arrived
at rationally, by each unit acting on its own correctly-measured return.

---

## 5. Measuring R&D effectiveness after the fact

### 5.1 The definitions the measures are built on (OECD Frascati Manual 2015)

All verbatim from the OECD's own PDF
(https://www.oecd.org/content/dam/oecd/en/publications/reports/2015/10/frascati-manual-2015_g1g57dcb/9789264239012-en.pdf).

**¶2.5 — R&D:**

> Research and experimental development (R&D) comprise creative and systematic
> work undertaken in order to increase the stock of knowledge – including
> knowledge of humankind, culture and society – and to devise new applications of
> available knowledge.

**¶2.6–2.7 — the five criteria**, verbatim: *"For an activity to be an R&D
activity, it must satisfy five core criteria. The activity must be: ●● novel ●●
creative ●● uncertain ●● systematic ●● transferable and/or reproducible."* ¶2.6
also states R&D *"is largely uncertain about its final outcome (or at least about
the quantity of time and resources needed to achieve it), it is planned for and
budgeted (even when carried out by individuals)."*

**¶2.25 — Basic research:**

> Basic research is experimental or theoretical work undertaken primarily to
> acquire new knowledge of the underlying foundations of phenomena and observable
> facts, without any particular application or use in view.

**¶2.29 — Applied research:**

> Applied research is original investigation undertaken in order to acquire new
> knowledge. It is, however, directed primarily towards a specific, practical aim
> or objective.

**¶2.32 — Experimental development:**

> Experimental development is systematic work, drawing on knowledge gained from
> research and practical experience and producing additional knowledge, which is
> directed to producing new products or processes or to improving existing
> products or processes.

**¶2.34 — the warning**, verbatim: *"The concept of experimental development
should not be confused with 'product development', which is the overall process –
from the formulation of ideas and concepts to commercialisation – aimed at
bringing a new product (good or service) to the market. Experimental development
is just one possible stage in the product development process."*

Two things here bear directly on measurement. **"Uncertain" is a definitional
criterion, not a risk factor** — an activity whose outcome is known is not R&D by
the OECD's own test, so any measure that rewards predictability is measuring
non-R&D. And **"transferable and/or reproducible"** is a criterion too: work
whose result cannot be conveyed to another party fails to qualify, which makes
*write-up* constitutive of the activity rather than overhead on it.

**R&D intensity** appears at ¶4.162, and note how narrow the primary definition
is: *"As an indicator of the R&D intensity of a country's economy, both over time
and in comparison with other countries, GERD is often presented as a ratio of
GERD divided by gross domestic product (GDP)."* It is a *normalisation for size*
— its stated job is to make differently-sized economies comparable. It is an
input ratio and says nothing whatever about effectiveness. Firm-level R&D
intensity (R&D ÷ sales) is the same construct with the same limit.

### 5.2 Vitality index — with its own primary evidence of the gaming risk

3M's own SEC-filed proxy statement defines it, verbatim:

> "New Product Vitality Index" means the percentage of the Company's total sales
> derived from products introduced within the last five years.

And the same filing shows exactly why the measure is fragile — it is a **paid
executive compensation metric with a published payout curve**, verbatim:

> The performance criteria selected by the Committee for the performance shares
> awarded during 2012 were designed to focus management attention on three key
> factors that create long-term stockholder value: Organic Sales Volume Growth,
> Return on Invested Capital, and sales from new products as measured by the New
> Product Vitality Index. […] Approximately 40 percent of this number will be
> determined by Organic Sales Volume Growth, another 40 percent will be determined
> by Return on Invested Capital, and the remaining 20 percent will be determined by
> the New Product Vitality Index.

The filed payout table for the 2012 grants: NPVI *below 28.0% → 0%*; *28.0% →
4%*; *33.0% → 20%*; *38.0% or higher → 40%* of the performance shares. Actual
NPVI: 31.4% (2010), 31.7% (2011), 33.1% (2012); the three-year award paid out at
**138%** of target.

Source: 3M Co., DEF 14A filed 2013-03-27, accession 0001047469-13-003491
(https://www.sec.gov/Archives/edgar/data/66740/000104746913003491/a2213428zdef14a.htm).

**The documented failure mode is visible in the definition itself, no critic
required.** The metric counts *sales from products introduced within the last
five years* — it is indifferent to whether "introduced" means a genuinely new
product or a repackaged, reformulated or re-SKU'd existing one, and indifferent
to whether the new product cannibalised an old one. Attach a step-function payout
curve to that, and the cheapest way to move the number is a refresh cycle, not
invention. I have no primary source documenting 3M or anyone else actually doing
this; what the filing establishes is **the incentive**, not the abuse. Stated as
such.

### 5.3 Patent counts and citations

Griliches (1990) is the standard survey and states the limits in his own words,
verbatim:

> One recognizes, of course, the presence of a whole host of problems: Not all
> inventions are patentable, not all inventions are patented, and the inventions
> that are patented differ greatly in "quality," in the magnitude of inventive
> output associated with them.

And on the resulting measurement damage, verbatim: *"it was the work of Pakes and
Schankerman (1984) and their estimates of the dispersion and the skewness in
patent value which alerted us to its actual magnitude."*

Combined with §4.1's *"half of all the estimated value of patent rights accrues
to between five and ten percent of all the patents"*: a **count** of patents is a
count of items drawn from a distribution in which most items are worth almost
nothing. Rewarding the count rewards the production of the worthless majority,
which is cheap. Citation-weighting mitigates the quality problem and introduces
its own (self-citation, examiner-added citations, field-specific citation rates)
— **I did not source those specific critiques in this pass; see §6.**

### 5.4 Project post-audits

**What good practice requires.** HM Treasury's *Green Book* (2026) separates
monitoring from evaluation and — critically — requires the evaluation to be
designed *before* approval. Verbatim:

> **Monitoring**: The process of continuously tracking the progress and
> performance of an intervention, to provide data on whether it is being delivered
> as intended.

> **Evaluation**: The systematic assessment of the design, implementation and
> outcomes of an intervention. It helps to understand what works, why, and for
> whom, and to build the evidence base for future proposals.

> 10.7 Practitioners should **develop an evaluation plan as soon as they have
> identified a preferred option, and ensure a robust plan is in place before the
> proposal is submitted for final approval.**

> 10.9 There is no fixed proportion of a proposal's value that should be dedicated
> to evaluation. […] **New and untested approaches will generally need to commit
> more funding to evaluation in order to generate evidence of impact** […]

> 10.10 When conducting an evaluation, practitioners should review the original
> appraisal. They should: ● Examine whether the objectives were met, and whether
> the theory of change did indeed materialise in reality. ● Assess whether social
> costs and social benefits did indeed materialise as expected.

Source: HM Treasury, *The Green Book* (2026),
https://assets.publishing.service.gov.uk/media/698dbcd17da91680ad7f4308/The_Green_Book_2026.pdf

The Green Book also names the standing bias and the cure, verbatim:

> 2.25 Practitioners should explicitly adjust their appraisals for optimism bias.
> This is the **proven tendency for appraisals to be over-optimistic about key
> assumptions.** Practitioners should account for optimism bias by increasing
> their estimates of social costs and project durations, and decreasing their
> estimates of social benefits.

> 10.5 […] In particular, practitioners should **use data from previous
> interventions to identify historical forecast errors and derive appropriate
> optimism bias adjustments.**

That is a closed loop with a name: the post-audit's job is not only to score the
project, it is to **produce the forecast-error dataset that corrects the next
appraisal.** A post-audit that yields a verdict and no calibration data has done
half the work.

**Why post-audits go wrong — hindsight bias, from the founding paper.** Fischhoff
(1975), *Hindsight ≠ Foresight: The Effect of Outcome Knowledge on Judgment Under
Uncertainty*, **Journal of Experimental Psychology: Human Perception and
Performance** 1(3), 288–299. Abstract, verbatim:

> One major difference between historical and nonhistorical judgment is that the
> historical judge typically knows how things turned out. In Experiment 1, receipt
> of such outcome knowledge was found to increase the postdicted likelihood of
> reported events and change the perceived relevance of event-descriptive data,
> regardless of the likelihood of the outcome and the truth of the report.
> **Judges were, however, largely unaware of the effect that outcome knowledge had
> on their perceptions.** As a result, they overestimated what they would have
> known without outcome knowledge (Experiment 2), as well as what others
> (Experiment 3) actually did know without outcome knowledge. It is argued that
> this lack of awareness can seriously restrict one's ability to judge or learn
> from the past.

Fischhoff's name for the mechanism, verbatim:

> An apt name for this hypothesized tendency to perceive reported outcomes as
> having been relatively inevitable might be "creeping determinism" — in contrast
> with philosophical determinism, which is the conscious belief that whatever
> happens has to happen.

Source: https://web.mit.edu/curhan/www/docs/Articles/15341_Readings/Behavioral_Decision_Theory/Fischhoff_1975_Hindsight_is_not_equal_to_foresight.pdf

**The two clauses that make this a budgeting problem, not a psychology curiosity:**
outcome knowledge changed *"the perceived relevance of event-descriptive data"* —
i.e. reviewers re-weight which evidence mattered — and judges were *"largely
unaware"* it was happening. A post-audit panel reading a failed R&D project will
sincerely report that the warning signs were visible, and will be wrong, and
cannot detect that it is wrong from the inside. Green Book 10.7 (evaluation plan
fixed before approval) is the structural answer: fix the criteria while the
outcome is still unknown.

**Survivorship bias in post-audits** — the argument is that post-audits are run
disproportionately on completed/large projects, so the reviewed population is not
the funded population. **I could not source this to a primary study of capital-
project post-audits; it is asserted here as a structural inference, not a cited
finding.** See §6.

---

## Candidate terms

| term | tradition | one-line definition | source | why it matters here |
|---|---|---|---|---|
| **Delegated authority** | UK public finance | *"A standing authorisation […] under which a body may commit resources or incur expenditure […] without specific prior approval"* | *Managing Public Money* glossary | The exact object Karant needs: a standing grant, not a per-call approval |
| **Never delegated** | UK public finance | A category of spend that requires approval *"even if within delegated limits"* | MPM Box A2.2C | The refusal that names itself — a category stop independent of amount |
| **Lower-limit rule** | UK public finance | *"Where an item […] may be subject to multiple delegations – the lower limit shall always apply"* | MPM A2.2.15 | Resolves overlapping budget scopes without a judgement call |
| **Commitment** | US federal budgeting | *"An administrative reservation of allotted funds […] in anticipation of their obligation"* | GAO-05-734SP | The state between "may spend" and "owes money"; a reservation Karant currently has no representation for |
| **Obligation** | US federal budgeting | *"A definite commitment that creates a legal liability […] Payment may be made immediately or in the future"* | GAO-05-734SP | Spend becomes real at the order, not at the invoice |
| **Apportionment** | US federal budgeting | Division of available authority *"by specific time periods […] activities, projects, objects"*; *"the amounts so apportioned limit the amount of obligations"* | GAO-05-734SP | Ceiling-by-slice: per window and per purpose, not one global cap |
| **Encumbrance** | US state/local (GASB) | A budgetary-availability reservation; disclosed, but *not* a fund-balance class | GASB 54 ¶24, ¶97 | "Reserved against a ceiling" ≠ "restricted in purpose" — two different facts |
| **Absorptive capacity** | organisation theory | *"the ability of a firm to recognize the value of new, external information, assimilate it, and apply it to commercial ends"* | Cohen & Levinthal 1990 | Names the return on Karant's own reading that no run's ledger will ever show |
| **Lockout** | organisation theory | Ceasing investment in a fast-moving field so that the firm *"may never assimilate and exploit new information in that field, regardless of the value of that information"* | Cohen & Levinthal 1990 | The failure mode of deferring a potential indefinitely — not a delay, a door closing |
| **Creeping determinism** | judgment research | *"tendency to perceive reported outcomes as having been relatively inevitable"* | Fischhoff 1975 | Why a retrospective on a Karant run cannot be trusted without pre-fixed criteria |
| **Optimism bias** | UK appraisal | *"the proven tendency for appraisals to be over-optimistic about key assumptions"* | Green Book 2.25 | Requires a *numeric* uplift derived from own past forecast errors |
| **Hold / Recycle** | Stage-Gate | Two of four gate outcomes alongside Go and Kill | Stage-Gate International | A two-valued gate under pressure is always Go |
| **Value maximisation · balance · strategic direction** | NPD portfolio | The three goals of portfolio management | Cooper/Edgett/Kleinschmidt via Stage-Gate Intl | Balance is a *declared* target, not an emergent property |
| **Five R&D criteria** | OECD | novel · creative · uncertain · systematic · transferable/reproducible | Frascati ¶2.7 | A five-part test Karant's own loop can be scored against — including "transferable" |

---

## Application to Karant

### The situation, stated without flattery

Karant spends real money unattended, continuously, on work that meets the OECD's
own R&D test: **novel, creative, uncertain, systematic, transferable**. That is
not a metaphor — Frascati ¶2.6's *"largely uncertain about its final outcome (or
at least about the quantity of time and resources needed to achieve it), it is
planned for and budgeted"* is a literal description of a V2 run.

The repo already holds two structures the standard practice maps onto:

- the **Resource algebra** (`CONTEXT.md`) — conservation (spend = Σ spend-per-purpose;
  an unattributed token is the first defect), invariant-preserving substitution
  gated by certificates scoped `candidate × rubric × date`, exchange rates, and
  assignment to the cheapest venue whose certificate holds. Its own stated entry
  condition — *laws bind only where measured* — is declared UNBUILT.
- the **potentials register** (`docs/experiments/POTENTIALS.md`) — 18 live rows,
  each with a **premium** (what finding out costs) and a **grade** (declared ·
  scoped-heuristic · procedural · ran). Four exercised rows kept with their
  outcomes, including one FAIL.

### Where standard practice ADOPTS cleanly

**1. The potentials register is already a real-options register, and the primary
sources say so in a way it does not yet say about itself.** Each row is: pay a
premium now, to acquire the right (not the obligation) to adopt later. Schwartz's
finding — *the abandonment option "represents a very substantial part of the
project's value when the project is marginal or/and when uncertainty is large"* —
is the justification for holding 18 unproven rows rather than pruning to the
three that look best. The register's own rule that a FAILED potential is kept
with its failure (EXP-004) is the same insight arrived at independently.

**But Adner & Levinthal's boundary applies and it bites.** *"A sequential stream
of investment in and of itself does not constitute a real option."* A potential is
only an option if its **abandonment criterion is fixed in advance**. Today the
`exercise` column says what would be *tried*; on several rows it does not say what
result would *decline* the option. P-15's doctrine note does this properly
("declare which side of that line it sits on BEFORE it runs"); most rows do not.
**The gap is a missing column, not a missing idea: every potential needs a
declared losing condition, written before the premium is spent.** Without it, the
register is path dependence with option vocabulary on top — which Adner &
Levinthal argue is *worse* than no vocabulary, because it launders a reluctance to
stop as a valuation.

**2. Delegated authority is the exact shape the ceiling-and-refusal should take,
and MPM Box A2.2C is more useful than any spend cap.** The existing spend guards
(`spend-checks`, the chain's spend fuse, `runs.spend_usd`, the rework ceiling in
0071/0072) are **amount** stops. MPM's design adds a second, orthogonal stop:
**category**, binding *"irrespective of size, even if it appears to offer value for
money taken in isolation"*, and *"even if within delegated limits."*

A Karant "never delegated" box would name the spends an unattended run may not
make **at any price** — plausibly: anything that writes to a client's live system;
anything that publishes outside the repo; anything acquiring a new vendor
relationship or credential; anything whose failure mode is irreversible. Those are
not expensive, which is exactly why an amount ceiling does not catch them.
`wewebplus-live-repos-readonly` in memory is already one such rule, held as a
memory note rather than as an authority boundary.

Two more MPM rules transpose with no adaptation:
- **the lower-limit rule** — where a spend falls under several budgets (a run's
  ceiling, a chain's ceiling, an org's monthly cap), *the lower limit shall always
  apply.* Cheap to state, removes a whole class of ambiguity.
- **A2.2.43's three findings** — authority *changed since granted*, or *given
  orally only*, is not authority. Read against the Resource algebra's certificates
  (`candidate × rubric × date`), this is the same law: **a certificate that has
  aged out is a mistaken delegation, and relying on it is the finding.** The
  algebra already knows a posture decays (the `Sourcing posture` entry:
  *"A multi-sourced capability whose alternatives were qualified a quarter ago is
  single-sourced again and does not know it"*). MPM says what to do about it —
  refuse, and record that the reliance was the defect.

**3. Conservation needs the four-state chain, not two.** The algebra's
conservation law (*total spend equals the sum of spend-per-purpose*) currently
has one state: spent. GAO's chain has four — authority · commitment · obligation ·
expenditure — and the middle two are where an always-running loop actually lives.
A launched subagent with a ceiling is a **commitment** (*"an administrative
reservation of allotted funds […] in anticipation of their obligation"*); a
dispatched vendor call is an **obligation** (the liability exists at the order);
the ledger row is the **expenditure**. Today only the last is represented, which
means **a Karant that has launched eight agents has already committed money it
cannot see.** That is the same defect class as the chain's spend fuse bug
(four surfaces, three numbers) — one of the three numbers was wrong because it
counted at the wrong state.

**4. Frascati's fifth criterion is an acceptance test Karant already half-runs.**
*"Transferable and/or reproducible"* — work whose result cannot be conveyed to
another party is not R&D by the OECD's definition. Karant's answer contract (a
page, clause or cell in a real file, or the name of the missing file) is a
stricter version of the same criterion. **The recon file you are reading is the
transfer step for this spend**; a run that produces no transferable artifact has
failed a definitional test, not a quality target.

**5. Green Book 10.7 is the fix for judging runs after the fact.** *"Develop an
evaluation plan as soon as they have identified a preferred option, and ensure a
robust plan is in place before the proposal is submitted for final approval."*
Read against Fischhoff: a retrospective written after a run finished will
sincerely report that the failure was foreseeable, and will be *"largely unaware"*
that outcome knowledge produced that reading. Karant's existing EXP declaration
(Objective, Invariants, Determinism statement, Oracle, Controls N/C/M, refused by
`exp-check` when incomplete) **already is** a pre-registered evaluation plan — the
Oracle is the pre-fixed criterion. The gap is scope, and `CONTEXT.md` states it
outright: the declaration *"binds EXPERIMENTS only; claims in conversation are
orders of magnitude more frequent and carry no form at all."* The Green Book's
answer is that the plan is a **condition of approval**, not a property of a
special class of work.

And Green Book 10.5 adds an output the repo does not yet produce: post-hoc
evaluation should *"identify historical forecast errors and derive appropriate
optimism bias adjustments."* Karant estimates spend and duration constantly. **No
artifact compares those estimates to outturn.** That dataset would be cheap — it
is two columns on rows that already exist — and it is the only thing that converts
a retrospective from an opinion into a calibration.

### Where standard practice CONFLICTS

**1. IAS 38 ¶57 would capitalise almost nothing Karant does — and that is the
correct answer, uncomfortably.** Run ¶57 against a typical Karant potential:
(a) technical feasibility — a `declared`-grade potential has *not* demonstrated it;
(d) probable future economic benefits — the register's whole premise is that this
is unknown; (f) reliable measurement — fails today, because the Resource algebra's
ledger is UNBUILT. **Karant's R&D is research under ¶54, expensed.** No asset, no
carrying value, no amortisation to point at. US GAAP (FAS 2 ¶12) reaches the same
place by the shorter road.

The conflict is not accounting — nobody is auditing this. It is that **the
accounting framework offers no vocabulary for "we paid for knowledge and hold it,"**
which is precisely what a potentials register is. The register is an off-balance
asset, and the standard is unanimous that it must not be recognised. Keep the
register; do not reach for capitalisation language to justify it. Cohen & Levinthal
justify it better, and honestly.

**2. R&D-as-cost-centre is the wrong structure here, and there is no clean
alternative rung.** §1.4's ladder assumes a unit whose outputs can be attributed to
it. Karant-as-agent consumes and produces across every project simultaneously; its
absorptive-capacity return is by definition *speed on some other project later*.
Held as a cost centre, it is judged on restraint. Held as a profit centre, it would
be judged on attributed revenue that §4.4's spillover argument says is systematically
understated — *"social returns to R&D are about 3.5 times larger than the private
returns"* and *"the private sector will under-invest in R&D"* is the *predicted*
result of measuring a spillover-generating unit on its own captured return.
**Both available rungs produce under-investment, by different routes.** This is a
genuine conflict with standard practice, not a gap, and the honest response is to
name it rather than pick a rung.

**3. Per-run ROI is the wrong instrument, and the skew says why.** Griliches:
*"half of all the estimated value of patent rights accrues to between five and ten
percent of all the patents."* Karant's register already exhibits it — Supadata PASS
at $0, Fargate PASS, one scoped FAIL, one SUPERSEDED. A hurdle rate applied per
potential rejects the set. **The portfolio, over a window, is the smallest unit at
which a verdict is meaningful** — which also means a report on a single run should
not carry a value verdict at all, only what was done and what evidence says so.

**4. The vitality index should NOT be adopted, and 3M's own filing is the
argument.** *"The percentage of the Company's total sales derived from products
introduced within the last five years"*, wired to a payout curve where 28% pays 4%
and 38% pays 40%. The analogous Karant metric — share of output from capabilities
built in the last N weeks — is gameable by exactly the mechanism the definition
invites: a trivial refresh counts identically to an invention. Karant's existing
doctrine already refuses this class of measure; `CLAUDE.md`'s *"a station that
verifies nothing is worse than one that is absent"* and *"an empty finding list is
not 'this builds'"* are the same objection. **Recording the metric as considered
and declined is worth more than adopting it.**

**5. Three horizons: keep the categories, refuse the clock.** Blank's flaw is
specifically the time-boxing (*"Horizon 3 […] 36-72 months out"*), and *"disruption
– Horizon 3 ideas – can be delivered as fast as Horizon 1 ideas."* The potentials
register is already built the right way: it grades by **evidence** (declared ·
scoped-heuristic · procedural · ran), not by expected time-to-value. A horizon
scheme layered on top would reintroduce exactly the defect Blank identified.
P-02/Jev is the local proof — a capability that would have been filed H3 under the
old clock, sitting one API key away from EXP-006.

### The smallest set of changes that follows

Stated as findings, not as a plan, and none of it is built:

1. A **"never delegated" list** — spends refused at any price, by category, written
   beside the amount ceilings that already exist. (MPM Box A2.2C)
2. A **losing condition per potential** — declared before the premium is spent.
   (Adner & Levinthal; the register's `exercise` column is half of this already)
3. **Commitment and obligation as representable states**, not just expenditure, so
   a launched-but-unbilled agent is visible spend. (GAO's four-state chain)
4. The **lower-limit rule** where budgets overlap. (MPM A2.2.15)
5. An **estimate-vs-outturn table** on spend and duration, as the input to an
   optimism-bias uplift. (Green Book 10.5)
6. **Portfolio-window verdicts, never per-run ROI.** (Griliches; Scherer & Harhoff,
   the latter UNVERIFIED)
7. **Vitality-index-style metrics recorded as declined**, with 3M's filed payout
   curve as the reason.

Items 1, 2, 4 and 7 cost nothing but writing. Item 3 is the Resource algebra's own
declared entry condition (the operator-side ledger) with two more states on it.
Item 5 is two columns on rows that already exist.

---

## What I could not establish

1. **CIMA *Official Terminology* definitions of cost/revenue/profit/investment
   centre, verbatim.** The cimaglobal.com PDF path returns an HTML page
   (225 KB, `text/html`), not the document. Every accessible wording is a tutorial
   provider's restatement. §1.4's table is reported as taxonomy without a verbatim
   primary, and the tradition is named (Anthony & Govindarajan) rather than quoted.
2. **ASC 730-10-25-1 as codified text.** The FASB Codification requires
   registration. I quoted **FAS 2 ¶12** instead — the pre-codification source of the
   same rule, from FASB's own PDF. These are believed identical in substance; the
   codified wording is not verified here.
3. **Scherer & Harhoff (2000) article text.** ScienceDirect 403'd; RePEc records
   *"No abstract is available for this item."* The 48–93% figure and the "should
   not be judged negatively" conclusion are reported from indexing records and
   flagged UNVERIFIED in §4.1. Citation confirmed; text not read. Griliches (1990),
   which I did read in full, carries the same claim independently.
4. **Gompers (1995) abstract, verbatim.** Wiley 403'd. Citation confirmed via
   RePEc; abstract wording reported as UNVERIFIED in §3.2.
5. **Steve Blank's HBR article.** Paywalled. I quoted his **own site's** version
   (*The Fatal Flaw of the Three Horizons Model*, 2019-01-08). Same author, and the
   HBR piece's own strapline matches; wording between the two is not compared.
6. **McKinsey's own statement of the three horizons.** mckinsey.com timed out at
   60s. Origin (Baghai, Coley & White, *The Alchemy of Growth*, 1999) is **not
   verified from a primary source** in this pass and is deliberately not asserted
   in §3.4 — every horizon quotation there is Blank's.
7. **Cooper's peer-reviewed Stage-Gate definitions** (JPIM 2008 "Perspective:
   The Stage-Gate Idea-to-Launch Process"; the Wiley reference-work chapter). Both
   paywalled. §3.1 and §3.4 quote **Stage-Gate International**, Cooper's own
   organisation — a first-party commercial source, not the peer-reviewed article.
   Recorded as a known downgrade.
8. **Citation-weighting critiques of patent metrics** (self-citation, examiner-added
   citations, field-normalisation). Not sourced. §5.3 says so rather than asserting
   them.
9. **Survivorship bias in project post-audits.** No primary study of capital-project
   post-audit populations was reached. §5.4 states the argument as a structural
   inference and labels it as such. Hindsight bias, by contrast, is sourced to
   Fischhoff 1975 in full.
10. **A published corporate delegation-of-authority schedule / authorisation
    matrix** as a primary artifact. Not reached. §2.2 uses the public-finance
    version (MPM), which is better evidenced but is not what a company's DoA
    document looks like. Signature-threshold bands in corporate practice are
    therefore described, not sourced.
11. **Whether any firm has been documented gaming a vitality index.** §5.2
    establishes the *incentive* from 3M's filed payout curve. It does not establish
    the *abuse*, and does not claim to.
12. **IAS 38's interaction with internal-use software** (IAS 38 ¶¶57 + SIC-32) and
    US GAAP's software carve-outs (ASC 350-40, ASC 985-20) — which do permit
    capitalisation and are the exception most relevant to a software house. Noted as
    out of scope for this pass; it is the obvious next question.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
