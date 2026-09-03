# The Garage — first cohort session (live coding + workflow harvesting)

> ⚠ AI draft · not run · not tested · not reviewed
> Karant reads documents and proposes approaches. It cannot execute code.

**A proposal for Anak's review.** This plans milestone **C1** (tracker:
"First cohort session — live coding, night slot"), for the three named
recruits in **Romania / England / Florida**, proposed **Thursday ~21:00 BKK**.
Nothing here is decided — the time, the format, the per-attendee project
grants, and every promotion of a harvested workflow are the sponsor's calls.
This document supplies the material the gate rules on, and marks its own
open judgements inline as **[Anak decides]**.

Grounding: `docs/record/coordination-patterns-2026-0901.md` (the ten
coordination patterns and their agent constraint-checks), the research-agent
typology (`docs/record/gaps.jsonl` g-20260902-81e371 — four types:
product-research, person-anchored, community-subscription, paper-lead
branching), the workflow maturity ladder (issue #103 / g-20260901-13ba9e —
**asked → skilled → delegated → orchestrated → declared → registered**), and
CLAUDE.md's working agreements.

---

## 1 · Critique of the plan as stated

**What is strong.**

- **Pre-selection is the single best decision here.** "People who understand
  live-coding basics" removes the biggest failure mode of a live-coding
  demo — spending the hour on environment setup and terminology instead of on
  what is new. It lets the session open at the interesting altitude.
- **Harvest-live, not lecture.** Taking each attendee's *own* workflow and
  building it in front of them converts a demo (passive, forgettable) into a
  personalised proof (their problem, solved, with them in the room). It is the
  difference between "here is what the tool does" and "here is what the tool
  did for **you**, just now."
- **A scoped project per attendee is a retention mechanism, not a giveaway.**
  It gives each person a live surface to return to, which is what keeps a
  cohort a *community* rather than an event that happened once. This is the
  master–apprentice pattern adapted correctly (coordination-patterns §6): the
  craft has to live in a *harness the person keeps*, or the session evaporates
  the moment it ends.
- **Gradual promotion of workflows** matches the house's own maturity-ladder
  doctrine (#103) — nothing is declared reusable on day one; it earns the
  climb on evidence.

**What is risky.**

- **Live harvesting is the highest-variance thing you can do on stage.** An
  attendee's real workflow can be under-specified, need a credential you don't
  have, touch a system you can't reach, or simply be too big to finish in a
  slot. If one harvest stalls, the whole room watches the tool fail to deliver
  its headline promise. → Mitigation is the **pre-harvest intake** and the
  **time-box + graceful-degrade rule** in §4. Do not go in cold.
- **Three timezones means the tail of the session lands in three different
  parts of people's day.** Florida is mid-morning and fresh; Romania and
  England are late-afternoon sliding into evening; the host (BKK) is late at
  night. Attention asymmetry is real and it worsens the longer you run (§2).
- **Q&A-heavy with no core members to carry answers** (the tracker's own note)
  means *every* question routes to Anak. With three attendees that is
  survivable; it does not scale, and it means dead air is Anak's to fill
  alone. → Pre-seed a short FAQ and have a support agent drafting answers in
  the background (§5).
- **"Tool-access free, conditional" — the condition is unstated.** Free access
  with no stated condition trains people to treat it as a giveaway; a stated
  condition ("stay active in your project", "one workflow contributed back")
  makes access a membership, which is what keeps the community alive. → Name
  the condition before the session, in the invite. **[Anak decides]** what it
  is; §6 proposes tying it to the maturity ladder.
- **Honesty constraint applies on stage too.** The product's differentiator is
  refusal-grade honesty (g-20260901-ed8d6a). If a harvested workflow produces
  code live, the AI-draft banner rules apply *out loud*: what was built is a
  draft, not run, not tested — say so in the room. A live demo is exactly
  where the temptation to say "it works" is strongest and most damaging.

**What is missing.**

- **No stated cohort size or names.** The plan says three regions but the
  run-of-show depends on N. This document assumes **~3 attendees** (one per
  region). If N grows past ~4, harvesting-all-live breaks and you move to
  harvest-2-live-plus-queue-the-rest (§4). **[Anak decides]** the roster.
- **No pre-session intake.** Harvesting live without knowing each person's
  workflow in advance is the risk above. A 3-question intake form sent with
  the invite de-risks the whole session (§4).
- **No definition of "active" for the scoped projects.** Retention is the
  stated goal but "active" is unmeasured. §6 proposes the measure.
- **No fallback if a harvest cannot be built live.** There must be a
  pre-scoped "house" workflow Anak can harvest-on-himself if an attendee's
  turns out infeasible, so the *mechanic* is always demonstrated even when a
  particular input fails (§4).
- **No record of what was harvested.** Each harvest is a candidate for the
  maturity ladder; if it isn't written to the ledger at the moment it's built,
  it evaporates (the "memory is not a queue" rule, CLAUDE.md). §6 wires this.

---

## 2 · Duration and the timezone window

**The window (Thursday, from the tracker's own math):**

| Start 21:00 BKK | +90 min → 22:30 BKK | +120 min → 23:00 BKK |
|---|---|---|
| Bucharest 16:00 → | 17:30 | 18:00 |
| London 15:00 → | 16:30 | 17:00 |
| Florida 10:00 → | 11:30 | 12:00 |

All three attendees are awake at every point in both windows. The constraint
is **not** anyone being asleep — it is the *asymmetry of freshness* and the
host's own night:

- **Florida (10:00, mid-morning)** is the most comfortable seat and stays
  comfortable however long you run. Slack is on this side.
- **Romania (16:00) and England (15:00)** slide from late-afternoon into
  early-evening — into the dinner/wind-down band as the session extends past
  ~18:00 / 17:00 local. Attention thins on this side.
- **BKK (21:00 → late)** is the host's night. Anak carries the whole session
  live; his sharpness is the scarcest resource in the room and it degrades
  latest-at-night, not earliest.

**Recommendation: 90 minutes, hard stop, plus an optional 30-minute open lab
after the stop** for anyone who wants to stay (Florida especially will).

**Why 90 and not 120:**

- Three live harvests need real time (§3 budgets them at ~15 min each = 45
  min), but the binding limit is not the agenda — it is the European tail and
  the host's night. 90 minutes ends before Romania/England hit dinner and
  before Anak's night runs long. 120 pushes both.
- A hard stop at 90 with an *optional* overtime respects everyone's clock
  while giving the keen ones more: the people who stay for the open lab
  self-select as the future core members, which is exactly who you want extra
  time with.
- If the roster grows past ~4, do **not** extend the session — extend the
  *format* (harvest 2 live, queue the rest to their projects as async
  follow-ups). Duration is capped by the tail, not by the work.

**The tradeoff, stated plainly:** 90 minutes is not enough to harvest four or
more workflows to completion live. The choice is deliberate — a short session
that ends while everyone is still fresh, with depth pushed into the per-person
projects afterward, beats a long session that finishes into three tired
timezones. **[Anak decides]** if he'd rather run 120 to fit a fourth harvest;
the cost is the European dinner band and a longer host-night.

---

## 3 · Run of show (90 minutes)

Times are elapsed from the 21:00 BKK start. Roles: **Host** (Anak),
**support agents** (§5), running throughout in the background.

| Elapsed | Segment | What happens |
|---|---|---|
| 0:00–0:08 | **Open + frame** | Welcome; one-sentence what-Karant-is; the honesty frame stated out loud ("everything I build live is a draft — not run, not tested — and I'll say so"); the shape of the next 90 min. No slideware. |
| 0:08–0:20 | **The new capability — one showpiece** | ONE thing they can newly do, shown live end-to-end on a *pre-scoped* example (not an attendee's yet — a known-good one, so the opener never stalls). The point is the *way of using*, not the feature: narrate the moves, the tool calls, where the human judgement gates sit. |
| 0:20–0:24 | **Set up the harvest** | Explain the mechanic: "give me a workflow you think an agent could help with; I'll build it into a capability now, in your own project." Confirm the three intake submissions (§4) on screen. |
| 0:24–0:39 | **Harvest 1** (Florida — freshest seat leads) | Build attendee 1's workflow live in *their* scoped project. Time-boxed 15 min, graceful-degrade rule active (§4). |
| 0:39–0:54 | **Harvest 2** (England) | Same, attendee 2. |
| 0:54–1:09 | **Harvest 3** (Romania) | Same, attendee 3. |
| 1:09–1:19 | **What just happened + the ladder** | Recap each harvest as an artifact the person now *owns* in their project; name which ones look like they could climb the maturity ladder later (§6) and how promotion works. Set the "stay active" condition on tool access. |
| 1:19–1:28 | **Q&A** | Support agent has been drafting answers to questions raised live; Host fields them. FAQ pre-seeded so no dead air. |
| 1:28–1:30 | **Close + what's next** | Each person leaves with: their project, their harvested workflow, the access condition, and one concrete next action. Name the next touchpoint so the cohort has a forward date (the post-milestone-vacuum worry, g-20260901-497f24). |
| 1:30–2:00 | **Optional open lab** | Hard stop is at 1:30; this is opt-in overtime for the keen. Deeper harvest, side questions, the self-selecting future core. |

Ordering note: **Florida harvests first on purpose** — the freshest, most
daytime seat sets the tone and de-risks the first live build; the European
seats, sliding toward evening, go later while still fresh enough. If a harvest
must be cut for time, cut *depth* within a slot (ship a working skeleton,
queue the rest async to the project), never a whole attendee's slot — everyone
gets built-for, or the personalised-proof value is lost for the person skipped.

---

## 4 · The harvesting mechanic — build live without derailing

The mechanic has four parts: **intake before**, **a bounded build during**, a
**graceful-degrade rule**, and **project assignment**.

**(a) Pre-harvest intake — the single biggest de-risker.** With the invite,
send each attendee **three questions**:

1. Name one workflow you do repeatedly that you think an agent could help with.
2. What are the inputs (a file? an email? a spreadsheet? a website?) and what
   is the output you want?
3. What would "done" look like for one run of it?

This does three things: it lets Anak (and a support agent, §5) **pre-scope
each workflow before the session** — confirm it is feasible in ~15 min, reaches
no system Karant can't touch, and needs no credential you don't have; it lets
you **reject or reshape an infeasible one privately** rather than on stage; and
it gives you a **fallback** (below). Robert's receipt→accounting automation
(#114) is a live example of exactly this shape of workflow — worth having in
mind as a template of what a good harvest input looks like.

**(b) The bounded build.** In the slot, build **one thin working slice**, not
the whole workflow. The goal of the 15 minutes is a capability that runs *once*
on *one real input* the attendee brought — a skeleton that visibly does the
thing, with the rest queued as written next-steps in their project. Narrate the
human-judgement gates as you go (this is the "way of using differs" lesson: the
tool proposes, the person gates). Everything built carries the AI-draft banner
and is called a draft out loud.

**(c) The graceful-degrade rule — so a stall is never a failure.** A live
build can go wrong. Pre-agree the ladder of fallbacks, in order, and never
fight a stall live:

1. **Working slice ships** → great, that's the target.
2. **Slice stalls on a real obstacle** → name the obstacle out loud (this is
   *on brand* — refusal-grade honesty is the product), write it as the first
   next-step in the project, and move on. A named blocker is a better demo than
   a faked success.
3. **The workflow turns out infeasible live** → fall back to the **house
   workflow**: a pre-scoped workflow Anak keeps ready, harvested on himself, so
   the *mechanic* is always shown even when a specific input fails. The attendee
   still gets their project and an async follow-up on their real workflow.

Never let the room watch a stall get fought silently — the whole point of the
honesty frame in segment 1 is that a named stall is a feature.

**(d) "Scoped project per attendee" — how it's assigned.** One Karant project
(org/workspace) per attendee, created **before** the session so it exists when
their harvest starts. The harvested workflow is built *into that project*, so
what they own at the end is real, in a real place, scoped to them by RLS (the
security boundary is the database, not the UI — CLAUDE.md non-negotiable). The
project is the retention surface and the unit of the "stay active" access
condition (§6). **[Anak decides]** the naming and exactly what a fresh
attendee project is seeded with. Provisioning is a `wizard`-shaped task (human
steps: create org, add member by email — migration 0040 — grant scoped access)
and should be done and verified *before* the session, not live.

---

## 5 · Agent types that support the session

The research-agent typology (g-20260902-81e371) names four types by *search
strategy*. They are **research** agents — their job is the **preparation and
follow-up around** the session, not live facilitation on stage (an honest note:
the typology is about how to find things, so its natural fit here is the
before/after, not the during). Each is briefed *by type*, which is the whole
point of naming them:

- **Person-anchored — "find THE guy, branch from them."** Runs **before** the
  session, once per attendee: research each recruit — what they actually do,
  what their named workflow really involves, what systems and vocabulary they
  live in — so the harvest lands on their real problem and Anak walks in
  knowing the person, not just a form. This is the highest-value pre-session
  agent because it directly de-risks the harvest (§4a).
- **Product-research — "locate the product, proximity to neighbours,
  SOTA-or-emerging."** Runs **before**: makes sure the one showpiece capability
  (segment 0:08) is genuinely the current edge of what the tooling can do and
  is framed against what attendees may already know — so "here's what's new"
  is actually new, not a re-run of last year's demo.
- **Community-subscription — "the active Reddit, top researchers' Twitter —
  subscribe, don't just visit."** Runs **after / continuously**: this is the
  retention engine. It keeps the cohort a *community* by tracking where these
  people are active and feeding the shared channel — the post-milestone-vacuum
  worry (g-20260901-497f24) is exactly what a subscribe-don't-visit posture
  fixes. It is what turns three scoped projects into a living cohort.
- **Paper-lead branching — "branch from a paper."** The weakest fit for this
  session and honestly optional here — it earns its place only if an attendee's
  workflow touches a technique with a literature (e.g. a retrieval or
  extraction method worth grounding). Keep it on the shelf; name it so it's
  there if a harvest calls for it.

**Live support (not from the research typology, named for completeness):** two
in-session background agents — a **Q&A drafter** (drafts answers to questions
raised live so the Host is never carrying dead air alone, the tracker's stated
Q&A-heavy risk) and a **scribe** that writes each harvest to the ledger at the
moment it's built (feeding §6, honouring "memory is not a queue"). These are
task agents, not standing units; per coordination-patterns §1 they carry *work*
authority only — every binding act (what's said on stage, what's promised)
stays the Host's human gate.

---

## 6 · The maturity-ladder rule — when a harvested workflow climbs out

A harvested workflow is born at the **bottom** rung, in **one** project, for
**one** person. The house ladder (issue #103, g-20260901-13ba9e) is:

**asked → skilled → delegated → orchestrated → declared → registered**

- **asked** — the workflow as the attendee first described it (the intake).
- **skilled** — what the harvest produces live: a capability that runs, in
  their project. **Every harvest lands here and stops here on session day.**
- **delegated** — an agent can run it, not just the person.
- **orchestrated** — it composes with other steps / runs unattended within its
  project.
- **declared** — it is written down as a reusable pattern with its human gates
  explicit (the DSL / `map-workflow` shape).
- **registered** — it is promoted *out* of one project into shared tooling,
  usable by others.

**The promotion rule (proposed — [Anak decides] the exact bar):**

1. **A workflow does not climb on session day.** It ends at **skilled**, in its
   own project. Promotion is deliberate and later — matching the house doctrine
   that nothing is declared reusable on day one.
2. **A workflow earns a rung on recorded evidence, never on enthusiasm.** The
   evidence for each rung is that the workflow actually *ran at that level* — a
   line count is not a run count (the census-evidence defect, g-20260901-ce86de).
   This mirrors the master–apprentice adaptation (coordination-patterns §6): the
   *role/workflow* earns autonomy on record, the member never does by memory.
3. **The climb out of the project — from `declared` to `registered` — is the
   one rung that needs a human gate**, because it makes one person's workflow
   everyone's tooling. That is a binding, outward act (coordination-patterns §1:
   hierarchical approval collapsed to a single human gate). **Only the sponsor
   promotes to `registered`.** Everything below `registered` can climb inside a
   project on evidence; leaving the project is Anak's gate.
4. **The trigger to *consider* a climb** is reuse pressure: the same workflow
   harvested twice across different attendees, or one attendee's workflow that
   another asks for. Reuse-across-people is the signal that a workflow "has
   reason to climb," which is Anak's stated bar. Two independent asks → put it
   in front of the sponsor's gate; fewer → it stays in its project.
5. **Every harvest is written to the ledger the moment it's built** (the §5
   scribe), so the promotion census walks a real record and not anyone's
   memory. A workflow that was never recorded cannot climb, because there is
   nothing to promote.

This keeps the community model honest: each attendee stays active on *their*
workflow in *their* project; only the workflows that prove reusable — by being
wanted beyond the one person — cost the sponsor a promotion decision, and
nothing climbs silently.

---

## Open decisions reserved to Anak

- The **roster** (names, N) and whether to run 90 or 120 minutes for it.
- The **exact "conditional" on free tool access** — §6 proposes tying it to
  staying active in the scoped project and/or contributing one workflow back.
- What a **fresh attendee project is seeded with**, and its naming.
- The **`registered`-rung bar** — this document proposes "two independent asks
  → sponsor's gate"; the number is his.
- The **next touchpoint date** after the session, to close the
  post-milestone vacuum.

---

*Written 2026-09-03 on `anak_dev_ui`. A **proposal** by the age test — what
would make it untrue is the session running differently than planned or a
sponsor decision going the other way, not the repo moving. All naming and every
gate are reserved to the sponsor. Report handle for Anak's answer:
`preferences/report-handles.md`.*
