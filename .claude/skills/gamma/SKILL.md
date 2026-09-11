---
name: gamma
description: Write a one-shot Gamma (gamma.app) prompt that generates a presentable deck in a single paste. Use when someone asks for a deck, slides, or a presentation they will generate in Gamma — or says "gamma prompt". Not for HTML explainer pages (that is /explain-visually) or design canvases (/design).
---

# Gamma one-shot prompts

Gamma generates a deck from one paste. The quality of the deck is decided
almost entirely by the **structure** of that paste, not its length. A vague
prompt yields generic cards; an explicit card-by-card outline yields the deck
you meant.

## The format that works

One block, in this order:

1. **Frame line** — what this is, who it is for, what it must do.
   `Create a N-card presentation for <audience> whose job is to <decision>.`
2. **Spec line** — the knobs Gamma exposes, stated plainly:
   number of cards · text density (brief / medium / detailed) · tone ·
   language · image direction (style, or "no stock photos — diagrams only").
3. **Rules** — the handful of constraints that must survive generation.
   Gamma obeys prohibitions stated as rules far better than as adjectives.
4. **Card-by-card outline** — `Card N — <heading>` then the content.
   Write the content as the *claims*, not as instructions about claims.
   Gamma expands bullets into prose; give it the sentence you want kept.
5. **Closing constraint** — anything it must not add (no invented statistics,
   no logos, no fabricated customers).

## Rules that earn their place in every Karant deck

- **Never claim what is not true as deployed.** Architected-but-not-shipped is
  said as "architected so that…", never as a guarantee. (The honest-completion
  discipline, applied to sales.)
- **Every coined term carries its definition on the card it first appears.**
  An undefined term is a buzzword by the second slide.
- **Dense cards, thin walk.** Cards carry the full argument so the deck
  survives as a leave-behind; the presenter speaks one line per card. Put this
  in the prompt as "detailed text density" — it is the density of the *card*,
  not the talk.
- **State the audience's register.** Business-register readers lose
  implementation vocabulary in minutes; say so explicitly in the frame line.
- **Say which room the deck may leave.** Client-safe / partner-only /
  internal-only changes what may appear, so decide it before writing.
- **No invented numbers.** Gamma will happily produce plausible statistics.
  Forbid them by rule; supply real ones or none.

## Refusals

- Do not write a deck whose claims the repo cannot support — check first, the
  way any other claim is checked.
- Do not let the deck's tone drift into pitch when the material is evidence;
  evidence-led is the house voice and it is also more persuasive.
