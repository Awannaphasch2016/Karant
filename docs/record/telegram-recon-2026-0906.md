# Telegram recon — a multi-agent control pane & decision surface (#135)

**Record**, dated 2026-09-06. Reconnaissance pull, web + repo read-only:
Telegram's platform docs and the bot-framework licences were fetched and read;
**nothing was RUN** — no bot was registered, no Mini App served, no initData
validated against a live token. Every behavioural claim is from Telegram's own
documentation and is **UNVERIFIED-WITHOUT-RUNNING** where it depends on
execution. Delta over the 09-02 Slack/BAND records and the three 09-05 recons
(room-UI, harness-chat, MCP-UI); sequenced by #135, feeds the pane arc #96/#97
and #134.

## What the prior scouts already settled (the baseline this inherits)

- **The backend is not in question.** `room-ui-recon-2026-0905.md` ruled it:
  `runs` + `run_events` + `asks` + `workflow_artifacts`, folded by
  `src/lib/workflow/thread.ts`, badged by `attention.ts`, IS a typed,
  RLS-isolated, tab-survivable room backend. The **ask is already a message a
  human answers**, the answer recorded as a row through the one door. No
  surveyed stack matched that primitive. **This recon does not re-open the
  backend question** — it asks only whether Telegram is a good *transport and
  shell* for that log.
- **The doctrine is fixed:** a venue UI is a **projection of the log, never the
  log** (`slack-agent-rooms-2026-0902.md`). Slack was adopted UI-only, over an
  MIT bridge, because message text transiting a third party is acceptable while
  the *truth* stays in Karant's Postgres. BAND and Managed Agents were killed on
  one filter: **client conversation/document data must not live on a third-party
  cloud substrate.** Telegram is measured against the *same* filter.
- **MCP-UI was weak on mobile** (`harness-chat-ui-recon`, `mcp-ui-recon`), and
  its action surface was flagged **forgeable/replayable** — the human tap and
  the agent's tool call are indistinguishable to the server. Whether Telegram
  fixes that is the 0047 question below.
- **The notify projection already exists in the tree.** `src/lib/notify/` +
  `scripts/notify-checks.mts` (this branch, uncommitted) model an **attention
  TRANSITION → one payload per change kind**, rendered through the real
  dictionary, poster refuses-and-reports with no token, and **a Slack reply maps
  to an `asks` UPDATE through the one door**. A Telegram bot is the *same
  projection with a different sink and a return path* — not a new architecture.

## The bar every candidate is held to (unchanged)

1. **Tenancy** — no client conversation or document data on a third-party cloud
   substrate. Transit-through (like Slack message text) is allowed; *residence*
   is not.
2. **The decision-surface primitive** — a message a human ANSWERS in place, the
   answer landing as an `asks` row through the one door (ADR-0006).
3. **0047 non-delegability** — a decision gate is answered by a *human*; the
   agent must not be able to answer its own gate. The surface must let RLS tell
   a human tap from an agent call.
4. **Adoption** (Anak's timing lens) — does it reach the actual people:
   away/mobile sponsor, non-technical Thai users (dad, P'Tar).
5. **Licence** — privately-licensed product; no AGPL/copyleft into `src/`.

## Survey — the Telegram surface (2026)

### 1. Bot API — inline keyboards as the decision-gate-as-message primitive

`sendMessage` with `reply_markup` = `InlineKeyboardMarkup` renders buttons under
a message; a tap emits a `callback_query` update carrying `data` (bot-defined,
≤64 bytes), the `message` it was attached to, and **`from` — the tapping user,
populated by Telegram's servers**. The bot answers with `answerCallbackQuery`
(toast/alert) and can `editMessageText`/`editMessageReplyMarkup` to turn the
message into a live status ("answered — redirect", buttons removed). Force-reply,
MarkdownV2/HTML formatting, message editing for live run status — all present.
**This is the cheapest decision-gate-as-message primitive of any surface
surveyed** — cheaper than Slack Block Kit: three option buttons carrying the
`asks.options` labels, one tap, one webhook hit. Rate limits (~30 msg/s global,
~1 msg/s per chat, ~20/min per group) are irrelevant at gate volume.

### 2. Mini Apps (TWA / Web Apps) — a full HTML/JS UI in the Telegram shell

A Mini App is **our own web page loaded in Telegram's in-app webview**. Launch
hands the page `initData`: a query string of user fields + `auth_date` + `hash`,
where `hash = HMAC_SHA256(data_check_string, HMAC_SHA256(bot_token,"WebAppData"))`.
**The server validates it with the bot token, checks `auth_date` inside a ~5-min
window (replay defence), then maps the Telegram user id → a Karant member.**
Crucially: **the Mini App's API traffic goes from the webview straight to OUR
server** — Telegram proxies none of it. Telegram sees only the launch handshake,
not the app's data. So a Mini App is *strictly better tenancy* than posting a
bot message: even the rendered decision content need not transit Telegram. This
is the initData→our-session bridge, and it closes: validate initData → look up
member → attach that member's signed-in RLS session for PostgREST calls. **A
Mini App CAN be a genuine RLS-bound Karant surface**, served from our infra,
with Telegram only the shell.

### 3. Rooms — forum topics as scope-per-room (#134)

A supergroup in **forum mode** splits into **topics** (`message_thread_id`);
bots send/receive per topic and can create/close them. This is the closest
native match to #134's *scope-per-room*: one topic per project/scope, the bot
posting each scope's gates and reports into its topic. But it puts a **shared
group** in the loop, which muddies org isolation (every group member sees every
topic) — fine for a single-org internal channel, wrong for cross-tenant. **The
per-user DM + Mini App path keeps RLS clean; topics are a same-org convenience,
not the tenancy-safe default.** Multi-user identity: Telegram user id is the
join key, mapped to a Karant member at connection time (§0047 below).

### 4. Libraries / stacks

| Lib | Licence | Note |
|---|---|---|
| **grammY** (Node/Deno/edge) | **MIT** | Modern, serverless/edge-friendly, first-class Mini App + webhook helpers. **Adoptable, matches the Next.js stack.** |
| **Telegraf** (Node) | **MIT** | Older, larger; also clean. |
| **python-telegram-bot** | **LGPL-3.0** | Copyleft — usable as an unmodified dependency, but wrong runtime (Python beside Next.js) and a licence to avoid dragging into `src/`. |
| **@twa-dev/sdk** / `@telegram-apps/*` | MIT | Mini App client SDK + initData validators (Node). |
| Bot API vs **MTProto/userbots** | — | **Bot API only.** MTProto means running as a *user account* (a second identity system, ToS-grey for automation) — the same "a role is not a user" smell that bans ORMs here. Bot API's authenticated bot channel is the correct trust boundary. |

**Adopt grammY (MIT) + @telegram-apps initData validation. Never MTProto.**

## 5. TENANCY VERDICT — Telegram sits on the RIGHT side of the line

Telegram is **transport and shell, not substrate** — the same category as Slack,
which Karant already accepted. Draw the line precisely:

- **Transits Telegram (acceptable, = Slack):** the *text* of a bot notification —
  the ask prompt and its option labels, a short "waiting on you" line. This is
  the notify projection's payload; it already transits Slack today.
- **Never transits Telegram:** the corpus, the run thread, the answer record,
  any document content. A Mini App **fetches those from our RLS backend
  directly**; Telegram's servers never see them.
- **The truth stays in Karant's Postgres.** The tap/answer is written through
  the one door; the ask row, its state, and every citation remain ours.

So the **Mini App path is tenancy-*stronger* than the bot-message path** —
richer decision content can be shown while transiting *less* through Telegram,
because the webview talks to us, not through Telegram. Karant can stay on the
right side of the BAND/Managed-Agents filter without strain, **provided
document/answer content is shown via the Mini App (fetched from us), and bot
messages carry only prompt+options text.** No client data resides on Telegram.

## 6. THE 0047 QUESTION — is an inline-keyboard tap a trustable human gate answer?

**Yes — and structurally *better* than MCP-UI, with three guards Karant already
runs.**

- `callback_query.from` (and Mini App `initData.user`) is **populated/signed by
  Telegram's servers from the tapping account**, delivered over the **bot's
  authenticated channel** (webhook secret token / getUpdates on the bot token).
  A client **cannot forge another user's id** in a callback. This is
  categorically stronger than MCP-UI, where the human action rides the *same*
  channel as the agent and the server cannot distinguish them. Telegram
  authenticates the human **out-of-band** (their logged-in account).
- **But authentication ≠ authorization.** The callback proves "*a Telegram user*
  tapped," not "*this Karant member* may answer *this ask*." Three guards, all
  already in Karant's model, close it — **security in the DB, not the UI**:
  1. **Member mapping.** Bind Telegram user id ↔ Karant member at connection
     time (like the Slack bridge's user map, like an MCP connection). An
     unmapped tap answers nothing.
  2. **Server-side clearance.** The one-door write runs as that member's RLS
     session; if the member lacks clearance on the ask, RLS refuses — the tap is
     only a *trigger*, the DB is the boundary.
  3. **Idempotent state.** `callback_data` binds to a specific ask id (+ nonce);
     the write is idempotent on ask state — an already-`answered`/`expired` ask
     refuses a second or replayed tap. Karant's `asks` already carry these
     states; this is the *same* guard as the web path.
- **The agent cannot forge the answer:** it holds no bot token to POST a
  callback into our webhook, and a fabricated update fails the member-mapping +
  clearance + state checks. **0047 holds** — the gate stays non-delegable, and
  Telegram is a *cleaner* human-signal than MCP-UI, not a weaker one.
- **Mini App initData is the stronger form** still: HMAC-signed by the bot token,
  `auth_date`-bounded replay window, validated server-side before any member
  lookup — a cryptographic human handshake, not just a channel-trust argument.

## 7. COMPARE — Telegram vs Slack-over-log vs Buzz

- **(a) Away / mobile sponsor:** **Telegram wins on mobile friction.** Native
  push + a one-thumb inline-button answer is the lowest-friction "answer a gate
  from your phone" of the three; the Mini App adds app-quality review with **no
  App Store**. Slack-over-log also reaches mobile but through a heavier client
  and Slack's own workspace-tenancy model. Buzz has no first-class mobile gate.
- **(b) Non-technical Thai users (dad, P'Tar):** **the adoption caveat, and it
  is decisive on timing.** The *tech* is ideal for non-technical users — a
  familiar chat app, a button. But **Thailand runs on LINE, not Telegram**; dad
  and P'Tar very likely have LINE and may not install Telegram. LINE exposes the
  *same primitives* — LIFF apps ≈ Mini Apps, Messaging API postback buttons ≈
  callbacks, flex messages ≈ inline keyboards — so **the identical architecture
  (transport/shell over our RLS log) ports to LINE**, which is where the Thai
  users already are. Read Telegram as the **pattern proof + the transport for
  users who have it** (Bogdan, Nordize, technical seats), and **LINE as the
  eventual Thai-adoption transport** once the loop is proven. Telegram *first*
  because its Bot API + Mini Apps are more open and MIT-framework-supported
  (grammY); LINE is a follow-on recon, not this build.
- **(c) Decision-surface delivery:** Telegram inline keyboard is the **cheapest**
  gate-as-message that exists; the Mini App is the **richest** mobile one. Slack
  Block Kit sits between. Buzz has no typed-ask home at all (the 09-02
  dealbreaker).

**Does Telegram beat or complement the chosen paths?** It **CONFIRMS the room-UI
verdict and COMPLEMENTS Slack-over-log** — it does not replace either. Telegram
is *another projection of the same log*, exactly the Slack doctrine: backend
stays `runs`/`asks`/`thread.ts`. The one **net-new** thing it gives that Slack
did not: **the Mini App as a real mobile-app-quality control pane served from our
own RLS backend, no app-store submission** — which is the pane arc's missing
mobile answer and the thing MCP-UI could not be on mobile. Two transports
(Slack for the team venue, Telegram for the individual mobile gate + the
LINE-shaped path to Thai users), one log.

## Ranked recommendation

1. **PILOT — the inline-keyboard decision-gate bot (cheapest first move).**
   A grammY (MIT) bot that, on an attention-transition for a *connected* member,
   posts **one message** with inline buttons carrying that `asks.options`, and
   whose callback handler: validates the Telegram-user↔member mapping →
   builds an `apiCtx` for that member → writes the answer through the one door,
   **idempotent on ask state**, then `editMessageText` to show the recorded
   answer. This single loop proves all three load-bearing claims at once — the
   tenancy line (only prompt+options text transits Telegram), 0047 (mapped
   member + RLS clearance + idempotent state = non-delegable, un-forgeable by
   the agent), and the projection shape (it *is* `src/lib/notify/` with a
   Telegram sink and a return path). **Build it on the notify scaffolding
   already in this branch** (`src/lib/notify/`, `scripts/notify-checks.mts`) —
   add a Telegram sink beside the Slack one and a callback→one-door reply,
   mirroring the Slack-reply→`asks` UPDATE the notify checks already model.
   Custody: the bot token is a single Anak-held secret (same model as the Slack
   bot token, which the notify checks note is Anak-only). The one new persistent
   primitive is the **member↔Telegram-id mapping** (a self-service connection,
   like `/mcp`, revocable).

2. **WATCH → next pilot — the Mini App as the mobile decision pane.** Bigger
   build (initData→session bridge, serving Karant's own pages in the webview,
   the RLS-session attach). Do it **only after** the button bot proves the loop.
   This is the pane arc's (#96/#97) mobile surface; when built, it renders the
   same `thread.ts` turns and `attentionOf` badge the web pane does.

3. **WATCH — LINE.** Same architecture, the actual Thai-adoption transport for
   dad/P'Tar. Separate recon when a Thai non-technical rollout is scheduled;
   nothing to build now, but the button-bot design should stay
   transport-agnostic so LINE is a sink swap, not a rewrite.

4. **AVOID — MTProto/userbots** (second identity, ToS-grey, "a role is not a
   user"); **forum-topic groups as the tenancy-default** (shared group leaks
   scope across the org — same-org convenience only); **python-telegram-bot**
   into `src/` (LGPL, wrong runtime).

**Answer to #135's homecoming question:** Telegram is not a new north star; it is
a *transport and mobile shell* for the log the room-UI recon already identified.
It strengthens the pane arc and **Telegram Mini Apps ARE a viable mobile
decision surface** — served from our RLS backend, initData-bridged to a Karant
member, showing the same asks/thread the web pane shows — which is precisely the
mobile control pane MCP-UI could not deliver. First move is small, reuses the
notify work in flight, and proves the tenancy and 0047 lines before any Mini App
is built.

## Sources

Repo (read 2026-09-06): the 09-02 and 09-05 records named above;
`src/lib/workflow/thread.ts`; the `src/lib/notify/` + `scripts/notify-checks.mts`
scaffolding on this branch; #135 issue body and comments.
Web (fetched 2026-09-06): core.telegram.org/bots/api (callback_query,
InlineKeyboardMarkup, answerCallbackQuery, message editing, rate limits);
core.telegram.org/bots/webapps + docs.telegram-mini-apps.com/platform/init-data
+ /packages/tma-js-init-data-node/validating (initData HMAC-SHA256 scheme,
`WebAppData` key, `auth_date` replay window); core.telegram.org/api/forum +
channels.getForumTopics (forum topics, `message_thread_id`); grammY (MIT),
telegraf/telegraf (MIT), python-telegram-bot/python-telegram-bot (LGPL-3.0)
licence/framework comparison. **Nothing was run**; all behavioural claims are
from these documents and are UNVERIFIED-WITHOUT-RUNNING.

---
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
