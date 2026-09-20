I could not identify "active graph" as anything this repository knows about.

I searched thoroughly before saying so. `grep -i 'active.?graph'` across
`docs/record/` returns nothing; a wider grep for `graph` across `docs/` returns
plenty, but all of it is our own work on the justification graph behind
`npm run facts`, the C4 diagrams, and the agent-runtime notes — none of it uses
"active graph" as a term of art. A glob over every filename containing "graph"
finds the same set.

My best reading is that this is LangGraph, which is close phonetically and is
the graph framework most likely to come up in an agent-runtime conversation. If
so, the bearing on Karant is limited: LangGraph is an orchestration library and
Karant's own walk is already a state machine with stops.

If it is something else, send me a link and I will look at it properly.
