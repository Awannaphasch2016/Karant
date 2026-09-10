# RECON-PULL — scheduling tools, and what actually moves a lurker

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

**For** Anak · **Date** 2026-09-04 · **Kind** territory scan of outside
practice. Record, not rule. Nothing here was tested on our community; every
claim below carries its own evidence grade.

**Situation.** Karant has a Discord, a forming cohort ("The Garage", ~6
invitees), and client users. The problem is INACTIVITY — people lurk. The
proposed intervention is **FDE office hours**: pre-opened calendar slots, a 1:1
call where Anak helps someone solve their real problem using the harness.

Two questions, answered separately because they are separately decidable:
**Part 1** is a tool purchase (small, reversible). **Part 2** is whether the
intervention is the right one at all (large, and the actual question).

**Evidence grades used below:** `RESEARCH` (peer-reviewed or controlled
experiment) · `CASE` (a named community/company reporting its own numbers) ·
`PRACTITIONER` (an experienced person's stated judgement, no numbers) ·
`VENDOR` (a company with an interest in the answer).

---

# PART 1 — SCHEDULING TOOLS

All facts below were read off the vendor's own pages on 2026-09-04. Where a
vendor page did not state something, it is marked **unconfirmed** rather than
guessed.

## Calendly

- **Free tier** — [calendly.com/pricing](https://calendly.com/pricing): **one
  event type, one calendar connection**, customisable booking page. No branding
  removal, no automated reminders. Stripe/PayPal connection is listed on Free
  and Standard. A booking-volume cap on Free is **not stated** — paid tiers say
  "unlimited meetings … no booking cap", which implies but does not confirm a
  Free limit.
- **Paid** — Standard $10/seat/mo, Teams $16/seat/mo, Enterprise from
  $15,000/yr with a 50-seat minimum.
- **Pre-selected slots** — **date-specific hours**
  ([help](https://calendly.com/help/how-to-set-your-availability)), and the page
  states *"Available to: All users / Plans: All plans."* So one free event type
  + date-specific hours = exactly the office-hours pattern. **One-off Meetings**
  are the wrong tool here: single-use links that expire after the first booking.
- **Google Calendar** — one calendar on Free (two-way), six on Standard.
  Multi-calendar conflict checking is paywalled.
- **Embed** — inline, pop-up text, pop-up widget,
  [all plans](https://calendly.com/help/embed-options-overview); on Free you
  have one event type to embed.
- **Timezones** —
  [docs](https://calendly.com/help/time-zones-overview): *"Calendly detects your
  invitee's time zone automatically."* Invitee can override. On DST: *"If
  someone books before or after a time change, we adjust the times so meetings
  happen at the correct local time."* This is the only one of the four whose own
  page states the DST rule explicitly.
- **Thailand gotcha** — billed in **USD**
  ([currencies](https://help.calendly.com/hc/en-us/articles/27141704944535-Currencies-and-your-Calendly-subscription));
  VAT is charged only for EU/UK/India
  ([taxes](https://calendly.com/help/taxes-and-your-calendly-subscription)).
  **No Thai VAT / ใบกำกับภาษี** — a USD card receipt only.

## Cal.com (open-source, self-hostable)

- **Free (Individual), $0 "free forever"** —
  [cal.com/pricing](https://cal.com/pricing): 1 user, **unlimited event types
  and calendars**, unlimited bookings, email + SMS notifications, 100+ apps,
  Stripe/PayPal payments, 1-click Calendly import. Branding removal and shared
  team availability are paid (Teams $12/user/mo, Organizations $28/user/mo).
- **Pre-selected slots** — **date overrides**
  ([docs](https://cal.com/docs/core-features/availability/date-overrides)):
  *"pick any date that you're currently available and set specific hours for
  availability on that day or mark yourself entirely unavailable."*
- **Google Calendar** — two-way, and uniquely **per-event-type choice of which
  calendars are checked for conflicts**
  ([help](https://cal.com/help/event-types/eventtype-specific-checking-for-conflicts)).
  Unlimited calendars on Free.
- **Embed** — inline / floating / element-click / React. Plan restrictions on
  embeds are **unconfirmed** — cal.com's own pages do not state them.
- **Self-hosting** — open core: AGPLv3 for the bulk, a separate commercial
  licence key for `packages/features/ee`
  ([announcement](https://cal.com/blog/changing-to-agplv3-and-introducing-enterprise-edition),
  [licence](https://github.com/calcom/cal.com/blob/main/packages/features/ee/LICENSE),
  [key docs](https://cal.com/docs/self-hosting/license-key)). AGPL permits
  commercial use but triggers network source-provision obligations.
- **Timezones** — the booking-timezone doc URL 404s; **auto-detection could not
  be confirmed from a vendor page** (it is observable on any live booking link,
  but that is not a document).
- **Thailand** — Stripe supports Thai accounts incl. PromptPay, settling in THB
  ([Stripe](https://support.stripe.com/questions/supported-payment-methods-currencies-and-businesses-for-stripe-accounts-in-thailand)).
  Cal.com's own billing currency and Thai tax invoicing are **unconfirmed**;
  self-hosting removes the question.

## SavvyCal

- **No free tier.** Basic $10/user/mo, Premium $17/user/mo
  ([savvycal.com/pricing](https://savvycal.com/pricing)); annual saves two
  months; 30-day money-back. Unlimited links, calendars and teams on both.
  Paid bookings, custom domains and delegated access are Premium-only.
- **Pre-selected slots** — **ranked availability**: build presets ("Work
  Hours", "Afternoons"), order them, preferred windows are offered first with
  fallbacks beneath ([doc](https://docs.savvycal.com/article/20-ranked-availability)
  — vendor-sourced; a direct re-fetch 404'd, so treat the exact wording as
  unverified). Also **propose times** — a text snippet of specific times booked
  in two clicks.
- **The distinctive feature** — the invitee can **overlay their own calendar**
  on your booking page. For a mixed TH/US/EU list this is the single most
  relevant differentiator of the four.
- **Embed** — inline, floating widget, hyperlink-triggered
  ([features](https://savvycal.com/features/)).
- **Timezones** — [scheduled time-zone
  changes](https://docs.savvycal.com/article/66-schedule-a-time-zone-change) and
  a [warning when a scheduler books outside their usual working
  hours](https://changelog.savvycal.com/warn-schedulers-when-booking-outside-of-their-usual-working-hours-300646)
  across a large gap. Also a free [time-zone API](https://savvycal.com/time-zone-api/).
- **Thailand** — Stripe with automated tax calculation on *your* bookings.
  SavvyCal's own subscription currency and Thai tax invoicing: **unconfirmed**.

## Google Calendar Appointment Schedules

- **Editions** —
  [support.google.com/calendar/answer/16287038](https://support.google.com/calendar/answer/16287038).
  Free personal @gmail.com **and** Workspace Business Starter DO get appointment
  schedules, but **one booking page only**; they do get automatic email
  reminders and multi-calendar availability checking. Premium tiers (Google One
  Premium, Workspace Individual, Business Standard/Plus, Enterprise, Education,
  Nonprofits) add: more than one schedule, Stripe payments, **email verification
  to prevent spam bookings**, schedules on secondary calendars, up to 20
  co-hosts. Frontline, Essentials and older discontinued plans **cannot create
  them at all**.
- **Workspace pricing** —
  [workspace.google.com/pricing](https://workspace.google.com/pricing.html)
  lists "Appointment booking pages" under **Standard, Plus, Enterprise — not
  Starter**. The page geo-localises (it served SGD); **THB pricing
  unconfirmed** — open it from a Thai IP.
- **Pre-selected slots** — general (recurring weekly) availability plus
  **adjusted availability** for specific dates
  ([help](https://support.google.com/calendar/answer/10729749)). Weakest of the
  four: it is an override on a recurring pattern, and whether a schedule can be
  confined to an explicit date range is **not stated**.
- **Sharing** — link, an **appointment schedule button** (custom text/colour),
  and an **inline embed** with editable dimensions
  ([help](https://support.google.com/calendar/answer/10733297)).
- **Conferencing** — Google Meet, in-person, phone, or none. **There is no Zoom
  option.** Meet is the default.
- **Timezones** — **could not confirm from Google's own pages** whether the
  booking page auto-converts to the visitor's zone or offers a picker. Neither
  help page addresses it. For a mixed TH/US/EU invitee list this is the one real
  unknown; verify by opening your own link in a US-timezone browser profile
  before publishing it.

## The Thailand DST trap (tool-independent)

Thailand has **no DST**, so a Bangkok-fixed window drifts one hour against the
US and EU twice a year — and the two shift on **different dates** (US mid-March
and early November; EU last Sunday of March and October). There are several
weeks each year when a single slot that is civil-friendly for both is neither.
No tool breaks: all four store availability in the host's zone and convert per
invitee. What changes is which local hour your invitees actually see.
Mitigation: define **two** windows — an early-morning ICT one landing in US
afternoon, a late-afternoon ICT one landing in EU morning — and re-cut them with
date overrides at each DST boundary.

## Recommendation (one line)

> **Start today on Google Calendar Appointment Schedules** — zero setup, native
> Meet, native conflict checking, an embeddable booking button; on Business
> Starter or a free @gmail.com you get exactly one booking page, which is all a
> single "FDE office hours" link needs. **Switch to Cal.com free** (still $0,
> unlimited event types, date overrides) the moment you need a second distinct
> office-hours type — **or SavvyCal Premium** if invitee-side calendar overlay
> turns out to be what decides whether US/EU people book at all.

**Before you publish the link**, do one thing: open it in a US-timezone browser
profile and confirm the times convert. Google's own docs do not say that it
does.

---

# PART 2 — WHAT ACTUALLY MOVES A LURKER

## (a) Does the 1:1 office-hours pattern work for activation?

**The strongest evidence for high-touch 1:1 is from onboarding, not from
community.** `CASE` Superhuman's white-glove model — a specialist on a 1:1
video call walking each user through migration and setup — is reported to have
produced **65% of migrations completed live** and roughly **doubled activation
and referral rates** versus self-serve
([First Round Review, "How to Build and Scale
Onboarding"](https://review.firstround.com/superhuman-onboarding-playbook/)).
The numbers come from the company, so grade this as a strong case study, not
research. **Fits Anak's situation well**: non-obvious product, high price point,
pre-scale, complex first-value path. This is the closest published analogue to
"FDE office hours".

`PRACTITIONER` The underlying principle is Paul Graham's *Do Things That Don't
Scale* — "you have to recruit users one by one, by hand", and the value is not
the work but *what the manual work teaches you that an automated funnel never
would* ([essay](http://paulgraham.com/ds.html)). Fits: this is Karant's exact
stage.

**And the strongest evidence AGAINST is from community practice.** `PRACTITIONER`
Rosie Sherry (Ministry of Testing, Indie Hackers, Rosieland) is explicit that
1:1 conversations are *hugely time-consuming and, if not done well, a total
waste of time*, and argues for doing small activities **with a view to creating
something that scales better** ([Rosieland](https://rosie.land/)). That is a
caveat about the *shape* of the office hour, not a refusal of it.

**What makes a booked 1:1 succeed vs fail — the mechanics:**

- `VENDOR` A **bare calendar link converts far worse than a link plus a
  personalised pre-call artefact** — one vendor reports 31.2% vs 8.4% on
  otherwise-identical positive replies
  ([Instantly](https://instantly.ai/blog/meeting-email-metrics-to-track-response-booking-rates/)).
  Vendor-sourced and self-serving, so treat the *direction* as credible and the
  magnitude as marketing. The actionable form: **the invite must name the
  person's specific problem**, not offer generic help.
- `RESEARCH`/`VENDOR` No-shows: a systematic review of 29 studies found SMS
  reminders cut no-show rates by **29–39%**; industry no-show baselines before
  reminders sit around **10–25%**
  ([Etisia benchmarks](https://www.etisia.com/no-show-statistics),
  [Calendly](https://calendly.com/blog/reduce-no-show-rates-sales)). Practical
  consequence for Anak: **automated reminders are the single cheapest lever, and
  Calendly's free tier does not include them** — Google Appointment Schedules
  does (up to 5 reminders, on free/Starter too).
- `PRACTITIONER` Kubernetes runs SIG-based **office hours biweekly** with a
  shared Google Doc per session
  ([kubernetes/community](https://github.com/kubernetes/community/blob/main/mentoring/programs/office-hours.md);
  [kOps](https://kops.sigs.k8s.io/welcome/office_hours/) runs weekly, recorded,
  with a second looser unrecorded session because "regular office hours do not
  fit everyone's schedule"). Two transferable design details: **a shared doc
  where questions are written down beforehand**, and **two windows rather than
  one** — which is also the DST answer from Part 1. Note these are group office
  hours, not 1:1.

**Verdict on (a):** the pattern works, but the evidence attributes the win to
**activation onboarding of a named person with a named problem**, not to
"office hours" as a community ritual. An empty booking page shared to a channel
is a different intervention from a personal invite that names the problem, and
only the second has evidence behind it.

## (b) Lurker → participant: what has evidence

**The 90-9-1 rule is real as a phenomenon and false as a number.** `PRACTITIONER`
Nielsen's original claim — 90% lurkers, 9% occasional, 1% heavy — cites
Wikipedia (99.8% lurkers; top 1,000 users producing two-thirds of edits), blogs
at ~95-5-0.1, and Amazon reviews at <1%
([NN/g](https://www.nngroup.com/articles/participation-inequality/)). Critics
note the ratios vary widely by community type — 70-20-10 in specialised
professional communities, 95-4-1 elsewhere — and that the principle was never
meant as an exact law
([Wikipedia, 1% rule](https://en.wikipedia.org/wiki/1%25_rule),
[Managing Communities](https://www.managingcommunities.com/2012/07/19/90-9-1-rule-and-participation-inequality/)).
`CASE` CMX measured its own Slack at **2% super-active / 5% active / 93%
passive**
([CMX](https://www.cmxhub.com/blog/1-9-90-theory-of-engagement)).

**The consequence for Anak is arithmetical and it is the most important line in
this document.** With ~6 Garage invitees plus a handful of client users, a
90-9-1 distribution predicts **fewer than one active participant**. A community
of that size does not have an engagement problem that community tactics can
fix — **the numbers are too small for any distribution-based tactic to bite.**
At n≈10, every single relationship is individually named, and the correct
instrument is 1:1, not a channel. This is the strongest argument *for* office
hours in this document, and it is an argument about arithmetic, not about
office hours.

Nielsen's own five levers for reducing inequality, verbatim: *make it easier to
contribute · make participation a side effect · edit, don't create · reward but
don't over-reward · promote quality contributors*
([NN/g](https://www.nngroup.com/articles/participation-inequality/)). "Edit,
don't create" is directly applicable: **ask people to correct a draft rather
than produce one.**

**Personal invitation beats broadcast — with a controlled experiment behind it.**
`RESEARCH` The Wikipedia **Teahouse** study: new editors *invited* to the
Teahouse were retained at a significantly higher rate than editors who received
no invite, for both low- and high-activity newcomers and both short- and
long-term survival. The mechanism was a **personalised welcome signed by a real
editor**, plus a staffed, friendly help space
([OpenSym 2018 paper](https://www.opensym.org/wp-content/uploads/2018/07/OpenSym2018_paper_15-1.pdf),
[ACM](https://dl.acm.org/doi/10.1145/3233391.3233544)). The authors call it the
only controlled experiment showing a significant impact on newcomer retention —
**and outside researchers have argued it may be a false positive due to multiple
comparisons** ([Signpost recent
research](https://en.wikipedia.org/wiki/Wikipedia:Wikipedia_Signpost/2024-03-29/Recent_research)).
Grade it: best available, contested. **Fits Anak exactly** — a signed personal
invite from the founder into a staffed space is precisely the Garage shape.

**Uniqueness + specific goals — a genuine field experiment.** `RESEARCH`
Beenen, Ling, Wang, Chang, Frankowski, Resnick & Kraut ran two field experiments
on MovieLens. Members **reminded of the uniqueness of their contribution rated
18% more movies and 40% more rarely-rated movies**; members given a **specific
numeric goal** rated **13.9 vs 10.3** for a "do your best" group
([JCMC](https://academic.oup.com/jcmc/article/10/4/JCMC10411/4614451),
[Think Different, CHI 2004](https://files.grouplens.org/papers/thinkdifferent-chi2004.pdf)).
Actionable and cheap: *"You're the only person here running Thai government
tender documents through this — can you post what broke?"* beats *"share your
experience"*. The broader design corpus is Kraut & Resnick, *Building Successful
Online Communities: Evidence-Based Social Design*
([MIT Press](https://direct.mit.edu/books/monograph/2912/Building-Successful-Online-CommunitiesEvidence)),
whose five challenges are starting, attracting, **encouraging commitment**,
encouraging contribution, and regulating conflict.

**Giving people a job — the Orbit model.** `PRACTITIONER` Orbit replaces the
funnel with orbits: **Explorers** (newcomers, passive, information-seeking) →
**Participants** (regular engagement, small love and reach) → **Contributors**
(investing time toward community goals) → **Advocates** (content, talks, social
proof). Gravity = Love × Reach. Its stated moves inward are notably high-touch:
*introduce participants to contributors and advocates*, and for participants
with high external reach, **hold 1:1 conversations about the community's
mission**
([orbit-model](https://orbit-model.joshed.io/),
[repo](https://github.com/orbit-love/orbit-model)). No numbers; a widely-adopted
vocabulary rather than a finding. **Fits**: it names the ladder Anak needs and
independently arrives at 1:1 as the inward mechanism.

**Newcomer onboarding research from OSS — the closest thing to hard data on
technical communities.** `RESEARCH` Only about **30%** of people who attempt to
onboard an OSS project succeed in making a first contribution; the dominant
barriers are *finding an appropriate entry point*, *acquiring project-specific
knowledge*, *receiving a response from the community*, and *centrality of social
contacts* ([Steinmacher et al., systematic
review](https://link.springer.com/chapter/10.1007/978-3-642-55128-4_21)). A
**response within 48 hours** correlates with sustained participation. `RESEARCH`
Turzo, Sultana & Bosu (IEEE TSE 2025) tested 15 onboarding recommendations
across Gerrit projects and 1,155 GitHub repos: four were universally positive,
four context-dependent, **four negatively associated with success**, and three
helped newcomers initially but **hindered their progression to long-term
contributor if continued past the early contributions**
([arXiv 2407.04159](https://arxiv.org/abs/2407.04159)). The transferable
warning: **the scaffolding that activates someone becomes the thing that stops
them growing if you never remove it.** Office hours have exactly this risk —
if every question routes through Anak's calendar, nobody ever answers anybody
else.

**Rituals and cadence.** `PRACTITIONER` Recurring predictable slots beat one-off
events; the same prompt format, same time, same day, is what converts a task
into a habit; rituals derive their value from **consistency, not creativity**
([Michelle Goodall](https://www.michellegoodall.co.uk/insights/what-are-community-rituals-why-important),
[Heartbeat](https://www.heartbeat.chat/article/how-to-create-community-rituals)).
No numbers anywhere in this literature. **Fits, cheaply** — a fixed weekly
thread costs Anak minutes and is the lowest-cost item on this list.

## (c) WH-question curation

`PRACTITIONER` only — nothing research-grade surfaced here, and the listicle
density is high. What is consistently claimed across practitioner sources:

- Closed yes/no questions produce one-word answers that die; open-ended starters
  invite perspective and create threads
  ([StoryPrompt](https://www.storyprompt.com/blog/conversation-starters-for-community-engagement)).
- **Specific beats broad.** *"What's one challenge you faced when starting X?"*
  outperforms an open topic, because specificity lowers the perceived risk of
  answering wrong
  ([BuddyBoss](https://buddyboss.com/blog/community-engagement-questions/)).
- *"What challenge slowed you down this week?"* beats *"Do you like Module 3?"*
  — experience-based prompts over preference prompts
  ([The Community Manager Guide](https://thecommunitymanagerguide.substack.com/p/from-silent-members-to-advocates)).
- **Provide a low-effort rung**: polls, reactions, one-word replies, "finish this
  sentence". Lurkers step onto the ladder at the cheapest rung available.

This dovetails with Nielsen's *edit, don't create* and with the MovieLens
uniqueness finding: the highest-yield question form is **specific + addressed to
one named person + answerable in one line**.

**The cross-cultural caveat, and it is load-bearing for Anak.** `RESEARCH`
Thai participation norms are not the Western default. *Kreng jai* and high power
distance produce documented reluctance to question or ask for clarification in
front of an authority figure; Thai students describe **"silent participation"**
— attentive, reflective engagement expressed as deliberate quietness, used to
maintain harmony and avoid negative judgement — and report that speaking
unbidden risks the teacher's face as well as their own
([Journal of Education and Training Studies](https://files.eric.ed.gov/fulltext/EJ1111356.pdf),
["We Participate, Silently"](https://www.researchgate.net/publication/352815289),
["Hierarchy, Kreng Jai and Feedback", grounded theory, Thai medical
education](https://www.researchgate.net/publication/345991467)).

**Consequence:** for the Thai half of Anak's community, public channel silence
is **not** disengagement and should not be read as the same signal as silence
from a US/EU member. It also means a **public** WH-question is a *higher*-cost
ask for a Thai member than a Western one, and that the founder being the one who
asks makes it worse, not better. Private 1:1 and asynchronous written channels
lower that cost. This is the strongest culture-specific argument for office
hours in this document — and equally an argument for **DM over channel post**.

## (d) Anti-patterns that reliably kill a young community

- **Too many channels before there are people.** Creating dozens of channels
  pre-launch scatters what little conversation exists and manufactures the
  ghost-town feel
  ([Hashmeta](https://hashmeta.com/blog/discord-server-growth-the-complete-guide-to-building-from-zero-to-10000-members/)).
  `PRACTITIONER`. **Directly applicable** — at n≈10 the correct number of
  channels is very small.
- **Building a community at all when you cannot say why it exists.** Commsor's
  CEO: *"Not every company should build a community, just like not every company
  needs a social media account"* — if you cannot explain why it exists and why
  members would join, don't
  ([TechCrunch](https://techcrunch.com/2022/03/01/commsor-wants-to-scale-community-beyond-capitalism/)).
  `PRACTITIONER`.
- **Chasing engagement metrics as the goal.** More activity ≠ more connection;
  bigger numbers ≠ a healthier community
  ([Rosieland](https://rosie.land/posts/dont-obsess-over-community-engagement/)
  — the full text is paywalled; the title and framing are public). `PRACTITIONER`.
- **Invisible or inconsistent leadership**, and underestimating the sustained
  time participation requires — the two failure causes most often named
  ([Thriving Communities](https://www.thrivingcommunities.org/post/rituals-and-routines-that-make-communities-stick)).
  `PRACTITIONER`. **This is the specific risk of office hours**: a booking page
  that goes quiet after three weeks is a *worse* signal than never opening one.
- **Slow or absent response to a newcomer's first contribution.** The 48-hour
  response finding above is the research-grade version of this. `RESEARCH`.
- **Never removing the scaffolding.** Turzo et al.: practices that help a
  newcomer make a first contribution *hinder* their progression to long-term
  contributor if kept up beyond the early contributions
  ([arXiv 2407.04159](https://arxiv.org/abs/2407.04159)). `RESEARCH`.

---

# THE FIVE MOVES, RANKED

Ranked for **n≈10, high-touch, technical, mixed Thai/Western, founder-led** —
which is why the ranking differs from what a general community playbook would
say.

**1. Send six personal, named, problem-specific invitations — not a booking
link.** For each Garage invitee, write one message that names *their* problem in
their own words and offers to sit with them on it. Signed, personal, one at a
time. This is the Teahouse mechanism (`RESEARCH`, contested), the MovieLens
uniqueness effect (`RESEARCH`), and the pre-call-artefact effect (`VENDOR`) all
pointing the same way. At n=6 this is one afternoon of work and it is the whole
intervention. **The booking link is a detail inside this move, not a
substitute for it.**

**2. Give each person a named job, and say what only they can do.** *"You're the
only person here doing X — will you own Y?"* Uniqueness framing plus a specific
goal, both with field-experiment support (`RESEARCH`); Orbit's inward mechanism
(`PRACTITIONER`). At n≈10 there are enough jobs for everyone, which is the one
advantage of being this small.

**3. Install one weekly ritual, and never miss it.** One fixed thread, same day,
same format, specific and one-line-answerable — *"What slowed you down this
week?"*. Consistency over creativity (`PRACTITIONER`); low-effort rungs (polls,
reactions) for the Thai half where a public post is a higher-cost act
(`RESEARCH` on kreng jai). Cost: minutes per week. This is the cheapest item
here and the one most likely to still be running in three months.

**4. Guarantee a 48-hour response to anything anyone posts, and mean it.**
Response time to newcomers is one of the few onboarding variables with research
behind it (`RESEARCH`, Steinmacher). At this size it is achievable by one
person. Failing it is the single most reliable way to teach ten people that the
channel is dead.

**5. Then open office hours — as a standing, recurring, two-window slot with a
shared agenda doc.** Two windows (US-friendly and EU-friendly ICT) solves the
Thailand-no-DST problem from Part 1; the shared doc is the Kubernetes pattern
and it also lets a *kreng jai* member write their question down instead of
asking it aloud. Enable reminders — which is why Google Appointment Schedules
beats free Calendly here. **Commit to a fixed number of weeks and say the number
out loud**, so ending it is a completion rather than a fade.

Explicitly **not** on this list: adding channels, adding a second platform,
recruiting more members. At n≈10 every one of those makes the ghost town worse.

---

# THE HONEST VERDICT

**Office hours is a good move that is being asked to do the wrong job — and it
is not the first move.**

The evidence supports high-touch 1:1 for a product at this stage strongly
(Superhuman, Graham, Orbit's own inward mechanism, and the kreng-jai research
which says the public channel is the *expensive* venue for half your members).
So the instinct is right.

But three things say it is not step one:

1. **The arithmetic.** At ~10 people, no participation-distribution tactic
   applies — 90-9-1 predicts under one active member. What Anak has is not an
   inactive community; it is **ten individual relationships that have not been
   individually asked.** Office hours is a *scaling* instrument, and there is
   nothing here to scale yet.

2. **The booking page is not the lever; the invitation is.** Every piece of
   evidence in this document that has a number attached points at the *invite* —
   personalised, signed, naming what only that person can contribute — not at
   the existence of a bookable slot. Publishing a link to a channel that is
   already silent will produce a silent link, and Anak will then have evidence
   for the wrong conclusion: that his people don't want help.

3. **An office-hours slot that fades is worse than none.** Inconsistent
   leadership is a named killer, and a recurring commitment is the most
   fade-prone thing a solo founder can start. Six DMs cannot visibly fail.

**So:** do move 1 this week — six named invitations, one afternoon, no tooling
required. If three or more of the six answer with a real problem, *then* open
office hours in week two to hold the conversations they already agreed to, and
set up the booking page the day before the first one. If fewer than three
answer, the office-hours page would have been empty anyway, and what you have
learned instead is worth more: **the problem is not the venue.**

The cheapest higher-yield thing available today is not a scheduling tool. It is
**writing six messages that each name one person's actual problem.**

---

## What this document does not know

- Nothing here was tested against Karant's own community. Every recommendation
  is transferred from a different context.
- The Teahouse experiment — the only controlled study of invitation effects
  cited — is contested by outside researchers as a possible false positive.
- The white-glove activation numbers are self-reported by the company that ran
  the programme.
- No source found gave booking rates or no-show rates for *community* office
  hours specifically; the no-show figures cited are from sales and healthcare
  contexts and may not transfer.
- Google's own documentation does not state whether Appointment Schedules
  auto-converts timezones for the booker. Verify before publishing a link.
