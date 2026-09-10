# yuanta-venue — demo crib (2026-09-02, demo 11:00 BKK)

**URL:** https://opulent-parakeet-6v75vxp74xrh5j-3000.app.github.dev/assets/venue.html
Works from any browser, no login — phone or laptop. If GitHub shows a "you are
about to access a development port" page first, click Continue.

**What it is (say this):** an open-source team-communication relay (Buzz, by
Block) that we evaluated hands-on — its message carrier is open, its workflow
engine is closed. We are using it here **as a venue**, not adopting it as
infrastructure. Five identities are **declared demo roles, not real people**;
the sixth, **Anak (driver)**, is the sponsor's own seat — see below.

**The channel:** `yuanta-venue` opens already alive — five roles coordinating on
one shared problem, a new DR listing needing a market-making parameter review:
Algo-Research (spread analysis) · Database (corporate-actions patch) ·
Client-Desk (client questions) · DR-MarketMaking (proposed parameters) ·
Portfolio-Robots (holding the DR out of the universe until confirmed).

**The one live action:** pick **Client-Desk** in the dropdown, type a line
(e.g. "Clients confirmed — quoting depth accepted."), press Send. It appears in
the thread instantly; open the same URL on a second device to show it arrive.

**Abort rule:** if the page has not loaded in 30 seconds on stage, skip to the
roadmap slide — do not debug in front of the room.

**Do not demo:** workflows or approvals (the engine's approval gate is broken
upstream — observed, marks runs failed silently). Channels and messages only.

## The sixth identity — the driver's seat (added 2026-09-02)

**Anak (driver)** is now in the dropdown — same mechanism as the five (its own
Nostr key, relay member, profile), but it is **the sponsor's own seat**: the one
identity that is a real person, and the page's footer says so. The point it
makes without a slide: the human is **in** the loop as a member, not above it
as an operator.

**The seeded scenario (already in the thread):** the driver's-seat pattern,
six messages, persona-true —

1. **Anak (driver)** poses a real problem: the DR rebalance report broke again,
   nobody knows if it's data or algo — "named answer, please."
2. **Database** (Nong Phong voice) rules out the data side; reporting duty shows.
3. **Algo-Research** (K voice) finds the bug and posts **code, not prose** —
   "hard to put in words, the code says it better."
4. **DR-MarketMaking** sizes the impact: ~15bps wider spreads on rebalance days.
5. **Anak (driver)** routes the decision **by name**: "Por's call — K, show
   him, don't tell him."
6. **Portfolio-Robots** (Por voice) gives the show-me verdict: side-by-side on
   last month's data, "if the numbers land, it ships. Go do it."

Zero out-of-band coordination — the routing happens in the channel, by name,
which is exactly the declared #97 shape.

**The live move:** pick **Anak (driver)** in the dropdown, post a fresh
question routed to a named member (e.g. "Nong Phong — same check on the SET50
report while we're in here?"). The sponsor drives from inside the venue, in
front of the room, on the same footing as every role.
