# Yuanta demo plan — Wed 2026-09-02, ~11:00 BKK

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

Prepared for the sponsor the night before. **Assumption: a 30–45 minute slot**
— the plan is built to a 35-minute core with elastic edges; if the slot is
shorter, cut from the bottom of the ranked list, never from the middle of an
act. Companion files: `objection-map.md` (what they will push on) and
`discovery-questions.md` (what to ask them — this demo doubles as discovery,
because the sponsor has said he does not yet know how this team works
together).

Audience, in the sponsor's own words: the **quantitative department** of
Yuanta, a brokerage — algo trading, their own market makers, a DR product.
Finance-heavy expertise, **just beginning AI adoption**, and internally
uncoordinated: five members each running a separate world — one algo-research,
one database, one client-facing, one DR/market-making, one managing
robot-traded portfolios. They do not clearly know how they work together.

---

## The three strategic positions, stated up front

### 1. Lead with the working style, not with Karant.

Karant is the third act, not the first. Two reasons, both specific to this
room:

- **They are just beginning AI adoption.** Their live question is not "which
  document tool" — it is "what does working with AI actually look like when it
  is real and not a keynote". The sponsor's async human-AI working style is
  the one thing in the deck that answers that question with artifacts rather
  than claims: the CP control pane
  (claude.ai/code/artifact/d6426abc-5c45-45f6-bc2a-9042b189bb7b), the Move
  Board, the report series, today's cross-machine seat check-in. All of it is
  showable live from a phone, which is itself the demonstration.
- **Quants trust evidence in inverse proportion to how hard it is selling.**
  A product pitch opens their defences; a person showing how he actually runs
  his own company opens their curiosity. Karant then arrives as *the
  machinery underneath what you just watched*, not as a SKU.

The inversion from the house doctrine (`docs/reports/demo-arc.md`) still
holds inside act three: the refusals are the peaks, the generation is table
stakes. For this audience that is doubly true — a model that answers is
something they have all poked at in a chat window; a system that **refuses
with a named reason** is something none of them has seen.

### 2. "You are where I was N months ago" — say it only about himself.

The sentence must never be aimed at them. The non-condescending form is
autobiographical and dated: *"Six months ago I was doing this by hand. Here
is the dated record of each step since."* The Move Board and report series
carry real dates; let the timeline do the talking and let them place
themselves on it silently. Never "you are behind", never "you'll get there" —
both cast the speaker as ahead. The working form casts him as a person with
a trail map, and a trail map flatters the hiker. If anyone asks "how long
would this take us?", the honest answer is *"I can show you exactly how long
it took me, with the artifacts — your slope is yours to judge."*

### 3. Their coordination pain is the bridge — and the demo must not pretend to already know their workflows.

Five people, five worlds, no shared picture of how they interlock. That is
not a documents problem or a data problem; it is a **workflow problem**, and
it is precisely the shape Karant is built around: workflows with priced
machine stretches and named human gates, and "waiting on you" defined once
and derived, never stored. But the sponsor does not know their workflows yet
— and guessing them on stage in front of five domain experts is the fastest
credibility loss available. So the mapping runs in the other direction: show
the *shape* (a workflow that stops at a person, a seat that shares the same
brain), then **ask** them where their handoffs hurt
(`discovery-questions.md`), and let their answers become the candidate
workflows. The `yuanta` tenant already exists in karant-stage with two seats
(P'Kob manager, P'Top senior — phantom accounts, declared as such in
`docs/record/phantom-roster-2026-0901.md`) awaiting exactly this content. If
that tenant is shown, say what the phantoms are — mocked seats, not real
people — because this audience will ask, and being caught curating is worse
than declaring.

---

## The ranked show-order

Ranked by expected value for this audience. Timings assume the 35-minute
core.

| # | act | time | what happens | why this rank |
|---|---|---|---|---|
| 1 | **Cold open: run the company from the phone** | 0–4 | One sentence of who he is, then the phone comes out: the CP control pane, live — agents working *right now*, while he is in their meeting room. No slides. | The strongest single proof in the inventory, and it costs nothing to show. It answers "is this real?" before anyone asks it. |
| 2 | **The working style, with the dated trail** | 4–12 | Move Board and the report series: how work is assigned, driven, and reported asynchronously; today's cross-machine seat check-in as the freshest exhibit. The autobiographical timeline (position 2) lives here. | This is what he is selling first — the style itself. Artifacts with dates, not claims. Attention is highest in these minutes; spend them on the sellable that only he can deliver. |
| 3 | **"More seats in the car"** | 12–17 | Adding a person to a project = a seat sharing the same brain. If connectivity allows, show the Daytona second machine racing-remote live from the phone. If it does not connect within ~30 seconds, describe it and move on — see the do-not list. | The direct answer to their stated pain: five members in five worlds is five cars. One project, more seats, one shared context. This lands the coordination story *before* Karant is named. |
| 4 | **Karant: the three-state answer contract** | 17–28 | The same machinery as Thursday's client demo, preflight-verified 12/12. Answered (verbatim quote + resolvable anchor) → Silent → and the summit: the **coverage-gate refusal that names the missing file**. Per house doctrine: two-beat silence after the refusal, then claim it as intent — *"it checked whether the documents could answer before it searched, because a system that searches first always finds a reason to answer."* | The magic moment, deliberately placed after trust is established. For quants the refusal is the whole pitch: a system that knows the boundary of its own evidence is speaking their professional language (position sizing, model validation, known-unknowns). |
| 5 | **The pivot to them: discovery** | 28–35 | "You've seen how I work and what the machinery refuses to pretend. Now — how do the five of you actually hand work to each other?" Run `discovery-questions.md`. The yuanta tenant exists; their answers are its future workflows. | The meeting's real output. A demo they watched is worth less than a map of their own handoffs they drew themselves. This is also where "just beginning AI adoption" converts: their first step is named by them, not sold to them. |
| 6 | **Close: next steps, at their pace** | 35–40 | The leave-behind pattern from run 1: a working session on their own documents, a deeper technical conversation with test evidence on the table, or nothing yet. | Low pressure closes suit sceptical audiences. The refusal-shaped product deserves a refusal-shaped close. |

**If the slot is 30 minutes:** compress act 2 to 5 minutes and act 4's
Answered/Silent states to one each; the refusal and the discovery pivot are
untouchable. **If 45:** the extra minutes go to discovery (act 5), never to
more product surface.

**Abort lines.** Phone artifacts: if the CP pane or Daytona view will not
load, say so and move — *"this is live infrastructure, and live means
sometimes unreachable; the dated reports show the same thing cold."* Karant:
the Thursday abort doctrine applies — a failure narrated out loud, with the
kept record beside it, is objection O14 answered live
(`docs/reports/demo-objections.md`).

---

## What NOT to show, and why

Overreach kills trust with quants faster than with any other audience — they
are professionally trained to price the gap between a claim and its evidence,
and one inflated claim reprices everything said before it.

- **Do not show code generation / the Factory.** Their code is trading code;
  a draft that might be wrong is not a curiosity to them, it is money. The
  honest answer to "does the generated code run?" is *"it is a draft; where a
  build ran, the banner says so and asserts no outcome"* — true, and the
  wrong first impression for this room. The Factory earns its place in a
  later, scoped conversation, not in the first 40 minutes.
- **Do not touch their numeric/market data, or imply Karant would.** Karant's
  corpus is documents. Claiming relevance to tick data, order flow, or their
  databases would be inflation — and their database member would test it in
  one question. The honest line is in `objection-map.md` Y3.
- **Do not demo on anything resembling their data.** Nothing of theirs is
  ingested, and improvising "imagine this is your research" invites the
  comparison the demo cannot survive. The Thai government corpus is shown as
  what it is: the real corpus of a real client domain.
- **No latency, throughput, or turnaround numbers.** None are measured
  (house rule, O11). In a room where latency is a P&L term, an unmeasured
  latency claim is the single fastest way to be re-classified as a vendor.
- **No "AI picks stocks / improves alpha / helps trading decisions"
  improvisation, even if invited.** They will invite it — it is their
  favourite subject. The honest sentence: *"Karant refuses questions its
  documents cannot answer; your alpha is not in a document I hold, so that
  is a refusal."* Delivered straight, that sentence is the product demo
  repeating itself in conversation — the refusal as brand, live.
- **Do not walk the whole product surface.** Admin panels, MCP connections,
  the factory floor — all exist, none earns minutes here. Every extra
  surface shown is a surface to defend.
- **Do not oversell the Daytona view if it is slow.** A spinner held too
  long converts "live" into "staged". Thirty seconds, then the dated
  artifacts carry it.

## The honesty spine for this room

If one sentence survives the meeting: **every answer resolves to a page,
clause or cell in a real file — or names the file that is missing — and the
machine cannot open its own gates.** And the meta-claim above it, which is
the sponsor's real pitch: *the same honesty discipline governs how the whole
operation is run — every report you saw on that phone is written under rules
that forbid claiming what was not verified.* For a quantitative audience,
that discipline is not the caveat to the pitch. It is the pitch.

---

## Sponsor rulings, late 2026-09-01 (read before the walk)

1. **Confirmed: the Aha lands on visual/prototype.** The sponsor's own read of
   this team: they form their "aha" moment at visual + prototype demo style —
   which ratifies act 1's cold-open (live CP pane) and argues for keeping every
   act SHOWN, never described, wherever a surface exists.
2. **New closing beat — the VENUE roadmap (describe, never fake).** After the
   discovery pivot, one minute on the most-mature future: a shared venue
   (channel-style) where each member's seat — phantom identities already exist
   holding their real roles — coordinates on ONE problem at different paces,
   each from their own tools, harvesting Karant workflows as they go. Say
   plainly it is a roadmap, not built; the phantom roster + tenancy report are
   the evidence the foundation exists. Do NOT attempt to stand a venue up
   before 11:00.
3. **Nordize is not part of this demo** (clarified out-of-band): he is
   clearing the infrastructure backlog; the demo is the sponsor's alone.

## 03:0x UTC UPDATE — THE VENUE IS LIVE (roadmap beat upgraded to a live act)

**URL: https://opulent-parakeet-6v75vxp74xrh5j-3000.app.github.dev/assets/venue.html**
(no login needed; loads in ~1.2s from the public internet — verified end to end)

Insert as act 5b, after the discovery pivot (~3 min): open the venue — channel
`yuanta-venue`, five declared demo identities matching THEIR five roles, a
seeded in-character storyline (new DR listing → MM parameter review). ONE live
action: pick Client-Desk in the dropdown, post a line, watch it appear. The
honest frame, verbatim from the crib: an open-source venue we evaluated —
carrier open, engine closed — used AS a venue, not adopted as infrastructure.
DO NOT demo approvals. 30-second abort rule applies; the roadmap slide remains
the fallback. Full crib: docs/outreach/yuanta/venue-crib.md.
