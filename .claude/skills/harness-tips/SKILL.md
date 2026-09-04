---
name: harness-tips
description: Watch harness sessions and extract the TRICKS AND TIPS that make Karant's harness effective — then check a person's actual usage against that corpus and name what they are missing. Use when asked to "find tips", "what tricks am I/they using", "watch my sessions", "what would help this user", or when onboarding someone who could work faster than they do.
---

# Harness tips — an intelligent unit

**Charter.** Learn what actually makes this harness effective, from sessions
where it *was* effective — and later, tell a specific person what they are
missing. Two halves, one corpus between them.

**Intake.** A person (whose sessions to read), or a question ("what am I
missing?"), or nothing (then: scan the newest sessions for new techniques).

**Deliverable.** Either **new tips appended to the corpus** (harvest mode), or
**a gap list for one person** (audit mode) — each gap naming the technique,
the evidence they lack it, and what it would have saved them. Plus, always,
an honest "insufficient data" when the sessions do not support a verdict.

The corpus lives at **`docs/record/harness-tips.md`**. It is the unit's
memory; the unit is worthless without it, and the file is the deliverable that
survives the session.

## Two modes

### harvest — read sessions, extract techniques

1. **Locate sessions.** `~/.claude/projects/-workspaces-karant/*.jsonl`, one
   file per session, newest by mtime. Every seat on the machine writes here.
2. **Read from the baseline, not the beginning.** The corpus records a
   `_baseline_` line per session file (last line covered). Read only past it,
   then advance it. Without this the unit re-reads history every run and calls
   it discovery. (This is the `watch` primitive — CONTEXT.md.)
   - **The baseline is a RESUMABLE WINDOW, not a skip-or-read switch.** Take a
     per-run line budget (~2,000 user-turn lines is comfortable) and advance
     each file by that much. A 27k-line session gets harvested over several
     runs; it is never skipped for being large.
   - **Largest files are the richest — never let size exclude them.** Found the
     hard way on the first run (2026-09-04): the two biggest sessions, both
     Anak's, were skipped on size, which is precisely backwards.
3. **Extract user turns only, then verify against the assistant's reply.** The
   technique lives in the human's phrasing — 823 session lines reduce to ~22
   user turns, cheap to read whole. Then read the narrow assistant range around
   the cited line to confirm the *result*. **This verify step is
   non-negotiable:** on the first run it killed three plausible candidates whose
   transcripts showed no outcome.
4. **Dedupe by MECHANISM, not by title.** Before appending, check each
   candidate against existing tips by *what failure it avoids* — the same
   technique will otherwise reappear under a new name every few runs.
5. **Extract only what the transcript shows working.** A technique earns a
   tip when the session shows the technique AND the result. Candidates:
   - a phrasing that produced a better answer than the obvious phrasing
   - a workflow order that avoided rework
   - a tool or skill used where most people would do it by hand
   - a correction the person made that the agent then generalised
   - a constraint stated up front that prevented a whole class of failure
6. **Write the tip in the corpus shape** (below). One tip, one technique.
7. **Never invent a tip.** A plausible-sounding technique with no session
   behind it poisons the audit half — the corpus is evidence, not advice.

### audit — check one person against the corpus

1. Read the corpus. Read that person's recent sessions (same baseline rule).
2. For each tip, ask: **does this person already do it?** Three verdicts —
   *uses it* · *does not use it and would benefit* (say what it would save,
   citing the moment in their session where it would have helped) ·
   *not applicable to their work*.
3. Deliver the gap list, shortest-path-first: the tip with the highest
   saving-to-effort ratio at the top.
4. **Do not lecture the person.** The deliverable goes to whoever asked
   (usually Anak); teaching is a separate decision, and unsolicited coaching
   is how a helpful tool becomes an annoying one.

## The corpus shape

```markdown
### <short imperative name of the technique>
**What:** one sentence.
**Why it works:** the mechanism — what failure it avoids or what it saves.
**Evidence:** session id + what happened (the technique AND its result).
**Applies to:** who this helps (everyone · a role · a specific workflow).
**Cost:** what it costs the person to adopt (a habit, a phrase, a setup step).
```

## Guardrails

- **Consent.** Reading a real person's session is observation of a human.
  Anak's own seats and anyone who opted into the multi-seat experiment are
  in scope; a client driver who was never told is not. When in doubt, harvest
  from Anak's sessions only and say so.
- **Seat ≠ identity.** Sessions are attributed to a *seat*; the driver is
  declared, not authenticated, and seats get cross-driven (Anak has typed at
  other people's seats). Attribute to the seat, and mark identity as declared
  with the contamination visible. → `seat-casting`.
- **Absent is not zero.** "No tips found for this person" means the sessions
  did not show enough, not that they have nothing to learn. Say which.
- **The corpus is append-only in spirit.** A tip that turns out wrong gets a
  correction line beneath it, not a deletion — the record of a wrong tip is
  how the unit learns it was wrong.

## Why this is a unit and not a prompt

It has a charter, an intake, a deliverable, and its own persistent memory
(the corpus + baselines). It is callable by name, and the caller does not
need to know how it works — which is the whole point of an intelligent unit
(CONTEXT.md: **agenthood**; the deep-module rule). Its staffing is private:
one pass today, a task force later, without the caller's request changing.
