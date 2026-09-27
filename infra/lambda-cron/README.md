# karant-cron — the off-box schedule template

One Lambda, many EventBridge rules, discriminated by `source`. Each new job is
**one rule plus one branch** — no new function, role, deploy or log group.

**The AWS function is still named `karant-dispatcher`.** A rename is a
create-and-delete, which is a transposition, and a transposition risks
[[Transposition continuity]] for what would be a cosmetic gain. A function name
is an address; the description lives in the code.

| source | cadence | job |
|---|---|---|
| `beat` | `rate(5 minutes)` | INV-5 liveness |
| `units` | `rate(15 minutes)` | orphaned unit runs — the checker |

## The beat, off the box

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

The INV-5 liveness beat, lifted from the codespace to AWS on 2026-09-20 after
the development box recycled four times in one day, taking the dispatcher with
it each time. A liveness signal that shares fate with the thing it reports on
is not a liveness signal.

## The shape, and where it came from

Anak pointed at `real-estate-bot-keepwarm-dev` in his own account and said to
adopt it. It is four lines of configuration:

```
EventBridge rule   rate(5 minutes)   ENABLED
  └─ target: Lambda ARN
     Input: {"source":"keepwarm"}    ← a discriminator, so ONE function
                                        serves several triggers
```

Ours is identical with `{"source":"beat"}`.

## The venue rule this instance establishes

**The venue follows whoever bills the dominant cost** (Anak, 2026-09-20).
This work calls no model — it appends one row over 443 — so its cost is AWS
invocations and AWS can bill them. Work whose dominant cost is MODEL TOKENS
belongs on the native Anthropic scheduler instead, where the tokens bill
directly rather than through a middleman that adds its own charge for the
privilege. That is Resource algebra law 4 (assignment to the cheapest venue
whose certificate holds), with the certificate being "can this venue bill the
dominant cost".

## What is deployed

| thing | value |
|---|---|
| function | `karant-dispatcher`, nodejs22.x, 128MB, 30s, ap-southeast-1 |
| role | `karant-dispatcher-lambda` — `AWSLambdaBasicExecutionRole` ONLY |
| rule | `karant-dispatcher-beat`, `rate(5 minutes)`, ENABLED |
| env | `OPS_REST_URL`, `OPS_REST_KEY` (publishable grade) |

It holds **no AWS permissions beyond writing its own logs**. The record is
reached with the publishable-grade key, which may append and may not read what
it is not cleared for.

## Two constraint violations found on the way, both worth keeping

The first deploy returned a bare `400` from `record_append`, twice, and neither
cause was guessable from the Lambda side:

- `record_events_kb_complete` — `kb` must carry `state`, or all four of
  `vocabulary/law/procedure/lessons`. An empty object satisfies neither. Ours
  declares `{"state":"beat-only"}`: a body on the fleet says what knowledge it
  carries, and this one carries none beyond knowing it is a beat.
- `ref_hash` is NOT the problem it first looked like — `record_events_hash_needs_ref`
  runs the other way (a hash requires a ref, not the reverse). It is computed
  anyway, matching `scripts/record.mjs`, so the row is identical in shape to one
  written from the codespace.

## Redeploy

```bash
cd infra/lambda-dispatcher && zip -q function.zip index.mjs
doppler run -p self-hosted-model -c dev -- \
  aws lambda update-function-code --function-name karant-dispatcher \
  --region ap-southeast-1 --zip-file fileb://function.zip
```

`function.zip` is a build artifact and is not tracked.
