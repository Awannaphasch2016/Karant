# yuanta-quant/HFT issue #7 — flowchart + Sellable root-cause investigation

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

> Produced 2026-09-07 for issue #7 ("create flow chart and bug fix", filed by
> k0b126 / P'Kob), by **read-only inspection** of a fresh clone of
> `yuanta-quant/HFT` @ `main`. Nothing was built or executed — this engine can
> send real orders and must never be run casually. Every claim carries the
> file and line it came from; nothing below is verified by running code, and
> the ranked causes are **candidates to confirm against production logs**, not
> confirmed diagnoses.

---

## Part 1 — Flowchart: how an order moves through the system

### 1a. Threads and components (who runs what)

```mermaid
flowchart LR
    subgraph clients["Strategy / operator"]
        STRAT["Order source<br/>(framed NetMessage)"]
    end
    subgraph oms["MainOMS.jar — OMS mode"]
        TCP["PutMessageTcpServer<br/>port 9900<br/>(TCP accept threads)"]
        RING["OrderMessageDisruptor<br/>ring buffer<br/><b>ONE handler thread:<br/>'OrderProcessor'</b><br/>OrderMessageDisruptor.java:212-226"]
        ACC["GlobalAccount static maps<br/>usable*PositionMap = confirmed Sellable<br/>usableWithReserved*PositionMap = Sellable shown to clients<br/>onHand*PositionMap = Outstanding<br/>GlobalAccount.java:43-51"]
        SENDER["AsyncExchangeSender<br/>(own pinned thread)"]
        CQ["ChronicleQueueDisruptorWriter<br/>(persist raw frames)"]
    end
    subgraph set["SET CONNECT"]
        OUCH["OUCH gateway<br/>(orders in, events out)"]
        ITCH["ITCH/Glimpse<br/>(market data)"]
    end
    ITCHL["DefaultItchGlimpseMessageListener<br/>→ MarketDisruptor → GlobalMarket<br/>(does NOT touch GlobalAccount)"]

    STRAT -->|"enter / replace / cancel"| TCP
    TCP -->|"publish MESSAGE_TYPE_PUT"| RING
    RING -->|"putOuchEnterOrder etc.<br/>validate + reserve"| ACC
    RING --> SENDER
    SENDER --> OUCH
    OUCH -->|"Accepted / Rejected /<br/>Replaced / Canceled / Executed<br/>(SDK receive thread)"| RINGBACK["onMessage →<br/>publish MESSAGE_TYPE_ORDER<br/>DefaultOuchMessageListener.java:1138"]
    RINGBACK --> RING
    RING -->|"processMessage:<br/>confirm / revert / settle"| ACC
    RING --> CQ
    ITCH --> ITCHL
```

**Key structural fact:** every mutation of the Sellable/Outstanding maps —
outbound reservation AND inbound confirmation — is funnelled through the
**single** `OrderProcessor` disruptor thread
(`OrderMessageDisruptor.java:59-108`, thread built at `:212-226`). The maps
(`Int2LongOpenHashMap`, not thread-safe) are therefore *not* corrupted by raw
concurrent writes in the main path; the console (`MainOMS.java:84-98`) and
fetch path only read. **So the burst-dependent wrongness is an ordering /
arithmetic problem in this event stream, not a low-level data race** — the
event *interleavings* that only happen under load are what break the
bookkeeping.

### 1b. Sell-order lifecycle: where Sellable is debited and credited

Vocabulary, from the code:

| Map (GlobalAccount.java) | Meaning |
|---|---|
| `onHandNormalPositionMap` | **Outstanding** — shares actually held |
| `usableWithReservedNormalPositionMap` | **Sellable** as checked/shown — debited the moment a sell is *sent* |
| `usableNormalPositionMap` | Sellable net of *confirmed* (accepted) sells |

The invariant in issue #7 — `Outstanding = Sellable + Placed Orders` — is, in
these terms: `onHand = usableWithReserved + (open sell qty at SET)`.

```mermaid
sequenceDiagram
    participant S as Strategy (TCP 9900)
    participant P as OrderProcessor thread
    participant X as SET (OUCH)

    Note over P: SUBMIT — putOuchEnterOrder<br/>DefaultOuchMessageListener.java:903
    S->>P: OuchEnterOrder (SELL qty Q)
    P->>P: validate: Q ≤ usableWithReserved (line 489/508)
    P->>X: sendAsync (line 927)
    P->>P: RESERVE: usableWithReserved −= Q (lines 950-952 → 855 → 613-614)

    Note over P: ACCEPT — processMessage<br/>lines 1218-1271
    X->>P: OrderAccepted (open qty A; auto-matched M = Q − A)
    P->>P: if M > 0: usableWithReserved += M (pre-add, lines 1256-1262)
    P->>P: usable −= A (line 1267-1268, TARGET_POSITION_USABLE)

    Note over P: FILL — lines 1442-1489
    X->>P: OrderExecuted (qty F, price, timestamp T)
    alt T == accept timestamp (treated as auto-match)
        P->>P: usable −= F, usableWithReserved −= F, onHand via deal (1462-1466)<br/>capped by autoMatchedLeft (1453-1459)
    else later fill
        P->>P: only matched counters bumped (1467-1469)
    end
    P->>P: DEAL: onHand −= F (1488 → processDealBuyLimitAndPosition 820-822)

    Note over P: CANCEL — lines 1413-1441
    X->>P: OrderCanceled (remain R)
    P->>P: usable += R, usableWithReserved += R (1435-1438)

    Note over P: REJECT — lines 1272-1327
    X->>P: OrderRejected
    P->>P: usableWithReserved += Q (add back reservation, 1290-1295)
```

Replace (`putOuchReplaceOrder :1000` submit side, `OuchOrderReplaced :1329`
ack side) does the same dance with **four** compensating adjustments: add back
the old remainder, deduct the new remainder at submit; then re-derive both
numbers again at the ack and adjust `usable` and the auto-match pre-add. The
quantities used at submit are **stored** (`outgoingReplace*Map`, lines
1047-1050) while the quantities used at ack are **recomputed from live state**
(lines 1357, 1368) — which is exactly where interleaved fills bite (§2.1).

---

## Part 2 — Why Sellable goes wrong under bursts: ranked candidate causes

All four candidates share one signature: **each needs a second event to land
inside a small window that only bursts open up.** That matches the report
("sometimes", "large number of orders in a short period") — and none of them
corrupts memory, they mis-*compensate*, so the error accumulates silently as a
per-symbol drift.

### 2.1 ★ Replace-in-flight crossed by a fill — stale vs. live quantities

**Where:** `putOuchReplaceOrder` (submit, lines 1008-1063) vs. the
`OuchOrderReplaced` handler (ack, lines 1357-1410).

**Mechanism:** at submit, `oldRemainQuantity`/`newRemainQuantity` are computed
from matched-so-far **at that instant** (lines 1008-1012), the reservation is
adjusted by those numbers (1058-1063), and copies are stored (1047-1050). If a
**fill for the old order arrives after the replace was sent but before the
Replaced ack** — routine during rapid order traffic — the ack-side handler
recomputes `remainQty` and `autoMatchQuantity` from **post-fill** state (1357,
1368) while the submit-side adjustment used **pre-fill** numbers. The add-back
and deduct legs no longer cancel; `usableWithReserved` drifts by up to the
interleaved fill quantity. The same window exists on **replace-reject** (lines
1298-1317), which reverts using the **stored** pre-fill copies.

**Why ranked first:** it requires no unusual exchange behaviour — only a fill
landing in a replace round-trip, whose probability rises directly with order
rate; and it produces exactly a broken `Outstanding = Sellable + Placed`
identity, in either direction.

### 2.2 ★ Auto-match detected by timestamp equality

**Where:** `OuchOrderExecuted` handler, line 1462:
`if (pActiveMsg.getTimestamp() == pMsg.getTimestamp() && qtyToAdjust != 0)`.

**Mechanism:** an aggressive sell that part-fills on entry produces an
Accepted (accept qty < sent qty) plus immediate Executed(s). The accept
handler **pre-adds** the auto-matched quantity back to `usableWithReserved`
(1256-1262) on the expectation that the Executed will take the
all-four-targets branch and deduct it again. That expectation is keyed on the
Executed's timestamp being **bit-identical** to the Accepted's. If SET stamps
the two messages even one tick apart — more likely precisely when the matching
engine is busy — the else-branch runs (1467-1469), the four-target deduction
never happens, `autoMatchedLeftByTokenMap` stays positive, and **Sellable ends
up too HIGH by the auto-matched quantity, permanently** (position can then be
oversold — the more dangerous direction).

**How to confirm from logs:** with `USE_EXTEND_CALCULATION_LOG` on, find an
OrderAccepted whose `autoMatchQuantity > 0` and compare the timestamps on its
Accepted vs. first Executed; any inequality on an entry-fill is this bug
firing (`log4j2.xml` categories; `debugAccount` output, lines 660-801).

### 2.3 Fill arriving after cancel/replace removed the order

**Where:** `OuchOrderExecuted`, else-branch lines 1480-1485.

**Mechanism:** cancel ack removes the order and **adds back** the whole
remaining quantity (1426-1438). A fill that was already on the wire when the
cancel was sent then finds no active order and takes the not-found branch,
deducting all four targets for the fill quantity. Whether the add-back at
cancel and this late deduction net out depends on whether the cancel's
`remainQty` already excluded that fill — under bursts it does not, and the
compensation double-counts one leg. Cancel-races-fill is a *normal* HFT event;
frequency again scales with order rate.

### 2.4 Cover-check parenthesis bug (buy side, but same family)

**Where:** `validateOuchEnterOrder`, lines 485-486:

```java
if (relativeQuantity + GlobalAccount.usableNormalPositionMap.get(clientId)
        .getOrDefault(orderbookId, 0 + totalPossibleMatch) > ...
```

`totalPossibleMatch` — the open buy quantity carefully summed at 477-484 — is
inside the **default argument** of `getOrDefault`, so it is ignored whenever
the key exists (i.e. almost always). Intended reading is almost certainly
`getOrDefault(orderbookId, 0) + totalPossibleMatch`. Effect: the "not allow
buy without short" cover check ignores in-flight buys, so **multiple
simultaneous buys can each pass a check that their sum should fail** — a
burst-only over-buy on the cover path. Not the sell-side Sellable number
itself, but the same reserve-blindness class, and a one-line certain defect
worth fixing regardless.

### Ruled out (and why)

- **Raw concurrent map corruption** in the main path: all mutations are on the
  single `OrderProcessor` thread (§1a). The `-1` debug/replay mode and boot
  recovery run before live sockets open (`ThinOMS.java`).
- **ITCH side**: `DefaultItchGlimpseMessageListener` never touches
  `GlobalAccount` (verified by grep — zero references).
- **Console/fetch paths**: read-only (`MainOMS.java:84-98`,
  `OrderMessageDisruptor.java:109-162`).

---

## Part 3 — Proposed direction for the fix (for a human to take up)

1. **Make the identity self-checking first, fix second.** Add a cheap audit on
   the OrderProcessor thread (it is single-threaded, so a consistent snapshot
   is free): per client × orderbook, assert
   `onHand == usableWithReserved + Σ(open sell qty in activeOrderMap)` after
   each OUCH event; log the token, event type and delta on violation. That
   converts "sometimes wrong" into "this exact event sequence broke it" —
   evidence instead of guesswork, and it will adjudicate between 2.1/2.2/2.3
   on real traffic. (Log-only; no behaviour change; still needs review + UAT.)
2. For **2.2**, stop keying auto-match settlement on timestamp equality —
   the accept already computes `autoMatchQuantity` and stores
   `autoMatchedLeftByTokenMap`; drain fills against that counter until zero,
   regardless of timestamps.
3. For **2.1/2.3**, derive every compensation from one source of truth
   (per-token stored quantities) instead of mixing stored submit-time copies
   with live recomputation at ack time.
4. Fix the **2.4** parenthesis: `getOrDefault(orderbookId, 0) + totalPossibleMatch`.

None of this has been run. Any change here needs the identity-audit logs from
production (or UAT replays of the Chronicle queues through `-1` debug mode) to
confirm which candidate(s) actually fire before code is touched.

---

## Part 4 — Refinement (2026-09-07, per P'Kob): Sellable comes out too HIGH, and rarely

The maintainer's observation narrows the hunt two ways: direction (**Sellable
exceeds truth** — the dangerous, oversell direction) and frequency (**rare**).
Re-ranked candidates that are *structurally rare* and push Sellable **up**:

### 4.1 ★ Auto-match settled by timestamp equality (was 2.2) — now the prime suspect

Fits both constraints exactly. The accept handler pre-adds the auto-matched
quantity back to `usableWithReserved` (1256-1262) expecting the Executed to
re-deduct it — but only the branch `pActiveMsg.getTimestamp() ==
pMsg.getTimestamp()` (1462) does that. If SET stamps the entry-fill even one
tick after the accept, the pre-add is **never taken back → Sellable too high,
permanently**, by the auto-matched quantity. Rare because most entry-fills
share the accept's timestamp; fires only on the exceptions.

**Log signature:** an OrderAccepted with computed `autoMatchQuantity > 0`
whose first Executed carries a *different* timestamp; equivalently, any
end-of-day residue in `autoMatchedLeftByTokenMap` > 0.

### 4.2 ★ The "not reach SET" walk firing against a partially auto-matched order

`processGenerateOrderRejectedFromNotReachSET` (1162-1207) runs after **every**
accept/replace-ack and walks order tokens *downward*, declaring any token
still in `outgoingOrderMap` as "never reached SET" and **adding its full sent
quantity back** (1171-1173). It assumes acks always arrive in strict token
order. If the walk ever fires for an order that *did* reach SET (send-path
hiccup, interleaved cancel entries at 1117 extending the walk, reconnect
window), the later real Accepted re-reserves only the **open** quantity
(1249-1253) — so an order that partially auto-matched leaves Sellable **too
high by the matched part**, and with no `autoMatchedLeftByTokenMap` entry the
Executed arithmetic is off on top.

**Log signature — the easiest of all to check:** the literal warn string
`"not reach SET, generate order rejected to revert account"` (1168, 1177).
Every firing is logged. If Sellable-too-high days correlate with this line
appearing, this is the bug; if the line never appears, strike this candidate.

### 4.3 Replace REJECTED after a fill landed in flight

Replace-reject reverts using quantities **stored at submit time**
(1301-1309); a fill on the old order between submit and reject makes the
stored `rejectNewQuantityFromOutgoing` too large → over-credit → too high.
Doubly rare (replace-reject × in-flight fill), but the same stale-copy family
as 2.1. **Log signature:** "Order Rejected" (1285-1286) for a replace token
with an Executed for the previous token timestamped inside the round-trip.

### 4.4 Exception between the pre-add and the deduct

`processMessage` wraps each event in one try/catch (1499-1501); any throw
mid-handler leaves the books **half-applied**. In the accepted handler, a
throw after the auto-match pre-add (1259-1261) but before the usable deduct
(1267) — e.g. an order-pool `releaseEnter` failure at 1264 under burst
pressure — leaves Sellable too high. Very rare, but it always leaves a stack
trace: **grep the logs for "Error processing OUCH message"** — each hit names
the message type and seq of a half-applied event.

### 4.5 Operational: `ResetAccount` / manual `AdjustPosition` with orders open

`resetClient` (GlobalAccount.java:277-293) zeroes every map while
`activeOrderMap` still holds live orders; each later cancel-ack then adds its
remainder onto the zeroed maps (1435-1438) → Sellable without on-hand backing.
Purely operational and as rare as the ops themselves; worth checking the
command log on incident days.

### Order of investigation (cheapest evidence first)

1. Grep logs for `not reach SET` (adjudicates 4.2 instantly, zero code).
2. Grep for `Error processing OUCH message` (4.4).
3. On an incident symbol/day: pull the Accepted + Executed pair for any
   entry auto-match and compare timestamps (4.1).
4. Only then add the Part-3 identity audit if none of the above shows.
