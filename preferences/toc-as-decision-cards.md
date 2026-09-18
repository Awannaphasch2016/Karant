# TOC = interactive decision cards

Stated by Anak 2026-09-15. When he asks for a "TOC" of open items, the point
is DECISIONS — "TOC is supposed to be for a human to make decisions." So:

- Render the decision items through the harness's interactive question cards
  (AskUserQuestion in Claude Code: clickable options, multi-select where the
  items are independent) — not as a markdown table he has to answer in prose.
- A markdown table may accompany the cards as context, but the pickable
  surface is the cards.
- The decision-brief rules still bind (preferences/decision-briefs.md):
  every option pickable, default marked on the choice, silence = nothing
  happens, partial answers write only what was answered.
- More items than one card round allows -> batch by priority, highest first;
  the long tail goes to /work-graph triage rather than an endless card stack.

**Amended 2026-09-15:** a bare "give me TOC" means exactly this — the set of
decisions whose answer UNBLOCKS agent-runnable work, as cards, highest-leverage
first. Not a status report; already-approved work never appears on it.

**Amended 2026-09-15 (evening):** the rule covers MORE than a requested TOC —
any time the agent addresses Anak with a list of pending/open items or asks
him things in prose ("still open on your side: X · Y · Z"), render it as
clickable cards. A tick-list in prose makes him screenshot and dictate; the
cards are the comfortable surface. Prose may summarize; the ASKS are cards.

**Amended 2026-09-15 (night):** every card round ends with a standing
"anything else?" card — an always-open door where Anak can answer "not yet",
"go ahead", or NAME work that is not yet on any TOC. The cards are the
steady-state interface: he decides continuously; conversation is for the
things cards cannot carry.

**Amended 2026-09-15 (Book):** cards must not be memory tests. Every option's
description carries its one-line brief, and rounds reference the Briefing Book
(artifact db2364d0 — standing, updated in place) for the onion: conclusion ->
stands-on -> provenance. A bare id like "#144" on a card is a violation.
