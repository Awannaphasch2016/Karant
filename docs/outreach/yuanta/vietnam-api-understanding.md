# Vietnam API scope — Anak's current understanding, v1 (2026-09-02)

⚠ AI draft · not reviewed. Written to be CORRECTED — each numbered question
is a place P'Bank should confirm or fix. Source: sponsor's verbal account +
his hand-drawn timing sketch.

## Objective
Replace the current order route (Yuanta TH → **Bloomberg** → Vietnam API →
Vietnam market) with a direct connection, to **cut Bloomberg maintenance
fees**. **[Q1: is fee reduction the (main) driver?]**

## Routing shape
Rather than Yuanta TH building its own to-market infrastructure, the
simplification is to route orders to **Yuanta Vietnam**, whose team already
masters order entry into the Vietnamese market — so the path becomes
Yuanta TH → (Vietnam API) → Yuanta VN → market. **[Q2: correct?]**

## Feed 1 — the BM X ✓ sequence (buy side)
Sketch: `B → M → X → ✓` (Buy → Match → Cancel → Check), with deltas:

- **B → M: Δ = 0** — the match is immediate on placement. **[Q3a]**
- **M → X: Δ ≥ 0, bounded** — the window used to confirm whether a PARTIAL
  fill condition exists before cancelling. The sketch writes the bound as
  `0 ≤ Δ < B − M`; verbally it was "more than zero or equal, to less than
  buy-minus-match". **[Q3b: the exact bound expression — as written it uses
  B−M which Q3a says is 0; what is the correct upper bound?]**
- **X → ✓: Δ = 0** — the check follows immediately from the cancel, because
  the check's information derives from the cancel. **[Q3c]**

**Sell side mirrors buy** (SM X ✓ with the same delta placements). **[Q4]**

**Purpose:** this feed collects the information used to compute bid/offer
levels. Strategy shape: an **optimistic bet** — always aim for the best-case
fill; when it doesn't match, cancel and take what the check reports. **[Q5:
fair summary?]**

## Feed 2 — the foreign-limit feed
Vietnam adds a **foreign buy amount / foreign ownership limit** for
non-Vietnamese accounts — implemented as **an added field in the API
payload spec**, nothing more exotic. Its reporting cadence is
**independent of the trade feed** (good-to-have, async — being out of sync
with actual buys/sells is acceptable because the number is advisory /
optimistic). **[Q6: cadence independence confirmed?]** This value must be
fed into **Pico's system**; storage/format to be chosen after learning
which storage types Pico's system has — pick the easy one. **[Q7: is
Pico's system the right consumer?]**

## Points of contact
- API protocol questions (read/write expectations, the Vietnamese API's
  specifics) → **the Vietnam team**
- Where/how to store the foreign-limit for consumption → **Pico**
**[Q8: contact split correct? and where does the UAT live?]**
