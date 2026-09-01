# Buzz spike — FINDINGS

Run started 2026-08-31 by an agent, on branch `spike/buzz`, in
`.claude/worktrees/buzz-spike`. Nothing here is production code.

**Every block below is marked OBSERVED or EXPECTED. OBSERVED means a command was
run and its output is quoted verbatim. EXPECTED means it was inferred and has
not been run.**

## Environment (OBSERVED)

```
$ df -h /workspaces
/dev/loop4       32G   27G  3.0G  90% /workspaces
$ docker version | head -3
Client:  Version: 29.3.0-1
Server:  Engine:  Version: 29.3.0-1
$ which cargo rustc just
(nothing — no Rust toolchain, no `just` on this machine)
```

Docker Root Dir is `/var/lib/docker`, on the same 90%-full `/dev/loop4`. So a
`cargo build` of a 32-crate Rust workspace was never an option here; the spike
had to run from prebuilt images.

## Buzz repo (OBSERVED)

```
$ git clone --depth 1 https://github.com/block/buzz.git buzz
Cloning into 'buzz'... done.
$ du -sh buzz
135M	buzz
```

Cloned at `spikes/buzz/buzz`, gitignored — not committed.

---
## Q1 — does a relay actually stand up? (OBSERVED — YES)

Path taken: **their own documented one**, `deploy/compose/README.md` §Quick start —
`cp .env.example .env`, replace every `CHANGE_ME`, `./run.sh start`. No `cargo
build`: the prebuilt image `ghcr.io/block/buzz:main` was pulled instead.

Repo at `b47b5a50127c080a74ed4de19a43534cd9a7b563` (2026-08-31 17:29 -0400).

```
$ docker pull ghcr.io/block/buzz:main
Status: Downloaded newer image for ghcr.io/block/buzz:main
PULL_EXIT=0
$ docker images
IMAGE                     ID             DISK USAGE   CONTENT SIZE
ghcr.io/block/buzz:main   689c9d3a581e        354MB         93.5MB
```

The only edits to `.env.example` were the `CHANGE_ME` values plus swapping
`buzz.example.com` for `localhost`. **Everything else was left at their
production defaults, including `BUZZ_REQUIRE_AUTH_TOKEN=true` and
`BUZZ_REQUIRE_RELAY_MEMBERSHIP=true`.** Three keypairs were generated with
`nostr-tools` (owner, a second identity, and the relay's own key).

```
$ ./run.sh config      # renders the merged compose config
CONFIG_EXIT=0
$ ./run.sh start
 Container buzz-prod-minio-1  Healthy
 Container buzz-prod-minio-init-1  Exited
 Container buzz-prod-postgres-1  Healthy
 Container buzz-prod-redis-1  Healthy
 Container buzz-prod-relay-1  Healthy
START_EXIT=0
```

```
$ curl -fsS -w '\nHTTP %{http_code}\n' http://127.0.0.1:3000/_liveness
ok
HTTP 200
$ ./run.sh status
NAME                   IMAGE                                      SERVICE    STATUS
buzz-prod-minio-1      minio/minio:RELEASE.2025-09-07T16-13-09Z   minio      Up (healthy)
buzz-prod-postgres-1   postgres:17-alpine                         postgres   Up (healthy)
buzz-prod-redis-1      redis:7-alpine                             redis      Up (healthy)
buzz-prod-relay-1      ghcr.io/block/buzz:main                    relay      Up (healthy)
```

NIP-11, verbatim:

```
$ curl -fsS -H 'Accept: application/nostr+json' http://127.0.0.1:3000/
{"name":"Buzz Relay","description":"Buzz — private team communication relay",
 "supported_nips":[1,2,10,11,16,17,23,25,29,33,38,42,50,56,43],
 "supported_extensions":["nip-er"],"software":"https://github.com/block/buzz",
 "version":"0.2.1",
 "limitation":{...,"auth_required":true,"restricted_writes":true,...},
 "self":"7794e4b857a2881507a9b03f8dc45034f2632b5cde3ee83b77c4d96f6c18f100"}
```

**Finding: yes, and in well under the 90-minute box** — four containers
(relay, Postgres, Redis, MinIO) plus a one-shot `minio-init`, from `git clone`
to `HTTP 200` on `/_liveness` in roughly twenty minutes, of which most was the
image pull. Nothing had to be built. `run.sh` refuses to start while any
`CHANGE_ME` remains, which is the reason it came up clean on the first attempt
rather than half-configured.

Costs worth recording: **`docker images` reports 354MB for the relay alone**,
and the whole stack took the workspace volume from 90% to 95% used (2.9G free →
1.6G free). A `cargo build` of this 32-crate workspace was never possible on
this machine — there is no Rust toolchain installed and no disk for a target
directory. **The prebuilt image is the only self-host path that fits here.**

---
## Q2 — can an outside system express foreign workflow semantics inside kinds Buzz already accepts? (OBSERVED)

Method: a Node client (`spikes/buzz/client/`, nostr-tools + ws) that speaks
NIP-42 AUTH against the running relay, publishes events as the relay OWNER, and
reads them back over a `REQ`. Every `OK` / rejection below is the relay's own
message, quoted verbatim.

### Precondition worth recording (OBSERVED)

```
$ node q2-step1-auth-channel.mjs      # ws://127.0.0.1:3000
Error: Unexpected server response: 404
```

The same code against `ws://localhost:3000` connects. **The relay resolves the
tenant from the Host header, so an IP literal 404s on the WebSocket upgrade with
no explanatory body.** With `localhost`:

```
CONNECTED. pubkey= e569b49a062578b057c6c816c011e2b1abfead35bb37256fd9d09ffdead63c8b
AUTH -> {"ok":true,"msg":""}
CREATE_CHANNEL -> {"ok":true,"msg":""}
CHANNEL_ID=011fb3b9-ee07-4711-92d3-5ccae773c44b
```

NIP-42 with a plain generated keypair was enough; the owner pubkey in `.env` was
already a relay member at boot (`./run.sh list-members` shows it with role
`owner`), so no separate provisioning step was needed.

### A — Karant vocabulary as EXTRA keys inside a valid workflow: ACCEPTED (OBSERVED)

Published a `KIND_WORKFLOW_DEF` (30620) whose YAML carries `karant_line_version`,
`karant_decision_points`, and per-step `karant_station`, `karant_decision_point`
and `karant_raci` — none of which exist in Buzz's schema — around steps that use
Buzz's own `send_message` and `request_approval` verbs.

```
OK=true  MESSAGE="response:{\"workflow_id\":\"d8c993f9-5087-479a-be59-d0990a33388c\"}"
```

Read back over `REQ {"kinds":[30620],"authors":[…],"#d":[…]}`:

```
events returned = 1 CLOSED= null
content identical to what was published?  true
```

**Every foreign key survived byte-for-byte, including the em dashes and the
escaped quotes.** The relay stores the YAML as authored.

### B — foreign VERBS: REJECTED AT INGEST, with the allowed set named (OBSERVED)

```
--- B  action: karant_station
OK=false  MESSAGE="invalid: workflow YAML parse error: invalid YAML: steps[0]:
unknown variant `karant_station`, expected one of `send_message`, `send_dm`,
`set_channel_topic`, `add_reaction`, `call_webhook`, `request_approval`, `delay`
at line 5 column 5"

--- B2  trigger on: karant_ask_raised
OK=false  MESSAGE="invalid: workflow YAML parse error: invalid YAML: trigger.on:
unknown variant `karant_ask_raised`, expected one of `message_posted`,
`reaction_added`, `diff_posted`, `schedule`, `webhook` at line 3 column 7"

--- B3  content is an arbitrary foreign JSON document, no Buzz schema at all
OK=false  MESSAGE="invalid: workflow YAML parse error: invalid YAML: missing field `name`"
```

So 30620 is **not** a free-form document slot. The relay deserialises the YAML at
ingest and refuses anything that is not a `WorkflowDef`. Seven action verbs, five
triggers, and that is the whole executable vocabulary.

### C — unknown kinds: REJECTED, verbatim (OBSERVED)

```
--- C  kind 47999 (in no Buzz range)
OK=false  MESSAGE="restricted: unknown event kind"
--- C2 kind 46099 (inside the 46xxx workflow band, but undefined)
OK=false  MESSAGE="restricted: unknown event kind"
```

### D — THE ONE THAT SETTLES THE PUSHBACK (OBSERVED)

The workflow kind range my sponsor pointed at — `KIND_WORKFLOW_APPROVAL_REQUESTED`
46010, `GRANTED` 46011, `DENIED` 46012, and the step-lifecycle kinds 46001–46007 —
was published by an authenticated relay OWNER, in a channel he created:

```
--- D1 kind 46010 KIND_WORKFLOW_APPROVAL_REQUESTED published by a client
OK=false  MESSAGE="restricted: unknown event kind"
--- D2 kind 46011 KIND_WORKFLOW_APPROVAL_GRANTED published by a client
OK=false  MESSAGE="restricted: unknown event kind"
--- D3 kind 46001 KIND_WORKFLOW_TRIGGERED published by a client
OK=false  MESSAGE="restricted: unknown event kind"
--- D4 kind 46002 KIND_WORKFLOW_STEP_STARTED published by a client
OK=false  MESSAGE="restricted: unknown event kind"
```

**Those kinds exist in `buzz-core`, are subscribed to by the desktop app and the
agent sidecar, and are refused from a client with the same three words as a kind
nobody has ever defined.** They are relay-emitted only. The relay is the sole
author of workflow lifecycle. An outside system cannot say "an approval is
pending" in Buzz's own vocabulary; it can only cause Buzz to say it, by
publishing a definition Buzz itself will execute.

The two kinds a client MAY write are `KIND_WORKFLOW_DEF` (30620) and
`KIND_WORKFLOW_TRIGGER` (46020) — the two in `required_scope_for_kind`.

### E — the escape hatch that DOES exist (OBSERVED)

```
--- E1 kind 1 TEXT_NOTE, arbitrary foreign JSON payload + 4 foreign tag names
OK=true  MESSAGE=""
--- E2 kind 30023 LONG_FORM, same
OK=true  MESSAGE=""
--- E3 read back
content identical?  true
tags returned verbatim: [["h","011fb3b9-…"],["karant_station","4"],
  ["karant_decision_point","4.3"],["karant_run","7450ad44"],["t","karant"]]
```

**Ordinary message kinds take arbitrary content and arbitrary tag names and give
them back unchanged.** Nothing validates a kind:1 payload. So foreign semantics
CAN live in a Buzz event log — as data on a message, not as workflow.

### Verdict on the "closed vocabulary" claim

**Right about the wall, wrong about where the wall is, and the correction
matters.**

- Right: `restricted: unknown event kind` is real, and it was observed, not read.
- Wrong in one direction: the workflow kind range the sponsor named is not a way
  in. It is *more* closed than the general kind gate, not less — a client cannot
  write any of 46001–46012.
- Wrong in the other direction: the vocabulary is not closed to foreign *nouns*.
  30620 accepted every Karant-shaped extra key and returned it byte-identical,
  and kind:1 / 30023 accept arbitrary payloads with arbitrary tags.

The accurate statement is narrower and more useful than "closed vocabulary":

> **Buzz's event log is an open carrier and a closed engine.** Foreign names,
> structures and identifiers travel through it intact. Foreign *verbs* — a step
> Buzz would have to execute, or a lifecycle fact Buzz would have to believe —
> do not exist and cannot be introduced from outside. Seven actions, five
> triggers, and every lifecycle event authored by the relay itself.

For Karant that reads: Buzz can hold a Karant run's record. It cannot run a
Karant line, and it cannot be told that a Karant station reached a decision
point in a way Buzz's own UI would understand — the only two verbs of ours that
map are `request_approval` and `send_message`.

---
## Q2, AMENDED BY A LATER OBSERVATION — the foreign keys are kept in the log and SILENTLY DROPPED by the engine

While running Q3 I dumped the relay's own `workflows` table for the definition
published in Q2/A, which was accepted `OK=true` and read back byte-identical:

```
$ docker compose exec -T postgres psql -U buzz -d buzz -x -c "select id,name,definition from workflows limit 3;"
definition | {"name": "Karant line — S1 Requirements",
  "steps": [{"id": "station_00_walk", "if": null, "name": "Station 0 — Walk the chain",
             "text": "Station 0 — walk complete", "action": "send_message",
             "channel": null, "timeout_secs": null, "reply_in_thread": false},
            {"id": "station_04_validate", "if": null, "from": "@anak",
             "name": "Station 4 — Validate", "action": "request_approval",
             "message": "Decision point 4.3 — open the gate?",
             "timeout": "24h", "timeout_secs": null}],
  "enabled": true,
  "trigger": {"on": "message_posted", "filter": "trigger_text == \"start line\""},
  "description": "Eleven-station line, expressed as a Buzz workflow"}
```

`karant_line_version`, `karant_decision_points`, `karant_station`,
`karant_decision_point` and `karant_raci` are **all gone**. No error, no warning,
no field recording that anything was discarded — the relay answered `OK=true`
with a workflow id and then normalised them away.

That is a sharper finding than "accepted". **The event log keeps your vocabulary;
the engine keeps only its own, and it does not tell you which half it kept.**
An adapter that put Karant's station and decision-point identifiers in a
`WORKFLOW_DEF` would get a green `OK`, would be able to read its own keys back
off the event, and would be reasoning about a definition Buzz is not running.

---

## Q3 — what does a workflow run reaching an approval gate ACTUALLY do? (OBSERVED)

The Q2/A definition ends in a `request_approval` step. Triggered it by posting
the trigger message into the channel and subscribing live to **every** workflow
lifecycle kind (46001–46012, 46020, 46030, 46031) plus messages, `#h` scoped to
the channel.

```
POST TRIGGER MESSAGE -> OK=true MSG=""

--- live events seen on the channel (2) ---
kind=9 id=76e27de5b891 content="start line" tags=[["h","011fb3b9-…"]]
kind=9 id=a9c43c9996f9 content="Station 0 — walk complete"
   tags=[["p","e569b49a…"],["h","011fb3b9-…"],["buzz:workflow","true"],
         ["buzz:workflow-owner","e569b49a…"]]
```

**Two events. The workflow really ran — step 0 executed and posted its message,
tagged `buzz:workflow`. Then nothing. No 46010. No approval event of any kind,
in fifteen seconds of a live subscription that would have caught one.**

The relay's own log for that run, verbatim:

```
"Workflow triggered — spawning execution" workflow_id=d8c993f9-… run_id=058c5949-…
"SendMessage → 011fb3b9-…: Station 0 — walk complete" step=station_00_walk
"Workflow SendMessage: posting kind 9 event" event_id=a9c43c99…
"Step completed" step=station_00_walk
"RequestApproval from=@anak timeout=24h: Decision point 4.3 — open the gate?" step=station_04_validate
"Step suspended — awaiting approval (token: <redacted>)" step=station_04_validate
{"level":"WARN","message":"Workflow hit approval gate — not yet implemented, marking as failed","run_id":"058c5949-791f-4582-862e-d724b5a1cbf0","step_index":1,"target":"buzz_workflow"}
```

And the row it wrote:

```
status           | failed
current_step     | 1
execution_trace  | [{"output": {"sent": true, "event_id": "a9c43c99…"},
                    "status": "completed", "step_id": "station_00_walk"}]
error_message    | approval gates not yet implemented — see WF-08
error_code       | approval_not_supported
completed_at     | 2026-09-01 06:31:13.725477+00   (71 ms after started_at)

$ select * from workflow_approvals;
(0 rows)
```

**Finding: the earlier report was right, and running it added three things a
reading did not give.**

1. The gate is not skipped or ignored — the executor *does* the approval step.
   It logs `RequestApproval`, it logs `Step suspended — awaiting approval` and it
   mints a token. Then a layer above it converts that suspension into `failed`.
   **Two components disagree about whether approvals exist**, and the one that
   wins is the outer one.
2. **`workflow_approvals` is empty.** The token it said it minted was never
   persisted, so there is nothing for anyone to approve later even if a UI
   existed. The whole thing is over 71 milliseconds after it started.
3. **The failure is invisible in the channel.** The only thing a person in that
   channel sees is "Station 0 — walk complete". A run that stopped dead at the
   gate posted no message saying so, and emitted no event any client subscribes
   to. To learn it failed you must read the relay log or the database.

There is no "approval card" to reach: the desktop app subscribes to 46010, and
no 46010 was ever emitted. The named ticket is **WF-08**.

---
## Q4 — can something outside address a live agent session and get its output back? (NOT REACHED — two independent blockers, both OBSERVED)

**Blocker 1: no model credential exists on this machine.**

```
$ env | grep -iE "anthropic|openai|api_key"
(no output)
```

Per the spike's own rules no Karant credential or Doppler secret may be used
here, and none is set in this environment anyway. Observing an agent session
means watching a harness actually answer, so this is not something to work
around.

**Blocker 2: the ACP sidecar is not in the published image.**

```
$ docker compose exec -T relay ls /usr/local/bin/
buzz-admin
buzz-pair-relay
buzz-relay
```

`crates/buzz-acp` produces no binary in `ghcr.io/block/buzz:main`. Running it
would mean `cargo build` — and there is no Rust toolchain installed here and no
disk for a `target/` directory (the workspace volume was already at 95% with the
relay stack running). **The prebuilt-image route that made Q1 possible does not
reach Q4 at all.**

Recorded as NOT OBSERVED. Nothing about Q4 is claimed either way.

---
