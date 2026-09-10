# Binary vs continuum scales for agent value-judgments — a literature survey

*Record · 2026-09-02 · reconnaissance pull, web read-only · sponsor's question:
when should an agent's value-judgment be a 0/1 and when a score?*

The sponsor's own analysis, quoted as the hypothesis under test:

> Binary → countable, votable, analyzable, fine-tunable ("right 3 times, wrong
> 2 — a voting mechanism, predictable"). Continuum → easy to set up (any agent
> emits a score) but hard to maintain ("how do you know the judgment is
> accurate?").

Five fields study this question, and they largely agree — including on the one
point his framing leaves implicit: **the two scales are not rivals; they are
the same judgment at two stages.** Signal detection theory says it outright
(§4), and the LLM-as-judge literature rediscovered it empirically (§5).

---

## 1 · Measurement theory: what each scale licenses

**Primary source.** S. S. Stevens, "On the Theory of Scales of Measurement,"
*Science* 103 (1946), 677–680. The founding move:

> "Measurement, in the broadest sense, is defined as the assignment of
> numerals to objects or events according to rules."

Stevens' four levels — **nominal, ordinal, interval, ratio** — are defined by
the transformations that leave them meaningful, and each level licenses a
strictly larger set of statistics. Nominal (labels, of which binary is the
two-category case): mode and frequency counts. Ordinal (rank without equal
intervals): median, percentiles. Interval (equal intervals, arbitrary zero):
mean, standard deviation. Ratio: everything, including geometric means.

**What this settles for the sponsor's question.** His "countable, votable,
analyzable" claim for binaries is Stevens' nominal-scale license: counting is
the operation nominal data supports *fully and honestly*. His discomfort with
scores has a precise name: an agent-emitted 1–10 score is at best **ordinal**,
and averaging it — the operation everyone immediately performs — requires
**interval** status nobody has established. The number arrives dressed as
interval data and is licensed only as ordinal. That is the maintenance burden
he sensed: not that scores are wrong, but that the default operations on them
are unlicensed.

**Caveat, honestly held.** Stevens' proscriptions are contested. Lord (1953,
"On the statistical treatment of football numbers") and later Velleman &
Wilkinson (1993) showed the statistics do not know where the numbers came
from, and means of ordinal data are often *pragmatically* fine. The typology
is a warning label, not a law. Unsettled — but the warning direction is not:
nobody argues that counting binaries over-claims.

---

## 2 · Psychometrics: can two raters even agree?

**Binary/nominal agreement.** J. Cohen, "A coefficient of agreement for
nominal scales," *Educational and Psychological Measurement* 20 (1960), 37–46.
Kappa corrects raw agreement for chance: κ = (Pₐ − Pₑ)/(1 − Pₑ). Cohen's
critique of percent agreement — that raters guessing produces apparent
agreement — is exactly the correction an agent-voting scheme needs: **three
agents agreeing means little if the base rate makes agreement cheap.** A
"right 3 times out of 5" vote must be read against what agreement-by-chance
would produce.

**Continuous/ordinal agreement.** Krippendorff's alpha (Hayes & Krippendorff,
"Answering the call for a standard reliability measure for coding data,"
*Communication Methods and Measures* 1 (2007), 77–89) generalizes: it
"measures agreements for nominal, ordinal, interval, and ratio data, rendering
the reliabilities for such data fully comparable across different metrics,"
for any number of raters, with missing data. ICC serves the same role for
truly continuous ratings. The field's answer to "how do you know the judgment
is accurate?" is: **you don't, but you can know whether it is *reliable*, and
reliability is measurable at every scale level** — the machinery just gets
heavier as the scale gets richer.

**The Likert critique.** S. Jamieson, "Likert scales: how to (ab)use them,"
*Medical Education* 38 (2004), 1217–1218: Likert response categories "have a
rank order, but the intervals between values cannot be presumed equal,
although researchers frequently assume that they are"; for such data only
median/mode and nonparametric tests are licensed. This is Stevens' warning
landing in practice, forty years on, still being ignored — evidence that
**the interval-assumption failure is a standing trap, not a beginner's
error.**

**Forced choice.** Psychometrics' own move away from ratings: forced-choice
(ipsative) formats were introduced precisely because rating scales admit
response styles — leniency, central tendency, acquiescence — that comparisons
squeeze out. The same trade returns in §5 as pairwise-vs-pointwise.

---

## 3 · Forecasting science: the continuum's accuracy question has an answer

The sponsor's hardest question — "how do you know a score is accurate?" — is
the founding question of forecast verification, and it is *solved* for one
kind of continuum: **probabilities of resolvable events.**

**Primary sources.** G. W. Brier, "Verification of forecasts expressed in
terms of probability," *Monthly Weather Review* 78 (1950), 1–3 — the quadratic
score. Murphy (1973) decomposed it into **uncertainty + reliability
(calibration) + resolution**. Gneiting & Raftery, "Strictly Proper Scoring
Rules, Prediction, and Estimation," *JASA* 102 (2007), 359–378, verbatim:

> "In prediction problems, proper scoring rules encourage the forecaster to
> make careful assessments and to be honest."

and, on elicitation: "the role of scoring rules is to encourage the assessor
to make careful assessments and to be honest."

**What this gives the decision rule.** A continuum score is auditable **iff it
is a probability of something that resolves.** Then calibration curves answer
"is the judgment accurate" mechanically: of everything scored 0.8, did 80%
happen? A proper scoring rule makes honesty the optimal policy — the
continuum's maintenance problem becomes a measurement problem with standard
instruments. A 1–10 "quality" score that resolves against nothing has **no
Brier score, no calibration curve, and no propriety guarantee.** That is the
line between a maintainable continuum and a decorative one.

**Against premature binarization.** Friedman, Baker, Mellers, Tetlock &
Zeckhauser, "The Value of Precision in Probability Assessment," *International
Studies Quarterly* 62 (2018), 410–422 — 888,328 Good Judgment Project
forecasts: coarsening numeric probabilities into qualitative bins (including
bins recommended to intelligence analysts) "consistently sacrifices predictive
accuracy," and accuracy declined monotonically as bins got coarser. The best
forecasters used the finest granularity meaningfully. **Rounding a calibrated
continuum to a binary throws information away — measured, at scale.** So the
sponsor's binary preference is right for *deciding and counting*, and wrong
for *storing and aggregating* upstream belief.

---

## 4 · Signal detection theory: the two scales are one thing at two stages

**Primary source.** D. M. Green & J. A. Swets, *Signal Detection Theory and
Psychophysics* (1966); Swets, *Signal Detection Theory and ROC Analysis in
Psychology and Diagnostics* (1996). SDT's model: evidence is **continuous**
(overlapping noise and signal distributions); the decision is **binary**,
produced by comparing the continuous evidence to a **criterion** (threshold).
The ROC curve then "provides separate measures of two independent aspects of
performance, sensitivity and the decision criterion" — it "can isolate the
effect of the placement of the decision criterion … so that a pure measure of
intrinsic discrimination acuity is obtained."

**What this settles — the survey's central finding.** Binary vs continuum is
a false opposition. SDT's architecture is: *judge on the continuum, decide at
a declared threshold, evaluate the two separately.* Sensitivity (d′, AUC) is
a fact about the judge; the criterion is a **policy choice** about the
relative cost of misses and false alarms, movable without touching the judge.
A system that emits only binaries has fused the two, so nobody can tell a dull
judge from a misplaced threshold. A system that emits only scores has refused
to decide. The mature form carries both, with the threshold written down.

House instance, noted for the record: `src/lib/answer/gate.ts` is exactly this
shape done deliberately — a continuous-ish underlying state (coverage counts)
collapsed to a **binary refusal through an exhaustive, declared rule**, with
the header warning that the naive boolean (`ready`) sits at the *wrong
threshold*: two of the three refusing states report `ready = true`. The
binary island is not a rejection of the continuum; it is a threshold whose
placement was reviewed and pinned.

---

## 5 · LLM-as-judge (2023–2026): the decision-relevant evidence

**Pairwise beats pointwise.** Zheng et al., "Judging LLM-as-a-Judge with
MT-Bench and Chatbot Arena," NeurIPS 2023 (arXiv:2306.05685): "strong LLM
judges like GPT-4 can match both controlled and crowdsourced human preferences
well, achieving over 80% agreement" — GPT-4↔human agreement (85%, ties
excluded) *exceeded* human↔human agreement (81%). The same paper catalogues
position, verbosity, and self-enhancement biases. Liu et al., "Aligning with
Human Judgement: The Role of Pairwise Preference in Large Language Model
Evaluators," COLM 2024 (arXiv:2403.16950): existing calibration of direct
scoring is "insufficient," and their pairwise method (PAIRS) "substantially
outperform[s] traditional direct scoring evaluations." The mechanism matches
§2's forced-choice finding: a comparison needs no calibrated internal scale;
an absolute score needs one the model does not reliably have.

**Pointwise scores are unstable.** Haldar & Hockenmaier, "Rating Roulette:
Self-Inconsistency in LLM-As-A-Judge Frameworks," EMNLP 2025
(arXiv:2510.27106): "LLM judges have low intra-rater reliability in their
assigned scores across different runs. This variance makes their ratings
inconsistent, almost arbitrary in the worst case." G-Eval (Liu et al.,
arXiv:2303.16634) conceded the point by design — it samples the judge ~20
times and probability-weights, because one emitted score was too noisy to
trust. A 2025 large-scale audit adds the **consistency–bias paradox**: the
most *reproducible* judges sit in the "consistent but biased" quadrant —
test-retest reliability is not validity (arXiv:2606.19544). This is the
sponsor's "how do you know the judgment is accurate?" confirmed as the
continuum's live failure mode in this exact technology.

**Juries of binaries/preferences work.** Verga et al., "Replacing Judges with
Juries," 2024 (arXiv:2404.18796): "a PoLL composed of a larger number of
smaller models outperforms a single large judge, exhibits less intra-model
bias due to its composition of disjoint model families, and does so while
being over seven times less expensive." Note what carries the result:
**disjoint model families** — Condorcet's independence condition, engineered.
The sponsor's voting instinct is validated *conditional on that clause*, which
`docs/record/coordination-patterns-2026-0901.md` §5 already fixed for this
house: same-model N-agent voting is "one voter with N microphones";
agent voting is a measurement procedure, never a decision procedure, and
consensus never fills `authority`.

**Elo-style aggregation.** Chiang et al., "Chatbot Arena," 2024
(arXiv:2403.04132): millions of *binary* pairwise votes, aggregated by a
Bradley–Terry model into a continuous latent strength — the field's working
proof that **a continuum can be *recovered from* binaries** with known
statistics, rather than elicited directly with unknown ones. The same
architecture underlies RLHF itself (Christiano et al. 2017, arXiv:1706.03741):
reward models are trained from pairwise preferences, not scores — the
"fine-tunable" half of the sponsor's binary thesis is how the industry
actually fine-tunes.

**Unsettled in this literature.** (a) Whether pairwise superiority survives
pairwise's own pathologies — position bias and verbosity bias act on
comparisons specifically, and quadratic cost (n·(n−1)/2 battles) is real.
(b) Rubric anchoring helps pointwise scoring but no consensus exists on how
much or when it closes the gap. (c) The consistency–bias paradox means no
current reliability statistic certifies an LLM judge; the field is still
choosing its instruments.

---

## 6 · Proposed decision rule

Derived from the sources above; each clause carries its warrant.

1. **Model the judgment as SDT: continuous evidence, declared threshold,
   binary output.** Never fuse them — sensitivity and criterion must stay
   separately auditable (Green & Swets; ROC). The threshold is a policy
   choice about error costs and is written down where the decision lives
   (house instance: `gate.ts`'s exhaustive `reason` table).
2. **Anything that gates, counts, votes, or trains is emitted as a binary or
   a pairwise preference** — the scale levels that license those operations
   (Stevens 1946; Cohen 1960) and the formats LLMs emit reliably (Zheng 2023;
   Liu 2024; Christiano 2017). Prefer *pairwise* over *pointwise* whenever
   the question is "which is better" rather than "is this acceptable."
3. **A continuum is admitted only with its audit attached.** Two licenses
   exist: (a) it is a **probability of a resolvable event**, scored by a
   proper rule and checked by calibration curves (Brier 1950; Murphy 1973;
   Gneiting & Raftery 2007); or (b) it is **reconstructed from binaries** by
   a model with known statistics (Bradley–Terry/Elo; Chiang 2024). A raw
   emitted 1–10 with neither license is ordinal at best (Jamieson 2004),
   unstable in current LLMs (Rating Roulette 2025), and may not be averaged.
4. **Do not binarize upstream belief early.** Coarsening a calibrated
   continuum before the decision point measurably destroys accuracy
   (Friedman et al. 2018). The binary is the *last* step, not the storage
   format.
5. **Aggregate binaries by counting only under engineered independence** —
   disjoint model families or declared distinct lenses (Condorcet, in
   statement; Verga 2024's carrying clause; coordination-patterns §5). Read
   every vote count against chance agreement (Cohen 1960). Same-model
   replicas never count as votes.
6. **Reliability before validity, and neither by assumption.** Any judgment
   channel — binary or continuum — reports an agreement statistic matched to
   its scale (κ for binary, Krippendorff's α / ICC upward), and a consistent
   judge is still not certified accurate (the consistency–bias paradox).
   A channel with no reliability measurement is a station that verifies
   nothing.

**Where the rule is honestly unsettled:** Stevens' proscriptions as hard law
(§1 caveat); how far rubric anchoring rehabilitates pointwise scoring; whether
any statistic yet certifies an LLM judge's validity; and the cost crossover
point where quadratic pairwise stops paying for its reliability edge.

---

## Sources

- Stevens, S. S. (1946). On the Theory of Scales of Measurement. *Science*
  103, 677–680.
- Cohen, J. (1960). A coefficient of agreement for nominal scales. *Educ.
  Psychol. Meas.* 20, 37–46.
- Hayes, A. F. & Krippendorff, K. (2007). Answering the call for a standard
  reliability measure for coding data. *Comm. Methods and Measures* 1, 77–89.
- Jamieson, S. (2004). Likert scales: how to (ab)use them. *Medical
  Education* 38, 1217–1218.
- Brier, G. W. (1950). Verification of forecasts expressed in terms of
  probability. *Monthly Weather Review* 78, 1–3.
- Murphy, A. H. (1973). A new vector partition of the probability score.
  *J. Applied Meteorology* 12, 595–600.
- Gneiting, T. & Raftery, A. E. (2007). Strictly Proper Scoring Rules,
  Prediction, and Estimation. *JASA* 102, 359–378.
  https://sites.stat.washington.edu/raftery/Research/PDF/Gneiting2007jasa.pdf
- Friedman, J. A., Baker, J. D., Mellers, B. A., Tetlock, P. E. &
  Zeckhauser, R. (2018). The Value of Precision in Probability Assessment.
  *International Studies Quarterly* 62(2), 410–422.
  https://academic.oup.com/isq/article-abstract/62/2/410/4944059
- Green, D. M. & Swets, J. A. (1966). *Signal Detection Theory and
  Psychophysics*. Wiley.
- Zheng, L. et al. (2023). Judging LLM-as-a-Judge with MT-Bench and Chatbot
  Arena. NeurIPS. https://arxiv.org/abs/2306.05685
- Liu, Y. et al. (2023). G-Eval: NLG Evaluation using GPT-4 with Better
  Human Alignment. https://arxiv.org/abs/2303.16634
- Liu, Y. et al. (2024). Aligning with Human Judgement: The Role of Pairwise
  Preference in LLM Evaluators. COLM. https://arxiv.org/abs/2403.16950
- Verga, P. et al. (2024). Replacing Judges with Juries: Evaluating LLM
  Generations with a Panel of Diverse Models.
  https://arxiv.org/abs/2404.18796
- Chiang, W.-L. et al. (2024). Chatbot Arena: An Open Platform for Evaluating
  LLMs by Human Preference. https://arxiv.org/abs/2403.04132
- Christiano, P. et al. (2017). Deep reinforcement learning from human
  preferences. https://arxiv.org/abs/1706.03741
- Haldar, R. & Hockenmaier, J. (2025). Rating Roulette: Self-Inconsistency
  in LLM-As-A-Judge Frameworks. EMNLP. https://arxiv.org/abs/2510.27106
- A Systematic, Large-Scale Evaluation of LLM-as-a-Judge (2026).
  https://arxiv.org/html/2606.19544v1 (consistency–bias paradox)
- House: `docs/record/coordination-patterns-2026-0901.md` §5 (consensus as
  measurement; Condorcet independence); `src/lib/answer/gate.ts` (binary
  island with a reviewed threshold); `docs/record/gaps.jsonl`
  g-20260901-4f435e (continuum thesis: graded truth requires a valuer;
  estimation-shaped aggregates vs authority binding to one judge).
