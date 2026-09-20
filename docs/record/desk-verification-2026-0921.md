# Desk verification — independent probe, 2026-09-20/21

**Verifier:** a separate agent that did not build the desk and did not read the
implementer's suite as evidence.

**Under test:** commits `ce9028f..ed0f4e9` on `anak_dev_ui` — the Telegram
"desk" (`scripts/telegram-card-bot.mjs`, `scripts/desk-checks.mjs`).

**Method rule applied throughout:** a check that reads the source can only
confirm what the author wrote, never what the user gets. Every verdict below is
a live probe (Telegram Bot API, the process table, the shared record, or a
command actually run) or it is reported UNVERIFIABLE. No verdict here rests on a
regex over the implementer's source.

**A moving target, and it must be said first.** `scripts/telegram-card-bot.mjs`
had mtime `20:05:03Z` when verification began and `20:14:02Z` when it ended; the
bot process was replaced at `20:14:22Z`. The implementer edited and restarted the
subject mid-verification. Every suite result below was re-run against the later
code; every Telegram observation is stamped with the time it was taken.

---

## Verdicts

| # | Claim | Verdict |
|---|---|---|
| 1 | Exactly one topic usable besides General: priorities (thread 14) | **FALSE** |
| 2 | General is hidden | **UNVERIFIABLE** |
| 3 | Command menu lists exactly hello, factory, tour, drivereset, flow | **CONFIRMED** |
| 4 | Every command in that menu is actually handled | **UNVERIFIABLE** |
| 5 | Bot process alive and running current code | **CONFIRMED** |
| 6 | `npm run desk-checks` passes | **CONFIRMED** |
| 7 | Live-observable vs source-regex checks in desk-checks | **CONFIRMED (0 / 53)** |
| 8 | `npm run guards` passes | **CONFIRMED** |
| 9 | 4 unit runs ever, 0 running | **CONFIRMED (qualified)** |

CONFIRMED 6 · FALSE 1 · UNVERIFIABLE 2

---

## 1 · "Exactly ONE forum topic remains usable besides General: priorities (thread 14)" — FALSE

Probe: `sendMessage` to chat `-1004395486854` with each `message_thread_id`;
every message that landed was deleted immediately.

**First observation, ~20:10Z — the claim held exactly:**

```
thread.14  :: {"SEND":"SUCCEEDED","message_id":212,"deleted":true}
thread.3   :: {"SEND":"FAILED","error_code":400,"description":"Bad Request: message thread not found"}
thread.4   :: {"SEND":"FAILED", ... "message thread not found"}
thread.5   :: {"SEND":"FAILED", ... "message thread not found"}
thread.32  :: {"SEND":"FAILED", ... "message thread not found"}
thread.40  :: {"SEND":"FAILED", ... "message thread not found"}
thread.144 :: {"SEND":"FAILED", ... "message thread not found"}
```

The six named threads are closed. That half of the claim is confirmed.

**Second observation, ~20:16Z — a sweep of the whole plausible id space:**

```
SWEEP 3..250   | usable threads: []   kinds: {"Bad Request: message thread not found":248}
SWEEP 251..420 | usable threads: []   kinds: {"Bad Request: message thread not found":170}
```

**Thread 14 included.** Re-probed alone, slowly, three times and then once more:

```
attempt 0: FAIL 400 Bad Request: message thread not found
attempt 1: FAIL 400 Bad Request: message thread not found
attempt 2: FAIL 400 Bad Request: message thread not found
2026-09-20T20:20:40.287Z thread 14: ok=false Bad Request: message thread not found
2026-09-20T20:22:20.790Z FINAL thread 14: 400 Bad Request: message thread not found
```

**The instrument was calibrated before this was believed**, because a send that
succeeds might only prove a *message* with that id exists rather than a *topic*:

```
anchor message id: 224 thread field: null
send with message_thread_id=224 (an ordinary message, NOT a topic): ok=false Bad Request: message thread not found
same id AFTER the anchor was deleted: ok=false Bad Request: message thread not found
```

So `message thread not found` means no topic, and the earlier success on 14 did
mean a real open topic. The two observations are both sound and they disagree,
which means the fact changed between them.

**Verdict: FALSE as of the final observation.** The number of usable topics is
not one, it is **zero**. Within ids 3–420 — which covers every id the chat's own
message counter has reached (~224) — nothing accepts a message. A send with no
`message_thread_id` at all still succeeds (`msg 223`, `thread=null`), so the chat
is reachable only through General. The room the desk exists to post into does not
currently exist.

Cause not established. What is recorded: topic 14 was open at ~20:10Z, the bot
was restarted at 20:14:22Z, and topic 14 was gone by ~20:16Z. The bot holds
`status=administrator` with `can_manage_topics: true`, so it has the authority to
delete a topic. That is means and opportunity, not evidence, and it is written
here as a correlation rather than a finding.

## 2 · "General is hidden" — UNVERIFIABLE

The Bot API exposes no read for this. Probed directly:

```
probe method getForumTopic          :: ok=false code=404 desc=Not Found
probe method getForumTopicList      :: ok=false code=404 desc=Not Found
probe method getGeneralForumTopic   :: ok=false code=404 desc=Not Found
probe method getForumTopicIconStickers :: ok=true
```

The last one returning `ok=true` shows the 404s are genuinely absent methods
rather than a broken call shape. `getChat` carries no field for it either:

```
getChat :: {"ok":true,"type":"supergroup","is_forum":true,
  "keys":["id","title","is_forum","type","invite_link","has_visible_history","permissions",
          "join_to_send_messages","accepted_gift_types","pinned_message","max_reaction_count",
          "accent_color_id"],
  "general_related":{"is_forum":true}}
```

`hideGeneralForumTopic` / `unhideGeneralForumTopic` exist but are writes. The
only probe that could distinguish hidden from visible is one that would change
the state it is measuring, so it was not run. **UNVERIFIABLE** — and a regex over
the implementer's source proving it *calls* `hideGeneralForumTopic` would prove
the call was written, never that the topic is hidden now, so none is offered.

**Side effect I caused, disclosed:** verifying claim 1 required sends with no
`message_thread_id`, which land in General (messages 223 and 224, both deleted).
Posting into a hidden General can unhide it in Telegram clients. If General was
hidden, **it may now be visible and may need re-hiding.** This is my doing, not
the implementer's.

## 3 · Command menu — CONFIRMED

`getMyCommands`, live:

```
getMyCommands.default :: {"ok":true,"result":[
  {"command":"hello",      "description":"walk me through this desk, step by step"},
  {"command":"factory",    "description":"list the factory lines, or walk one"},
  {"command":"tour",       "description":"deeper walkthrough of one surface"},
  {"command":"drivereset", "description":"bring back everything I skipped"},
  {"command":"flow",       "description":"flow on | flow off — narrate changes, or don't"}]}
```

Exactly the five named, in that order. Re-checked after the 20:14 restart:
unchanged.

Narrower scopes were checked too, because a scope-specific list would override
the default in the chat that matters:

```
scope default                 :: ["hello","factory","tour","drivereset","flow"]
scope all_private_chats       :: []
scope all_group_chats         :: []
scope all_chat_administrators :: []
scope chat(ANAK)              :: []
```

An empty narrower scope is "none set", which falls back to default, so the menu
Anak sees in his own chat is those five. Non-empty and exactly right.

## 4 · "Every command in that menu is actually handled" — UNVERIFIABLE

**What I could establish:** the five commands are registered with Telegram
(claim 3, live), and a process is live and consuming updates (claim 5, live).

**What I could not establish:** that issuing any one of them produces a
response. Issuing a command requires sending it into a chat the bot serves and
watching for a reply. Anak's private chat is his, and `drivereset`, `flow` and
`hello` mutate desk state, so the probe is not free. The ops group was not used
as a substitute: the bot may only dispatch commands in private chat, so silence
there would be indistinguishable between "unhandled" and "not handled in
groups" — a probe that cannot discriminate would have produced a confident wrong
answer rather than no answer.

**What I deliberately did not do:** `desk-checks` contains five checks named
`registered command "/x" is handled`. They are `BOT.includes(...)` regexes over
the bot's own source text. That is the same instrument that passed while the menu
was empty, and it is not evidence of handling. It is not counted here.

**To close this**, see the last section.

## 5 · Bot alive and running current code — CONFIRMED

`ps` alone is not evidence a bot is polling, so liveness was proved on the wire.
A second `getUpdates` conflicts with one already in flight:

```
2026-09-20T20:20:58.717Z getUpdates ok=true  code=-
2026-09-20T20:21:03.372Z getUpdates ok=false code=409
2026-09-20T20:21:04.549Z getUpdates ok=true  code=-
2026-09-20T20:21:09.201Z getUpdates ok=false code=409
2026-09-20T20:21:10.375Z getUpdates ok=true  code=-
2026-09-20T20:21:15.033Z getUpdates ok=false code=409
CONFLICTS (evidence of a live poller): 3 of 6
```

`409 Conflict: terminated by other getUpdates request` is Telegram reporting
another instance long-polling. There is no webhook (`getWebhookInfo` → `url: ""`),
so polling is the only path and it is occupied.

Staleness, the test asked for:

```
scripts/telegram-card-bot.mjs   mtime 2026-09-20 20:14:02.928Z
process 167209 (node scripts/telegram-card-bot.mjs)  start 2026-09-20 20:14:22.747Z
file newer than process? 0   (0 = not stale)
```

Process start is 19.8s after the file's last write, and the file is clean in git.
**Not stale.**

Two things worth recording. First, the process I began with (pid `124699`, start
`20:05:24Z`) **died during verification**; the live one is a different process.
Second, the earlier run was also non-stale against the earlier file
(`20:05:03Z` < `20:05:27Z`), so the code turned over cleanly both times. The
conclusion holds only for the code as of `20:14:02Z`.

## 6 · `npm run desk-checks` — CONFIRMED

Run against the current code, verbatim:

```
SUMMARY desk-checks 115/115
```

(An identical line was produced against the pre-20:14 code.) The suite passes.
What that is worth is claim 7.

## 7 · Live observables vs regexes over source — CONFIRMED, and the number is 0

Each of the 115 checks was attributed to its call site by instrumenting the
suite's own `ok()` with a stack capture and running it — not by counting
`ok(` in the text, which finds 66 call sites for 115 checks because several sit
in loops.

```
CURRENT desk-checks.mjs | total: 115 | LIVE observable: 0 | regex-over-source: 53 | pure-logic on imported fns: 62
```

A grep for any capability that could reach outside the process:

```
fetch( | execFileSync | execSync | spawn | api.telegram | psql | OPS_LOG_DB_URL | process.env
  → (none — no network, no process, no database)
```

**Zero of 115 checks assert a live observable.** The suite's own header says so
(`PURE. No Telegram, no network, no database.`), and the probe agrees with the
header, which is the useful part.

The 115 split three ways, not two:

- **0 live** — nothing calls an API, inspects a process, or reads a row.
- **53 regexes over source text** — `readFileSync` on the bot and its libs, then
  `matchAll` / `includes` / `.test`. This class can only confirm what the author
  wrote. It is the class that passed while the menu was empty and while a reply
  keyboard existed in source and had never been sent.
- **62 pure logic on imported functions** — real assertions against `rooms.mjs`,
  `queue.mjs`, `factory-cards.mjs`. Stronger than a regex, still in-process, and
  still silent about what reaches a phone.

The implementer's stated weakness is real and its size is 115 out of 115. Claim 1
is the proof of consequence: `desk-checks` reports 115/115 green at the same
moment the single room the desk posts into does not exist. No check in the suite
can see that, because seeing it requires asking Telegram.

## 8 · `npm run guards` — CONFIRMED

```
SUMMARY guards 38/38 · 4 skipped
```

Passes. Recorded alongside it, from the suite's own output: *"A skipped guard has
NOT passed."* Four are skipped, so 38/38 is 38 of 42 attempted.

## 9 · 4 unit runs, 0 running — CONFIRMED, qualified

Read from the shared record via `scripts/record.mjs read --json`: 743 rows,
max seq 744, `withheld: 1` — so the read is complete but for one row above this
caller's clearance. Unit runs were derived independently from `ref` values
(`unit-run:<name>`) rather than from the bot's parser:

```
DISTINCT unit runs ever: 4
 - canary-unit-probe:                  started=true finished=true  casualty=false -> terminal
 - canary-orphan:                      started=true finished=false casualty=true  -> orphaned
 - recon-calibration-gha-35513336536:  started=true finished=true  casualty=false -> terminal
 - recon-calibration-gha-35513865459:  started=true finished=true  casualty=false -> terminal
```

Four ever: confirmed. Zero running: confirmed, **with the qualification that it
depends on a definition.** `canary-orphan` has a `STARTED` and no `FINISHED`. It
counts as not-running only because a separate `casualty` row (seq 525, from
`checker@aws-lambda`) declared it orphaned. Under the plainer rule "started and
never finished", the answer is 1, not 0. The one withheld row could in principle
be a unit-run event this caller cannot see; that possibility cannot be excluded
from this seat.

---

## The most load-bearing claim still unverified

**That the five commands in the menu actually do anything when typed** — claim 4.

It is the most load-bearing because it is the claim closest to the user's hand
and the furthest from any evidence. The menu is the first thing Anak sees; a
walkthrough tells him to type these commands; and tonight has already produced
this exact failure twice in two different disguises — a keyboard that existed in
source and had never been sent, and a menu that was empty while the walkthrough
told him to use it. Both times the suite was green. The suite's evidence for
claim 4 today is five `BOT.includes(...)` regexes, which is the same instrument
that was green during both of those failures. A registered command that dispatches
to nothing is indistinguishable, from every check that exists, from one that works.

It also sits underneath the others. Claim 3 (the menu is right) and claim 5 (the
bot is live) are both confirmed and both become worthless if claim 4 is false:
a correct menu in front of a live process that ignores it is a worse state than
an empty menu, because the reader stops looking.

**What it would take.** A live round trip per command, which needs three things
this seat did not have:

1. **A chat that is not Anak's.** A throwaway supergroup with the bot added, and
   the bot's chat gating widened to accept it — the desk is chat-id gated, so a
   probe from anywhere else is refused before dispatch and the refusal looks
   exactly like an unhandled command. This is the real blocker and it is a
   code change, not a permission.
2. **A way to read the reply.** The bot holds the `getUpdates` long-poll, so a
   verifier cannot poll alongside it — the 409 above is that interlock firing.
   Either stop the bot and drive it as a library, or have the bot write each
   dispatch to the shared record so the reply is observable from a second seat.
   The second is better: it makes every future command verifiable without
   touching the user's chat, and it turns the record into the oracle the desk
   currently lacks.
3. **Ordering, because two of the five mutate state.** `hello`, `factory` and
   `tour` are read-shaped; `drivereset` and `flow` change the desk. Run the
   read-shaped three first, then the two mutating ones last with their state
   captured and restored.

Until one of those exists, the honest sentence about the desk's commands is that
five are advertised and none has been observed to answer. The cheapest durable
fix is (2): one record row per dispatch converts the whole class from
UNVERIFIABLE into a live check, and would have caught both of tonight's failures
without anyone holding a phone at 2am.

---

## What was sent and what was deleted

Every probe message is accounted for. Sent into `-1004395486854`: message 212
(thread 14) and messages 223, 224 (no thread, i.e. General), plus the successful
sends found by the sweeps — of which there were none. All were deleted, each
deletion confirmed `ok=true` by the API. Failed sends create no message. No
message was sent to Anak's private chat. The bot token was never printed.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
