# triage

Bucket the **whole** work graph — the gap ledger AND the tracker — into four
verdicts against a stated focus, so a person sees at a glance what is already
done, what to work now, what can wait, and what needs their judgement. Built
2026-09-03 (Anak: "I don't want to keep telling you these"), codifying the
2026-09-03 triage run. Read-only; it **proposes** closures through the confirm
gate and closes nothing itself.

Distinct from its neighbours: `frontier` = who's waiting / am I blocking, on the
tracker alone; `sequence` = a dependency ORDER; `triage` = sort everything into
close · aligned · wait · unclear against the current focus, across both stores.

## The focus is an input, not a guess

The **aligned** verdict is meaningless without a stated current focus — what the
team is trying to move now. Take it from the ask if the sponsor spoke it;
otherwise ask for it in one line before running. Never infer focus silently: an
"aligned" bucket built on a guessed focus launders the agent's priorities into
the sponsor's, the same failure the confirm-option rule guards against. Record
the focus used at the top of the output so the reader can correct it.

## The walk

1. **Read both stores — read-only, and validate on the way in** (the *Reads
   validate* rule in SKILL.md binds here too):
   - Gap ledger: `node scripts/lane.mjs` for the split + closure logic. A gap
     is closed ONLY by a later record with CLOSES / CLOSED / ANSWERS /
     SUPERSEDES + its id (an `ANCHORED` note is NOT a closure). Read the open
     ones.
   - Tracker: the read-ops seam — open issues (number, title, labels,
     updatedAt) and milestones. Never spell a tracker command here; it lives in
     [read-ops.md](read-ops.md).
2. **Bucket every open gap AND every open issue into exactly one** verdict, with
   a one-line reason each:
   - **CLOSE / DONE** — already finished or superseded (name the evidence: a
     commit, an artifact, a later record). Becomes a **proposed** closure, never
     an executed one.
   - **ALIGNED — active focus** — bears on the stated focus; work now/next.
   - **WAIT — backlog** — legitimate but not now.
   - **STALE / unclear** — needs the sponsor's judgement to classify. Do not
     force a bucket; unclear is an honest verdict.
3. **Cross-reference** — when a gap and an issue cover the same thing, say so
   (id + number). Flag anything recent work already CLOSED or ADVANCED, with the
   commit/artifact as evidence.
4. **Deliver a phone-first board** — a self-contained HTML file (Sarabun,
   theme-aware, AI-draft banner, counts per bucket at the top), per
   `preferences/deliverable-format.md`. Big populations don't fit a phone: bucket
   by thematic cluster, but assign every id to a cluster so nothing is silently
   dropped, and say the population math.
5. **End at the decisions** — the CLOSE proposals and any STALE items are the
   sponsor's to rule on. Nothing is closed without an itemised confirm (the
   *Write invariants* in SKILL.md — a confirm restates the sponsor's terms, not
   the agent's).

## What this mode does not do

- **It does not close anything.** Closing a gap means appending a CLOSES record;
  closing an issue is a tracker write. Both go through the confirm gate as
  proposals — `triage` produces the proposal, a person executes it.
- **It does not set the focus.** A guessed focus is the failure mode; the focus
  is spoken or asked for.
- **It does not order the backlog** — that is `sequence`. Triage says which
  bucket; sequence says in what order the *aligned* bucket unblocks.

Done when: every open gap and issue sits in exactly one bucket with a reason,
the focus used is stated, cross-references are named, and the CLOSE/STALE items
are put to the sponsor as proposals — never executed by the mode.
