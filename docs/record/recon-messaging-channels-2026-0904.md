# RECON-PULL — four messaging channels for the Karant agent, easiest first

**For** Anak · **Date** 2026-09-04 · **Feeds** Nordize/karant#122 · **Kind**
territory scan + build order. **Record, not rule.**

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

**Nothing below was executed.** No bot was created, no Official Account
registered, no phone number provisioned, no webhook stood up. Every step is a
*reading* of the platform's own documentation on **2026-09-04**, not an
observed fact. Where a figure came from a search summary rather than a direct
read of a primary page, it is marked **[secondary]** and must be re-checked
before anyone plans around it.

**Longer source notes**, kept because the detail behind two of the four sections
did not survive compression into this document:
`recon-messaging-line-source-2026-0904.md` ·
`recon-messaging-whatsapp-source-2026-0904.md`. This file is the deliverable;
those are its working notes.

---

## The question, and the one-line answer

Anak's agent has **email only** (Gmail MCP). His contacts do not live there.
Robert Grant answers WhatsApp within hours and left two emails unopened all day
(`docs/record/out-of-band-robert-2026-0904.md`); P'Tar, P'Top, P'Kob, P'Jo and
Anan live on LINE. **Email is where we can reach people programmatically;
the other channels are where people actually are** (#122).

**The answer: build Telegram today, LINE next, and treat WhatsApp and Messenger
as deferred.** Telegram is the only one of the four that is free, needs no
verification of any kind, and — decisively — **can receive without a public
port at all**, which is the single constraint that breaks the other three in a
Codespace that sleeps.

---

## The constraint that decides most of this

The agent's public HTTPS forwarded port (the one serving MCP on 3003) **dies
when the Codespace sleeps.** Three of the four platforms receive **webhook-only**,
with no polling alternative anywhere in their API surface. What each does when
the endpoint is unreachable is therefore the load-bearing fact:

| Platform | Receive mechanism | Behaviour when the host is asleep |
|---|---|---|
| **Telegram** | `getUpdates` **long-polling** (outbound-only) *or* webhook | **Survives.** Polling needs no inbound port. Updates are **queued server-side up to 24 hours** and delivered on wake-up |
| **LINE** | webhook only | Retries, but **"the number and interval of the webhook redelivery aren't disclosed"** and **"webhook redelivery doesn't guarantee that webhooks will be reliably delivered."** No pull-based recovery API exists. A message sent while asleep is **likely lost** ([receiving-messages](https://developers.line.biz/en/docs/messaging-api/receiving-messages/), accessed 2026-09-04) |
| **WhatsApp Cloud API** | webhook only | Retries ~15 min, then **dropped** from the webhook channel [secondary — Meta community thread, not a canonical SLA page] |
| **Messenger** | webhook only | Retries 15 min → developer alert; **after 1 hour of failure the app is UNSUBSCRIBED from the Page's webhooks** and must be manually resubscribed ([webhooks doc](https://developers.facebook.com/docs/messenger-platform/webhooks), accessed 2026-09-04) |

Messenger's behaviour is the worst of the four: an intermittent host does not
merely lose messages, it **silently tears down the subscription**.

**The general fix, if a webhook channel is ever wanted:** put a small always-on
relay in front (serverless function or a cheap VPS) that answers Meta/LINE
instantly, queues the event, and lets the Codespace pull the queue when it
wakes. That relay is a prerequisite for LINE, WhatsApp and Messenger alike —
and it is **not** needed for Telegram. Note this converts the channel into
exactly Karant's **watch** primitive (`CONTEXT.md`: source + baseline + diff +
subscriber): the queue is the source, the last-read offset is the baseline.
Telegram's `getUpdates` offset *is* a baseline already, which is why it fits
the existing vocabulary with no new machinery.

---

## 1 · Telegram — the easy one

### Setup steps

| # | Step | Who | URL |
|---|---|---|---|
| 1 | Have a personal Telegram account (phone-verified) | **HUMAN** | telegram.org |
| 2 | Open a chat with **@BotFather** (verify the handle is exactly `@BotFather`) | **HUMAN** | t.me/BotFather |
| 3 | Send `/newbot` | **HUMAN** | — |
| 4 | Give a display name — e.g. `Karant agent (Anak)` | **HUMAN** | — |
| 5 | Give a username, 5–32 chars, **must end in `bot`**, **cannot be changed later** | **HUMAN** | — |
| 6 | Receive the token (`110201543:AAHdq…`) | **HUMAN** receives; agent uses | — |
| 7 | Optional `/setdescription`, `/setabouttext`, `/setcommands` | **HUMAN** (BotFather is chat-only) | — |
| 8 | Verify with `GET /bot<token>/getMe` | **AGENT** | api.telegram.org |
| 9 | Poll with `getUpdates`, send with `sendMessage` | **AGENT** | [Bot API](https://core.telegram.org/bots/api) |

**BotFather has no programmatic API** — bot creation is irreducibly a human
chat. Everything after the token is agent-automatable.
([bots/features](https://core.telegram.org/bots/features), accessed 2026-09-04)

### Prerequisites
A personal Telegram account. **No business verification, no KYC, no company
registration, no separate phone number.** No Thailand-specific restriction was
found in the Bot API docs or ToS.

### Cost
**Free.** Rate limits: ~1 msg/sec per chat, ~20 msg/min to a group, ~30 msg/sec
overall; over-limit returns HTTP 429 with `retry_after`. A *paid broadcast*
tier exists (Telegram Stars, 1000 msg/sec) for bots with 100k+ MAU — irrelevant
here. ([bots/faq](https://core.telegram.org/bots/faq), accessed 2026-09-04)

### Send and receive
**Use `getUpdates` long-polling, not `setWebhook`.** Polling is outbound-only,
so the dying forwarded port is irrelevant. *"Incoming updates are stored on the
server until the bot receives them either way, but they will not be kept longer
than 24 hours."* A sleep under 24h loses nothing.

### Messaging window
**None.** No 24-hour window, no templates, no approvals. The only rule: **a bot
cannot message a user who has never messaged it** — the user must send `/start`
once. After that the bot may message that `chat_id` indefinitely, unprompted,
forever, subject only to rate limits. For Anak's own channel that is a one-time
tap.

### Identity
The bot is a **separate, visibly-bot identity** (username ends in `bot`, marked
as a bot in the UI). That is a *feature* under
`preferences/agent-sender-identity.md`: the channel is structurally incapable of
passing itself off as Anak, so "declared, never disguised" is enforced by the
platform rather than by our own discipline. The sign-off still goes in the body.

**Do not use a userbot.** Telethon/GramJS/TDLib can drive Anak's personal
account, but Telegram's API ToS §1.4 forbids *"making actions on behalf of the
user without the user's knowledge and consent"* and the bot-developer terms
threaten *"immediate and permanent ban of your application and account."*
Self-directed automation is a grey area with **no affirmative carve-out**, and
it buys nothing here — a bot can already reach Anak once he has `/start`ed it.
([api/terms](https://core.telegram.org/api/terms),
[tos/bot-developers](https://telegram.org/tos/bot-developers), accessed 2026-09-04)

### Tooling
Official Bot API wrappers, all healthy: `python-telegram-bot` (~29.4k★),
`telegraf` (~9.1k★), `node-telegram-bot-api` (~9.2k★), `grammY` (~3.7k★).

**No official Telegram MCP server exists.** The community ones are small
(<400★) and **almost all are MTProto/user-account based** (`chaindead/telegram-mcp`
~346★, `sparfenyuk/mcp-telegram` ~188★) — adopting one silently reintroduces
the userbot ban risk above. `guangxiangdebizi/telegram-mcp` claims to be Bot-API-based
and is the only one worth a look.

**Recommendation: hand-roll it.** Three HTTP calls — `getMe`, `getUpdates`,
`sendMessage` — need no library and no MCP server, and stay inside the one-door
rule as a module under `src/lib/`.

### Time to first message
BotFather flow **2–3 min** · token verify + `/start` + first `sendMessage`
**5 min** · polling loop **10–20 min**. **Under an hour, most of it the agent's.**

---

## 2 · LINE — the one Anak's colleagues actually use

### Setup steps
LINE changed provisioning on **2024-09-04**: *"It's no longer possible to
create Messaging API channels directly from the LINE Developers Console."* The
Official Account comes first; the channel is created underneath it.
([getting-started](https://developers.line.biz/en/docs/messaging-api/getting-started/),
accessed 2026-09-04)

1. **HUMAN** — create a LINE Official Account at [account.line.biz/signup](https://account.line.biz/signup) or via [manager.line.biz](https://manager.line.biz). Needs a personal LINE account (phone-verified; Thailand is a supported verification country).
2. **HUMAN + WAIT** — application review. *"Review applications are currently only being accepted for Japan, Taiwan, and Thailand… normally takes about 10 business days."* **[secondary]** — and it is **not confirmed that this gates basic Unverified Messaging API use at all**. Probe it rather than plan around it.
3. **HUMAN** — create a Provider at [developers.line.biz/console](https://developers.line.biz/console/).
4. **HUMAN** — enable the Messaging API from LINE OA Manager. This is what creates the channel.
5. **HUMAN** — read the **Channel Secret** off the Channel Preferences tab (static thereafter).
6. **HUMAN once, then AGENT** — issue a channel access token. Long-lived tokens are console-only and LINE says *"from a security standpoint, we don't recommend issuing long-lived channel access tokens."* Short-lived (30 days), stateless (15 min) and v2.1 (JWT, ≤30 days) are all agent-issuable **once a human has registered the JWT public key**. ([channel-access-token](https://developers.line.biz/en/docs/basics/channel-access-token/), accessed 2026-09-04)
7. **HUMAN (probably)** — set and verify the webhook URL. An API route may exist (`PUT /v2/bot/channel/webhook/endpoint`); the dedicated doc page **403'd during research**, so this is unconfirmed.
8. **HUMAN** — **disable greeting + auto-reply**, which default to *enabled*, or LINE's canned replies drown the agent's. No API toggle was found.

### Prerequisites
**No company registration.** LINE's own guidelines say Unverified Accounts are
*"available for use by any company, organization, or individual"*.
([OA Guidelines](https://terms.line.me/line_OAGuidelines?lang=en), accessed 2026-09-04)
Verified (blue badge) requires passing an undisclosed screening — *"The Company
bears no obligation to explain the results"*; Premium (green) is by LINE's
invitation only.

**The blocker — the friend requirement.** An OA **cannot push to anyone who has
not added it as a friend**, or messaged it in a 1:1 chat within the last 7 days.
There is no cold push to an arbitrary `userId`. **[secondary — this exact
sentence came from a search synthesis of LINE's sending-messages docs; the
direct fetch confirmed reply/push are distinct but did not surface the text.
Verify before building.]** Every colleague must scan a QR code once.

### Cost (Thailand)
From [lineforbusiness.com/th](https://lineforbusiness.com/th/service/line-oa-features),
accessed 2026-09-04 (no visible page date; corroborated against LINE Thailand's
dated [2024-06-18 repricing announcement](https://lineforbusiness.com/th/news/20240619_1)):

| Plan | THB/month (ex VAT) | Free messages/month | Overage |
|---|---|---|---|
| Free | ฿0 | 300 | n/a |
| Basic | ฿1,280 | 15,000 | ฿0.10/msg |
| Pro | ฿1,780 | 35,000 | ฿0.06/msg |

**Reply messages are free and uncounted.** Only push/multicast/broadcast/narrowcast
count. ([pricing](https://developers.line.biz/en/docs/messaging-api/pricing/),
accessed 2026-09-04) **An agent that only ever replies costs ฿0 forever** — the
300/month cap only bites when it initiates.

### Send and receive
Webhook-only; see the constraint table above. This is LINE's weakest point for
Anak's host.

### Messaging window
Reply tokens are **single-use and valid ~1 minute**; LINE explicitly disclaims
the number — *"don't rely on the time limit for implementation."* **[secondary]**
Anything outside that window is a metered push. Multicast caps at 500 user IDs
per call **[secondary — from the Python SDK docs, not read off LINE's reference
page]**. The multicast rate limit **changed on 2025-04-23** and the new number
was not retrieved.

### Identity
**An OA is a separate identity, full stop.** A colleague already in Anak's
personal LINE contacts still lands in a *new* OA thread, not the existing 1:1
chat. No official API exists for a personal LINE account; the unofficial
reverse-engineered clients found (`arisawali2014/line`, `WayneChang65/linebot2`,
a 2018 Thrift write-up self-described as stale since 2020) are unvetted and
would risk **Anak's primary line of contact with every Thai colleague**. Not
recommended — the OA's friend-requirement inconvenience is the cheaper cost.

### Tooling
`line-bot-sdk-nodejs` (~1.1k★, active) · `line-bot-sdk-python` (~2.1k★, active) ·
**official [`line/line-bot-mcp-server`](https://github.com/line/line-bot-mcp-server)**
(772★, 149 forks) — but its README says *"provided as a preview version… may not
include complete functionality"*, and **its 12 tools are all push/broadcast/profile/
rich-menu. Nothing receives. Nothing replies via a reply token.** The free half
(replies) and the inbound half both have to be hand-built anyway.

### Time to first message
**1–2 hours** of console work if Unverified suffices, plus **one colleague
scanning a QR code** — which is the real gate on the first send. Receiving
reliably is not a setup cost; it is an ongoing risk that no setup time fixes.

---

## 3 · WhatsApp — highest value, highest friction, and it does not do what Anak wants

### The critical finding, stated first
**There is no path that puts the agent into Anak's existing WhatsApp thread with
Robert, on Anak's own number, without real ban risk to that number.** The two
paths do not overlap.

Per Meta's own docs: *"The phone number you add must not be currently registered
on any WhatsApp account (consumer or business app)."*
([add-a-phone-number](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started/add-a-phone-number/),
accessed 2026-09-04). Registering Anak's number on Cloud API **deletes its
consumer account and logs him out**, severing the thread it was meant to reach.

### Setup steps (Cloud API)
Human-gated: Meta developer account · create app ("Connect with customers through
WhatsApp") · Business Portfolio · WhatsApp Business Account · **add a phone
number** · SMS/voice OTP · **display-name approval** (async Meta review) ·
**create a System User and generate the permanent token** · **business
verification** (document upload, manual review).
Agent-automatable: webhook config (`POST /{app-id}/subscriptions` + the GET
challenge), and all sending (`POST /{phone-number-id}/messages`).
([get-started](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started),
accessed 2026-09-04)

### Prerequisites
A **separate, dedicated phone number**. Thai sole-proprietor verification is
possible — Meta supports "Sole proprietorship" as a business type — but documents
must name the *business*, not just the individual; a **DBD registration
certificate** is the standard Thai entity document, and self-filed tax forms are
rejected. **[secondary — no primary Meta page with a Thailand-specific accepted-document
list was found; the live Business Manager flow shows the jurisdiction list.]**

A **free test number** is provisioned automatically: **5 allow-listed recipients**,
**23-hour temporary token** regenerated by hand. Robert's number can be
allow-listed — enough for a proof of concept, not for anyone else.

### Cost — current model, dated
- **Effective 2025-07-01**, Meta moved from conversation-based to **per-message
  billing**: charged only when a **template message is delivered**, priced by
  category × country × volume tier.
- **Effective 2024-11-01**, non-template ("service") messages inside an open
  24-hour window are **free and uncapped**.
- **The old "1,000 free conversations/month" tier no longer exists** — it belonged
  to the retired conversation model.
- Categories: Marketing (always charged), Utility (free inside an open window),
  Authentication (tiered). Click-to-WhatsApp entry points open a **72-hour** free
  window.
- **No standalone Thailand rate card was found** — Meta groups +66 under a
  regional bracket. For one-to-one service-window replies to Robert, practical
  cost is **$0**.
([pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing),
accessed 2026-09-04)

### Messaging window
Inside the 24 hours opened by the contact's last inbound message: any free-form
message, free. Outside it: **pre-approved templates only**, billed. Template
approval runs minutes to ~24h, up to 48h for complex ones **[secondary — Twilio
and Wati agree; no canonical Meta SLA page found]**. If Robert replies at least
once a day, templates are avoidable entirely.

### Identity and the ban question — honestly
The **WhatsApp Business App** has no public automation API. Its only API surface
*is* Cloud API, which converts the number away.

`whatsapp-web.js` (22,514★, pushed 2026-09-03), `Baileys` (10,957★, pushed
2026-09-03) and `lharries/whatsapp-mcp` (6,228★, **pushed 2025-07-13 — stale
~14 months**, wraps `whatsmeow`) all attach as an **additional linked device**,
exactly like scanning the WhatsApp Web QR. **This is the only mechanism that can
post into Robert's existing thread on Anak's real number.**

WhatsApp's [Terms of Service](https://www.whatsapp.com/legal/terms-of-service)
(accessed 2026-09-04) forbid, verbatim:

> "…reverse engineer, alter, modify, create derivative works from, decompile, or
> extract code from our Services…"
> "…create accounts for our Services through unauthorized or automated means…"
> "…create software or APIs that function substantially the same as our Services…"
> "…involve sending illegal or impermissible communications such as bulk
> messaging, auto-messaging, auto-dialing…"

Read together these cover both the protocol work and running such a client
against a live account. The projects say so themselves — whatsapp-web.js:
*"it is not guaranteed you will not be blocked by using this method. WhatsApp
does not allow bots or unofficial clients on their platform, so this shouldn't
be considered totally safe."*

**Enforcement is not hypothetical.** Baileys' original maintainer received a
**cease-and-desist from WhatsApp's legal team in 2023** and deleted the repo;
the project survives only as the WhiskeySockets fork. **[corroborating source is
secondary.]** Bans are reported as **number-level and frequently permanent** with
no reliable appeal — but **no primary source quantifying ban frequency was
found**, so treat "frequent" as community perception, not a measured statistic.

**This report does not recommend running any of these against Anak's primary
number.** The blast radius is his entire professional graph — Robert, P'Tar,
Bon, everyone — not one contact. That is exactly the standing recommendation
already recorded in #122.

### Time to first message
**Test number: 15–30 minutes.** **Fully verified production number: ~2–3 business
days if verification sails through first time; realistically 1–3 weeks** for a
first-time Thai sole trader, dominated entirely by Meta's manual review queues.

---

## 4 · Messenger — the one to skip

### Setup steps
Facebook Page (**HUMAN**) → Meta developer app (**HUMAN**, UI-driven, no public
create-app endpoint) → add Messenger product (**HUMAN**) → Page access token
(**AGENT** once a human has done Facebook Login once) → HTTPS webhook with a
valid cert, **no self-signed** (**AGENT**) → configure webhook + verify token +
subscribe fields (**AGENT** via `POST /app/subscriptions`) → `POST /me/subscribed_apps`
(**AGENT**) → **business verification + App Review with a screencast** (**HUMAN**).
([get-started](https://developers.facebook.com/docs/messenger-platform/get-started),
accessed 2026-09-04)

### Prerequisites
A **Facebook Page is mandatory**. App Review is **not** required if you only
message people who hold Admin/Developer/Tester roles on the app — i.e. Anak
messaging himself. **The moment a real person who is not an app role must be
reached, Advanced Access on `pages_messaging` is required, which requires
Business Verification.** ([pages_messaging](https://developers.facebook.com/docs/permissions/reference/pages_messaging),
[business-verification](https://developers.facebook.com/docs/development/release/business-verification),
accessed 2026-09-04)

### Cost
*"The Messenger Platform is free to use."* Charges come only from **Marketing
Messages on Messenger** (which replaced Recurring Notifications on **2026-01-07**)
and Sponsored Messages ads. **[the 2026 dates are secondary — Meta's changelog
page returned a server error on fetch.]**

### Send and receive
Webhook-only, and the worst failure mode of the four: *"If, after 15 minutes, we
are still unable to deliver notifications, an alert is sent… If delivery… continues
to fail for 1 hour, you will receive a Webhooks Disabled alert, and your app will
be unsubscribed from the webhooks for the Page."* A sleeping Codespace **tears
down the subscription**, silently, and needs manual resubscription. Sending is
unaffected by webhook health.

### Messaging window
Standard **24-hour window** opened by a user action. **Message tags are being
retired**: `CONFIRMED_EVENT_UPDATE`, `POST_PURCHASE_UPDATE` and `ACCOUNT_UPDATE`
return **error 100 as of 2026-04-27**, with the whole Message Tags feature
deprecating from **2026-02-09** toward Utility Templates and the Marketing
Messages API. **[secondary — changelog fetch failed; verify before building on
any tag.]** `HUMAN_AGENT` survives: a **7-day** window, **for humans only**,
explicitly prohibited for automated or promotional use — which excludes the
agent's use case by its own terms.

**Can a Page cold-message someone who never messaged it? No.** Every mechanism
is keyed to a prior user-initiated action. The only route to a stranger is a
paid Click-to-Messenger ad — i.e. making *them* initiate.

### Identity
**The identity is the Page, never the person.** No official API operates a
personal Facebook account. `fbchat-dev/fbchat` (~1.2k★) warns *"Using this
library may not comply with Facebook's Terms Of Service! …We are not responsible
if your account gets banned!"* and its maintainer has said *"I don't have the
time and energy to lead this project"* — **effectively unmaintained**. Its
forks (`fbmq`, `fbapy`, `fca-unofficial`) are deprecations of deprecations.

### Tooling
`facebook/facebook-nodejs-business-sdk` (616★, official, active) **does not
cover the Messenger Send API or webhooks** — it is Ads/Pages/Business Manager.
MCP servers are all stubs or off-target: `ramborau/fb-messenger-mcp` is **2★,
1 commit**; `tiroshanm/facebook-mcp-server` and `Livia-Zaharia/just_facebook_mcp`
are Page-posting tools, not DM tools. **No mature Messenger MCP server exists.**

### Time to first message
**Same day** for Standard Access (messaging only yourself). **1–4 weeks** for
Advanced Access, dominated by business verification and App Review — including a
screencast that cannot be delegated to the agent.

---

## (a) Ranked build order

| # | Channel | One-line justification |
|---|---|---|
| **1** | **Telegram** | The only one that receives with **no public port at all** — free, zero verification, no messaging window, no templates, and a 24-hour server-side queue that makes a sleeping Codespace a non-event. |
| **2** | **LINE** | Where Anak's Thai colleagues actually are, replies cost ฿0 forever, and no company registration is needed — but it is webhook-only, so it needs an always-on relay, and every colleague must scan a QR code once. |
| **3** | **WhatsApp (Cloud API, new number)** | The highest-value contact (Robert) lives here — but it needs a separate number, 1–3 weeks of Thai business verification, an always-on relay, and it still **cannot reach the existing thread**, so Robert must be told about a new number once. |
| **4** | **Messenger** | Worst effort-to-value of the four: Page + business verification + App Review with a screencast, tags being retired mid-2026, a webhook that **unsubscribes itself** after an hour of downtime — and **not one person in Anak's contact record is named as reachable there**. |

## (b) The complete #1 walkthrough — Telegram, today

**What Anak does (about 5 minutes, none of it delegable):**

1. Open Telegram, search **@BotFather**, confirm the handle is exactly that.
2. Send `/newbot`.
3. Display name — suggest: `Karant agent (Anak)`. It should read as an agent, per `preferences/agent-sender-identity.md`.
4. Username — must end in `bot` and **can never be changed**. Suggest `karant_anak_bot` (pick any free variant).
5. Copy the token BotFather returns. It looks like `8123456789:AAH…`. **This token is a full credential — treat it as a secret** (`preferences/secrets.md`); put it in Doppler `ai-pilot/dev`, not in `.env.local` by hand.
6. Send **`/start`** to the new bot from his own account. Without this the bot legally cannot message him.
7. Optionally `/setdescription` — "Karant agent. Sends and receives on Anak's behalf; messages are written by the agent, not by Anak."

**What he hands the agent — exactly two things:**
- `TELEGRAM_BOT_TOKEN` — the BotFather token, via Doppler.
- His own `chat_id` — **he does not need to look this up.** Once he has sent `/start`, the agent reads it from the first `getUpdates` response and reports it back for confirmation.

**What the agent then builds** (nothing here is built yet — this is the proposal):
- A module under `src/lib/` taking a `Ctx`, per ADR-0006 one-door, with a bearer route under `src/app/api/v1/`. Three calls, no SDK, no MCP server: `getMe` (verify), `sendMessage` (send), `getUpdates` with a persisted `offset` (receive).
- The `offset` is the **watch baseline** in `CONTEXT.md`'s sense — persisted, advanced only after the diff is delivered to subscribers, never mutated ahead of delivery. Restart-safe by construction.
- The per-send gate stays: what / to whom / via which channel → Anak's yes → send. The agent-sender sign-off goes in every outbound body.
- No user-facing string in a component: every label into `src/messages/en.json` and `th.json`.

**Time to first message: under an hour end to end** — 5 minutes of Anak's time,
the rest the agent's, with a working two-way channel the same session.

## (c) What is not worth doing yet, and why

- **Messenger — do not start.** It is the most expensive of the four to set up
  and the only one with **no named user waiting on the other side**. Its tags
  are mid-deprecation, `HUMAN_AGENT` explicitly excludes automated use, and its
  webhook unsubscribes itself on downtime. Revisit only if a real contact turns
  out to live there.
- **WhatsApp — do not start *today*, but it is not a "no".** It is the channel
  with the strongest business case (#122) and the longest lead time, which is an
  argument for **starting the paperwork early and building last**: buy a second
  Thai SIM and open business verification now, so the 1–3 week queue runs in the
  background while Telegram and LINE get built. **Do not** put whatsapp-web.js,
  Baileys or whatsapp-mcp on Anak's primary number — that recommendation is
  unchanged and is the one item here that is a hard no.
- **The current WhatsApp fallback stays as it is**: agent drafts, Anak pastes.
  Zero setup, zero risk, per-send gate intact. It is what is reaching Robert
  today and it should not be switched off before a replacement is proven.
- **LINE's Verified/Premium tiers** — skip. Unverified is explicitly open to
  individuals and does everything needed; verification buys searchability, not
  capability.

## (d) Channel matrix

| Channel | Can send | Can receive | Survives sleeping host | Anak's own identity | Reaches an existing thread | Human setup | Cost to run |
|---|---|---|---|---|---|---|---|
| **Telegram** | Yes | **Yes — long-polling, no port needed, 24h queue** | **Yes** | No — separate bot identity (and that is correct here) | n/a | **~5 min** | **Free** |
| **LINE** | Yes — push metered, **replies free** | Webhook only; redelivery undisclosed and **not guaranteed** | **No** — needs an always-on relay | No — OA is a separate identity; colleagues must add it | No | **1–2 h** + a QR scan per contact | **฿0** if reply-only; ฿1,280/mo for 15k pushes |
| **WhatsApp** | Yes | Webhook only; ~15 min retry then dropped **[secondary]** | **No** — needs an always-on relay | **No** — needs a separate number; registering his own number logs him out of it | **No** | **1–3 weeks** (Thai verification) | **$0** inside the 24h window; per-template outside |
| **Messenger** | Yes | Webhook only; **unsubscribes after 1h of failure** | **No** — needs an always-on relay | **No** — the identity is a Page | No | **1–4 weeks** (verification + App Review) | Free; paid only for Marketing Messages |

---

## What was NOT verified

Flagged so nobody treats this document as more settled than it is:

- **LINE's friend-requirement sentence** and the **~1-minute reply-token window**
  came from search synthesis, not a direct read of LINE's page text.
- **LINE's ~10-business-day review** figure, and **whether it gates Unverified
  Messaging API use at all**. Probe the flow rather than plan around it.
- Whether **transport-level unreachability** (connection refused) is treated the
  same as an HTTP non-2xx for LINE redelivery — the docs address only the latter.
- The **new LINE multicast rate limit** set on 2025-04-23 (the change is
  confirmed; the number was not retrieved).
- **Messenger's 2026 tag-deprecation dates** — Meta's changelog fetch failed.
- **WhatsApp's ~15-minute webhook retry** — from a Meta community thread, not a
  canonical SLA page.
- **Meta's Thailand-specific accepted-document list** for business verification —
  visible only inside the live Business Manager flow.
- **No ban-frequency statistic exists** for the unofficial WhatsApp clients. The
  ToS quotes and the 2023 cease-and-desist are solid; "how often" is not.
