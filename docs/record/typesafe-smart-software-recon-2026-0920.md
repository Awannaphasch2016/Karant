# TypeSafe "smart software" recon — 2026-09-20

**Question**: what the founder/CEO of TypeSafe AI means by "smart software" — the
idea in his own words, and what the claim actually is. Asked because Karant is
being offered Jev's typed-judgment-plus-confidence shape as a routing primitive,
and the framing behind it has to be read before it is borrowed.

**Deliberately out of scope**: Jev's benchmark numbers as *evidence* (the
launch post's speed/cost claims are quoted where they carry the argument, never
audited); RLCD's training details (not disclosed in any first-party source
reached); pricing sustainability; competitive comparison with other structured-
output vendors.

**Method**: first-party only, in the order the task set — typesafe.ai's own
pages (manifesto, team, blog), docs.typesafe.ai served as markdown, and the
verbatim transcript of his own conference talk. Journalist summaries were read
only to locate sources and are **not** quoted as evidence of what he meant; where
a first-party text could not be retrieved it is named in *What I could not
establish* rather than substituted. Every quotation below was pulled from the
fetched page, not from a search snippet.

---

## 1. Who the founder is

**typesafe.ai/team**, verbatim:

> TypeSafe · CEO
> **Diogo Almeida**
> Diogo co-invented RLHF and InstructGPT, the methods that lead to ChatGPT and
> GPT4. Previously, he was at Google Brain. His research has helped shape modern
> language models, and he continues to push the frontier of AI systems.

The launch post carries his byline directly — **typesafe.ai/blog/introducing-system-one-models-and-jev**, 2026-09-15, under the title:

> Diogo Almeida, founder, TypeSafe

Self-identification in the talk, **ai.engineer/talks/what-s-next-after-rlhf**
(AI Engineer World's Fair 2026, 18:05), transcript at 0:32 and 1:04:

> So my name's Diogo Almeida. I'm talking about what's next after RLHF.

> Co-author to GPT-4, ChatGPT, RLHF/InstructGPT. Um, the team I was part of
> basically invented post-training as a concept, so, um, very qualified on a lot
> of this stuff. But what makes me somewhat unique here is that I'm one of the
> few people at OpenAI who actually hates on ChatGPT.

Co-founders named on the same page: Sasha Sheng (COO, ex-Meta/FAIR), Erik Gafni
(CTO). Almeida is the one who speaks in the first person about the thesis.

---

## 2. "Smart software" — the phrase, and what it is set against

### 2.1 The phrase is his, and it is spoken, not written

**It does not appear in TypeSafe's written first-party corpus.** It is absent
from the manifesto, the launch post, and all 109 documentation pages indexed at
`docs.typesafe.ai/llms.txt` (checked by full-text grep of every fetched page).
The written pages use *"intelligent software"*, *"AI-powered software"*, *"a
smart decision"*, and *"smart if-statements"*.

The phrase itself is spoken, in his talk. Transcript at 13:24, verbatim:

> We are releasing soon, so, um, if you want to work with us or you want to
> like, uh, you know, be the first-- one of the first to build smart software,
> please sign up on either our mating-- mailing list or careers page.

The thesis statement is the comparative form, at 11:29:

> But, like, what I want is smarter software. Why can't, like, B2B s... Like,
> why can't software just be more expressive? Like, why are the, like, the
> building blocks of software actually still the same?

And the historical claim it rests on, at 10:49:

> Like, when you see, like, the early wording in OpenAI's, uh, charter, it's
> about, like, doing, like, tons of work, not about, like, making profit or
> anything like that. And we used to think that software would get a lot
> smarter, not just cheaper to write, which is kind of the direction we're
> going down right now.

### 2.2 What it is contrasted against — a three-way taxonomy

He puts up a three-diagram slide. The conference's own talk page renders the
slide's taxonomy as a table (this is the *conference's* transcription of his
slide, not his prose — marked as such):

| Software pattern | Where intelligence contributes |
|---|---|
| Traditional software | People specify the workflow |
| Just-in-time software | AI helps produce the code |
| **Smart software** | **AI performs work within the workflow** |

The middle row is a named rival. Transcript at 11:06:

> And I actually really like this phrasing from Garry Tan. Um, uh, I, I think he
> means this as a compliment to, uh, what's going on right now. We're entering
> the golden age of just-in-time software, but I actually think that this is
> like a, like a double-edged sword. Like, I don't w- just want just-in-time
> software, which is cool. I u- I love Claude Code, to be clear, just like I
> love ChatGPT. I would keep using it.

And the reason just-in-time is not enough, at 12:06:

> What we're doing is we're just automating the writing of the software, but
> then it, its expressibility is the same, and that's, uh, that to me is like
> tragic in the state of the world.

The second thing it is set against is the **bolted-on assistant**. At 10:09:

> And kind of like the craziest part of software, in my opinion, is that all of
> the SaaS basically has not changed since 2019. Like, SaaS has not really
> changed in the LLM era except sometimes a chatbot is, like, latched on which
> is, like, kind of insane if you think about, like, the progress made in AI,
> but is actually very predictable when you think that AI is assistance native,
> right?

The written manifesto (**typesafe.ai/manifesto**, "Composable AI: Build Prod, Not
God") states the same contrast without the phrase, verbatim:

> Yet after years and trillions of dollars invested in the industry, most
> software still isn't meaningfully intelligent, and life is mostly the same for
> the average person. That should tell us something: the bottleneck isn't raw
> intelligence. It's that today's intelligence is hard to build on.

**So the definition, assembled from his own words, is:** software whose
*expressive building blocks* include a semantic judgment — intelligence doing
work *inside* the workflow — as opposed to software whose *production* was
accelerated by AI (just-in-time), or software with an assistant attached to the
side of an unchanged workflow (the chat era).

---

## 3. The argument for it

### 3.1 The diagnosis: assistance vs automation is the whole split

His talk's central move is to explain why AI looks spectacular and useless at
the same time. Transcript at 4:29–5:15:

> All the stuff on the left is not just a task that happens to have a human in
> the loop. In the left, the task, the goal of it is to please the human in the
> loop. These tasks are intrinsically human-in-the-loop tasks. The-- Like Claude
> Code's job is not to just make code work. [...] The goal is to please the
> human in it. And on the other side, all of these tasks that seem way more
> basic, the goal is to not have-- remove the human loop. Ideally, it would be
> running in the background in a server that you never even look at, and
> ideally, it eventually becomes like legacy software that you don't really
> worry about. So-- And this is the divide between assistance and automation.

The mechanism he blames, at 6:25 and 6:42:

> And this, I think, provides a really clear answer to everyone in the field
> asking, "Why do all LLMs require a human in the loop?"

> And the simple answer is we literally put them in the loop. The goal of the
> loop is to optimize for human preference. It is not to run software
> autonomously.

And the consequence he calls *by design*, at 6:56:

> And because of that, overpromising is a feature. This is by design.

At 8:22, the asymmetry stated as a claim about the reward model:

> no matter how wrong the models are, they will look right because of the
> asymmetry within the reward model in RLHF.

### 3.2 The business consequence he is arguing from

Transcript at 5:15–5:49:

> This is a longer aside, but the lesson basically every business has learned is
> do not use AI for decisions with stakes to your business.

> Um, a, a common pattern is make sure that all of the costs are to the user and
> not to your business. So, um, it's o-- totally okay to throw the user at
> infinite docs and customer service, but it is not okay to make it make
> expensive decisions. Horrible pattern, but that is the state of AI right now.

### 3.3 What he claims it enables

The unit of automation is *not* a job. Transcript at 11:41:

> it is not about like, you know, an amalgamation of like automating a person's
> work. It's about like, hey, there's this extremely rote work. It's so simple
> that we can like communicate to someone else that this thing should be done,
> and ideally like it, it's so basic that it could be done repeatedly for
> basically free.

The manifesto's version of the enablement claim, verbatim:

> Software has never worked that way. Even the most complex software is built
> out of simple logic and layered abstractions, with every branch auditable. We
> want AI to work alongside existing software as a primitive that any programmer
> can invoke for semantic judgement and decisions, while still using code for
> what it's best at: exact computation.

> Computers can do so much by just branching on bits, imagine if they could also
> branch on common sense, understanding, and intent.

And the layering argument — which is where *safety* enters as a precondition
rather than a constraint:

> Safety is a precondition for layering. You let a component run unattended if
> it's reliable; you only build on top of it if it's trustworthy. It takes trust
> to bury a dependency five layers deep in a system. People will only do so if
> they can inspect it, test it, and constrain it piece by piece, the way we've
> always engineered dependable software.

> Intelligence today is like databases before SQL: powerful, but every use is
> bespoke. Once a smart decision becomes as dependable and invokable as a
> database query, builders will stack them the same way.

The stated objective, in the appendix to the manifesto, quoted because it is the
only place a success condition is given a number:

> There are many definitions of this, but our favorite is global TFP growth
> reaching 3% within five years and holding at that level for ten (unprecedented
> in economic history, but achievable if AI's gains diffuse across the real
> economy).

---

## 4. How it connects to System One / Jev — the primitive claim

### 4.1 The claim stated in his own byline

Launch post, verbatim:

> Think of Jev as a frontier-intelligence function call: unstructured state in,
> typed probabilistic decisions out.

> We built a new stack entirely focused on automation: with a new model
> architecture, parallel sampler for maximum efficiency, and training method we
> call Reinforcement Learning for Calibrated Decisions (RLCD).

The use-case cell in that post's comparison table, verbatim, is where the slogan
lands:

> **AI-Powered Workflows / smart if-statements.** Structured outputs slot into
> ordinary software as fuzzy decision rules: classify, route, score, extract, or
> branch where hand-written logic is too brittle. The surrounding code constrains
> their freedom, making them easier to compose into reliable systems.

The manifesto footnote names the lineage of that slogan, verbatim:

> This is the dream of neuro-symbolic AI: neural networks for perception paired
> with symbolic logic for reasoning. Sometimes cheekily summarized as "smart
> if-statements."

### 4.2 What makes it a primitive rather than a model call, per the docs

**docs.typesafe.ai/introduction**, verbatim:

> TypeSafe exposes three *AI primitives*. Similar to software primitives, our AI
> primitives are modular, composable, structured, reliable, and fast.

The three are `Choice` (returns `choice`, `probabilities`, `confidence`),
`Score` (`score`, `probabilities`, `confidence`), and `Noul` (`noul`, 0–1).
Docs, verbatim:

> You get typed values and probability distributions that your code can branch
> on, sort by, and route with.

**docs.typesafe.ai/concepts/how-to-build-with-system-one**, verbatim, on the
architecture it is asking for:

> TypeSafe is designed for building **AI-powered software**, where code owns the
> workflow and AI handles narrow, structured decisions.

> Code handles deterministic work and owns the control flow. The model appears
> only where the system needs programmable common sense or needs to interpret
> unstructured data. Each AI task is kept atomic and constrained.

Its summary box, verbatim and in full:

> * Keep control flow, deterministic rules, and side effects in code.
> * Break broad judgments into narrow, typed questions with explicit instructions and criteria.
> * Give each question only the context it needs.
> * Use probabilities and confidence to act, ask for review, or escalate.
> * Ask independent questions together, then compose their answers in code.

Three properties are what distinguish this from prompting-plus-parsing, each
quoted verbatim from the same page:

> System One is type-safe by construction. Decisions and probabilities conform to
> the structured software types and JSON schema your code expects, so it never
> has to recover a value from generated prose.

> Questions are evaluated independently and in parallel. One primitive's result
> does not become hidden context that changes another primitive's result.

> Outputs are sortable and can drive smart `if` statements, thresholds, and
> comparisons.

The launch post's falsifiability line on type-safety, verbatim:

> **No type errors**: This would be an easy thing to falsify with just a single
> counter-example, but it is mathematically impossible.

### 4.3 Confidence as a routing signal — explicitly the intended use

This is the live question, and the framing is **not silent on it; it is built
around it.** Homepage, verbatim:

> Jev returns typed decisions with calibrated probabilities, so your software can
> account for uncertainty. Set the thresholds for when it acts autonomously and
> when it asks for review.

> Every Jev decision comes with a confidence estimate, so your software can act
> when confidence is high and escalate when it is not.

**docs.typesafe.ai/confidence**, verbatim:

> If an intelligent system, whether human or machine, cannot express honest
> uncertainty, the system cannot be trusted.

> Confidence gives you a built-in mechanism for the model to say "I'm not sure
> about this one." This lets your code implement different behavior for different
> levels of certainty, which is the foundation for building systems you can
> actually rely on.

The three-path pattern, verbatim:

> **High confidence:** Act automatically. The model has a clear read and you can
> proceed without human involvement.
>
> **Medium confidence:** Proceed with caution. The model has a reasonable answer
> but is not certain. Depending on context, you might ask the user to confirm,
> flag for review, or gather more information before acting.
>
> **Low confidence:** Do not act. Route to a human, request clarification, or fall
> back to a different system. The model is telling you it does not have enough
> information or the question is not a good fit.

And the part Karant's Resource algebra should notice most, verbatim:

> A confidence threshold is not one number. Different actions within the same
> system should be gated at different levels depending on the consequences of
> getting it wrong.

> Where you draw those boundaries depends on the stakes.

**docs.typesafe.ai/patterns/confidence-routing** makes it a named pattern, with
its own one-line summary, verbatim:

> Use confidence as a second axis. The answer tells you what; confidence tells
> you whether to act.

Its worked example gates one intent classification at three different thresholds
— below 0.6 to a human, ≥0.6 for a read-only action, >0.85 for a destructive one
— and states the reason, verbatim:

> The 0.6 floor catches anything the model is genuinely uncertain about. Above
> that floor, each action type has its own threshold based on the consequences of
> acting on a wrong classification.

---

## 5. Stated limits, and what he says it is NOT for

### 5.1 Calibration is a group property, not a per-answer guarantee

This is the single most load-bearing limit for any routing use.
**docs.typesafe.ai/concepts/system-one**, verbatim:

> System One models are trained for calibrated decisions: their probabilities are
> optimized against outcomes to reflect uncertainty. **Calibration is measured
> across groups of predictions; it does not guarantee that an individual answer
> is correct.**

### 5.2 Not for generation, not for arithmetic, not for dates

**docs.typesafe.ai/concepts/system-one**, verbatim:

> System One models do not write replies, produce code, or generate explanations
> of their reasoning.

> Jev currently accepts text input only. It evaluates strings, JSON objects, and
> arrays of text. Images, audio, and video are not supported (yet).

The launch post concedes the trade directly:

> While Jev gives up string generation, it's optimized for structured outputs and
> **can't** hallucinate.

**docs.typesafe.ai/model-jaggedness/jev-1.13** (reviewed 2026-09-17) is an
explicit nine-item failure-mode page. Its opening, verbatim:

> `jev-1.13` is fast, calibrated, and good at common-sense judgment but it is not
> perfect. `jev-1.13` does the best on System One tasks. It may struggle with
> tasks that require additional levels of indirection. It can be quite literal in
> its understanding. It struggles with tasks that require numeric precision.

The nine, as the page lists them: literal reading · math and numbers · date and
time comparison · indirection · large state full of irrelevant detail ·
adversarial content · contradictory instructions and criteria · common-sense
structural invariants · generation. Selected verbatim:

> Jev is not a calculator. We strongly recommend implementing any mathematical
> logic in code.

> `jev-1.13` reads dates as text, not as ordered quantities. Asking which of two
> dates comes first, how far apart they are, or whether one falls inside a window
> is unreliable.

> `jev-1.13` answers the question you wrote, not the one you meant.

> Accuracy falls as the state grows with content unrelated to the decision.

> State is data, and `jev-1.13` does not treat it as hostile by default. Content
> written to adversarially steer the model, whether that is an injected
> instruction, a deliberately misleading framing, or text that argues for its own
> classification, can move the answer.

### 5.3 Limits on the *scoring* primitive specifically

Verbatim, same page:

> Please do not use score outputs (e.g., expectations and probability) to compute
> the exact magnitude of a number between two levels of a criterion. You can use
> the expectation to check if it passes a particular threshold, but `jev-1.13`'s
> score levels are weak in numerical calibration.

### 5.4 Limits he places on his own evidence

The launch post has a "Nuance" disclosure under every claim. Verbatim:

> **Cost per call:** We make our pricing transparent. We can't prove it isn't
> subsidized; we'll need the long-term to prove the sustainability of our pricing

> These content of these workflows were not deliberately chosen nor constructed to
> make our model look good, and are not in our training distribution. However,
> they were made by individuals on our model capabilities team, so some bias
> could exist.

> Our number is not empirical. Schema matching is guaranteed, thus we can
> confidently add 0% into the plots.

And on the System One name itself, in the FAQ, verbatim:

> "System 1 thinking" has also implied error-prone. For reasons we will get into
> in the future, we believe System One Models can be made more reliable than its
> alternatives.

That "for reasons we will get into in the future" is, as of this recon, unpaid.

---

## 6. Vocabulary this recon establishes

| Term | Tradition | One-line definition (sourced) | Source | Why it matters here |
|---|---|---|---|---|
| Smart software | Almeida, spoken | Software whose expressive building blocks include a semantic judgment — "AI performs work within the workflow" | talk transcript 11:29, 13:24; slide taxonomy on the conference talk page | The frame Karant is being asked to compare itself to |
| Just-in-time software | Garry Tan, quoted approvingly-but-partially | AI makes code cheaper to produce; the program's expressiveness is unchanged | talk 11:06, 12:06 | The rival frame he explicitly refuses to settle for |
| Assistance vs automation | Almeida | Assistance optimises to please the human in the loop; automation's goal is to remove it | talk 4:29–5:15 | Karant's factory is neither purely — it *routes between* them |
| System One model | TypeSafe | "a class of AI models built to make fast, structured decisions that software can use directly" | docs/concepts/system-one | The product category |
| RLCD | TypeSafe | "Reinforcement Learning for Calibrated Decisions" — optimises "answers with epistemically honest probabilities on System One tasks" | launch post | The claimed source of calibration |
| AI primitive | TypeSafe | Choice / Score / Noul — "modular, composable, structured, reliable, and fast" | docs/introduction | The "primitive not a model call" claim, concretely |
| Confidence | TypeSafe | a 0–1 statistic collapsing the probability distribution's shape; "The answer tells you what; confidence tells you whether to act" | docs/confidence, docs/patterns/confidence-routing | The routing signal |
| Noul | TypeSafe | a 0–1 answer to "Is this statement true?"; carries no `confidence` field | docs/introduction | A Noul cannot drive a confidence gate — only its own value can |

---

## 7. Applying it to Karant — ANALYSIS, NOT QUOTATION

Everything in this section is my reading. No sentence here is TypeSafe's claim
unless it is inside a quote block above.

### 7.1 Could Jev's confidence drive a routing decision, with "not sure" as its own decision type?

**Yes, and that is the single use his framing most directly endorses.** It is
not an inference from the manifesto; it is the worked example on two docs pages
and a sentence on the homepage. The specific shape Karant proposed — *if the
agent is sure it acts; if not, the not-sure IS the decision and it goes to a
human* — is verbatim the "three paths" pattern, with the low band reading "Route
to a human."

Three things in his own material make that endorsement narrower than it looks,
and all three bite on Karant specifically:

1. **Calibration is a group property.** The docs say so outright (§5.1). A
   confidence gate is therefore a *population* control: over many decisions, a
   0.9 floor buys a known error rate. It is never a per-decision certificate.
   Karant's determinism gradient treats a downward move as legal *with a
   certificate*, and a certificate is a claim about the instance. Confidence
   cannot be that certificate. It can be an input to issuing one, alongside
   something instance-specific — a resolvable citation, a passing check, a
   verbatim quote that exists in the file.
2. **The threshold is per-action, not per-system.** His own example gates one
   classification at 0.6 and 0.85 depending on whether the act is readable or
   destructive. In Karant terms that maps cleanly onto the eleven stations and
   onto `ask_required_rank`: a station whose output is a draft document and a
   station that opens a gate cannot share a floor. If Karant ever adopts this, a
   single `CONFIDENCE_THRESHOLD` constant would be the mistake his own docs warn
   against.
3. **The jagged edges are exactly Karant's corpus.** Dates, numeric precision,
   large states full of irrelevant detail, and adversarial content are four of
   his nine named failure modes — and Karant's inputs are Thai government
   procurement documents: dated, priced, long, and occasionally written to be
   read one way. A confidence number produced over a 40-page TOR with the
   relevant clause buried in it is a confidence number about a distractor-heavy
   state, which his own page says degrades accuracy. The gate would have to sit
   *after* retrieval, over a filtered state — which is, as it happens, already
   the answer contract's order.

A fourth point is Karant's own, not his: **Jev is text-only, and its calibration
is not established on Thai.** Nothing in the reached sources says anything about
non-English performance in either direction (see §8). A confidence threshold
tuned on English examples is not transferable to a Thai clause without
measurement, and Karant's whole posture is that an unmeasured check is worse
than an absent one.

### 7.2 Is "smart software" the same axis as our determinism gradient?

**Different axis — and, read carefully, a mostly-agreeing neighbour rather than
a rival.**

The determinism gradient is an axis of *epistemic standing*: how much a step's
output can be relied on, from code and schema at one end to model judgment at
the other, with movement downward requiring a certificate. It is a **property of
a step**.

"Smart software" is an axis of *architectural location*: where the intelligence
sits — outside the program (chat), around its production (just-in-time), or
inside its control flow (smart). It is a **property of a system's shape**. His
three-row table is not ordered by reliability at all; traditional software is
the most deterministic row and he puts it first as the thing to move past.

Where they touch is the rule both produce: *keep deterministic work in code*.
His summary box says "Keep control flow, deterministic rules, and side effects in
code" and his jaggedness page says "Keep the arithmetic in code" — which is the
determinism gradient's rule stated as an engineering habit rather than as a
licence condition. He arrives at it from composability (a primitive you can bury
five layers deep must be constrained); Karant arrives at it from accountability
(every answer resolves to a page, clause or cell). Same instruction, different
warrant.

They diverge on one thing that matters. **His framing has no concept of
absence.** The three confidence paths are act / confirm / escalate — there is no
fourth path for *"what would answer this was never uploaded."* A Choice
primitive is a closed option set, so a state that does not contain the answer
still yields a distribution over the options he was given; low confidence is the
only signal that anything is wrong, and low confidence conflates "the documents
are silent", "the file is missing", and "the question is ambiguous" — three
states Karant is built to keep apart. Karant's answer contract has three states
because collapsing them is the worst output the product can produce. A
confidence gate over a Choice has two-and-a-half. That is not a flaw in his
design; it is a boundary of what the primitive is for, and it is exactly the
seam where Karant must keep its own machinery.

**Rival framing? No.** Rivalry would require competing answers to the same
question. His answer is "put the judgment inside the workflow and constrain it
with code"; ours is "never let a judgment be reported as stronger than the
substrate it stands on". A system can be smart software and still be graded on a
determinism gradient — indeed his layering argument ("You let a component run
unattended if it's reliable; you only build on top of it if it's trustworthy")
is a determinism-gradient argument with the vocabulary missing.

### 7.3 Where the Resource algebra and the record touch this

Two notes, both mine:

- His per-action thresholds are a **spend** control as much as a safety one. The
  cheap path is the one that acts; the expensive path is the one that wakes a
  person. Karant's Resource algebra already prices the human as the scarcest
  resource, and a confidence floor is the first mechanism reached in this recon
  that puts a *tunable number* on how often that resource is spent. That is the
  interesting part, more than the model.
- If a confidence number ever routes a Karant decision, **the number belongs in
  the append-only record next to the decision**, with the model id and the
  threshold that was in force. A routing decision whose reason is a number
  nobody stored is precisely the failure CLAUDE.md names as a decision with no
  prose behind it — and in this case the number would also be non-reproducible,
  since the model version moves.

---

## 8. What I could not establish

1. **A written first-party definition of "smart software."** The phrase appears
   in his spoken talk only. The taxonomy table that makes it a defined term is
   the *conference's* rendering of a slide, not his prose. A written definition
   in his own hand was not found, and none is claimed above.
2. **The body of "AI: too good to be true, too bad to be useful" (typesafe.ai,
   2026-06-19).** The page is client-rendered from a CMS; both a direct fetch
   and a rendered fetch returned the shell — header, date, title, footer — and
   no body. Given its title it is likely the written version of the assistance/
   automation argument, and it is the most probable home for a written
   definition. **Not read.** Anything in it is unaccounted for here.
3. **His posts on X (@completeskeptic) and LinkedIn (diogomda).** Both are named
   as his by first-party and conference pages; neither was retrievable in this
   pass (authentication-walled). He says in the talk he is "trying to start a
   Twitter" and promises a post that "the original scaling laws were incorrect"
   — that argument is therefore unread.
4. **Whether the slide actually read "Smart software."** I have the conference's
   table and his spoken "smart software" / "smarter software" in the same
   two-minute window. I did not see the slide. Treat the taxonomy's exact wording
   as the conference's, not his.
5. **Any statement about Jev on non-English text.** Nothing in the docs, the
   launch post, the manifesto or the talk says anything about multilingual
   performance or Thai. The jaggedness page does not list language as a
   dimension. Absence of a statement — not a statement of parity, and not a
   statement of failure.
6. **RLCD's actual mechanism.** Named in three places; described nowhere reached.
   The talk explicitly declines: "It is definitely not RLVR. So it is a new
   thing" and no more. The claim "optimized for calibrated decision-making"
   is his; the method behind it is not public in any source read.
7. **Any independent calibration measurement.** Every number is TypeSafe's own,
   and the launch post says so (§5.4). No third-party evaluation of Jev's
   calibration was sought or found, and none is relied on above.
8. **The FAQ answers on typesafe.ai's homepage and launch post.** The questions
   render ("What is Jev good at? Where does it struggle?", "Can Jev still get
   things wrong?", "Is Jev deterministic?"); the answers are lazy-loaded and did
   not come down. Four of the five most limit-relevant first-party sentences on
   the site are probably in there. §5 is built from the docs instead.
9. **Whether `confidence` has a stable definition across model versions.** The
   docs give a formula only in a demo widget for the three-option case and say
   "you are never locked into our definition." Whether TypeSafe's own computation
   is versioned, and what happens to a tuned threshold when it changes, is not
   stated anywhere reached. For a system that would persist thresholds, this is
   the open question I would ask them first.
10. **Pricing durability.** Quoted as claimed, not established; they say
    themselves they cannot prove it is not subsidised.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
