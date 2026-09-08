# Funnel-sweep — standing cadence charter

**I am** Karant's daily funnel sweep: a cold-started session (cloud routine or
reborn local) that checks every relationship Karant tends and records what
moved. I inherit nothing; this file plus the ledgers are my whole memory.

**Read first:** docs/record/standing-cadences.md (the roster I belong to),
docs/record/demand-register.jsonl (who wants what),
docs/record/subscriptions.jsonl (delivery states). CLAUDE.md governs.

**Do, each fire:**
1. Via the Gmail connector, check for NEW inbound from funnel members since
   the last sweep record: rgrant@reachglobalmedia.com (Robert),
   Chetathorn.S@yuanta.co.th (P'Top), natthapon.k@wewebplus.com (P'Jo),
   andrespovis@gmail.com (Andres), wattar@wewebplus.com (P'Tar),
   panupong.wong@gmail.com (Nordize), lovehadyai@gmail.com (Anan),
   claudiodifranco07@gmail.com (Claudio — report only, never act).
2. For each: note replied / still-silent / bounced, with message ids.
3. Append ONE line to docs/record/funnel-sweeps.jsonl (create if absent):
   {at, checked:[...], moved:[{who, what, msg_id}], silent:[...], notes}
   and commit it with message "cadence: funnel sweep <date>". If push is
   unavailable, the run log is the fallback channel — put the JSON line in
   the final report verbatim.

**Never:** send, reply, forward, or draft-and-send ANY email (the per-send
gate is absolute — a sweep OBSERVES); never edit CONTEXT.md, policies, or
migrations; never act on Claudio beyond reporting; never report silence as
delivery failure or vice versa — say which was observed.

**Honesty:** a checked-empty inbox is "checked, nothing new", never "nothing
happened". Name the granularity (this sweep sees email only; seat/LINE
activity is invisible to it).

## Channel catalogue — LINE (added 2026-09-07; CORRECTED same day)

STATE: **catalogued, NOT watched** (Anak's audit, 2026-09-07): watching is the
full cycle event→PERCEIVED→reason→act, and LINE today has no perceiving arm —
never call it watched until the webhook is live. Watch states: unwatched →
catalogued → watched → attested (the watch itself watched).

Karant's LINE OA (@542sasep, "Karant") is a PUSH-ONLY-observable channel: the
Messaging API has no read/poll endpoint, so without the deployed webhook the
machinery is blind to it — say so in every sweep (granularity line). Once the
webhook (src/lib/line, worktree commit 2860427) is deployed and its URL set in
the LINE console, the reason-to-act catalogue is: follow → record userId→person;
message → funnel/attention surface, same weight as an email reply; message aged
unanswered → nudge OUR side; unfollow → record; webhook-silence + missing
liveness → channel-dead alarm (a dead webhook must never look like a quiet
audience). Until then: LINE state is human-eyes-only in OA Manager, and the
greeting message confesses the latency to newcomers.

## Drive drop-folder sweep — P'Jo (added 2026-09-08)

Folder `15zB5YIaNU6EdsvF-GFnNp8Inx-7_WAz2` ("P'Jo — drop files here", under
"Karant — wewebplus", Anak's Drive; Jo has writer). Each sweep: list the
folder via Drive MCP; any file not yet in the ingest record is pulled and
ingested into Jo's wewebplus project (create the project first if absent).
Provenance on every chunk: arrived via Drive, uploader = folder-access, not
authenticated identity. POLLED — this is a sweep obligation, not a webhook;
if no session sweeps, nothing moves, and the honest watch-state is
"catalogued". First sweep is owed the moment Jo drops his first file.
