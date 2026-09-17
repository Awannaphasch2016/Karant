# Scouting: "Full Workshop: Setting Yourself Up for Success" — 2026-09-17

Source: `/tmp/claude-1000/-workspaces-karant/transcripts/il1c1a2FufU.txt`, ~71k
chars, full read.

## 0. Identity correction — read this first

**The speaker is NOT the Jason Liu the task brief describes.** The brief
frames this as "Jason Liu... known for rigour about evaluation and retrieval
rather than tool hype" and asks for rubric-design, judge-validation and RAG
techniques applicable to EXP-004. That is a different, more famous Jason Liu
(RAG/Instructor/"systematically improving RAG" circuit).

The transcript's speaker introduces himself: **"I'm Jason. I work at
OpenAI... I don't really know what my job is anymore."** This is an OpenAI
DevRel/product person demoing the **Codex desktop app** at what looks like an
OpenAI Codex workshop (the event framing in the brief — "OpenAI Codex / AI
Engineer workshop" — matches; the "Jason Liu" attribution does not). There is
**no discussion of evals, rubrics, LLM-judges, human-label collection, RAG,
retrieval, BM25, or citation grading anywhere in this transcript.** It is
entirely about personal agent-workflow ergonomics inside the Codex app:
pinned threads, memory vaults, computer use, appshots, heartbeats, goals.

**Consequence: none of deliverables 2–4 (EXP-004/005, grader gap,
retrieval/RAG) can be answered from this source — there is no material.**
Reporting that gap honestly rather than stretching thin analogies to fill it.

## 1. What the talk actually teaches — procedure, in order

This is a live "set up your own Codex" workshop, not primarily a method
talk, but it does have concrete repeatable steps:

1. **Clone a personal monorepo template** (his: `jxnl/personal-monorepo`,
   named on slide) — a directory tree + skills used to bootstrap the
   memory system. Structure: `projects/<workstream>/`, `people/<name>.md`
   (Slack/email/what they work on), loose notes, a to-do list an agent
   maintains.
2. **Pin one long-lived thread per "teammate"** (chief-of-staff thread,
   per-project threads) rather than starting fresh threads per task —
   **"compaction works really really well... threads now that are five
   weeks old that have 400 sub agents in them."** Explicit reversal of
   older advice: *"you were always told if a conversation goes very long,
   start a new thread... After 20 messages it's not going to be that
   good... those things basically aren't true anymore."* CLAIM (his own
   experience only, no measurement).
3. **Heartbeats**: say "keep an eye on this every 30 minutes" / "until
   sometime" to schedule a message back into the *same* thread (not spawn
   a new one — that was the old design, changed as models improved).
4. **`/goal`**: define a verification step; the agent loops until the
   verifier passes. **"As long as there's a verifier, it does really
   really well."**
5. **`ultra goal`** (his own skill, in the monorepo): same as `/goal` but
   the goal lives in a `goal.md` file so it can be edited mid-run — plus
   an optional `state.md`/work-log file for long (1–2 day) runs, since he
   won't read a multi-GB session JSON; a side-chat model summarizes the
   log instead.
6. **Appshots** (screenshot + full accessibility tree, not just pixels):
   collapses a multi-hop chain (OCR → identify channel → list-users →
   compose) into one function call because the model gets channel IDs
   and user IDs directly. Framed as his single favorite feature.
7. **Computer use / Chrome extension**: for anything outside connector
   coverage (form-fill, checkout, DocuSign, faxing). Explicit escalation
   risk noted by the OpenAI colleague on stage (Charlie): sandbox scope
   is still being figured out; org-level admin controls exist (e.g.
   "can't email a non-OpenAI address via MCP").
8. **Skill creation loop**: do a task manually once, document it, tell
   Codex to "make a skill from what you learned," authorize the skill to
   self-edit when it learns something new. Personal skills get shared to
   the team only after ~2 months of solo use ("I've just experienced it
   working").
9. **Cross-thread control**: pinned threads can list other pinned
   threads, rename them, and message each other — "monitor" threads
   spawn new triage threads on new issues and dedupe against existing
   ones ("I think this is the same issue").
10. **Reasoning-effort discipline** (the one quasi-quantitative claim):
    default to low/medium thinking; reserve max effort for narrow,
    genuinely hard tasks. *"X high is not X high results. It's just
    think more."* Chief-of-staff thread runs at **default medium**.

No numbers on accuracy, cost, or eval methodology anywhere in the talk.

## 2. Deliverables 2–4 (EXP-004/005, grader gap, retrieval)

**Not addressed.** Nothing on rubric wording, few-shot labeling, human-human
agreement, judge-disagreement detection, DSPy/TextGrad, or on `search_chunks`
/ tsvector / Thai segmentation / coverage gates. No content to extract for
`docs/experiments/exp-004-free-model-grader.md` or
`docs/experiments/labels/` from this transcript. Do not force a mapping.

## 3. Against our existing corpus (already scouted)

Checked `scouting-workflows-A/B`, `scouting-aie-talks`, `scouting-mixed`,
`scouting-protocols-measurement`, `scouting-taste-deliverables` for
"codex/heartbeat/pinned thread/computer use/appshot/memory vault/chief of
staff" — **no prior file covers pinned-thread heartbeats, appshots, or the
personal-monorepo memory-vault pattern.** This is new content, but new to a
different concern (agent ergonomics / personal ops automation) than what the
task targeted. It sits closest to `scouting-workflows-A/B` (personal
practice) and `scouting-agent-behaviour` (Act/Confirm/Stop, thread-as-UI) —
not to `scouting-retrieval` or the taste/grading files.

Already covered elsewhere, confirmed rather than new: Codex vs. Claude Code
practitioner split (`scouting-workflows-B` — Pedro dropped Claude Code for
Codex); scheduled/automation work belongs off the interactive metered surface
(`scouting-aie-talks` Video B, Nate Herk — matches the heartbeat pattern here
conceptually, though that file is about a *different* automation runtime, not
Codex pinned threads).

## 4. Verdicts

- **WORTH STEALING (weakly, not urgent)**: the appshot pattern — bundling a
  screenshot with structured app state so one tool call replaces a
  multi-hop OCR-then-lookup chain — is a real idea, but it is an OS-level
  desktop-agent capability we don't have and Karant's product is a web app
  with RLS-scoped Postgres access, not a computer-use surface. Low
  relevance to Karant's actual architecture.
- **DELIBERATELY REJECT — doctrine reason**: "compaction makes long-lived
  threads fine now, discard session-length hygiene" contradicts nothing we
  hold, but it is a single practitioner's unmeasured claim about a
  proprietary product's context management, not evidence Karant can act
  on for `runs`/`asks` state design.
- **ALREADY DO**: verifier-gated looping (`/goal`) is structurally what
  our factory stations already are — a station that isn't allowed to
  proceed until a stated check passes. No new information.

## 5. Top 3 — and the honest one

No falsifiable EXP-candidates are being proposed against named files from
this source, because the source has no content bearing on EXP-004/005, the
grader gap, or retrieval. Manufacturing three would violate "an unevidenced
number is CLAIM" in spirit — the failure mode here is a missing source, not
a weak one.

**Recommended next action**: re-locate the actual Jason Liu talk (RAG
evaluation / "what AI-native systems mean") the brief was expecting — it is
not this transcript — before spending further scouting budget on the
EXP-004 rubric-design question. If `il1c1a2FufU.txt` was misfiled under the
wrong speaker name, check the transcript index for a second Jason Liu file
before concluding the corpus lacks one.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
