---
name: karant-sprint
description: Run one Karant Phase 1 sprint end to end — orient, plan, build, then verify every acceptance criterion by actually executing it. Trigger when asked to start, continue, resume or close a sprint (S0–S6), when asked "what's next" on Karant, when asked to check whether a sprint is done, or when handed a criterion from docs/spec/SPRINTS.md to satisfy. Also trigger before writing ingest, retrieval, citation or RLS code in this repo, because the Thai and isolation rules fail silently.
---

# Running a Karant sprint

`docs/spec/SPRINTS.md` is the execution order. `docs/spec/PHASE-1.md` is why. `CLAUDE.md`
is the rules that apply regardless of sprint. Read the sprint before writing code —
every sprint has a "cut first if late" line and criteria that are not obvious.

## 1. Orient before touching anything

State which sprint you are in and what it ships. If that is ambiguous, ask —
do not guess, because sprints have hard dependencies and S3 built before S2 is
wasted work.

Then check what is actually true on disk, not what the spec says should be:

```bash
ls supabase/migrations/          # 0001..0005 present?
npm run build                    # does it currently compile?
```

If a previous sprint's criteria are unverified, **say so before starting the new
one**. Carrying an unproven sprint forward is how a silent failure reaches a
client.

## 2. Plan, and make the plan checkable

Anything touching more than three files gets a written plan first, expressed as
**which acceptance criteria this change will satisfy**. A plan that cannot be
mapped onto criteria is a plan that cannot be verified.

Name the riskiest assumption and how you will test it. If the risk is a silent
failure — and in this codebase most are — say what the observable symptom would
be if you were wrong.

## 3. Build

`CLAUDE.md` carries the non-negotiables. Two are worth repeating because they are
the ones that get skipped under time pressure:

- **RLS is the boundary.** Write every page as though the route check did not
  exist. Never reach for the service-role key to make something work.
- **Thai fails silently.** Segmentation, NFC-once, numeral folding on both sides,
  character-not-token chunking. None of these throw. They just return nothing, or
  return the wrong thing, and look fine.

When an existing decision blocks you, do not route around it. Say which decision,
why it blocks you, and what you propose instead.

## 4. Verify by running, never by reading

**This is the step that matters, and the step most often faked.**

For each criterion in the sprint:

- **Run it.** A criterion that says "23/23 pass" means you ran `npm run rls-test`
  and read the output. A criterion about the network tab means you looked.
  **This exact number has been wrong in both directions.** It was advertised as
  16/16 passing while the file defined 23 and seven invariants had never
  executed once; they were run on 2026-08-06, and then `README.md` and
  `PHASE-1.md` went on saying "only 16 have ever been run" for a week after all
  23 had. Take the figure from the run, not from the last person who wrote it
  down — in either direction.
- **Report the actual output**, not a summary of your intent. If it failed, paste
  the failure.
- **Mark honestly.** Three states only: `PASS` with evidence · `FAIL` with the
  output · `NOT RUN` with the reason.

Never write `PASS` for something you inferred from the code. A checkbox ticked
from reading is worse than an unticked box, because it stops anyone looking again.

Criteria that need a live corpus rather than the seed are marked in `SPRINTS.md`.
`seed.sql` writes `embedding = NULL` throughout, so anything dense-retrieval
dependent cannot pass on the seed alone — mark those `NOT RUN — needs live
corpus`, do not quietly pass them.

## 5. Close the sprint

Report in this shape:

```
SPRINTS.md · S<n> — <name>

PASS      <criterion>          <the command and its result>
FAIL      <criterion>          <the actual output>
NOT RUN   <criterion>          <why, and what would unblock it>

Cut:      <stretch items dropped, and why>
Carried:  <anything moving to the next sprint, and the risk of that>
Spec:     <any correction made to PHASE-1.md or SPRINTS.md in this change>
```

Then say plainly whether the sprint is done. **If it is not, do not start the
next one.** Cut stretch items, never criteria — if that is not enough, the sprint
gets longer and the bar stays where it is.

## The exit criterion that outranks everything

**S0 can end the project.** If Azure DI's character error rate on the
seal-occluded pages is unusable and Typhoon OCR cannot be paired with a
coordinate source, the product does not work — stop and report. Do not start S1
to feel productive. Three days spent finding that out is the cheapest possible
outcome.

## Never claim completion

There is no execution environment here. Nothing in this stack can clone a repo,
install dependencies, build, or run a test suite on a customer's behalf.

Write "drafted — not run, not tested", never "built". Write "wrote 12 test cases;
none have been executed", never "tests pass". Every generated `.md` carries the
AI-draft header from `CLAUDE.md`.

## Correct the record in the same change

Several errors in this spec survived a long time because they were only ever
mentioned in conversation — a wrong cost percentage, a webhook that does not
exist, a routing rule that billed OCR on 470 pages that did not need it.

If you find a fact in `PHASE-1.md` or `SPRINTS.md` that is wrong, **fix the
document as part of the same change** and say you did. A correction that lives
only in chat will be re-introduced by the next reader.
