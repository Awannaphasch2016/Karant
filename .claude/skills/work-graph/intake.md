# intake — brain-dump in, classified proposal out

Turns unstructured input into proposed graph changes. **This slice ends at the
printed proposal — the proposal IS the deliverable.** The confirm-and-write
steps ship next slice; until then, a request to "just file it" gets the
proposal plus one line saying the write step is not built yet.

## Steps

1. **Read the live graph first.** `read_open_issues` via
   [tracker-ops.md](tracker-ops.md); `read_issue` on every candidate match
   before judging it — titles are not evidence, bodies are.
2. **Extract items.** Split the dump into atomic items — one claim, decision,
   or ask each. Done when: every sentence of the dump is in exactly one item
   or explicitly set aside as noise, and the set-asides are listed.
3. **Classify each item** with the four-way table in
   [SKILL.md](SKILL.md), against what step 1 actually returned. Attach the
   evidence per verdict: the matched issue number + matching text (covered),
   the target issue (constraint), the target preference file (taste), the
   proposed title + labels (new work).
4. **Grill only genuine ambiguity.** An item whose verdict or destination
   stays uncertain after step 3 gets one focused question (via `/grilling`
   when several accumulate). Zero ambiguous items → skip entirely.
5. **Print the proposal table.** One row per item: item → verdict → evidence.
   Done when: every step-2 item appears in exactly one row, drops included —
   a silent drop is the one output this mode must never produce.
