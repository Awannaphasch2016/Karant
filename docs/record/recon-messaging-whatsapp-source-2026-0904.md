# WhatsApp as a messaging channel for an autonomous coding agent

Research date / access date for all sources below: **2026-09-04**, unless a source states otherwise.

Context: solo founder in Thailand. Key contact "Robert Grant" answers WhatsApp within hours,
ignores email. Founder wants the agent to reach Robert ideally in the **existing** WhatsApp
thread on the **founder's own personal number**. Agent runs in a GitHub Codespace; its public
HTTPS forwarded port dies when the codespace sleeps. Agent must both send and receive.

---

## Executive summary — bottom line

**Not viable to reach Robert from the founder's existing personal-number thread without accepting
real, non-trivial risk to that number.** Two channels exist and they do not overlap:

1. **WhatsApp Business Platform (Cloud API)** — Meta's official, sanctioned, automatable API.
   It **cannot** attach to the founder's existing personal WhatsApp number and continue an
   existing thread as that number; it requires a phone number that gets **logged out of any
   consumer/Business app** and re-registered as a Cloud API business number. It sends from a
   *new* WhatsApp Business identity, not from the number Robert already has saved and trusts.
   It also cannot run reliably from a GitHub Codespace, because **receiving is webhook-only**
   and Meta's webhook retries are short-lived (minutes, not hours) — a sleeping codespace means
   silently dropped inbound messages, permanently, with no polling fallback.
2. **Unofficial WhatsApp Web protocol libraries** (Baileys, whatsapp-web.js) and MCP wrappers
   built on them (`lharries/whatsapp-mcp`) **can** attach to the founder's actual personal
   number, in the actual existing thread with Robert, by linking as an extra "linked device" —
   no Meta approval, no separate number. This is the only path that satisfies "existing thread,
   own number." But it is an **explicit ToS violation** (WhatsApp's Terms forbid third-party
   clients and automated/unauthorized access — quoted in §6c below), it is unsupported, and a
   ban is reported as **number-level and often permanent**, which for a solo founder's primary
   communication number is a real business risk, not a hypothetical one.

**Recommended path**: do not automate the founder's primary personal number. Two honest options,
neither of which is "send from the existing thread":
- **(A)** Register a **second, dedicated number** (e.g., a cheap Thai SIM or a virtual number)
  on WhatsApp Business Cloud API, get it verified, and have the founder tell Robert once
  ("I'm messaging you from a work assistant number now") — this is slower (see §8) but
  ToS-clean, auditable, and survives Codespace sleep only if paired with an always-on webhook
  receiver (not the Codespace itself — see §4).
- **(B)** Accept the ban risk consciously and use Baileys/whatsapp-web.js on a **secondary/burner
  WhatsApp number the founder does not depend on**, not the primary one — this preserves "send
  from a real personal-style thread" but sacrifices "the existing thread with Robert," since the
  message would come from a number Robert has never seen.
There is no option that is simultaneously ToS-safe, Codespace-compatible-as-is, and preserves
the *existing* thread with Robert on the founder's *real* number.

---

## 1. Exact numbered setup steps — WhatsApp Business Platform (Cloud API)

Primary source: Meta's Cloud API "Get Started" guide,
https://developers.facebook.com/docs/whatsapp/cloud-api/get-started (accessed 2026-09-04).

| # | Step | Human-only or agent-automatable |
|---|---|---|
| 1 | Create a Meta Developer account / log into developers.facebook.com | **Human-only** — requires a Facebook/Meta identity, 2FA, ToS click-through |
| 2 | Create a Meta App, choose "Connect with customers through WhatsApp" use case | **Human-only** (browser UI flow); can be scripted afterward via Graph API app-management endpoints but the initial app creation wizard is UI-driven |
| 3 | Select or create a Meta **Business Portfolio / Business Manager** account | **Human-only** — identity/ownership decision, tied to a real business or individual |
| 4 | Connect/create a **WhatsApp Business Account (WABA)** under the app's API Setup panel | **Human-only** first time (UI panel); WABA ID can then be used programmatically |
| 5 | **Add a phone number** — enter display name, timezone, category, business description | **Human-only** — display name and category require Meta review (see step 8) |
| 6 | Verify the phone number via 6-digit SMS/voice OTP | **Human-only** — OTP must be received on that physical/virtual number |
| 7 | Generate a **temporary access token** (23-hour) from API Setup panel for test sending | Human generates it in UI; **once obtained, agent-automatable** (just a bearer string) |
| 8 | **Display name approval** — Meta reviews the display name against policy | **Human-adjacent, agent cannot force** — asynchronous Meta review, no API to expedite |
| 9 | Create a **System User** in Business Settings, assign WABA/app control, generate a **permanent** system-user access token with `whatsapp_business_messaging` + `whatsapp_business_management` (+`business_management`) scopes | **Human-only** to create the system user and assign roles in the UI; token *generation* itself is a UI button click, not scriptable via a public "create token" endpoint for a new system user |
| 10 | **Business verification** (required before higher messaging tiers / production display name) — submit legal business documents | **Human-only** — document upload + Meta's manual review, days-to-weeks |
| 11 | Configure the **webhook**: set a callback URL (must be HTTPS with a valid cert), a verify token string, and select subscribed fields (e.g., `messages`) | **Agent-automatable** once a URL exists — this is a Graph API call (`POST /{app-id}/subscriptions`) and a GET-challenge handshake the agent's own server code answers. The *constraint* is needing a **stable HTTPS endpoint**, which a sleeping Codespace does not provide (see §4) |
| 12 | Send a test message via `POST /{phone-number-id}/messages` using the token | **Fully agent-automatable** — just an authenticated HTTP call |

Net: steps 1–6, 8, 9 (creation), 10 are gated on a human clicking through Meta's UI and waiting
on Meta's asynchronous review queues. Steps 7, 11 (mechanics), 12 and all day-to-day sending are
scriptable once the human-gated setup is done.

---

## 2. Prerequisites

**Separate number required — confirmed.** Per Meta's own Cloud API phone-number docs
(https://developers.facebook.com/docs/whatsapp/cloud-api/get-started/add-a-phone-number/,
accessed 2026-09-04) and echoed in the Get Started guide fetched above: *"The phone number you
add must not be currently registered on any WhatsApp account (consumer or business app). If it
is, you must first delete the WhatsApp account associated with that number."* This means the
founder's existing personal WhatsApp number **cannot** simply be "added" to Cloud API while
staying live in the personal WhatsApp app — registering it on Cloud API requires deleting its
existing consumer/Business-app account first, which logs the founder out of their personal
WhatsApp app on that number and severs the message history/thread with Robert as seen from that
app. Cloud API and the consumer app **do not coexist** on one number.

**Thai business verification.** Meta's Business Verification documentation confirms sole
proprietors *can* verify ("select 'Sole proprietorship' as your business type"), but the
documents must show the *business* (not just an individual's name) tied to a registered address
— per general Meta verification guidance (singhamandeep.com summary of Meta's accepted-documents
policy, accessed 2026-09-04) plus Thailand sole-proprietorship registration guidance (Multiplier,
https://www.usemultiplier.com/thailand/sole-proprietorship, accessed 2026-09-04): a Thai sole
trader typically needs a signed copy of the house registration book (or lease/consent letter) for
the business address, alongside Meta's standard accepted-document list (business registration
certificate from Thailand's DBD — Department of Business Development — is the standard entity
document for a registered company; an *unregistered* individual/freelancer without a DBD
certificate may face friction and should expect to submit a bank statement or utility bill
showing the business name + address as a substitute, per Meta's general "accepted documents"
categories). **Bottom line: possible for a Thai individual/sole trader, but not guaranteed to be
frictionless, and no primary Meta doc was found stating a definitive Thai-specific accepted list.**

**Free test number.** Meta Cloud API provisions a free test number automatically inside a new
app's API Setup panel. Confirmed limits (respond.io Cloud API help page and Chakra's "Free
WhatsApp API Number" explainer, both accessed 2026-09-04, consistent with the general shape of
Meta's messaging-limits doc at
https://developers.facebook.com/docs/whatsapp/messaging-limits/):
- Can message only **up to 5 phone numbers**, which must be manually added to an allow-list in
  the dashboard.
- The temporary access token issued alongside it expires in **~23 hours** and must be
  regenerated by a human in the UI.
- The test number does **not expire** on its own, but is not usable for arbitrary recipients —
  Robert's number would have to be added to that 5-number allow-list, which is fine for a
  single contact like Robert but confirms this is explicitly a sandbox, not production messaging.

---

## 3. Cost — current model (2025 pricing overhaul)

Primary source: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
(accessed 2026-09-04), cross-checked against YCloud's dated pricing-change writeup
(https://www.ycloud.com/blog/whatsapp-api-pricing-update, accessed 2026-09-04).

- **Effective July 1, 2025**, Meta moved from conversation-based (24-hour session) billing to
  **per-message** billing: a charge is incurred **only when a template message is delivered**,
  priced by template category × recipient country × volume tier.
- **Free, unlimited service messages**: as of **November 1, 2024** (a separate, earlier change),
  Meta made **non-template ("service") messages inside an open customer-service window fully
  free with no cap** — this predates and was folded into the July 2025 overhaul.
- **The old "1,000 free service conversations/month" tier no longer exists.** It belonged
  entirely to the conversation-based model retired 2025-07-01; current docs do not mention a
  monthly free-conversation allowance at all. What is free today is structurally different:
  any non-template message sent while a 24-hour service window is open, with no monthly cap —
  not a bucket of 1,000 conversations that resets monthly.
- **Template categories**: Marketing (always charged when delivered), Utility (charged outside
  an open service window; free when sent inside one), Authentication (OTP-style; tiered like
  Utility). Volume tiers reduce Utility/Authentication rates as monthly delivered-template
  volume rises, aggregated per business portfolio.
- **Free entry-point window**: messages arriving via Click-to-WhatsApp ads or Facebook CTAs open
  a **72-hour** free window (any message type), separate from the standard 24-hour service
  window — not relevant to the founder/Robert use case since there's no ad click involved.
- **Thailand-specific rate**: no standalone Thailand rate card was located; Meta's pricing groups
  Thailand (+66) under a "Rest of Asia Pacific" regional bracket rather than publishing a
  country-specific USD figure in the fetched page. For the founder's use case (one-to-one
  service-window messages to Robert, not template blasts), the practical cost is **$0** as long
  as messages stay inside the 24-hour window opened by Robert's replies.

---

## 4. Send AND receive — the Codespace-sleep problem

**Receiving is webhook-only.** Cloud API has no polling/pull endpoint for inbound messages —
Meta pushes each inbound message as an HTTPS POST to the webhook URL configured in step 11 above.
There is no documented alternative "check for new messages" GET endpoint in the Cloud API surface
(confirmed by the absence of any such endpoint across the fetched Get Started and pricing docs;
this matches the universally-described architecture of the Cloud API in every secondary source
surveyed).

**Retry behavior.** Meta's own developer community confirms the shape (Meta for Developers
community forum, https://developers.facebook.com/community/threads/1838783773155149/, accessed
2026-09-04): *"If a notification sent to your server fails, we will immediately try a few more
times"* and retries stop after roughly **15 minutes** if delivery still fails. No official Meta
doc page with a formal SLA/retry table was located in this pass — this figure comes from a Meta
community-forum answer, not a canonical spec page, so treat "~15 minutes" as directionally right,
not contractually guaranteed. Beyond the retry window, **the message is not queued or
re-delivered later** — it is effectively dropped as far as the webhook consumer is concerned
(though it remains visible via the Business Manager / WhatsApp Manager UI, just not delivered to
your endpoint).

**What breaks when the Codespace sleeps:** the public forwarded HTTPS port dies with the
codespace. Any inbound webhook POST from Meta arriving while the codespace is asleep will 404/
connection-refuse immediately, Meta will retry for a few minutes, and if the codespace hasn't
woken and answered within that window, **the message is silently lost from the agent's point of
view** — no error surfaces to Robert or the founder, it just never reaches the agent. Given
Robert "answers within hours," and Codespaces sleep on an idle timeout (typically 30 minutes
default), this is a near-certain failure mode for any reply arriving while the founder isn't
actively driving the Codespace.

**No polling fallback exists in the Cloud API itself.** The only way to make this reliable is to
put a **stable, always-on** endpoint in front of the webhook (a small always-on relay — e.g. a
free-tier serverless function, a $5/mo VPS, or a tunnel service with a persistent endpoint) that
buffers/queues inbound messages and lets the Codespace pull from that queue whenever it wakes.
This is architecturally required regardless of which WhatsApp channel is chosen (Cloud API or
an unofficial library), because both are asynchronous/event-driven, not agent-poll-friendly, by
default. (Baileys/whatsapp-web.js do maintain a persistent WebSocket rather than a webhook, which
changes the *failure mode* — see §6b — but still requires a long-running process, which a
sleeping Codespace also cannot provide.)

---

## 5. The 24-hour customer-service window

Per the pricing doc (§3 above) and standard Cloud API messaging rules:
- **Inside the window** (opened the moment a customer/contact sends *you* a message, lasts 24h
  from their last inbound message): you may send **any free-form message type** — text, image,
  document, etc. — at **no charge**.
- **Outside the window** (no inbound message from the contact in the last 24h): you may **only**
  send a **pre-approved template message**, and it is billed per the category rates in §3.
- **Template approval turnaround**: multiple secondary sources converge on **minutes to 24
  hours** typically, with **up to 48 hours** for complex/marketing templates under manual review
  (Twilio's template-approval doc, https://www.twilio.com/docs/whatsapp/tutorial/message-template-approvals-statuses,
  and Wati's template guide, both accessed 2026-09-04, agree on this range; no single canonical
  Meta SLA page with a committed number was found). For the founder's use case — one contact,
  conversational back-and-forth — templates are largely avoidable: as long as Robert replies at
  least once every 24 hours, all subsequent messages are free-form and template-free.

---

## 6. The critical question — sending from the founder's own personal number, in the existing thread

### (a) WhatsApp Business App's own API

The consumer-facing **WhatsApp Business App** (the free mobile app, distinct from Cloud API) has
**no public send/receive API** for third-party automation. It exposes no webhook, no HTTP
endpoint, no official SDK — its only "API" surface *is* Cloud API, which (per §2) requires
converting the number away from the consumer app entirely. There is no supported middle path
where the personal WhatsApp Business App keeps running *and* an external agent can programmatically
send/receive through it.

### (b) Unofficial libraries — how they work

- **whatsapp-web.js** (https://github.com/pedroslopez/whatsapp-web.js, accessed 2026-09-04, **22,514
  stars**, last push **2026-09-03** — actively maintained) drives a **real headless Chromium
  browser via Puppeteer**, logging into web.whatsapp.com exactly as a human would with the
  "Linked Devices" QR scan. It literally automates the WhatsApp Web page inside a browser, so it
  inherits whatever WhatsApp Web can do, including posting into an **existing** conversation
  thread on the founder's real number.
- **Baileys** (https://github.com/WhiskeySockets/Baileys, accessed 2026-09-04, **10,957 stars**,
  last push **2026-09-03** — actively maintained) implements the **WhatsApp Web multi-device
  protocol directly over WebSocket** (reverse-engineered, no browser needed), authenticated via
  **QR code or an 8-digit pairing code** entered on the phone. Lighter-weight than whatsapp-web.js
  because it skips the Chromium dependency, but functionally does the same thing: it becomes an
  additional **linked device** on the founder's real WhatsApp account/number, with full read/
  write access to existing threads.
- **lharries/whatsapp-mcp** (https://github.com/lharries/whatsapp-mcp, accessed 2026-09-04,
  **6,228 stars**, last push **2025-07-13** — not actively maintained in the 14 months since, though
  not archived) wraps **whatsmeow** (a Go implementation of the same multi-device protocol Baileys
  implements, not Baileys itself) behind a Go bridge + Python MCP server. Same authentication
  model: scan a QR code once to link as a device; the bridge maintains the WebSocket session and
  the MCP server exposes `send_message`, `list_messages`, `search_contacts`, etc. to an LLM.
  Notably it re-links roughly every ~20 days per its own docs (secondary summary, WebFetch of
  README, accessed 2026-09-04).

All three attach as an **additional linked device** — exactly the same mechanism as scanning the
QR code for WhatsApp Web/Desktop from a browser. This is the *only* mechanism of the three
investigated paths that can post into Robert's actual existing thread on the founder's actual
number, because it rides on the founder's real account rather than provisioning a new one.

### (c) ToS / ban-risk — stated plainly

**Quoted directly from WhatsApp's Terms of Service** (https://www.whatsapp.com/legal/terms-of-service,
accessed 2026-09-04, "Acceptable Use" section — quoted fragments as extracted verbatim by
WebFetch from the live ToS page):

> "...reverse engineer, alter, modify, create derivative works from, decompile, or extract code
> from our Services..."

> "...create accounts for our Services through unauthorized or automated means..."

> "...create software or APIs that function substantially the same as our Services and offer them
> for use by third [parties]..."

> "...involve sending illegal or impermissible communications such as bulk messaging,
> auto-messaging, auto-dialing..."

These clauses, read together, squarely cover both the underlying reverse-engineered protocol work
(Baileys, whatsmeow) *and* the act of running an automated/unofficial client against a live
account (whatsapp-web.js, Baileys, whatsapp-mcp all fall inside "unauthorized or automated
means" and "software... that function[s] substantially the same as our Services"). None of these
projects is licensed or endorsed by WhatsApp/Meta.

**Ban permanence and evidence.** Every one of the three project READMEs carries the same
boilerplate disclaimer, extracted directly:
- whatsapp-web.js: *"This project is not affiliated, associated, authorized, endorsed by, or in
  any way officially connected with WhatsApp..."* and explicitly: *"it is not guaranteed you will
  not be blocked by using this method. WhatsApp does not allow bots or unofficial clients on
  their platform, so this shouldn't be considered totally safe."* (README, accessed 2026-09-04)
- Baileys: identical non-affiliation disclaimer, plus explicit language that maintainers *"do not
  in any way condone... practices that violate the Terms of Service of WhatsApp"* and that misuse
  is *"at your own discretion"* — i.e., the maintainers themselves formally decline responsibility
  for account bans (README disclaimer section, accessed 2026-09-04).
- **Baileys' own history is direct evidence of enforcement risk, not just disclaimer language**:
  the original maintainer (Adiwajshing) received a cease-and-desist from WhatsApp's legal team in
  **2023** and deleted the original repository and npm package as a result (corroborated by a
  third-party retrospective, nikkixploit.com, accessed 2026-09-04, plus general community
  knowledge reflected in the WhiskeySockets fork's continued existence as of 2026-09-04). The
  project only survives today because the WhiskeySockets org forked and continued it — Meta's
  legal team has demonstrably acted against this exact class of tool before, at the maintainer
  level, not just the end-user account level.
- Numeric ban-rate data (e.g., "X% of numbers banned within Y days") was **not found in any
  primary source** — READMEs warn qualitatively ("not guaranteed," "shouldn't be considered
  totally safe") rather than quantitatively. Widely repeated community anecdote (visible across
  GitHub issues on both repos, not individually cited here as it is not primary/authoritative)
  holds that bans are more likely with (i) high message volume, (ii) messaging many
  non-contacts, (iii) fresh/never-warmed-up numbers, and are **reported anecdotally as
  number-level and frequently permanent** with no reliable appeal path — but this repo did not
  locate an authoritative, dated, primary source quantifying frequency, so treat "frequent" as a
  community perception, not a measured statistic.

**This report does not recommend running any of these three tools against the founder's primary
personal WhatsApp number.** The risk is not hypothetical — Meta has previously taken direct legal
action against the ecosystem's most prominent maintainer over exactly this behavior — and the
founder's personal number very likely carries the founder's actual social/professional graph, not
just this one contact.

---

## 7. Existing SDKs / MCP servers / repos — maintenance status

| Project | URL | Stars (2026-09-04) | Last push (2026-09-04) | Status |
|---|---|---|---|---|
| Official Cloud API SDKs | listed at business.whatsapp.com / developers.facebook.com — Meta publishes an official **Business SDK** (multi-language: PHP, Python, Java, Ruby, Node bindings for the Graph/WhatsApp APIs) rather than a single canonical repo; no single primary "the SDK" repo was fetched in this pass | n/a | n/a | Official, Meta-maintained |
| **whatsapp-web.js** | https://github.com/pedroslopez/whatsapp-web.js (org: `wwebjs`) | 22,514 | 2026-09-03 | **Actively maintained** — commit the day before this research |
| **Baileys** | https://github.com/WhiskeySockets/Baileys | 10,957 | 2026-09-03 | **Actively maintained**; not archived. Note 2023 cease-and-desist history against original maintainer (§6c) |
| **lharries/whatsapp-mcp** | https://github.com/lharries/whatsapp-mcp | 6,228 | 2025-07-13 | **Stale (~14 months), not archived.** No commits in over a year as of this research date — treat as effectively unmaintained even though not formally archived. A more active fork exists: `FelixIsaac/whatsapp-mcp-extended` (found via search, not independently verified here) |

Flag: **whatsapp-mcp is the weakest link of the three** for anyone depending on it going
forward — over a year without a commit against a moving target (WhatsApp's multi-device protocol
changes periodically and breaks unofficial clients when it does).

---

## 8. Realistic time-to-first-message from zero

**(i) Meta free TEST number** — fastest path, no verification needed:
Create Meta app → WhatsApp product → the sandbox test number and a 23-hour temporary token are
provisioned **automatically** in the same UI flow, no phone-number purchase or business
verification required. Add Robert's number to the 5-recipient allow-list, send a templated
"hello_world" test message. **Realistic elapsed time: 15–30 minutes**, almost entirely UI
clicking (app creation, use-case selection, token generation), essentially zero waiting on Meta
review. Caveat: this only works because Robert's number can be pre-added to the sandbox
allow-list — fine for exactly this single-contact scenario, but not renewable for anyone else
without repeating the manual allow-list step, and the temporary token must be manually refreshed
every ~23 hours (or replaced with a permanent system-user token, which itself needs steps 9–10
from §1, un-gated from business verification only if you skip production display-name approval).

**(ii) Fully verified PRODUCTION number, real number + business verification complete**:
Add a real dedicated phone number (step 5–6, §1: minutes, gated only on receiving an SMS/voice
OTP) → submit for display-name approval (§1 step 8: hours to a few days per community reports,
no official SLA found) → submit business verification documents (§1 step 10: Meta's own
verification process is commonly reported in the multi-day-to-multi-week range for a first-time
individual/sole-proprietor submission, especially if initial documents are rejected and
resubmission is needed — no primary Meta SLA page with a committed turnaround was located in this
research pass, so this figure is directional, drawn from the general shape of business-verification
processes rather than a dated Meta statement) → generate permanent system-user token (§1 step 9:
minutes, once business verification and system-user role assignment are done). **Realistic
elapsed time: low estimate ~2–3 business days if verification sails through on the first
submission; realistic estimate for a first-time individual/sole-trader in Thailand with imperfect
paperwork, 1–3 weeks**, dominated entirely by Meta's manual review queues, not by any technical
step the agent could accelerate.

---

## Sources (all accessed 2026-09-04 unless noted)

- WhatsApp Cloud API pricing — https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
- WhatsApp Cloud API Get Started — https://developers.facebook.com/docs/whatsapp/cloud-api/get-started
- Add a Phone Number — https://developers.facebook.com/docs/whatsapp/cloud-api/get-started/add-a-phone-number/
- Cloud API error codes doc — https://developers.facebook.com/docs/whatsapp/cloud-api/support/error-codes
- Messaging Limits — https://developers.facebook.com/docs/whatsapp/messaging-limits/
- WhatsApp Terms of Service — https://www.whatsapp.com/legal/terms-of-service
- Meta Developer Community — webhook retry thread — https://developers.facebook.com/community/threads/1838783773155149/
- whatsapp-web.js repo — https://github.com/pedroslopez/whatsapp-web.js (22,514★, pushed 2026-09-03, via `gh api`)
- Baileys repo — https://github.com/WhiskeySockets/Baileys (10,957★, pushed 2026-09-03, via `gh api`; not archived)
- lharries/whatsapp-mcp repo — https://github.com/lharries/whatsapp-mcp (6,228★, pushed 2025-07-13, via `gh api`; not archived but stale)
- Baileys 2023 cease-and-desist retrospective — nikkixploit.com (secondary, corroborating, accessed 2026-09-04)
- YCloud pricing-change writeup, effective 2025-07-01 — https://www.ycloud.com/blog/whatsapp-api-pricing-update
- Twilio template approval statuses — https://www.twilio.com/docs/whatsapp/tutorial/message-template-approvals-statuses
- Thailand sole-proprietorship registration — https://www.usemultiplier.com/thailand/sole-proprietorship
- Meta accepted business-verification documents (secondary summary) — singhamandeep.com

Notes on confidence: the July 1 2025 per-message pricing date, the Nov 1 2024 free-service-message
date, and the repo star/commit figures are drawn from primary or near-primary sources (Meta's own
pricing doc, `gh api`) and are high-confidence. The webhook retry window (~15 min) and business
verification turnaround are drawn from a Meta community-forum answer and general secondary
consensus respectively, not a canonical Meta SLA page — flagged above as directional rather than
authoritative.
