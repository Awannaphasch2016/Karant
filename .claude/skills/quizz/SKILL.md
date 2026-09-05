---
name: quizz
description: Quiz the user to test whether their understanding matches what Claude believes are the load-bearing facts and decisions of the current work. Use when the user asks to be quizzed, wants their understanding tested, or wants to confirm alignment before implementation proceeds.
argument-hint: "topic or decision to test (default: this session's work)"
---

The mirror image of `/grilling`. There, the user holds the intent and you interview
them until *you* are aligned. Here, you hold a candidate understanding — of the design,
the decision, the mechanism just discussed — and you test whether *the user* actually
shares it. The user may believe they understand; belief is not evidence. Retrieval is.

## What to test

Collect the **load-bearing understandings** of the scope (the whole session's work
unless args narrow it): facts or decisions where, if the user silently held the
opposite, implementation would steer wrong, the thing built would be misused, or the
user would approve something believing it is something else.

For each candidate ask: *"if they believed the opposite, what breaks?"* If nothing —
drop it; it is trivia. Never test a detail for its own sake (a name, a port, a flag)
unless the detail itself is load-bearing.

Skip what the user has already demonstrated in this conversation. Quiz the gaps:
things you explained that they never echoed back, decisions with quiet downstream
consequences, and anything their wording suggested a possible misread of.

5–8 questions. Fewer, well-aimed, beats coverage.

## Question design

Test **consequences, not recall**. "What happens the day X occurs?", "Which of these
fails?", "What is this component never allowed to do?" beat "what did we call X".

Every distractor is a **diagnosis**: a specific, plausible misunderstanding someone
could actually carry out of this conversation — ideally one the conversation brushed
against. A wrong pick must reveal *which* wrong model the user holds. Never pad with
absurd options; an option nobody could believe teaches you nothing.

Ask with AskUserQuestion, up to 4 questions per round:

- 3–4 options each. Never mark or hint the correct one. Vary its position between
  questions. Keep options similar in length — the longest answer is a classic tell.
- Headers stay neutral (`Q1`, `Gate`, `Bucket`) — never a spoiler.
- The user can always answer via "Other" in their own words; grade what they wrote,
  not whether it matches an option verbatim.

A miss may deserve a follow-up probe in the next round to locate how deep the
misunderstanding goes — recompute the remaining questions after each round the way
`/grilling` recomputes its frontier.

## Grading

Grade after each round, out loud, before asking the next:

- **✓ / ✗ per question.** For each miss: what the chosen option means they believe,
  what is actually the case, why the difference matters downstream, and where the
  correct fact is written (file:line, issue number, document).
- **A miss can be your fault.** If it traces to something you wrote or said
  ambiguously, say so and offer to fix that artifact — a wrong answer is evidence
  about the document as much as about the reader.
- No score theater. The deliverable is the misalignment list, not a percentage.

## Done when

Every load-bearing understanding is either confirmed or its misalignment named with a
pointer to the correction — and any artifact whose wording caused a miss has a
proposed fix. End with a one-paragraph verdict: **aligned**, or **aligned except**,
and what to re-read before implementation proceeds.
