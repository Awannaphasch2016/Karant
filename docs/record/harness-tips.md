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

## Harvest — 2026-09-04 (first automated run)

*First run of `harness-tips` in harvest mode. Sampled the seven newest session
files (2026-09-04), which are the multi-seat driver seats. Every tip below comes
from a seat driven by someone **other than Anak** — that was the point of the
run: the seeded tips above are all Anak's, and a technique only one driver uses
is exactly what the audit half exists to spread. Seat ≠ identity: attribution is
to the seat, and drivers are declared, not authenticated (`seat-casting`).*

### Say "ask me first if anything is unclear"
**What:** append a licence to interrupt — *"ถ้ามีข้อสงสัยตรงไหนให้ถามก่อนออกแบบ"*
(if anything is unclear, ask before you design) — to a creative brief.
**Why it works:** it is not the same move as *rephrase before acting*. A rephrase
returns a restatement you have to read and judge; this returns **structured
questions with options**, so the ambiguity is named by the agent and closed by
one click. It converts the agent's guessing into your choosing before any output
exists.
**Evidence:** `302aa793` (racing-Tar, declared P'Tar), line 452 — the clause was
appended to a screen-design brief. The agent immediately fired `AskUserQuestion`
with four questions (device, audience, tone, scope), then produced three
high-resolution JPG screens that were accepted in one pass, with no redesign
round.
**Applies to:** anyone commissioning a design, a document, or anything with taste
in it.
**Cost:** one clause on the brief.

### Give the raw artifact, never your description of it
**What:** attach the screenshots, the PDF, the .docx — and let the agent read
them — instead of typing what they say.
**Why it works:** a paraphrase silently becomes the source of truth, and nothing
can then contradict it. When the file is present the agent can find the gap
between what you believe and what the document actually states.
**Evidence:** three seats, same day. `9953c281` (racing-Top, declared P'Top),
line 78 — a research PDF attached with "write this for investors". The agent
answered (line 104) that the attached source reports the **NASDAQ parent up 10%**
and never mentions the Thai DR "DELL19", ATH, or 7% — so it wrote from the
document and bracketed the rest as P'Top's own market observation. A typed
summary would have shipped that claim as sourced. Same pattern: `eadbef3e`
(racing-Jo, declared P'Jo) line 97, a TOR .docx → clause-numbered risk analysis
citing §4.3.4 verbatim; `302aa793` line 131, five raw screenshots → a correct
two-subsystem reading of an unfamiliar system.
**Applies to:** everyone. This is the answer-contract rule (§*Every answer
resolves to a page, clause or cell*) applied to your own inputs.
**Cost:** none — it is less typing, not more.

### Correct the summary before you ask for the document
**What:** have the agent summarise the source material, fix what it got wrong or
what you forgot to give it, and only then commission the deliverable.
**Why it works:** the correction lands while it costs one sentence. Made after
the document exists, the same correction is a rewrite of every section that
inherited the error.
**Evidence:** `302aa793` (racing-Tar), lines 131 → 147 → 163. Summary of the
screenshots first; then P'Tar added a whole missing subsystem in one line
("เพิ่มเติมอีกระบบคือการออกใบรับรอง" — there is also the certificate-issuing
system); only then "write the scope of work as a Word document with a workflow
diagram". The SOW was written once, against a corrected picture.
**Applies to:** everyone producing a document from source material — SOW, TOR
analysis, proposal.
**Cost:** one extra turn, before the expensive one.

### Speak the status; let the harness hold the deadline
**What:** narrate a project's state in plain prose — dates, who owes what — and
end with "remind me".
**Why it works:** a deadline held in your head is a deadline held nowhere. Said
out loud into a session it becomes scheduled machinery, and it survives the
session dying.
**Evidence:** `302aa793` (racing-Tar), line 701 — P'Tar described BDMS UAT, three
Export-Excel files, two from Dev and one waiting on SA, all due Monday. The agent
turned that into **two one-shot crons** (morning prompt + evening follow-up, in
BKK time), a durable memory file (`ptar-bdms-reminder.md`) indexed in
`MEMORY.md`, and a relay instruction for the case where the seat is dead when the
cron fires (lines 713–733).
**Applies to:** anyone tracking other people's deliverables.
**Cost:** one paragraph you would have typed into a chat anyway.

### Batch by the login, not by the ticket
**What:** when a task needs a third-party console, ask for **every related ticket
plus a summary table so it can be done in one go** — rather than working the
ticket you started with.
**Why it works:** the expensive unit is not the ticket, it is the trip to the
dashboard: find the login, find the account, re-orient. Grouping by shared login
pays that cost once.
**Evidence:** `76f3761f` (racing-Nordize, declared Nordize), line 922. The answer
(line 938) returned one ordered ~15-minute Cloudflare session covering the R2
chain and the Turnstile pair — clustered explicitly because *"you'll be standing
in the same dashboard"* — with each step naming what to physically click and what
it unblocks.
**Applies to:** anyone whose work touches external consoles (Cloudflare, Vercel,
Supabase, a bank portal).
**Cost:** one clause: "…so I can do it in one go".

### Name the lens you already have
**What:** when a finding feels like it belongs to an existing internal frame, say
so — *"I think we have a maturity ladder related to this, no? Does the ladder
take account of your finding?"* — instead of asking for fresh analysis.
**Why it works:** it forces the agent to go and read the artifact rather than
reason from scratch, so the output is an **amendment to something that exists**
rather than a fifth parallel framework nobody reconciles.
**Evidence:** `76f3761f` (racing-Nordize), line 565. The agent located
`docs/record/maturity-ladders.md`, found it was not in that checkout but on
`origin/anak_dev_ui`, ran the `maturity-ladder` skill against the finding, and
returned "the ladder half-accounts for it". Outcome (lines 624–634): a named
principle written to durable memory (`governance-reachability-principle.md`) and
a formal proposal sent to Anak's seat for a fifth rung-anatomy field — *artifact
scope ≥ reach*. Both halves survive the session.
**Applies to:** anyone working in a repo that already has lenses, ladders and
ADRs.
**Cost:** one question, and knowing roughly what exists.

### Ask for the mechanism, not the chore
**What:** when you notice a recurring manual step, propose the **automation
point** ("maybe a hook on session launch?") rather than asking for the step to be
done.
**Why it works:** the request names where the fix must live, so the agent
installs a rail instead of performing a task once. It also gets the scoping
question asked — the agent must decide *where* the rail lives, and that decision
becomes visible.
**Evidence:** `76f3761f` (racing-Nordize), lines 360 → 406 → 458. Nordize asked
for new drivers to be asked who they are and for Anak to be notified; then
proposed the launch hook. The result was a `SessionStart` hook installed into
`.claude/settings.local.json` — deliberately the gitignored project-local file,
so it covers every session in the checkout without touching the contested
`.claude/*` tracking question in #27/#28. The scoping decision was reported, not
buried.
**Applies to:** anyone who has done the same small thing twice.
**Cost:** a guess at the mechanism; being wrong about it is cheap and the agent
corrects it.

### Send back what you actually shipped
**What:** after editing the agent's draft yourself, paste your final version back
into the session.
**Why it works:** it closes the loop the agent otherwise never sees, and it makes
the ownership boundary explicit — which claims are now yours rather than the
source's.
**Evidence:** `9953c281` (racing-Top, declared P'Top), line 112 — P'Top pasted his
published version of the DELL19 note. The agent's read (line 115) confirmed
removing the AI-draft banner was correct *because a human had taken ownership*,
and flagged that "ATH 7%" in the headline is P'Top's own market data with no
backing in the attached source — so he knows precisely which sentence he is
standing behind.
**Applies to:** anyone publishing agent-drafted content under their own name.
**Cost:** one paste.

---

## Baselines

*Per-session-file pointer for harvest mode. Format: `<session-file> · <last
line covered> · <date>`. Absent means never harvested.*

Files under `~/.claude/projects/-workspaces-karant/`. **Covered** means every
user turn in that file was extracted and read (assistant turns only around the
lines a tip cites) — the harvest reads user turns, because that is where
technique lives.

- `302aa793-51cd-402e-84f8-3cdd181095c1.jsonl` · 823 · 2026-09-04 — racing-Tar (P'Tar)
- `76f3761f-3f2a-4067-8cfd-79c0420313ba.jsonl` · 974 · 2026-09-04 — racing-Nordize (Nordize)
- `9953c281-1eb6-4474-8241-60b413e56999.jsonl` · 206 · 2026-09-04 — racing-Top (P'Top)
- `eadbef3e-49fa-499d-b29c-887194be426c.jsonl` · 158 · 2026-09-04 — racing-Jo (P'Jo)
- `eda8687a-9b27-4d5a-bf1d-24fce74ace8a.jsonl` · 131 · 2026-09-04 — Bogdan's seat
- `d84cf677-8095-403f-8cdd-57cb4f2f455d.jsonl` · 123 · 2026-09-04 — racing-Anan (Anan)
- `f1332f63-0a50-4a49-9910-795399fee766.jsonl` · 118 · 2026-09-04 — racing-Kob (P'Kob)

**Not read, and why** — 34 of the 41 files in the directory:

- `d797e007-…` (56 MB, 27,274 lines) and `eaefc8de-…` (55 MB, this harvest's own
  session) — **size**. Both are Anak's; the seeded tips already came from that
  material, and a full pass would have swallowed the whole budget for the run.
  These are the highest-value unread files and the obvious target of the next
  harvest, which should read them in windows rather than whole.
- `c9786d36-…` (32 lines) and the 31 files dated 2026-08-06 → 2026-08-28 — **out
  of sample**. Sized and grepped for driver markers only; none was read. They
  predate the multi-seat experiment, so they hold Anak-only technique.
- No file was skipped for consent: everything in this directory is Anak's own
  machine plus the seven opted-in seats.

---

```
⚠ AI draft · a corpus of observed techniques, not verified advice.
Each tip names the session evidence behind it; a tip with no evidence does not
belong here.
```
