# G1 demo dry-run — the exact sequence (Thu 2026-09-03, 10:00 BKK)

Derived from trail 1 (chain `9d6fab48`, the rehearsal of 2026-08-28) with the
two sponsor verdicts applied: **demo as-is** (no runtime changes before
the demo — the freeze now runs to Thu 3 Sep, moved from Tue 1 Sep) and **the propose step included** (so the summary never says "Nobody
read this request").

⚠ AI draft · not run as written · the rehearsal ran a superset of this; the
propose step (step 3) is the one segment trail 1 skipped — budget it $0.10–0.30
and expect the obligations panel to fill.

## Before the audience arrives (~10 min, agent-assisted)

1. Dev server up under stage env: `doppler run --project ai-pilot --config dev -- npm run dev`
2. Sign in in the browser as the stage owner (credentials in Doppler:
   `KARANT_DRIVE_EMAIL` / `KARANT_DRIVE_PASSWORD`) — browser satisfies the
   captcha that blocks headless sign-in.
3. Open two tabs: `/chains/new` (the walk) and
   `/factory/test-org/chains/9d6fab48-0336-4fa2-8268-ad42b59693f3`
   (the KEPT fixture — "here is one that ran", $0.86, done).

## The walk (~20 min, your hands, audience watching)

| step | where | act | what to say |
|---|---|---|---|
| 1 | /chains/new | pick project `hello-workflow`, paste a 2-deliverable prompt (badge variant B — different component name than the fixture's) | "one request, two workflows" |
| 2 | same | **Calculate** (the free plan route) | point at the cost floor/ceiling and the 6 stops — "the machine prices itself before it spends" |
| 3 | same | **Propose** (the paid step — NEW vs trail 1) | the obligations panel fills with VERBATIM quotes — "it may only work on what the request actually says" |
| 4 | same | Start | planning → running |
| 5 | chain page | Walk; answer `requirements_scope` when it stops | "a stop is a gate — the walk refuses until a person decides" (trail 1 proved this held across 7h) |
| 6 | chain page | keep walking/answering the remaining stops | the workflow boundary is the moment to name: "the second workflow starts with the first one's conclusions" — DO NOT overclaim: F8 says the handoff is unproven; say "carries context forward" and no more |
| 7 | chain page | chain reaches done; open the summary | the third banner; the per-workflow costs |
| 8 | **conversation view** — `/projects/<GIT Conf>/workflows/<the feature run>` | open the finished GIT Conf build workflow as a conversation (verified 2026-08-29: renders the brief as your turn, stations as turns, decisions as cards, all 17 files downloadable) | "every workflow is a place you can leave and return to — this thread is rebuilt from the database, nothing lives in the browser." NOTE: this is the CURRENT surface; the walk-off (🥊) decides its next form, and the demo shows what exists, not the prototype |
| 9 | fixture tab | show the finished rehearsal chain beside the live one | "this ran three days ago — same code you just watched" |

## Known sharp edges (from #87 — rehearsed, not fixed, by decision)

- **F8**: do not claim line 2 *uses* line 1's output — it demonstrably
  re-implemented it in trail 1. Script says "carries context forward".
- **F11**: if asked about cost, quote the LEDGER number, not the chain
  counter (the fuse under-reads; ledger is truth).
- **F7/F12**: if Execute stalls and raises an ask, that is 0056 working —
  answer it from /asks talk-track: "the machine asked for help instead of
  spinning"; do NOT walk past it on stage even though the walk would let you.
- Vendor 402: OpenRouter credit was topped up 2026-08-28 — verify balance
  Sunday night; the 402 presents as a station refusal.

## Abort line

If anything unrecoverable happens: switch to the fixture tab and finish the
story there — trail 1 is a complete, honest exhibit on its own.
