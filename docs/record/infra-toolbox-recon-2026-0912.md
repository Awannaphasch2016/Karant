# Infrastructure toolbox recon — build vs rent, scored against the invariants
2026-09-12 · ordered by Anak ("recon pull on toolbox... e.g. trigger.dev for the
11 steps") · scored against the ten record invariants plus 11 (durable
indefinite human pause) and 12 (self-host / PDPA residency).

## The verdict in three lines
- **Sequenced log → BUILD.** Postgres, which we already own. Every broker
  surveyed (Kafka/Redpanda, Kurrent, NATS, Convex) is a DOWNGRADE on more
  invariants than it upgrades. New-vendor spend justified: zero.
- **Durable pause → RENT.** The one place buying is clearly right; writing
  crash-safe resumption/retry/timer/replay is months of work in a commoditised
  category with open-source options that satisfy invariant 12.
- **Identity → BUILD, trivially.** A `bodies` table + per-body key in Doppler.
  SPIFFE/SPIRE is disproportionate below ~50 bodies and degrades exactly where
  our bodies live (not Kubernetes).

## THE TRAP — and it is the one Anak's "wrong property" warning predicted
`bigserial` IS NOT LANDING ORDER. `nextval()` is drawn BEFORE commit and is
never rolled back, so two transactions can commit in the opposite order to
their sequence draw. A reader tailing `WHERE seq > last_seen` can PERMANENTLY
SKIP a row that drew a lower seq but committed later — and when it sees a gap
it cannot distinguish rolled-back from in-flight from lost. That ambiguity is
invariant 7 (completeness detectable) failing silently. Naive Postgres fails
3 and 7.
Two small fixes, either turns both to ✓:
- SERIALISED SEQUENCER — assign seq inside a SECURITY DEFINER insert function
  guarded by pg_advisory_xact_lock, so seq order ≡ commit order, gapless.
  Writers serialise; at <20 bodies that is free.
- WATERMARK READER — bigserial + pg_current_xact_id(), expose only rows below
  the xmin horizon of pg_current_snapshot(). No write contention, lagging reads.
Nothing else surveyed gives a truly GLOBAL landing order without the same
tradeoff: Kafka reaches it only by collapsing to one partition — the same
serialisation, with a cluster attached.

## Where Postgres is uniquely strong, and no broker can match it
Invariant 5 (origin-identified): `landed_by` as a column DEFAULT of auth.uid(),
with column-level GRANTs excluding landed_by from INSERT and an RLS WITH CHECK.
THE STAMP IS APPLIED BY THE DATABASE AND THE CALLER CANNOT FORGE IT. Every
message broker in the survey takes the producer's word.
Also: client-minted id gives UNCONDITIONAL idempotence (NATS dedup is a sliding
window, default 2 min); a returning COMMIT is the strongest reach-honesty
signal available anywhere.

## Builds, not failures
- 9 tamper-evident: BEFORE INSERT trigger, hash = sha256(prev_hash || canonical
  payload), head anchored outside the DB. Honest ceiling: NO candidate is
  tamper-evident against its own administrator — Kafka, Kurrent and NATS are
  all rewritable by whoever holds the disks. Achievable bar is tamper-evident
  to non-admins + external anchor, and Postgres reaches it as well as anything.
- 10 credential-free read: seal segments, mirror to R2 as signed JSONL +
  manifest carrying the head hash. THIS IS THE PIECE THAT RETIRES GIT AS THE
  TRANSPORT, and it doubles as the anchor for 9.

## Durable pause — the shortlist
| tool | indefinite human signal | self-host | licence | note |
|---|---|---|---|---|
| DBOS Transact (TS) | recv/setEvent; state in OUR Postgres | it is a LIBRARY — no new infra | OSS (verify SPDX) | best residency story by construction; smallest/least battle-tested |
| Trigger.dev v4 | wait.forToken() — purpose-built for approval, suspended runs not billed | yes | Apache 2.0 | best TS/Next DX in the survey; self-host materially heavier than its cloud |
| Inngest | step.waitForEvent(), "waits at zero cost" | yes, since 1.0 | OSS | 2026 Pro price unconfirmed |
| Temporal | Signals; canonical HITL | yes (MIT) but distributed + Cassandra/PG | MIT | determinism sandbox is a real tax |
| Restate | awakeables | yes | BSL — no competing managed service | embedding in a self-hosted product is a lawyer question |

## THE RULE THAT MUST SURVIVE WHATEVER WE PICK
NEVER LET THE ORCHESTRATOR OWN GATE STATE. The gate is a Postgres row under
RLS that an agent cannot open (0047). The engine may only WAIT ON it and
RESUME FROM it. If the engine's paused-run record becomes the gate, RLS stops
being the enforcement and our strongest security claim evaporates — which is
also the claim we intend to sell.

## Would be a mistake to adopt
- Kafka/Redpanda — ops weight for a problem we do not have; zero invariants
  gained, several lost.
- Convex — a second system of record, mutable document store, FSL + $2,500
  enterprise minimum against a stack we already own.
- n8n — Sustainable Use License is fair-code, NOT OSI: you may not resell or
  charge for access. That COLLIDES DIRECTLY with the consulting wedge (embed +
  self-host in a client's environment).
- SPIFFE/SPIRE — server, agents, attestors and a registry to name <20 bodies,
  most not on Kubernetes, which is where SPIRE degrades.
- AWS Step Functions and Cloudflare Workflows — both fail invariant 12 flatly.
  Neither can go in a Thai bank's rack, so neither can carry the capability we
  sell. (Cloudflare waitForEvent default timeout 24h; extension unconfirmed.)

## Highest-value spike, before any commitment
DBOS TS: is an indefinite (days) pause on an external signal a FIRST-CLASS
supported pattern, or something you assemble? That is exactly the invariant-11
claim that must not be taken on trust.

## Flagged unverified
Cloudflare waitForEvent max timeout · Inngest 2026 Pro price · Hatchet Team
tier · Inngest/DBOS exact SPDX identifiers · Restate BSL practical effect for
embedded self-hosted resale · Kurrent License v1 commercial terms.
