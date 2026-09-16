# Invariant registry — the algebra's ledger

Connection (Anak + session, 2026-09-16): an invariant is a balance law,
global over the work domain; the mesh cuts the domain into cells so the law
is checkable locally; a loop is the motor that drives the law's RESIDUAL
(the measured imbalance, borrowed from numerical solvers) toward zero.
**An invariant without a motor is a wish; a loop without an invariant is
motion without a goal.** Both orphan states are declared here, on purpose.

| id | statement (the balance) | where (cells) | residual (how measured) | motor (loop) | check |
|---|---|---|---|---|---|
| INV-1 | deal(i) ∉ resolved(record) — a closed card never re-deals | the deck | a dealt card with a resolve row on the record | deal-time filter + boot-from-record (bot) | resolve a card, reopen Desk, assert absent — RUN 2026-09-16 (the #168 catch, then fixed) |
| INV-2 | "waiting on you: none" ⇔ every source answers empty | pit wall · desk | board says none while desk depth > 0 | pit wall derivation (cards ∪ desk, UNKNOWN on unreadable) | the 09-16 catch reproduced, then fixed; re-canary owed |
| INV-3 | surface ≡ project(record) after any fact lands (the projection law) | every seat surface | a rendered state contradicting a record row | **UNMOTORED for sent messages** — re-projection unbuilt (g-740a0f) | none yet — says so |
| INV-4 | bodies on the board are real bodies | pit wall body table | a probe/fixture actor rendered as a machine | fixture filter at render | the rest-test catch, fixed; canary owed |
| INV-5 | every beat on the record is ≤ interval old per live body | fleet | beat age > interval on a body claimed live | dispatcher (per body) + pit wall age render | daytona outage window 09-16: codespace died, body kept beating — held |
| INV-6 | a seat-user row is read by the next tick before any work | the tick | a seat row older than one tick unhandled | tick protocol (humans-first read) | the P'Top 2h complaint — the founding break; held since |

Orphans, stated: INV-3 is the law with only HALF a motor (boot + fresh
renders enforce it; sent surfaces do not). No loop currently enforces
nothing — the dispatcher carries INV-5, the bot's renderers INV-1/2/4,
the tick INV-6.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
