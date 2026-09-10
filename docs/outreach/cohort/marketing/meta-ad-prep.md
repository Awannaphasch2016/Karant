<!-- DRAFT MARKER: the banner below marks this as an unapproved AI draft.
     Anak removes it when he approves the document. This prepares INPUTS for
     an ad pipeline; it is not an ad buy and launches nothing. -->

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

# Meta Ad — campaign prep (inputs only)

**Status: DRAFT for Anak's review.** This is a **prep document**, not an ad buy
and not a launch. It assembles the inputs a Meta Ad campaign would need so they
are ready when the campaign is built.

> **This feeds an existing pipeline — TO BE LOCATED.** Anak has a separate
> **"Meta Ad pipeline" project** that generates the actual ads. This document
> does **not** build an ad pipeline and does not duplicate it. It prepares the
> raw inputs — audiences, angles, creative directions, the conversion event —
> that such a pipeline consumes.
>
> **Open action for Anak:** locate that pipeline project (repo / folder / tool)
> and record its path or link here:
> `[ Meta Ad pipeline location: __________________________ ]`
> Until it's found, treat everything below as staged input waiting for its
> machine. Nothing here should be pasted into Meta Ads Manager directly — it
> goes into the pipeline first.

**Nothing in this document launches, spends, buys, or posts.** No pixel is
placed, no campaign is created, no budget is set. Those are the pipeline's job
and Anak's decision.

---

## 0. The one thing the whole campaign optimizes for

**Conversion event: a completed cohort signup** — the three-field form on the
landing page (`landing-funnel.md`, stage 3 / section 8).

One event, chosen deliberately. Everything upstream — the audiences, the hooks,
the creative — is measured against this single action, and the ad pipeline
should optimize the campaign toward it and nothing else. A click is not it. A
landing-page view is not it. Only the finished form counts.

- **Event name (for the pixel/pipeline):** `CohortSignup` (or the pipeline's
  own naming — `[slot: match the pipeline's convention]`).
- **Where it fires:** the signup form's success/thank-you state.
- **Prerequisite (for Anak / the pipeline, not built here):** the Meta pixel or
  Conversions API must be on the landing page and this event wired to the form
  success. `[slot — confirm this exists before spend; without it the campaign
  optimizes blind.]`

> **Honesty guardrail carried from the product:** don't let the pipeline
> optimize toward a vanity event (clicks, video views) because it's cheaper to
> get. A cheap click that never signs up flatters the dashboard and empties the
> room. The real event is the only one worth paying for.

---

## 1. Candidate audiences (2–3)

Staged for the pipeline to target/refine. Each names WHO, the SIGNAL Meta can
target on, and WHY it fits. Meta's targeting granularity changes often — treat
the interest lists as directions, not exact selects, and let the pipeline (or
Anak in Ads Manager) resolve them to what's actually available.

**Audience A — Practicing AI-assisted developers (core).**
- **Who:** people who already code with AI tooling and want to go deeper.
- **Signals:** interests/behaviors around Cursor, GitHub Copilot, Claude,
  Claude Code, ChatGPT for coding, VS Code, "AI pair programming", developer
  tool follows; job titles software engineer / developer / indie hacker.
- **Why:** this is the landing page's "for you" reader exactly. Smallest gap
  between ad promise and page promise → highest expected signup rate.
- **Geo/lang:** `[slot — Anak sets. If sessions run in a timezone/language,
  target to it; a live cohort can't serve every timezone.]`

**Audience B — Lookalike / warm-source (highest intent, if a source exists).**
- **Who:** people who resemble those who already engaged with Anak's work.
- **Signals:** a lookalike built from `[slot — an existing source: newsletter
  list, prior cohort/waitlist, site visitors, YouTube/GitHub audience, Karant/
  Galan followers]`.
- **Why:** warm-sourced lookalikes usually beat cold interest targeting for a
  niche, high-context offer like a paid live cohort.
- **Blocker:** needs a real seed audience. `[slot — does one exist yet? If not,
  this audience is deferred until the funnel has produced one, and that's fine
  to say.]`

**Audience C — Adjacent "curious but capable" (scale/experiment, lower prior).**
- **Who:** technical people near the practice but not yet daily AI-coders —
  senior devs, tech leads, technically-founder types.
- **Signals:** software engineering + startup/founder + AI-productivity
  interests, developer conference and newsletter follows.
- **Why:** a controlled expansion beyond the core once A is proven. Expect a
  lower signup rate and a heavier reliance on the "who it's for" filter on the
  page to screen out the unready.
- **Caution:** run only after A has a baseline. Leading with the widest audience
  is how a niche cohort burns budget on unqualified clicks.

> **Recommendation:** start narrow (A, and B if a seed exists). Let the honest
> "not for you if…" copy on the landing page do the disqualifying so paid reach
> stays efficient. Widen to C only on evidence.

---

## 2. Ad angles / hooks (3–4)

Each is a distinct psychological entry point, mapped to a landing-page section
so the click lands on a page that keeps the ad's one promise. Written in Anak's
voice; the hype alternative is named and cut where the temptation exists. The
pipeline should be able to spin variants from each seed line.

**Angle 1 — "Watch a real workflow, not a slide."** *(mechanism / anti-course)*
- **Hook:** "You've done the AI-coding tutorials. Now watch someone drive their
  real workflow with it — live, mistakes included — and try it on yours."
- **Lands on:** hero + "what happens in a session".
- **Why it works:** differentiates from the flood of AI-coding courses. Sells the
  format, which is the actual product.

**Angle 2 — "One change to how you work, every session."** *(concrete outcome)*
- **Hook:** "Leave every session with one real change to your own workflow —
  tried on your own code, not a slide you'll forget by Friday."
- **Lands on:** the promise.
- **Guardrail:** only run this if the sessions reliably deliver it (see the
  landing-page honesty note). If not yet proven, hold this angle back — an ad
  promise the room doesn't keep is the exact failure this product refuses.

**Angle 3 — "A room that tells you when you're fooling yourself."** *(peer proof
/ belonging)*
- **Hook:** "Coding with AI alone, you never hear the better prompt or catch the
  quiet hallucination. In a room of people doing the same work, you do."
- **Lands on:** the promise + who-it's-for.
- **Why it works:** names a real pain of solo AI-coding; sells the peer
  correction that's genuinely hard to get elsewhere.

**Angle 4 — "Bring your own real work."** *(low-friction, self-qualifying)*
- **Hook:** "No curriculum. No homework. Bring the workflow you actually use and
  we'll find the parts the new tooling makes faster — together, live."
- **Lands on:** what-happens + CTA.
- **Why it works:** removes the "I'm not prepared enough" objection and doubles
  as a qualifier — the reader who has no real workflow self-selects out.

> **Cut across all four (hype, do not use):** "Become a 10x engineer", "Master
> AI", "Never write boilerplate again", any income or speed multiplier claim.
> They out-click the honest lines and under-convert, because the landing page
> (correctly) won't back them up — the gap between ad and page is where the
> signup dies.

**Testing note for the pipeline:** these are four *different* angles, not four
rewrites of one — the point is to learn which entry point the core audience
responds to, then produce variants within the winner. Pair each angle with the
audience it fits best (1 & 4 → A; 3 → A/C; 2 → warm B once proven).

---

## 3. Creative directions

Directions and shot lists, not finished assets. The pipeline (or a designer)
produces the actual files; these say what would work and why. **No real person,
logo, testimonial, or metric is fabricated** — every specific is a `[slot]`.

### Static (feed / stories)

- **S1 — The real screen.** A genuine frame of Anak's editor mid-AI-workflow
  (a real prompt + result), lightly annotated with one arrow: "this is the
  session." Honest, on-brand, unfakeable. `[slot: use a real, non-sensitive
  screen capture.]`
- **S2 — The room.** Split frame: "coding with AI, alone" vs "coding with AI, in
  a room that catches your mistakes." Sells peer correction (Angle 3).
- **S3 — Plain-text hook card.** One angle's hook line, large, high-contrast,
  minimal — dev audiences trust text over stock gloss. Cheap to spin one per
  angle for testing.
- **Guidance:** no stock "diverse team high-fiving at a laptop" imagery — it
  reads as fake to this audience and undercuts the honesty spine. Real screens,
  real text, real (permissioned) faces or none.

### Short video (Reels / stories, 10–30s)

- **V1 — Screen-record a real micro-workflow.** 20s of Anak actually doing one
  thing with the tooling, one caption overlay: "This is what a session looks
  like. Bring yours." Highest-trust format for this audience; the product IS the
  demo.
- **V2 — Talking-head, one honest sentence.** Anak to camera: "It's not a
  course. We meet, bring our own real work, and use the new AI tooling on it
  live. If you already code with AI and want to go deeper — that's the room."
  Cheap, authentic, carries the voice.
- **V3 — The correction moment.** A short recreation/real clip of the room
  catching a model hallucination or suggesting a better prompt — the single most
  differentiated 5 seconds the cohort offers. `[slot: only from a real session,
  with participant permission.]`
- **Format specs (for the pipeline):** vertical 9:16 primary, first frame
  legible with sound off, captions burned in, one CTA end-card → the landing
  page. `[slot: confirm the pipeline's aspect/length conventions.]`

---

## 4. The handoff bundle (what the pipeline receives)

When the Meta Ad pipeline is located, hand it exactly this, and nothing that
launches on its own:

1. **Objective:** conversions, optimized for `CohortSignup` (section 0).
2. **Audiences:** A, B (if seed exists), C (deferred to post-baseline) — section 1.
3. **Angles:** four hook seeds with their landing-page targets — section 2.
4. **Creative directions:** static S1–S3, video V1–V3 — section 3, with real
   assets slotted in.
5. **Destination:** the landing page (`landing-funnel.md` → its published URL
   once live). Ad promise must match the page's one expectation.
6. **Budget / schedule / bid:** `[slot — Anak's decision, set in the pipeline /
   Ads Manager, not here.]`

**Explicitly NOT in this bundle and NOT done here:** creating the campaign,
placing the pixel, setting budget, spending money, publishing anything.

---

## 5. What's decided vs. what needs Anak

**Decided (staged input provided):** the single conversion event and its
guardrail, three candidate audiences with signals and sequencing, four
distinct angles mapped to page sections with the hype versions cut, static and
video creative directions, the handoff bundle shape.

**Needs Anak:** locate and record the Meta Ad pipeline project; confirm the
pixel/Conversions-API event is wired to the form; provide the warm seed source
for Audience B (or defer it); set geo/language, budget, schedule; supply real
(permissioned) screens/clips for the creative slots; decide when Angle 2 is
true enough to run. None of these are invented here — inventing a metric, a
testimonial, or a budget would break the same honesty rule the product runs on.
