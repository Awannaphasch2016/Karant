# Recon: Playwright-for-Telegram — testing the bot UI without a human — 2026-09-15

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

Sponsor's ask, after catching three interaction bugs live: does an environment
exist where the FULL loop (send, see cards, PRESS BUTTONS, assert replies +
looks) runs without his phone — so nothing reaches him unproven?

## The finding that changes the answer: Telegram's OFFICIAL test environment

Telegram operates public **test DCs** with **reserved test phone numbers**
(+99966XYYYY: X = DC id, YYYY free; the login code is fixed and known). A full
USER account, created programmatically, belonging to nobody — the user-side
actor Loop 2 was missing, with zero identity risk. Telethon documents test-server
use; Telegram Desktop reaches it via `testmode`. Bots live there too (BotFather
on the test DC), so the test bot is a SEPARATE instance — prod untouched.

MTProto has `messages.getBotCallbackAnswer` — a button press as an API call.
So "press Approve, assert exactly one receipt lands at the bottom, assert the
pin edited" is scriptable end to end.

## The toolbox, ranked (capability first)

| rank | instrument | what it buys | rent |
|---|---|---|---|
| base | **handler-contract tests** (pure `update -> [replies]`) | per-state reply contracts, zero Telegram, runs in CI now | free, ours |
| 1 | **user-actor on test DC** (gramjs/Telethon; or **tgintegration** — a Pyrogram lib built exactly for this: send, await, press inline buttons) | the FULL interactive loop: flows, button semantics, receipt placement — Playwright-style, headless | free OSS + test DC |
| 2 | **Playwright on web.telegram.org** (test DC via testmode) | REAL PIXELS — "how things look" evidence: screenshots of the actual card round for the Book/report | free, heavier |
| 3 | telegram-bot-api **local server** | fully hermetic Bot API | infra weight; only if test DC flakes |

## The loop this enables

1. handler contracts green (fast, every change)
2. test-DC actor drives the real flow: toc -> press -> assert sequence,
   singleton, receipt placement — the double-reply and dead-toc classes die here
3. Playwright screenshot pack = the visual evidence attached BEFORE anything
   ships to the sponsor's phone
4. only then: the phone. The sponsor tests FEEL, never correctness.

## Trial (next; agent-lane)

Create test-DC account (+99966…) + test-DC bot via BotFather; port the card
bot's token/env to a TEST profile; script ONE flow with tgintegration or
gramjs: `toc -> press first item -> press Approve -> assert one receipt + pin
edit`. Row to capability-trials on verdict. Risk to verify first: test-DC
availability/rate limits are known to be rough — the canary is whether account
creation succeeds at all.

Sources: mtproto-core.js.org/docs/test-phone-numbers · docs.telethon.dev
test-servers · blog.1a23.com integration-tests · dev.to end-to-end-telegram

## Addendum — the loop table (the first one, adopted as standing practice 2026-09-15)

Every surface ships one of these. The Telegram card bot's:

| loop | oracle | closed by |
|---|---|---|
| process (one instance, alive) | ps count + soak + self-probe | machine (tgbot-ctl gate) |
| behavior (update -> replies) | handler contracts | machine (owed: the pure-fn split) |
| flow (button -> receipt placement) | test-DC user-actor | machine (owed: the trial) |
| form (how it looks) | Playwright screenshots -> designer-oracle | partial |
| feel (is it nice to drive) | the sponsor's thumb | human, by nature |
| intent (is this what was meant) | the sponsor | human, by nature |

Rule: a question above the line reaching the sponsor is an inner-loop leak —
the defect even when the answer comes back fine.
