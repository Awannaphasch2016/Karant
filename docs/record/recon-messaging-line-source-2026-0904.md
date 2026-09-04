# LINE (Official Account + Messaging API) as an agent-messaging channel

**Record**, dated 2026-09-04. Written by an agent from primary sources (LINE's
own docs, console, and GitHub org) fetched this day, plus web search used only
to locate the primary page and cross-check numbers found there. Nothing here
was RUN — no LINE Official Account was created, no channel was provisioned, no
webhook was stood up. Every "HUMAN-only" / "agent-automatable" label below is a
reading of LINE's documentation, not an observed fact. Access date for every
citation is **2026-09-04** unless a different "published"/"effective" date is
quoted from the source itself.

Context this was written against: Karant's founder (Anak) is a solo founder in
Thailand; colleagues use LINE heavily; the agent runs in a GitHub Codespace
whose forwarded HTTPS port dies on codespace sleep — so a requirement for a
**stable, always-on public HTTPS endpoint** is a hard constraint, not a
nice-to-have.

---

## 1. Exact numbered setup steps, human vs. agent-automatable

LINE changed the provisioning flow on **2024-09-04**: "It's no longer possible
to create Messaging API channels directly from the LINE Developers Console."
Creating an Official Account now happens first, in LINE Official Account
Manager, and the Messaging API channel is created *underneath* it, not the
other way around.
(https://developers.line.biz/en/docs/messaging-api/getting-started/, accessed
2026-09-04)

1. **Register a LINE Business ID / create a LINE Official Account** at
   `account.line.biz/signup`, or by signing in with an existing personal LINE
   account and applying through LINE Official Account Manager
   (`manager.line.biz`) — "Apply for a LINE official account now."
   **HUMAN-only.** Requires either a personal LINE account (itself requiring
   phone-number verification — SMS or voice call, and phone verification for
   LINE accounts is stated as available in "Hong Kong, Japan, Korea, Taiwan, or
   Thailand") or a fresh business-ID signup with an email; either path is a
   web-console flow with account ownership tied to a phone number.
   (https://developers.line.biz/en/docs/messaging-api/getting-started/;
   https://help.line.me/line/?lang=en&contentId=20001192, both accessed
   2026-09-04)
2. **Application review.** "Review applications are currently only being
   accepted for Japan, Taiwan, and Thailand... the review process normally
   takes about 10 business days." **HUMAN-initiated, then a wait** — no agent
   action shortens this; it is LINE's internal review, not a synchronous API
   call. (Search summary of `help2.line.me` "Creating new LINE official
   accounts | TH Official Account Help Center", accessed 2026-09-04 —
   `https://help2.line.me/official_account_th/web/pc?lang=en&contentId=20013138`.
   Treat the 10-business-day figure as **secondary-sourced**; it did not come
   from a page WebFetch could read directly and should be re-verified before
   being relied on for a deadline.)
3. **Create a Provider in LINE Developers Console** (`developers.line.biz/console/`):
   sign in with the same LINE/Business-ID account, click **Create** next to
   Provider, name it, click Create. **HUMAN-only** (console click-through,
   likely behind login + possible 2FA depending on account settings).
   (https://developers.line.biz/en/docs/messaging-api/getting-started/,
   accessed 2026-09-04)
4. **Enable the Messaging API from LINE Official Account Manager** for the
   Official Account created in step 1 — this is what actually creates the
   Messaging API channel (paired 1:1 with the Official Account) and links it
   under the Provider from step 3. **HUMAN-only**, console click-through.
   (same source)
5. **Note the Channel Secret** shown on the channel's "Channel Preferences"
   tab in LINE Developers Console. **HUMAN reads it once**; after that it is a
   static value an agent can hold and use for webhook-signature verification —
   no further human action needed to *use* it, only to *retrieve* it.
   (same source)
6. **Issue a channel access token.** Four kinds, all documented at
   https://developers.line.biz/en/docs/basics/channel-access-token/ (accessed
   2026-09-04; page carries no visible "last updated" date):
   - **Long-lived** — "can only be issued through the Messaging API channel...
     issued at any time from the Messaging API tab in the Messaging API
     channel of the LINE Developers Console." Does not expire. **HUMAN-only**
     (console button, no API route exists for this type). LINE's own docs add:
     "from a security standpoint, we don't recommend issuing long-lived
     channel access tokens."
   - **Short-lived** — valid 30 days, issued via
     `POST /oauth2/v3/token` per the API reference
     (`/en/reference/messaging-api/#issue-shortlived-channel-access-token`).
     Up to 30 outstanding per channel. **Agent-automatable** once a Channel
     ID + Channel Secret (or the long-lived login credential) exists — the
     issuance call itself is a `curl`-able POST.
   - **Stateless** — valid 15 minutes, unlimited issuance, also a `POST`
     endpoint. **Agent-automatable.**
   - **Channel access token v2.1** — user-specified expiration up to 30 days,
     issued by generating and signing a JWT and exchanging it, up to 30
     outstanding per channel, error on the 31st. **Agent-automatable**, but
     requires an asymmetric keypair to be registered against the channel
     first (a **HUMAN, console** step to register the public key, per LINE's
     JWT-generation guide), after which token issuance itself is scriptable.
   Net: **the one-time credential root (creating the channel, registering a
   JWT public key, or clicking "issue long-lived token") is human/console
   work; re-issuing a working token after that root exists is
   agent-automatable via API.**
7. **Set the webhook URL**, in the channel's Messaging API tab: paste an
   HTTPS URL, click **Verify** (LINE POSTs a test request), enable "Use
   webhook." **HUMAN-only for the console click**, but the underlying
   `Verify` action is documented to be reachable
   as an API call too (`PUT /v2/bot/channel/webhook/endpoint` +
   `POST /v2/bot/channel/webhook/test` in the Messaging API reference) — so
   an agent holding a channel access token **can** set/verify the webhook URL
   programmatically once the token exists. **Fetch of the dedicated
   `set-webhook-url` doc page returned HTTP 403** during this research
   (https://developers.line.biz/en/docs/messaging-api/set-webhook-url/,
   attempted 2026-09-04) — the API-route claim above is inferred from the
   general Messaging API reference structure, not confirmed by reading that
   page directly, and should be re-checked before being relied on.
8. **Disable auto-reply / greeting messages.** Two places, both console UI:
   LINE Official Account Manager → **Settings → Response settings** → disable
   Chat / Greeting message / Auto-response; or LINE Developers Console →
   channel's Messaging API tab → **Auto-reply messages** → Edit → Disabled.
   "The default setting for Greeting Message and Auto-reply messages is
   Enabled when the channel is created" — so this step is mandatory if the
   agent's own replies are not to be drowned out by LINE's canned ones.
   **HUMAN-only**; no documented API toggle for this setting was found. (Web
   search summary citing `developers.line.biz/en/docs/messaging-api/building-bot/`
   and LINE Official Account Manager help pages, accessed 2026-09-04 — not
   independently confirmed by a direct WebFetch of a page stating an API
   route for this toggle; treat as human-console-only until checked further.)

**Summary of the human/agent split:** steps 1–5 and 8 are irreducibly human
(account creation, phone verification, console clicks, a LINE-side review
queue). Steps 6 and 7, *after* the one-time credential root is established by
a human, can run unattended via API calls the agent can make itself.

---

## 2. Prerequisites: company registration, account tiers, and the friend requirement

**No company registration is required.** LINE's own Official Account
guidelines state Unverified Accounts are "available for use by any company,
organization, or individual" — individual is named explicitly, with no
registration prerequisite stated.
(https://terms.line.me/line_OAGuidelines?lang=en, accessed 2026-09-04; no
"last updated" date visible on the page.)

**Three tiers**, per that same source and corroborating secondary summaries:
- **Unverified (grey badge)** — free, open to anyone including individuals; not
  searchable by name in-app, only by exact ID; created instantly through the
  normal signup flow above.
- **Verified (blue badge)** — "only available to those customers who pass a
  screening process instituted by the Company," evaluated against: potential
  disadvantage to users, compliance with law, risk of prohibited activity,
  LINE's own independent criteria, and effect on LINE's reputation.
  **LINE's own guidelines page states no cost figure.** A secondary source
  (search-engine summary, not independently WebFetched) cited a *Taiwan*
  figure of "NT$720/year (desktop/Android) or NT$1038/year (iOS)" for a
  "Dedicated ID" tied to verification — this is Taiwan pricing, unconfirmed
  for Thailand, and should be treated as indicative only, not authoritative.
  "The Company bears no obligation to explain the results of the screening
  process."
- **Premium (green badge)** — by LINE's own invitation/designation only,
  criteria undisclosed: "The Company may sometimes designate accounts that
  have fulfilled certain criteria established by the Company as 'Premium
  Accounts.'" Not something an applicant can request outright.

(All three bullet points: https://terms.line.me/line_OAGuidelines?lang=en,
accessed 2026-09-04, cross-checked against a web-search synthesis of LINE
Help Center TW pages that could not be WebFetched directly this session.)

**CRITICAL — the friend requirement, stated unambiguously:** a LINE Official
Account **cannot push a message to someone who has not added it as a friend**
(or who has not messaged it directly). A search-result synthesis of LINE's
own developer docs states the exact condition: *"To send push messages...
one of these conditions must be met: the user has added your LINE Official
Account as a friend, or the user has messaged your LINE Official Account in a
1:1 chat within the last 7 days, even if they have not added you as a
friend."* This means: **before the agent can push anything to a colleague,
that colleague must independently take an action** — most commonly scanning a
QR code or tapping an add-friend link/deep-link — to add the OA. There is no
way to push a first message cold to an arbitrary LINE userId. (Search
synthesis over `developers.line.biz/en/docs/messaging-api/sending-messages/`
and `developers.line.biz/en/docs/line-login/link-a-bot/`, accessed
2026-09-04; a direct WebFetch of the sending-messages page confirmed reply
vs. push exist as separate concepts but did **not** itself state the
friend-requirement text — that specific sentence is search-summary-sourced
and worth a follow-up direct read before being treated as gospel.) A
narrower, LINE-first-party escape hatch exists — **LINE Notification
Message**, which "allow[s] businesses to message customers first by having
only their phone numbers, and recipients don't need to add the business as a
friend" — but it explicitly excludes "commercial content," is a separate
product from ordinary push messages, and was not investigated further here.

---

## 3. Cost (Thailand)

Primary source: `lineforbusiness.com/th/service/line-oa-features`, accessed
2026-09-04, no visible page date but it states a feature-availability line of
"available from November 2568 [2025] onwards" — i.e., current as of the
access date, not stale 2019/2024 archive content:

| Plan | Monthly fee (THB, ex. 7% VAT) | Free messages/month | Overage cost |
|---|---|---|---|
| Free | – (฿0) | 300 | not applicable (hard cap implied) |
| Basic | ฿1,280 | 15,000 | ฿0.10/message |
| Pro | ฿1,780 | 35,000 | ฿0.06/message |

A separate, dated LINE-for-Business Thailand news announcement
(https://lineforbusiness.com/th/news/20240619_1, published 2024-06-18,
effective 2024-08-01, accessed 2026-09-04) shows the same Pro price (฿1,780,
down from ฿1,869) and the same 35,000-message/0.06 THB figures, confirming
the pricing page reflects that 2024 repricing and has not obviously drifted
since — but note an **even older** marketing article
(https://www.marketingoops.com/news/line-official-account-new-price/,
published 2019-07-25, accessed 2026-09-04) shows materially different, now-
superseded numbers (Free 1,000 msgs, Basic ฿1,200/15,000 msgs/฿0.08 overage,
Pro ฿1,500/35,000 msgs/฿0.04 overage) — a caution that this page has been
repriced at least twice and should be re-checked at time of decision, not
assumed static.

**Reply vs. push, reiterated with the source:** LINE's global Messaging API
pricing doc states plainly which message types count against quota:
**counted** — push, multicast, broadcast, narrowcast; **not counted** — reply
messages ("not counted as message count"). "The number of messages is
counted by the number of people you send a message to," and messages to
blocked/nonexistent recipients don't count.
(https://developers.line.biz/en/docs/messaging-api/pricing/, accessed
2026-09-04, no visible "last updated" date; global page shows Japan-specific
numbers as its worked example — ¥0/200 msgs, ¥5,000/5,000 msgs, ¥15,000/
30,000 msgs+¥3/msg overage — and links out to region pages for Thailand
rather than quoting THB figures itself, which is why the THB table above
comes from the `.th` site instead.)

**Practical reading for a solo founder replying to inbound colleague
messages:** if the agent only ever *replies* inside the 1-minute reply-token
window (see §5) to messages colleagues send first, the Free plan's 300/month
quota is irrelevant — replies are free and uncounted. The quota only bites
once the agent needs to push unprompted (e.g., "good morning" broadcasts, or
replying outside the 1-minute window via a push instead).

---

## 4. Send AND receive mechanics

**Receiving is webhook-only.** "Every time a user adds your LINE Official
Account as a friend or sends it a message, the LINE Platform sends an HTTP
POST request with a webhook event object to the webhook URL (bot server) you
register." No polling or long-poll alternative is documented anywhere in the
Messaging API surface.
(https://developers.line.biz/en/docs/messaging-api/receiving-messages/,
accessed 2026-09-04, no visible "last updated" date.)

**Retry behaviour if the webhook endpoint is down:** LINE does retry, but
opaquely. Exact quote: *"will be redelivered from the LINE Platform for a
certain period of time"* if the bot server fails to return `2xx`, but *"The
number and interval of the webhook redelivery aren't disclosed. In addition,
the number and interval are subject to change without notice."* Redelivery
requires "webhook redelivery" to be enabled in settings (a toggle, not
default-on by inference from the phrasing) and only fires on a non-2xx
response — a Codespace port that is simply *unreachable* (connection refused
/ timeout, not an HTTP error code) has undocumented behaviour under this
scheme; the doc's language ("failed webhooks," "bot server failure to return
2xx") is written for an app-level error, not a transport-level one, and this
research did not find text distinguishing the two. LINE also reserves the
right to disable redelivery for an account entirely if it "affect[s] LINE's
platform operation." **Explicit limitation, quoted:** "Be aware that webhook
redelivery doesn't guarantee that webhooks will be reliably delivered." No
statement was found of a queryable message backlog, a pull-based recovery
API, or any way to later retrieve messages LINE gave up delivering — the
documentation is simply silent on the failure's ultimate fate, which itself
is the finding: there is no documented safety net. (Same source as above.)

**No non-webhook way to receive.** LIFF (LINE Front-end Framework) is a
web-view-inside-LINE mechanism for the *user* to open an in-app browser page
that talks to the OA's channel — it does not give a bot a way to receive
ordinary chat messages without a webhook; it was not found, in this
research, to be an alternative ingestion path. No third-party "relay" was
identified in LINE's own docs (third-party proxying services exist commercially
— e.g., chat-platform integrators — but investigating them was out of scope
for "primary sources," and using one reintroduces a public-endpoint
dependency at one remove, not less).

**Consequence for the Codespace-sleep constraint:** because receiving is
strictly webhook-push and the redelivery window/attempts are both officially
undisclosed and not guaranteed, **any inbound message that arrives while the
Codespace's forwarded port is down is not reliably recoverable** — it may be
retried a few times over an unstated short window and then silently dropped,
with no documented fallback. This is a hard architectural mismatch with a
codespace that sleeps.

---

## 5. Messaging window / quota rules

- **Reply token: single-use, ~1 minute.** *"Reply tokens can only be used
  once. Reply tokens must be used within one minute after receiving the
  webhook. Use beyond one minute isn't guaranteed to work."* Tokens from a
  *redelivered* webhook get their own fresh ~1-minute window from the
  redelivery. LINE explicitly disclaims the number as authoritative: *"The
  time limit for reply tokens is subject to change without notice... don't
  rely on the time limit for implementation."* (Search-result synthesis over
  `developers.line.biz` Messaging API reference pages, accessed 2026-09-04 —
  a direct WebFetch of the reference index did not surface this specific
  paragraph verbatim; treat the "one minute" figure as reported-by-multiple-
  independent-summaries but not this session's own direct primary read.)
- **Push vs. reply, reiterated:** reply messages are free/uncounted and only
  usable within that ~1-minute token window and only in response to an
  inbound event; anything sent outside that window, or sent unprompted, must
  be a push (or multicast/broadcast/narrowcast) message, which is metered.
- **Multicast: max 500 user IDs per API call.** Confirmed via the Python SDK's
  documented parameter ("IDs of the receivers Max: 500 users") and
  corroborated by the API reference's field description.
  (https://line-bot-sdk-python.readthedocs.io/en/stable/linebot.html per
  search synthesis; cross-referenced against
  https://developers.line.biz/en/reference/messaging-api/, accessed
  2026-09-04 — the reference page itself, when WebFetched directly, did not
  surface the numeric limit in the excerpt returned, so this figure rests on
  the SDK-doc corroboration rather than a direct read of the number on
  LINE's own reference page.)
- **Rate limits changed 2025-04-23** for the multicast endpoint specifically:
  LINE published a news item titled "As of April 23, 2025, in the Messaging
  API, the rate limit for the 'Send multicast message' endpoint changed"
  (https://developers.line.biz/en/news/2025/04/23/messaging-api-rate-limit/,
  found via search, not independently WebFetched this session — **the actual
  new numeric rate limit was not retrieved**; only the fact that a change
  happened on that date is confirmed). This should be read directly before
  any multicast-heavy design is built on an assumed rate.

---

## 6. Personal LINE account vs. Official Account — separate identities

**Stated plainly:** an Official Account is **not** the founder's personal
LINE account. It is a distinct entity with its own ID, its own "add friend"
requirement (§2), and no shared thread with any existing personal 1:1 chat a
colleague already has with Anak. A colleague who is already Anak's personal
LINE contact still has to separately add the OA as a friend before the OA can
push them anything — messages sent from the OA land in a *new*
OA-vs-colleague thread, not inside the colleague's existing personal chat
with Anak. This falls directly out of the friend-requirement finding in §2 and
is not contradicted anywhere in LINE's OA guidelines.

**There is no official API for operating a personal LINE account.** LINE
publishes Messaging API (for Official Accounts) and LINE Login (OAuth
identity), but no first-party API to send/receive as a *personal* account.
Search turned up several **unofficial, reverse-engineered** client libraries:
- `arisawali2014/line` — "SNSアプリ、LINEのPython3のライブラリです。(非公式)"
  ("unofficial"), a Python3 wrapper.
- `WayneChang65/linebot2` — described as an unofficial Node.js Messaging-API-
  style SDK.
- `lutwidse/Extract-Protocol-From-LINE-Write-up` — a 2018 reverse-engineering
  write-up of LINE's Thrift protocol, explicitly noting "some of the protocol
  has been changed in 2020" — i.e., self-described as stale.
  (All three found via GitHub topic/keyword search, accessed 2026-09-04; none
  were independently vetted for current functionality, maintenance status,
  or star count in this session — they surfaced only as *evidence such
  libraries exist*, not as a recommendation.)

**Ban risk — stated plainly:** this research found no LINE-published Terms of
Service passage specifically naming "unofficial client" bans, but the general
pattern for chat platforms with reverse-engineered personal-account clients
(LINE has not published anything to the contrary, and no source found here
contradicts the general presumption) is that using a non-official client to
automate a personal account is a ToS violation risking account suspension —
Anak's *personal* LINE account, likely his only or primary line of contact
with colleagues, would be the asset put at risk. **Given the account being
risked is the founder's own everyday communication channel, and given none of
the unofficial libraries found here showed evidence of current maintenance,
automating the personal account is the higher-risk, not the safer, path
relative to the Official-Account route** — even though the OA route carries
the friend-requirement inconvenience described in §2.

---

## 7. SDKs and MCP servers

| Project | URL | Stars (as read 2026-09-04) | Recency signal |
|---|---|---|---|
| `line-bot-sdk-nodejs` | https://github.com/line/line-bot-sdk-nodejs | ~1.1k | 1,802 commits on master, CI via GitHub Actions, Node.js ≥22 required, published as `@line/bot-sdk` on npm — actively maintained |
| `line-bot-sdk-python` | https://github.com/line/line-bot-sdk-python | ~2.1k | 797 commits on master, `renovate.json5` for automated dependency PRs, SDK generated from OpenAPI spec (v2→v3 transition), Python ≥3.10 — actively maintained |
| `line-bot-mcp-server` | https://github.com/line/line-bot-mcp-server | 772 (149 forks) | 491 commits, README states **"provided as a preview version... may not include complete functionality or comprehensive support"** — official, but self-declared not production-mature |

**`line/line-bot-mcp-server` exists**, confirming the question directly. It
requires Node.js ≥22, needs a channel access token, and exposes 12 tools per
its README: `push_text_message`, `push_flex_message`, `broadcast_text_message`,
`broadcast_flex_message`, `get_profile`, `get_message_quota`,
`get_rich_menu_list`, `delete_rich_menu`, `set_rich_menu_default`,
`cancel_rich_menu_default`, `create_rich_menu`, `get_follower_ids`.
(https://github.com/line/line-bot-mcp-server, accessed 2026-09-04.)

**Notably absent from that tool list: nothing receives or reads inbound
messages, and nothing replies via a reply token.** Every send-capable tool is
push- or broadcast-shaped (metered, subject to the friend requirement in
§2), not reply-shaped (free, requires the ~1-minute token from a webhook
event). This means the official MCP server, as documented, **does not itself
solve receiving** — it is a send-side tool; the webhook/inbound half still has
to be built and hosted by whoever wires it up, which is exactly the piece the
Codespace-sleep problem threatens.

No other MCP server or SDK for LINE was found as a *LINE-published* artifact
in this search; community MCP wrappers turned up in passing (`glama.ai`
listings for `@acquo/line-bot-mcp-server-sse` and
`@tndfame/mcp_management`) but were not investigated as they are third-party,
not primary-source, and out of this task's scope.

---

## 8. Realistic time-to-first-message from zero

**Assumptions stated up front, since LINE's own docs give no SLA:** the
review-queue figure ("~10 business days") in §1 step 2 is the single largest
unknown and is **secondary-sourced, not confirmed by direct primary read**
this session. Everything below brackets around that uncertainty.

- **If Unverified is enough (no review wait):** account/channel creation,
  provider setup, token issuance, and webhook wiring are each individually
  quick (minutes each) — a founder who already has a personal LINE account
  and is comfortable in the two consoles could plausibly go from zero to a
  working channel access token and a verified webhook URL **within 1–2 hours
  of focused work**, most of it console click-through (§1 steps 1, 3–8), not
  waiting.
- **Sending the first outbound message from the agent:** technically
  possible the moment a channel access token exists and at least one person
  has added the OA as a friend (§2) — so the binding constraint on "first
  message sent" is not the API, it's getting **one human to scan a QR code
  or tap an add-friend link**. If that colleague is on hand and cooperative,
  this could happen within the same session as setup, i.e., same day, likely
  same hour once the OA exists.
- **Receiving the first inbound message:** requires the webhook URL to be
  live and verified *at the moment the colleague sends something* — because
  of the Codespace-sleep problem, this is not "set it up once," it is "the
  Codespace must be awake with its forwarded port active at the exact moment
  a colleague messages." Given LINE's own documented indifference to
  transport-level unreachability (§4) and undisclosed, non-guaranteed
  redelivery, **the realistic risk is not that receiving takes longer to set
  up than sending — it's that a message sent while the Codespace is asleep is
  simply lost**, with no confirmed recovery path. First successful *receipt*
  could happen in the same session if the Codespace happens to be awake and
  the colleague messages promptly after being told to — but this is not a
  one-time achievement; it has to be true every single time, which is the
  actual finding this question was meant to surface: **the setup-time
  estimate is short (hours, gated mainly by whether Verified-tier review is
  needed); the reliability estimate for ongoing receiving is the real
  problem, and no amount of setup time fixes it while the endpoint is
  intermittent.**
- **If a review/verification wait is required** (e.g., to unlock features
  gated behind Verified status, or if Unverified proves insufficient for some
  reason not identified in this research), add the unconfirmed ~10-business-
  day figure from §1 on top of the above — but note this was not confirmed to
  even be a hard requirement for basic Messaging API use; Unverified accounts
  were explicitly stated as usable by individuals with no registration
  prerequisite (§2), so the review wait may not apply to Karant's use case at
  all. **This should be tested directly (start the flow, see what it actually
  gates) rather than assumed from this research alone.**

---

## What was NOT verified and should be re-checked before building on this

- The exact retry count/interval for webhook redelivery (LINE states it is
  intentionally undisclosed, so this can never be fully "verified," only
  probed empirically).
- Whether transport-level unreachability (connection refused/timeout) is
  treated the same as an HTTP non-2xx for redelivery purposes — the docs are
  written for the latter case only.
- The exact numeric multicast rate limit that changed 2025-04-23 (the change
  event was found; the new number was not retrieved).
- Whether an API route exists to set/verify the webhook URL without a console
  click (`set-webhook-url` doc page 403'd during this research).
- Whether disabling auto-reply/greeting messages has an API route or is
  console-only (no API route was found, but the search was not exhaustive
  against the full API reference).
- The ~10-business-day review figure and the exact 1-minute reply-token
  window — both came from search-result synthesis rather than a direct
  WebFetch quoting LINE's own page text verbatim, in this session.
- Current-year (2026) Thailand OA pricing was read from a page with no
  visible "last updated" stamp; it was corroborated against a dated 2024
  repricing announcement showing matching numbers, which is reasonable but
  not the same as a page that states "current as of 2026-09-04."
