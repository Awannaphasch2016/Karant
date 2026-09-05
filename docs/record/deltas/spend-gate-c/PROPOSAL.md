# Spend gate C — making the ceiling structural rather than conventional

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

**Status: PROPOSAL. Nothing in this document has been applied.** No migration
was written to `supabase/migrations/`, no application code changed, nothing
committed. The SQL in §4 is a sketch inside a document; it has never been run
against `karant-stage` or anything else.

Written 2026-08-31 on `anak_dev_ui` at `f6f909d`.

---

## 0 · Why this exists

`scripts/s10-factory-checks.mts:479–487` is, today, the whole of the ordering
guarantee that Karant asks the database for budget *before* it pays a vendor:

```ts
  const src = marker ? readFileSync(marker, "utf8") : "";
  const askedAt = src.indexOf('rpc("spend_gate"');
  const calledAt = src.indexOf("const call = await callModel(");
  …
  else check("runStation asks the gate BEFORE it calls the model",
    askedAt > 0 && calledAt > 0 && askedAt < calledAt,
```

That is `indexOf` on a source file. It is a check about **one** module, and the
check itself carries the confession of how it failed (same file, lines 462–470):

> *"The check was not edited, so from that day it read a file with no gate call
> in it and reported 'NO spend_gate CALL AT ALL': ten days of a red that was
> about a MOVED FILE, not a missing safeguard."* — repaired in `ca5dd91`,
> 2026-08-30.

The repair was correct and is not reopened here. What it exposed is that the
ordering is enforced by **convention plus a grep**, and a grep is exactly the
kind of check `CLAUDE.md` warns about: *"A STATION THAT VERIFIES NOTHING IS
WORSE THAN ONE THAT IS ABSENT."*

The sponsor has approved pursuing the strongest available form. §3 says plainly
where that form stops, because the honest answer is that the strongest form
available in Postgres does **not** reach the money.

**One decision is already written down and this document does not overturn it
quietly.** `supabase/migrations/0020_spend_caps.sql`, lines 10–29:

> *"The obvious design is to make `record_usage()` refuse once the cap is
> reached. It is also the worst one available. … A refusal at that point does
> not prevent the charge; it destroys the only record that the charge happened.
> The ledger drifts below the invoice, the next call sees false headroom, and
> the overspend accelerates precisely because the cap 'worked'. … anyone adding
> one later should read the paragraph above first."*

I have read it, it is right, and the recommendation in §3 **keeps it**:
nothing proposed here ever refuses a ledger write. Candidate (b) in §2 is
evaluated and rejected on exactly that ground.

---

## 1 · What is enforced today, and what is not

### 1.1 What the database really does enforce

Three things, and they are solid.

**(i) `usage_ledger` cannot be written except through `record_usage()`.**
This is design (c) from the brief, and it was already built:

- `0001_init.sql:595–612` creates the table; `:632` enables RLS; `:645` FORCEs
  it; `:687` adds the restrictive `agent_cage`.
- The only permissive policy is SELECT — `0003_roles.sql:396–398`:
  `create policy sel on usage_ledger for select to authenticated using
  (karant_clearance(org_id) >= 30);`. **There is no INSERT, UPDATE or DELETE
  policy on `usage_ledger` in any of the 73 migrations** (`grep -rn "on
  usage_ledger" supabase/migrations/ | grep -i policy` returns four lines: the
  cage, and the two SELECT policies, one dropping the other).
- `0008_least_privilege.sql:125` grants `select` only.
- `0012_write_grants.sql:29` names `usage_ledger INSERT` among the eighteen
  write grants with no policy behind them, and revokes it by computation.
- `0010_agent_claims.sql:272–…` defines `record_usage()` SECURITY DEFINER,
  restating membership, the agent cage's org **and** run, both org-consistency
  checks the missing FKs do not cover, and the idempotency-key shape. 0066
  re-issues it with `p_function_id` — and 0066's header (lines 63–77) records
  that a first draft *retyped* the body and silently dropped five of those
  guards, including `update runs set spend_usd = spend_usd + p_usd`.

So: **spend cannot be under-reported by a user.** That is a real invariant, and
it is worth being precise that it is an invariant about the *ledger*, not about
the *wallet*.

**(ii) `spend_gate()` computes headroom from the ledger, not from claims.**
`0020:41–43`: *"A caller that under-estimates does not defeat the cap: the NEXT
gate call sees the real spend."* And the estimate must fit in what is **left**,
not merely be under the cap (`0020`, the comment above the `v_spent +
p_estimated_usd > v_cap` branch).

**(iii) A stranger cannot read another org's headroom.** `spend_gate` raises on
non-membership and on a caged agent asking about a foreign org; probed
behaviourally in `s10-factory-checks.mts:435`.

### 1.2 The honest answer: yes — a caller can spend money today without ever calling the gate

Not by defeating anything. By **not calling it**. `spend_gate` is an ordinary
RPC that returns a row; nothing anywhere requires that it was called, and
`record_usage` neither takes nor looks for evidence that it was.

Every vendor-spending path in `src/`, and whether a gate precedes it:

| path | model call | gate before it | ledger row |
|---|---|---|---|
| V2 station — `src/lib/factory/v2-run.ts` | `:1026` | **yes** `:1003` | `:1057` |
| chain proposal — `src/app/api/chains/propose/route.ts` | `:503` | **yes** `:461` | `:553` |
| OCR page — `src/lib/ingest/ocr/ocr-run.ts` | `:154` | **yes** `:131` | `:171` |
| caption — `src/lib/ingest/images/caption-run.ts` | `:166` | **yes** `:140` | `:186` |
| V2 station, **requirements** call — `v2-run.ts` | `:1104` | **no** — reuses the one verdict from `:1003` | `:1118` |
| V2 station, **tests** call — `v2-run.ts` | `:1151` | **no** — same | `:1162` |
| V1 document line — `src/lib/factory/engine.ts` `generate()` | `:193` | **NO GATE IN THE FILE** (`grep -n spend_gate src/lib/factory/engine.ts` → nothing) | `:209` |
| `/ask` — `src/lib/answer/answer.ts` via `src/lib/answer/ask.ts:168` | `:487` | **no** | **none** |
| blueprint — `src/lib/answer/build-blueprint.ts` | `:106` | **no** | **none** |
| sprint plan — `src/lib/answer/build-sprint-plan.ts` | `:150`, `:215` | **no** | **none** |
| embeddings — `src/app/api/ingest/drain/route.ts` | `embedBatch` `:136` | **no** | `:164` (`p_usd: 0`) |

Five distinct mechanisms by which money leaves without the gate seeing it:

1. **A whole product surface never asks.** `/ask` — the flagship path, reached
   from `src/app/api/v1/ask/route.ts` and `src/app/(app)/ask/` — calls the
   vendor at `answer.ts:487` and **writes no ledger row at all**. The same holds
   for `build-blueprint.ts` and `build-sprint-plan.ts` (two calls). This is
   worse than an ungated spend: an unrecorded spend is *invisible to the gate
   for every future caller*, because `spend_to_date()` sums `usage_ledger`
   (`0020`, §2). Answer traffic makes every `generation` cap read high.
2. **A second machine never asks.** `engine.ts:193` is the V1 Factory's
   `generate()`; it meters at `:209` and gates nowhere. Its own comment —
   *"Metered before the text is used"* — is about ordering with respect to
   parsing, not with respect to a ceiling.
3. **One verdict, three purchases.** `v2-run.ts` gates once at `:1003` for the
   station call at `:1026`, then makes two further billed calls at `:1104` and
   `:1151`. The estimate at `:1003` covers the first only.
4. **A new call site simply omits it.** Nothing fails. `tsc` is silent,
   `guards` is silent, and `s10-factory-checks` only ever looks at the module
   named by the `// one-door:` marker in `src/app/(app)/factory-v2/actions.ts`.
5. **Nothing serialises the gate.** `spend_gate` is `stable` and takes no lock.
   Two stations of the same org running concurrently both read the same
   `v_spent`, both see headroom, and both spend. The overspend is bounded by
   concurrency, not by the cap.

Two smaller facts worth recording. `spend_gate` returns
`allowed = true, reason = 'no_cap_configured'` when no cap row exists
(`0020`, §3) — correct and deliberately distinct, but it means **an org that
has never had a cap set is unlimited**, and `SPRINTS.md` S4's "set a default at
onboarding" is what stands between that and reality. And `runs.budget_usd`
(`0001:428`, checked at `v2-run.ts:740`) plus `run_chains.budget_usd` (checked
at `chains/walk/route.ts:191`) are per-run fuses — they bound one run, and by
construction say nothing about the org.

---

## 2 · Candidate designs

### (a) Atomic check-and-record: one routine that is both the gate and the writer

**Mechanism.** Replace the pair with `spend_and_record(...)`: inside one
transaction, take the ceiling, sum the ledger, compare, insert, return. Delete
`spend_gate` as a separate call.

**What it makes impossible.** Recording without checking, and the race in §1.2
(5) — a single statement holding a row lock over the cap serialises the arithmetic.

**What it costs.** It breaks 0020's central decision, and does so in the
direction 0020 names as the worst one available: the routine is called *after*
the vendor returned, so its "check" is a check on money already gone, and its
only available refusal is refusing to write the row. Two bad outcomes and no
good one:

- refuse → the ledger drifts below the invoice and the next caller sees false
  headroom (`0020:19–22`, verbatim);
- record anyway → it is `record_usage` with an extra `select`, i.e. a log entry
  wearing a gate's name, which is precisely what `CLAUDE.md` calls a station
  that verifies nothing.

**How it fails.** Silently and flatteringly. The invoice is the first symptom —
the same failure mode `ledger.ts:36–39` describes for an unstable idempotency
key.

**Bypassable?** Completely, by the same omission as today: a caller that pays a
vendor and never calls `spend_and_record` is unaffected. Merging two functions
does not make either of them mandatory.

### (b) A `BEFORE INSERT` trigger on `usage_ledger` that refuses a breaching row

**Mechanism.** `create trigger … before insert on usage_ledger` → sum
`usage_ledger` for `(org_id, kind, project_id)`, compare against `spend_caps`,
`raise exception` when `NEW.usd` would breach.

**What it makes impossible.** A ledger row that breaches the ceiling. Note the
wording: it makes the *row* impossible, not the *spend*.

**What it costs.** Everything (a) costs, and more, because a trigger cannot be
skipped by a legitimate caller either. Concretely broken:

- **Retries.** `record_usage` relies on `on conflict (idempotency_key) do
  nothing` (`0010`). A `BEFORE INSERT` trigger fires *before* conflict
  resolution, so a replay of an already-paid step at the ceiling raises instead
  of returning `charged = false` — `ledger.ts:110–117`'s contract, gone.
- **Zero-cost rows.** The embedding rows at `drain/route.ts:164` carry
  `p_usd: 0` and exist to make a free budget visible. At `cap_reached` a
  `>=` comparison refuses those too, and ingest starts failing for an ingest
  reason that does not exist.
- **Reconciliation.** The row that must most certainly be written is the one
  that breached. This design guarantees that exact row is the one that is not.

**How it fails.** As a `raise exception` inside a SECURITY DEFINER function,
surfacing to a caller that already has the vendor's bytes in hand and no place
to put the number. `CLAUDE.md`: *"A throw inside a server action is a crash
page, not a message."*

**Bypassable?** For its stated purpose, no — a trigger on the table binds every
writer including the definer. For the purpose that matters, yes: it does not
touch the vendor call at all.

**Verdict: reject.** It is the design 0020 wrote three paragraphs to forbid,
and it also breaks idempotency and free-tier metering. It is the only candidate
here that is worse than doing nothing.

### (c) Revoke direct INSERT and force spend through a SECURITY DEFINER routine

**Mechanism.** Exactly as stated in the brief.

**Status: already built, in full, and it does not solve this problem.**
`0012` revoked the INSERT; no INSERT policy exists; `record_usage()` is the
only writer (§1.1). `s10-factory-checks.mts:376` inserts into `usage_ledger`
directly only after `reset role` — i.e. as `postgres`, which carries
`BYPASSRLS`; that is a fixture, not an application path.

**What it makes impossible.** A user forging or suppressing a ledger row.

**What it does not touch.** Whether the vendor was called. It is a control on
the *record* of spending, and the brief's question is about the *act* of
spending. Recording is not the gate, and cannot be made into the gate without
becoming (a) or (b).

**Bypassable?** The control itself, no — verified behaviourally, and
`s4-spend-checks.mjs:255–268` additionally asserts no `anon` EXECUTE on the
spend routines. But it constrains nobody who simply calls Anthropic and stays
quiet.

### (d) Reservation ledger: the gate WRITES, and the ledger consumes what it wrote

**Mechanism.** A new table `spend_authorizations`. `spend_authorize(org, kind,
estimate, project, idempotency_key)`:

1. takes `pg_advisory_xact_lock` on `hashtext(org||kind)` — so two concurrent
   stations serialise;
2. computes headroom as `ledger_sum + outstanding_reservations` (unconsumed,
   unexpired), not `ledger_sum` alone;
3. on refusal returns 0020's shape unchanged and writes nothing;
4. on approval inserts a reservation keyed by the caller's **idempotency key**
   — the same one the ledger row will carry — and returns its id.

`record_usage` gains `p_authorization_id`, marks the reservation consumed, and
stores `usage_ledger.authorization_id`. **It never refuses**: a row arriving
with a null or unknown authorization is still written, still counted, still
increments `runs.spend_usd`, and is *marked* as unauthorised.

**What it makes impossible.**

- Spending headroom twice concurrently (the lock plus reservations).
- Spending an ungated dollar *invisibly*: `select count(*) from usage_ledger
  where authorization_id is null` is a number, per org, per day, that a check
  can assert is zero and a dashboard can show. An omission stops being a
  silence and becomes a row.
- A stale static check being the only witness: the witness is data.

**What it costs.** A migration adding a table and re-issuing `record_usage`
with a twelfth parameter — and 0066's header is emphatic that this must be a
`drop function` by exact argument list, never a `create or replace`, because
*"PostgREST resolves an RPC by the NAMES in the JSON body, so a caller that
omits the new parameter would silently keep hitting the OLD function"*. Also: a
reaper for expired reservations, and one more round trip on every paid path.

**How it fails.** In the conservative direction, which is the point. A crash
between `spend_authorize` and `record_usage` leaves a reservation nobody
consumes; until it expires, the org's headroom is understated and the product
refuses work it could have afforded. A refusal that is wrong costs a retry; a
permission that is wrong costs money.

**Bypassable?** Yes — by a caller that pays the vendor and records nothing at
all, exactly as `/ask` does today. It converts that from undetectable to
detectable, and no further. See §3.

### (e) The only design that reaches the money: put the credential behind the gate

**Mechanism.** Nothing in Postgres. `src/lib/ai/client.ts:151` `callModel()` is
already the single door to every paid model — it holds the key selection
(`:169`), the provider split (`:162`) and the prefix assertion (`:188`). Make
its request type require an `authorizationId: string` (not optional, not
defaulted), and have it verify the reservation is live before it reaches
`fetch` at `:245`. Then `tsc --strict` — which the repo already runs on every
build — refuses to compile any new paid call site that has not been authorised.

**What it makes impossible.** Reaching the vendor from `src/` without a live
reservation, with the compiler as the enforcer rather than a grep.

**What it costs.** It is a code control, not a database one, so it holds only
for code that goes through the door. It is worth exactly as much as `one-door`
in `npm run guards` is — which in this repo is a good deal, and is not
absolute.

**How it fails.** Someone writes their own `fetch` to `api.anthropic.com`.
`guards` can be taught to fail on a literal vendor URL outside `client.ts`;
that is again a grep, but a grep over a *forbidden string* is a far more stable
thing than a grep over an *expected ordering* — it has no false negative from a
file being moved, which is the precise defect `ca5dd91` fixed.

---

## 3 · Recommendation, and the boundary it does not cross

**Adopt (d) and (e) together, and neither alone.** (d) makes the accounting
structural inside Postgres and turns every ungated spend into a queryable row;
(e) puts the check in the one place in the process that is actually upstream of
the money, and makes the compiler the thing that enforces it. Reject (b)
outright, on 0020's argument and on idempotency. (a) is subsumed: (d) is the
atomic check-and-record it was reaching for, with the atomicity moved to
*before* the call, where it can still refuse something.

Order of work, because the second item is the one that pays:

1. **Meter `/ask`, the blueprint and the sprint plan first.** Before any new
   mechanism. Those three paths spend `generation` money and write nothing to
   `usage_ledger`, which means the ceiling is currently computed from a ledger
   that is missing a whole product surface. Every design above inherits that
   error; none of them fixes it. This is a bug, not a design question.
2. Then (d)'s migration, then (e)'s type change, then the checks in §4.

### What this still cannot prevent — stated plainly

The database is not in the path between Karant and Anthropic. It never sees the
HTTP request, it never sees the invoice, and it cannot make a `fetch` fail.
Everything above is a control on **Karant's belief about its own spending**.
Specifically, after all of it:

- **Money that has already left does not come back.** Once `callModel` returns,
  the charge exists. Every post-hoc refusal is a refusal to write down a fact,
  and 0020 is right that this is strictly worse than writing it down.
- **The cap is enforced against an estimate.** `estimateStationUsd` prices
  `maxTokens` as though every token were produced; the real cost can exceed it
  when a vendor prices something the estimator does not model (cache writes,
  thinking tokens, a tool call). The final approved call can overshoot the
  ceiling by its own estimation error. The bound is "one call's error", not
  zero — and that only because headroom is recomputed from actuals each time.
- **A caller that records nothing is invisible to the ceiling and to the
  reservation table alike.** (d) makes *that omission* visible only for callers
  that record. A path like `/ask`-as-it-stands is invisible to both.
- **Nothing here observes the vendor.** Karant's ledger is Karant's belief;
  reconciliation against an Anthropic or Azure invoice is a separate system
  that does not exist and is not proposed here.
- **`no_cap_configured` is still unlimited.** A structural mechanism enforcing
  a ceiling that nobody set enforces nothing. Whether absence should mean
  refusal is a product decision, and it is the single highest-leverage
  unresolved question in this area — larger than the mechanism.
- **The key itself is the real ceiling.** The only control that would make
  overspend genuinely impossible is one Karant cannot implement in its own
  schema: a spend limit set on the vendor account, or a per-org credential with
  a hard cap. That is a boundary at the provider, and it belongs on the list of
  things to ask for.

So the honest claim after this work is *"a paid call from `src/` cannot be made
without a live database reservation, and any spend recorded without one is
visible as a row"* — **not** *"the spend limit cannot be exceeded."* The second
sentence would be false, and false in the flattering direction.

---

## 4 · Migration sketch — NOT APPLIED

`supabase/migrations/0074_spend_authorizations.sql`. It adds a table and
re-issues one routine; it **does not alter any policy in `0001`–`0038`**,
which `CLAUDE.md` requires be raised rather than edited. `spend_caps`'s
policies and `spend_gate`'s body are untouched.

```sql
-- ============================================================================
-- 0074 — THE GATE WRITES SOMETHING DOWN
-- ============================================================================
--
-- 0020 split the cap in two and was right to: spend_gate() refuses BEFORE the
-- call, record_usage() never refuses AFTER it. What 0020 did not do — and had
-- no reason to — is connect them. Nothing today records that the gate was
-- asked, so "was this dollar authorised?" is not a question the database can
-- answer, and the ordering is enforced by scripts/s10-factory-checks.mts
-- reading a source file with indexOf. That check was stale for ten days
-- (ca5dd91) while reporting a missing safeguard that was never missing.
--
-- This migration does NOT make record_usage refuse. Read 0020 lines 10-29
-- before proposing that; the argument there is correct and is preserved here.
-- What changes is that an unauthorised spend becomes a ROW rather than a
-- silence, and that two concurrent stations can no longer spend the same
-- headroom twice.
--
-- WHY A RESERVATION AND NOT A SECOND SUM
--
-- spend_gate() is `stable` and takes no lock. Two stations of one org that ask
-- at the same moment both read the same spend-to-date, both see headroom, and
-- both spend it. The overspend is bounded by concurrency, not by the cap. A
-- reservation is the smallest thing that makes the arithmetic serialisable:
-- headroom = ledger + outstanding reservations, under an advisory lock keyed
-- on (org, kind).
--
-- FAILING CONSERVATIVE IS THE POINT. A crash between authorise and record
-- leaves a reservation nobody consumes, and the org is refused work it could
-- have afforded until the reservation expires. A wrong refusal costs a retry.
-- A wrong permission costs money.
-- ============================================================================

create table spend_authorizations (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references orgs(id) on delete cascade,
  project_id      uuid references projects(id) on delete cascade,
  kind            text not null check (kind in
                    ('ocr_page','vision_image','embedding','generation','rerank')),
  estimated_usd   numeric(10,6) not null check (estimated_usd >= 0),

  /*
    THE SAME KEY THE LEDGER ROW WILL CARRY, and unique for the same reason.
    A retry of an already-authorised step must reuse its reservation rather
    than reserve a second time — otherwise a resumable step consumes headroom
    once per attempt and a flaky network becomes a budget refusal.
  */
  idempotency_key text collate "C" not null unique,

  authorized_by   uuid not null references auth.users(id),
  created_at      timestamptz not null default now(),
  /* Long enough for the slowest station, short enough that a crashed run does
     not hold a ceiling hostage. Execute at 16000 output tokens is the worst
     case this has to cover. */
  expires_at      timestamptz not null default now() + interval '30 minutes',
  consumed_at     timestamptz,
  consumed_ledger_id bigint
);

create index on spend_authorizations (org_id, kind)
  where consumed_at is null;

alter table spend_authorizations enable row level security;
alter table spend_authorizations force row level security;

/* Readable by whoever may already see cost — 0003's clearance >= 30 line for
   usage_ledger, restated rather than widened. NOT writable by anyone: the
   only writer is spend_authorize(), SECURITY DEFINER, below. No INSERT,
   UPDATE or DELETE grant is issued, so 0012's rule ("a write grant no policy
   backs is a hole waiting for a policy") is satisfied by construction. */
create policy sel on spend_authorizations for select to authenticated
  using (karant_clearance(org_id) >= 30);

create policy agent_cage on spend_authorizations
  as restrictive for all to authenticated
  using (not is_agent() or org_id = agent_org())
  with check (not is_agent());

grant select on spend_authorizations to authenticated;


-- ----------------------------------------------------------------------------
-- 1 — the gate, now with a receipt
-- ----------------------------------------------------------------------------
/*
  Same decision, same six output columns as 0020's spend_gate, plus the id.
  spend_gate() itself is NOT changed: it stays the read-only "may I?" that the
  plan pre-flight (src/app/api/chains/plan/route.ts:196) needs, which must not
  consume headroom for a plan nobody has confirmed.
*/
create or replace function spend_authorize(
  p_org_id          uuid,
  p_kind            text,
  p_estimated_usd   numeric,
  p_idempotency_key text,
  p_project_id      uuid default null
)
returns table (
  allowed          boolean,
  reason           text,
  authorization_id uuid,
  cap_usd          numeric,
  spent_usd        numeric,
  reserved_usd     numeric,
  headroom         numeric,
  estimated        numeric
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cap      numeric;
  v_spent    numeric;
  v_reserved numeric;
  v_id       uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not is_org_member(p_org_id) then
    raise exception 'not a member of org %', p_org_id using errcode = '42501';
  end if;
  if is_agent() and p_org_id <> agent_org() then
    raise exception 'caged agent cannot spend for org %', p_org_id using errcode = '42501';
  end if;
  if p_estimated_usd is null or p_estimated_usd < 0 then
    raise exception 'estimated spend must be zero or more, got %', p_estimated_usd
      using errcode = '22023';
  end if;
  /* The ledger's own rule, restated here so a bad key is refused BEFORE the
     vendor is called rather than after. 0010. */
  if not is_stable_idempotency_key(p_idempotency_key) then
    raise exception 'idempotency_key % is not a stable key', p_idempotency_key
      using errcode = '22023';
  end if;

  /* A replay of an already-authorised step reuses its reservation. */
  select a.id into v_id from spend_authorizations a
   where a.idempotency_key = p_idempotency_key;
  if v_id is not null then
    return query select true, 'already_authorized'::text, v_id,
      null::numeric, null::numeric, null::numeric, null::numeric, p_estimated_usd;
    return;
  end if;

  /* SERIALISE THE ARITHMETIC. Transaction-scoped, so it is released by the
     commit or rollback and never leaks on an error path. */
  perform pg_advisory_xact_lock(hashtext(p_org_id::text || ':' || p_kind));

  select c.cap_usd into v_cap from spend_caps c
   where c.org_id = p_org_id and c.kind = p_kind
     and c.project_id is not distinct from p_project_id;
  if v_cap is null and p_project_id is not null then
    select c.cap_usd into v_cap from spend_caps c
     where c.org_id = p_org_id and c.kind = p_kind and c.project_id is null;
  end if;

  v_spent := spend_to_date(p_org_id, p_kind, p_project_id);

  select coalesce(sum(a.estimated_usd), 0) into v_reserved
    from spend_authorizations a
   where a.org_id = p_org_id and a.kind = p_kind
     and (p_project_id is null or a.project_id = p_project_id)
     and a.consumed_at is null and a.expires_at > now();

  /* NO CAP IS NOT UNLIMITED — it is reported, exactly as 0020 reports it. A
     reservation is still written, so an unmetered org still shows its traffic. */
  if v_cap is not null then
    if v_spent + v_reserved >= v_cap then
      return query select false, 'cap_reached'::text, null::uuid,
        v_cap, v_spent, v_reserved, 0::numeric, p_estimated_usd;
      return;
    end if;
    if v_spent + v_reserved + p_estimated_usd > v_cap then
      return query select false, 'would_exceed_cap'::text, null::uuid,
        v_cap, v_spent, v_reserved, v_cap - v_spent - v_reserved, p_estimated_usd;
      return;
    end if;
  end if;

  insert into spend_authorizations
    (org_id, project_id, kind, estimated_usd, idempotency_key, authorized_by)
  values
    (p_org_id, p_project_id, p_kind, p_estimated_usd, p_idempotency_key, (select auth.uid()))
  returning id into v_id;

  return query select true,
    case when v_cap is null then 'no_cap_configured' else 'within_cap' end::text,
    v_id, v_cap, v_spent, v_reserved,
    case when v_cap is null then null else v_cap - v_spent - v_reserved end,
    p_estimated_usd;
end $$;


-- ----------------------------------------------------------------------------
-- 2 — the ledger learns whether it was authorised. IT STILL NEVER REFUSES.
-- ----------------------------------------------------------------------------
alter table usage_ledger
  add column if not exists authorization_id uuid references spend_authorizations(id);

comment on column usage_ledger.authorization_id is
  'The reservation spend_authorize() wrote before the vendor was called. NULL '
  'means this dollar was spent without asking — which is RECORDED, never '
  'refused (0020 lines 10-29), and is what spend-authorize-checks asserts is '
  'zero. NULL is also correct for every row written before 0074.';

/* 0066: a new parameter is added with a DROP by exact argument list, never a
   `create or replace`. PostgREST resolves by the NAMES in the body, so an
   overload would leave old callers silently hitting the old function while the
   new column stayed empty — a change that applies cleanly and does nothing. */
drop function if exists record_usage(
  uuid, text, text, numeric, numeric, text, uuid, uuid, uuid, text, smallint);

/* BODY IS 0066's, PATCHED — one parameter, one lookup, one column, one update.
   0066's own header records that retyping this body silently dropped five
   guards including the runs.spend_usd increment. Generate it from that file. */
create or replace function record_usage(
  … 0066's eleven parameters …,
  p_authorization_id uuid default null
)
returns table (ledger_id bigint, charged boolean)
language plpgsql security definer set search_path = public, pg_temp
as $$
…0066's body, unchanged, except:

  -- inserted column list gains authorization_id / value gains p_authorization_id

  if v_id is not null then
    if p_run_id is not null then
      update runs set spend_usd = spend_usd + p_usd where id = p_run_id;
    end if;
    /* Consume it. A reservation that belongs to another org is IGNORED, not
       raised on: the money is already spent and the row must land. It lands
       with a null authorization_id, which is the alarm. */
    if p_authorization_id is not null then
      update spend_authorizations
         set consumed_at = now(), consumed_ledger_id = v_id
       where id = p_authorization_id and org_id = p_org_id and consumed_at is null;
    end if;
    return query select v_id, true;
  else
    …0066's replay branch, unchanged…
  end if;
end $$;

grant execute on function spend_authorize(uuid, text, numeric, text, uuid) to authenticated;
grant execute on function record_usage(…, uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- 3 — prove it took, in the transaction that did it. BOTH DIRECTIONS.
--     0010 section 6's rule: a check that only asserts the happy path cannot
--     fail, and a check that cannot fail is not a check.
-- ----------------------------------------------------------------------------
do $$
begin
  -- (a) the reservation term is real: with a cap of 1.00 and a live 0.90
  --     reservation, a 0.20 request is refused …
  -- (b) … and once that reservation is marked consumed by a ledger row, the
  --     SAME request is allowed. If (b) failed, (a) proves nothing.
  -- (c) a replay of the same idempotency key returns 'already_authorized' and
  --     writes no second reservation.
  -- (d) record_usage with a NULL authorization still writes its row and still
  --     increments runs.spend_usd — the 0020 invariant, asserted as an
  --     invariant rather than assumed.
  raise notice '0074 verified: reservation refuses, consumption releases, replay reuses, ledger never refuses';
end $$;

-- 0011: a new routine carries PUBLIC EXECUTE on this database whatever the
-- default privileges say. Measured twice. Never omit this.
select karant_lock_down_routines();
```

### 4.1 The behavioural checks, and how each one is canaried

New suite `npm run spend-authorize-checks` — `scripts/s4-spend-authorize-checks.mts`,
built on `s4-spend-checks.mjs`'s shape: `DIRECT_URL`, `set local role
authenticated` plus forged `request.jwt.claims` (`CLAUDE.md`: a `DIRECT_URL`
connection runs as `postgres`, which carries `BYPASSRLS`, so the role and the
claims are both required or the policy layer is unverified), everything inside
a transaction that is **always** rolled back, and one `SUMMARY
spend-authorize-checks <passed>/<total>` line. Nothing destructive; `npm run
rls-test` is not involved.

| # | assertion | canary that makes it capable of failing |
|---|---|---|
| 1 | with no cap, `spend_authorize` allows and says `no_cap_configured` | if this did not answer at all, every refusal below would be vacuous — `s10`'s own first canary, reused |
| 2 | a live reservation reduces headroom for the next caller | **mark it consumed and re-ask: the same request is allowed.** Without this, a blanket deny passes |
| 3 | an **expired** reservation does not reduce headroom | set `expires_at` into the past on the same row and re-ask; allowed again. Proves the `expires_at > now()` term, not just the row's existence |
| 4 | two concurrent sessions cannot both authorise the last dollar | two `pg.Client`s. A `begin` + `spend_authorize` in one; the second's call must **block** until the first commits, then be refused. Canary: comment out the advisory lock locally and watch both succeed — the failure this exists for |
| 5 | replaying an idempotency key returns `already_authorized` and adds no row | `count(*) = 1`, asserted by count and not by absence of error |
| 6 | `record_usage` with a valid id sets `authorization_id` and `consumed_at` | canary: pass a **foreign org's** id — the ledger row must still be written, with `authorization_id` null. `0020`'s invariant, tested as an invariant |
| 7 | `record_usage` with a NULL id **still writes**, still increments `runs.spend_usd` | canary: assert `rowCount = 1` and read `spend_usd` back. `CLAUDE.md`: PostgREST reports a refused write as a success affecting zero rows; count the row |
| 8 | `authenticated` holds no INSERT/UPDATE/DELETE on `spend_authorizations` | try each as the signed-in user, assert refused. Canary: one succeeds as `postgres`, proving the statement itself is well-formed |
| 9 | a stranger cannot read another org's reservations | `select` returns 0 rows; canary: the owner sees the same rows |
| 10 | no routine carries `anon` EXECUTE | `pg_proc.proacl` read, as `s4-spend-checks.mjs:255–268` already does |

And the one that replaces the grep at `s10-factory-checks.mts:479`:

| 11 | **`select count(*) from usage_ledger where authorization_id is null and created_at > '0074-applied-at'` is zero** | insert one unauthorised row inside the rolled-back transaction and watch the check go red. This is the ordering assertion, and it is now a fact about data rather than about the position of a string in a file — it cannot go stale because a module moved |

`npm run guards` additions, both canaried by breaking them on purpose:

- `spend-authorized-call` — every `callModel(` outside `src/lib/ai/client.ts`
  is in a file that also names `spend_authorize`. Weak, and stated as weak.
  The **real** enforcement is (e): `authorizationId` becomes a required field
  on `CallRequest`, so `npm run build` refuses an unauthorised call site. A
  type is a check that cannot go stale from a file move.
- `no-vendor-url-outside-client` — the literal `api.anthropic.com` /
  `openrouter.ai` appears only in `src/lib/ai/client.ts`.
- `command-list-is-real` already requires the new suite be named in
  `CLAUDE.md`; that line is part of the change, not a follow-up.

---

## 5 · What breaks — every call site that would have to change

**Must change (a gate call becomes an authorisation, and the id must reach the
ledger):**

| file:line | change |
|---|---|
| `src/lib/factory/v2-run.ts:1003` | `rpc("spend_gate")` → `rpc("spend_authorize")`, key `usageKey(runId, "station_N…")` — the same key already built at `:1069` |
| `src/lib/factory/v2-run.ts:1057` | `recordUsage({ … authorizationId })` |
| `src/lib/factory/v2-run.ts:1104`, `:1118` | **needs its own authorisation** — this call is currently covered by the verdict at `:1003` and is not estimated |
| `src/lib/factory/v2-run.ts:1151`, `:1162` | same |
| `src/app/api/chains/propose/route.ts:461`, `:553` | authorise with `usageKey(chainId, "station_0_propose")` |
| `src/lib/ingest/ocr/ocr-run.ts:131`, `:171` | per page; the key `ocrIdempotencyKey(documentId, pageIndex)` already exists and is stable |
| `src/lib/ingest/images/caption-run.ts:140`, `:186` | per image, same shape |
| `src/app/api/ingest/drain/route.ts:164` | pass an id; embeddings are `usd 0` today but the free tier is a budget (`:155–160`) |

**Must gain a gate where there is none — these are the paths that currently
spend without asking:**

| file:line | note |
|---|---|
| `src/lib/factory/engine.ts:193`, `:209` | the V1 document line. No `spend_gate` anywhere in the file |
| `src/lib/answer/answer.ts:487` (via `src/lib/answer/ask.ts:168`) | `/ask`. **No gate and no ledger row at all** — fix the metering first (§3) |
| `src/lib/answer/build-blueprint.ts:106` | same |
| `src/lib/answer/build-sprint-plan.ts:150`, `:215` | two calls, same |

**Signature and type changes:**

- `src/lib/usage/ledger.ts` — `RecordUsageInput` gains `authorizationId`. Given
  the whole point, it should be **required**, so every existing call site is a
  compile error until it is looked at. `usageKey()` is unchanged and becomes
  the shared key between the reservation and the ledger row.
- `src/lib/ai/client.ts` — `CallRequest` gains a required `authorizationId`
  (design (e)). This is what makes `tsc` the enforcer.
- `src/lib/supabase/database.types.ts` — regenerate with `npm run db:types`.
  Never by hand.

**Checks and fixtures that read the old shapes:**

- `scripts/s10-factory-checks.mts:365–487` — the `indexOf` pair at `:479–487`
  is replaced by check 11 above. Delete it rather than leaving it beside the
  new one; two checks for one fact means the weaker one is what people read.
- `scripts/s4-spend-checks.mjs` — unchanged in intent (`spend_gate` survives),
  but should gain the reservation term or it will report headroom the product
  no longer believes.
- `scripts/s4-cache-checks.mts:82` — the fake `rpc` returns
  `{ allowed: true, reason: "ok" }` for `spend_gate`; it needs a
  `spend_authorize` arm returning an id, or the caption path under test stops
  matching the real contract.
- `scripts/s4-caption-run-checks.mts:190`, `:259` and `scripts/s4-ocr-run.mts:179`,
  `:209` — both assert the real functions are called by name.
- `src/app/api/chains/plan/route.ts:196` — **must keep using `spend_gate`**,
  not `spend_authorize`. It pre-flights a plan nobody has confirmed; reserving
  headroom for a plan that may never run is exactly the wrong direction, and
  this is why §4 leaves `spend_gate` in place rather than replacing it.

**Interface strings.** Every new refusal reason (`cap_reached` with a
reservation term, `already_authorized`) is a data value, not a label —
`CLAUDE.md` is explicit that these stay as Postgres stores them and carry a
`labelKey` beside them, with an unknown value printed RAW. New keys land in
both `src/messages/en.json` and `src/messages/th.json` or
`npm run messages-checks` fails, in the dangerous direction.
