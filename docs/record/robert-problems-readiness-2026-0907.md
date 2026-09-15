# Live-session readiness: 6 workflow problems (Meta-ads agency founder)

```
⚠ AI draft · not run · not tested · not reviewed
```

Prep for a ~1-hour live working session where the client picks ONE problem to
solve live in Karant (Next.js + Supabase; agents read/build; can call APIs with
OAuth/keys handed over on the call). His stack: Google Workspace (Gmail),
ClickUp (tasks + goals), comms across WhatsApp / Telegram / Slack / email /
FB Messenger / Signal. Problem 7 (Meta-ads research) is done — skipped.
Dated 2026-09-07. Client is not named anywhere on purpose.

Legend per problem: (a) what Karant builds · (b) API + does it exist / limits ·
(c) live-session MVP with creds granted on the call · (d) post-session setup ·
(e) the "wow" moment.

---

## Problem 1 — Six-channel comms → daily priority-ranked digest

The channels split hard into "readable by API today" and "not". This is the
core finding to land on the call: **do not promise all six.**

| Channel | Read messages via API? | Verdict for a digest |
|---|---|---|
| Gmail | Gmail API, OAuth (`gmail.readonly`) | ✅ trivial |
| Slack | `conversations.history` + `channels:history`/`groups:history`/`im:history` scopes | ✅ solid |
| Telegram | Bot API only sees chats the bot is in; **MTProto (user client) reads personal chats** | ✅ via MTProto, or ⚠ bot for shared chats |
| WhatsApp | Cloud API webhooks deliver only messages sent **to a registered business number**; it CANNOT read his personal inbox. Unofficial WhatsApp-Web libs read personal chats but violate ToS → **ban risk** | ⚠ personal inbox not reachable safely |
| FB Messenger | Graph API Conversations API reads **Page** conversations w/ `pages_messaging` + Advanced Access (App Review); not personal Messenger DMs | ⚠ Page-only, gated by review |
| Signal | No official API; only unofficial `signal-cli` on a linked device | ❌ note as out of scope |

(a) A scheduled Karant job that pulls each connected channel over a lookback
window, normalises to a common shape (sender, snippet, timestamp, channel,
thread link), ranks by an LLM importance pass + sender heuristics, and renders a
single morning digest ("Top 5 that need you today" + action items) — delivered
to email or a Karant page.
(b) Confirmed above. Aggregatable safely **today: Gmail + Slack + Telegram
(MTProto)**. WhatsApp personal and FB Messenger personal are the two he "can't
connect to AI" — and the research confirms *why*: no compliant read path to a
personal WhatsApp inbox exists, and Messenger's API is Page-scoped behind App
Review.
(c) **Live MVP: a 3-channel digest — Gmail + Slack + Telegram.** With Google
OAuth, a Slack user/bot token, and a Telegram MTProto session string pasted on
the call, Karant produces one ranked digest across all three in the hour.
(d) WhatsApp: stand up a Cloud API business number and route the chats he cares
about through it (weeks, changes his workflow) — or accept it stays manual.
FB Messenger: only if he runs it as a Page; requires App Review. Signal: manual.
(e) One screen replacing five tabs: "Here are the 5 things across your inbox,
Slack and Telegram that actually need you today," each linking back to source.

---

## Problem 2 — 300-email inbox triage, trainable per contact

(a) A triage pass over Gmail: fetch unread/recent threads, score each on
importance, bucket into Now / Today / FYI / Ignore, apply Gmail labels, and
draft a short "what this is + why it matters" line per top item.
(b) **Gmail API** (`users.messages.list` / `.get`, `users.labels`), OAuth. It
exists and is mature. "Training" realistically = **heuristics + an editable
importance rubric, not a trained model in an hour**: a VIP contact list (his key
clients/partners), keyword/sender rules, thread-age and direct-address signals,
plus an LLM judgment for the ambiguous middle. He "trains" it by correcting a few
buckets live and watching the rubric update — cheaper and more legible than
fine-tuning.
(c) **Live MVP on his real inbox, with his consent:** connect Gmail, pull the
last N unread, produce a ranked triage table with labels applied (or previewed),
and let him reclassify 3-4 to show the rubric adapting. Read-only first; label
writes only if he says go.
(d) Persist the VIP list + rubric per user; a scheduled morning triage; a
feedback loop that logs his corrections. Guardrails around auto-archiving.
(e) 300 unread collapses to "6 need a reply today, here they are, drafts ready."

---

## Problem 3 — ClickUp task paralysis (list too big to open)

(a) A calm daily view: read his tasks, filter to what's actionable now, rank,
and surface **only "the 3 things that matter today"** — hide the rest behind a
"show all" so opening it isn't a wall.
(b) **ClickUp API** — Get Tasks / Get Filtered Team Tasks, with filtering by
status, assignee, due date, priority, and Custom Fields; several ClickUp MCP
servers (community + a first-party one in progress) already expose these. Exists,
well-supported.
(c) **Live MVP:** paste a ClickUp personal API token, pull his tasks, rank by
due date + priority + staleness, render a 3-item "Today" card plus a one-line
"and 42 others, breathe." Fully demoable in the hour — read-only, no risk.
(d) A saved ranking config, a scheduled morning render, and tuning what "matters"
means with him over a week.
(e) The overwhelming list becomes three calm cards. Immediate emotional payoff —
strong candidate for the live pick.

---

## Problem 4 — Operate from higher-level goals (never used ClickUp Goals)

This is **more framework than build.** The value is the elicitation, not the API.

(a) Karant runs a short interview, builds a goal hierarchy, then maps existing
tasks under goals so every task inherits a "why." Optionally writes the top goals
into ClickUp Goals.
(b) **ClickUp Goals API** exists — create goals, add key-result Targets (number /
currency / percent / task-completion), update progress, Get Goal, plus goal/target
webhooks. So the tree can live natively in ClickUp if he wants.
(c) **Live MVP:** the interview + a rendered priority tree, then map a sample of
his real tasks onto it live. Writing goals into ClickUp is a bonus if time allows.

**The elicitation script (3-5 questions):**
1. "If the next 90 days went perfectly, what 3 outcomes would make it a win?"
   → the top-level goals.
2. "For each, how will you *know* it happened — a number you'd point to?"
   → key results / targets.
3. "Which one, if it slipped, would hurt the business most?"
   → priority ordering of the tree.
4. "What are you spending time on this week that doesn't ladder up to any of
   these?" → the cut list.
5. "Who owns each outcome — you, or someone on the team?" → assignment + reveals
   Problem 6.

(d) Persist the tree; re-map tasks weekly; wire goal progress to task completion.
(e) "Every one of your 45 tasks now sits under one of your 3 goals — and these 7
sit under nothing." The chaos gets a spine.

---

## Problem 5 — Slipping critical tasks (e.g. unsigned code-rights docs → legal exposure)

(a) A **critical-few watch list**: a tiny, separate, high-visibility set of
must-not-drop items that nags until each is DONE — deliberately kept short so it
never becomes another overwhelming list.
(b) **ClickUp API.** Two clean patterns: (1) a dedicated "🚨 Critical" List; or
(2) a `Critical` custom field / flag filtered into one view. Nagging via ClickUp
**Automations** — recurring "Every…" schedule triggers and due-date-relative
triggers ("when due date arrives and status ≠ Complete, notify assignee +
creator") are native and on all plans as of 2026. Karant can also re-nag out of
band (email/Slack) from the digest job.
(c) **Live MVP:** create the Critical list/field live, add his 3-5 real
must-not-drop items (the unsigned docs among them), and show a daily "these are
still open, day N" reminder rendered by Karant. Setting one native ClickUp
overdue automation live is a bonus.
(d) Formalise capture (any new critical item lands here), escalation ladder,
and tie into the digest so it can never fall silent.
(e) "The unsigned code-rights doc will now poke you every morning until it's
signed — it cannot silently slip again."

---

## Problem 6 — Team follow-up automation (assigned, nobody nudges/verifies)

(a) An agent that reads task states across the team, finds items overdue or
stalled with no recent movement, and **drafts follow-up messages** to assignees
(for his review, or auto-send once trusted). Plus a "waiting on verification"
lane for done-but-unchecked work.
(b) **ClickUp API** reads assignee + due date + status + last-activity; native
**Automations** cover the simple case (overdue → notify assignee/creator,
reassign to manager, schedule N days before/after due). The judgment layer —
"this is stalled, here's a tactful nudge" — is where Karant's agent adds value
over a raw automation rule. Note: ClickUp is also shipping an "Overdue Task
Reminder AI Agent" natively, so position Karant's as the cross-task, tone-aware,
drafts-for-you version.
(c) **Live MVP:** read his workspace, list overdue/stalled tasks by assignee, and
generate drafted follow-up messages he can approve. Read + draft only — no sends
without consent.
(d) **Needs team buy-in**: auto-sending nudges changes how his team is managed;
agree tone, cadence, and escalation with them before turning off the human review
step. This is the one problem gated by people, not API.
(e) "Here are 8 tasks nobody's chased, and here are the 8 messages ready to send —
approve the ones you like." Manager-in-a-box.

---

## Recommendation

Ranked by live-session impact (easiest strong demo first):

1. **Problem 3 — ClickUp calm daily view.** One token, read-only, instant
   emotional payoff, zero risk. The safest guaranteed "wow."
2. **Problem 2 — Gmail triage on his real inbox.** High drama (300 → 6), one
   OAuth, read-only demoable, "trainable" story lands well.
3. **Problem 5 — Critical-few watch list.** Small build, directly targets named
   legal exposure, memorable stakes.
4. **Problem 1 — multi-channel digest (3 of 6).** Impressive but the honest
   "WhatsApp/Messenger/Signal can't be read safely" caveat must be stated up
   front; needs 3 creds live, more setup risk in an hour.
5. **Problem 4 — goal elicitation.** Great value but framework-heavy; less of a
   visible "the app just did something" moment.
6. **Problem 6 — team follow-up.** Strong, but the real unlock needs team buy-in,
   so it can't fully land in one session.

**Steer him toward Problem 3 or Problem 2.** Both are one-credential, read-only,
guaranteed to produce a visible result in the hour, and each hits a pain he feels
daily. Keep 5 as the fast-follow if he wants stakes.

---

Sources: WhatsApp Cloud API / ban risk —
[Unipile](https://www.unipile.com/whatsapp-api-a-complete-guide-to-integration/),
[Blueticks MCP comparison](https://blueticks.co/blog/best-whatsapp-mcp-servers),
[whapi ban guide](https://whapi.cloud/blog/how-to-avoid-whatsapp-ban-2026);
FB Messenger — [Meta Conversations API](https://developers.facebook.com/docs/messenger-platform/conversations/),
[Meta Permissions](https://developers.facebook.com/docs/permissions/);
Telegram — [Telegram APIs](https://core.telegram.org/),
[MadelineProto MTProto](https://github.com/danog/madelineproto);
Slack — [conversations.history](https://docs.slack.dev/reference/methods/conversations.history/),
[Slack scopes](https://api.slack.com/scopes);
ClickUp — [task filters](https://developer.clickup.com/docs/taskfilters),
[custom fields](https://developer.clickup.com/docs/customfields),
[Get Goal](https://developer.clickup.com/reference/getgoal),
[goal/target webhooks](https://developer.clickup.com/docs/webhookgoaltargetpayloads),
[Overdue Task Reminder AI Agent](https://clickup.com/p/ai-agents/overdue-task-reminder),
[ClickUp MCP (first-party)](https://feedback.clickup.com/public-api/p/clickup-mcp-server-first-party-and-official).
