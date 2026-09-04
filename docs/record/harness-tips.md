# Harness tips — techniques that make this harness effective

*The corpus of the `harness-tips` unit (`.claude/skills/harness-tips/`).
Harvest mode appends here; audit mode reads here to tell one person what they
are missing. **Every tip carries the session evidence that produced it** — a
technique with no session behind it does not belong in this file.*

**Consent scope:** Anak's own sessions, plus seats whose drivers opted into the
multi-seat experiment. Not a client driver who was never told.

---

## Seed harvest — 2026-09-03/04, Anak's own sessions

These are techniques **Anak** uses that measurably changed outcomes in-session.
They are seeded first because the audit half needs a corpus to audit against.

### Rephrase before acting
**What:** ask the agent to restate the request in its own words before it does
anything, on any non-trivial ask.
**Why it works:** a misread surfaces while it is still free. It caught the
scope of at least three requests this session before work started, and when the
agent's rephrase was wrong the correction cost one sentence instead of an
afternoon.
**Evidence:** 2026-09-04 — used on nearly every design question ("rephrase what
you think I'm trying to accomplish"); repeatedly redirected the agent's framing
before it built anything.
**Applies to:** everyone, especially on design and outreach work.
**Cost:** one clause appended to the request.

### Ask for the verdict, not the agreement
**What:** end a proposal with "do you think it's a good idea? If not, explain
why not and suggest an alternative."
**Why it works:** an agent's default is to agree. Explicitly licensing refusal
produced the session's most valuable answers — the community recon that said
"office hours is not step one", the computer-use recon that killed five of
eight candidates, the recommendation to *not* build a transport layer.
**Evidence:** 2026-09-04 — used as a standing suffix; the three findings above
all came from it and all contradicted the plan they were asked about.
**Applies to:** everyone.
**Cost:** one sentence, every time.

### Probe before you build (recon-pull)
**What:** before building a capability, send an agent to find out whether it
already exists — in the toolbox, in the platform, or in your own old repos.
**Why it works:** it repeatedly turned a build into an adoption. The
cross-session recon found the native rail already had features being
hand-rolled; the computer-use recon found a public RSS feed where a scraper was
planned; the identity recon found a whole metacognition kernel Anak had built a
year earlier and forgotten.
**Evidence:** 2026-09-04, four recon-pulls; three ended in "you already have
this" and one ended in "the API exists, do not scrape".
**Applies to:** everyone, before any build.
**Cost:** one agent and a few minutes of waiting.

### Two lanes: drive the agent queue to zero
**What:** separate what an agent can do from what only you can decide, and keep
the agent lane empty so that what is left in front of you is only judgment.
**Why it works:** work sitting in the agent lane is invisible idle time; work
sitting in the human lane is a decision waiting on a person. Conflating them
means neither moves.
**Evidence:** 2026-09-03/04 — the standing operating rule; the session's stop
condition was repeatedly "agent lane empty, N items on your desk".
**Applies to:** anyone running agents alongside their own work.
**Cost:** naming the two lanes out loud, once.

### Capture the moment you notice (gap, not ticket)
**What:** when an absence is noticed — even mid-conversation, even unformed —
write it down as a one-line gap immediately, with no triage.
**Why it works:** capture costs nothing and recall costs everything. The
session generated ~20 durable design records this way; several ("the curated
feed is a watch", "meta-objects as agents") arrived as throwaway remarks that
would have evaporated inside a minute.
**Evidence:** 2026-09-04 — `docs/record/gaps.jsonl` grew all session from
asides; one flagged pattern ("info decays while a topic is parked") became a
named ladder.
**Applies to:** everyone.
**Cost:** one command, no thinking.

### Make the agent state what it cannot know
**What:** ask for the honest limit alongside the answer — what was measured vs
inferred, what the evidence does not cover.
**Why it works:** it converts confident-sounding output into gradeable output.
It caught that a phone-connector protocol was half prediction, that a
"screenshot" could not be forwarded, and that a claim true on localhost was
false on the real host.
**Evidence:** 2026-09-04 — every recon returned a stated evidence caveat;
the demotion of "rung-1 on phone" came directly from one.
**Applies to:** everyone, on anything that will be acted on.
**Cost:** none — ask once, and the habit sticks in the session.

### Correct the agent's accent immediately, in writing
**What:** when the agent mis-hears a name or a term, correct it into a durable
file the same minute — not just in conversation.
**Why it works:** an agent's mis-transcription silently forks one person into
two, and the error propagates into outreach. "Pico" (an accent artifact) had
leaked into a milestone title and an issue title before it was caught.
**Evidence:** 2026-09-04 — "Pico = P'Kob" written to durable memory + roster,
then purged from two tracker titles; separately, two different people nicknamed
"Quan" were disambiguated before an email went to the wrong one.
**Applies to:** anyone whose agent handles names, especially across languages.
**Cost:** one correction, once per name.

---

## Baselines

*Per-session-file pointer for harvest mode. Format: `<session-file> · <last
line covered> · <date>`. Absent means never harvested.*

- (seeded by hand 2026-09-04 — first automated harvest will populate this)

---

```
⚠ AI draft · a corpus of observed techniques, not verified advice.
Each tip names the session evidence behind it; a tip with no evidence does not
belong here.
```
