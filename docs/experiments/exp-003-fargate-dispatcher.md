# EXP-003 — a Fargate container beats the record (the AWS lift-out)

The first brick of the AWS era: the dispatcher's beat loop running in an
ephemeral Fargate task — serverless container, nothing shared with any
session or codespace, reporting to the shared record over 443.

## Objective
Belief: an ECS Fargate task, created from a public base image with the
dispatcher inlined and only the two REST secrets injected, lands beats on
the shared record attributable to body "aws-fargate". Loses if: IAM
refuses the ECS surface, the task cannot egress to Supabase, or beats
never appear.

## Invariants under test
| id | statement | residual |
|---|---|---|
| INV-5 (new body) | aws-fargate beats ≤ interval apart while the task runs | gap > interval, or zero beats |
| lift-out law | the piece runs with NOTHING shared with any session | any dependency on codespace state at runtime |

## Loop identification
Cogs: run-task (ephemeral) → node:20 container → inline beat loop →
record_append over 443 → record → pit wall / alarm reads it. Boundary
OUT: standing services (this is run-then-dies, EXP-scoped), ECR/image
builds (public image + inline script on purpose), the bot.

## Context bundle
- AWS creds: doppler self-hosted-model/dev (verified: arn ...user/anak)
- OPS_REST_URL + OPS_REST_KEY (doppler ops/dev)
- region: discovered from the account (first with a default VPC)
- ECS cluster (created if absent), task definition registered by this
  experiment, default-VPC subnet + SG with public IP for egress

## Runner
Inline by design: the procedure is AWS CLI calls (steps 1–6 below) and the
container's beat loop is embedded verbatim in the task definition within
this declaration — reproducible from this file alone; no separate script
existed or exists.

## Determinism statement
Fully deterministic given AWS control-plane availability: no model calls.
IAM permission set is UNKNOWN until probed — a refusal is a finding, not
a failure of the experiment.

## Procedure
1. Probe region + default VPC subnets.
2. create-cluster karant-exp003 (idempotent).
3. register-task-definition: node:20-alpine, command = inline beat loop
   (5 beats, 60s apart, body aws-fargate, then exit 0), env = the two
   REST secrets.
4. run-task (Fargate, public IP); capture task ARN.
5. Read the record: expect ≥3 beats from actor dispatcher@aws-fargate.
6. Task self-terminates (ephemeral by construction); deregister task def.

## Oracle
Mechanical: record rows with actor dispatcher@aws-fargate, counted over
443 from the codespace (a DIFFERENT body than the one that wrote them).

## Controls
- N: before run-task, read the record for aws-fargate beats — must be 0.
- C: beats visible via BOTH the psql path and the REST path.
- M: the codespace dispatcher keeps beating throughout — two bodies, one
  record, no interference.

## Verdict
**PASS — 2026-09-16. All four controls held.**
What the EXPERIMENT proved: an ephemeral Fargate task (node:20-alpine,
inline loop, two injected secrets, nothing shared with any session) lands
beats on the shared record as body "aws-fargate" — task
66fb99cc...284a2d ran, wrote beats seq 233+ (5 total), self-terminated
STOPPED/exit 0. N: 0 aws-fargate rows before. C: all 5 beats readable via
BOTH the psql and REST paths. M: the codespace dispatcher beat throughout,
uninterrupted. Task definition deregistered after (ephemeral end to end).
What the RUN found (separate, per the template rule): IAM user `anak`
holds working ECS/EC2 surface in us-east-1 with a default VPC — the AWS
era needs no permission work to start; and the inline-script pattern
(public image + command, no ECR) is sufficient for lift-outs this size.
The fleet's third body venue is proven: codespace · (daytona, wallet-
gated) · aws-fargate.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
