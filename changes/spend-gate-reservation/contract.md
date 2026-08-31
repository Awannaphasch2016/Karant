# Change · spend-gate-reservation

```
⚠ AI draft · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

Branch: `change/spend-gate-reservation`, off `anak_dev_ui`.
Driving issue: **Nordize/karant#93**.
Design: `docs/record/deltas/spend-gate-c/PROPOSAL.md` §3 — candidates **(d)** and
**(e)** adopted together, **(b)** rejected, **(a)** subsumed.

---

## 1 · Intent

From #93, verbatim:

> **Three answer-side paths call a paid model with no spend gate and no ledger
> row.** … `src/lib/answer/answer.ts` — the `/ask` path · `src/lib/answer/build-blueprint.ts`
> · `src/lib/answer/build-sprint-plan.ts`

> **The consequence is worse than the omission.** `spend_gate` computes headroom
> by SUMMING `usage_ledger` (`0020` §2). Missing rows do not merely under-count:
> they make every org's `generation` cap read **HIGH for every other caller,
> permanently**. The cap errs in the permissive direction and nothing surfaces it.

and its two smaller findings:

> `spend_gate` is `stable` and takes no lock, so two concurrent stations of one
> org read the same spend-to-date and both spend it.

> `src/lib/factory/v2-run.ts` makes three billed calls (`:1026`, `:1104`,
> `:1151`) under a single verdict obtained at `:1003` — consulted once, spent
> three times.

#93 offered two closures and this Change takes the **structural** one:

> *Structural:* the reservation design in the proposal — `spend_authorize()`
> under an advisory lock writes a reservation keyed by the ledger row's
> idempotency key; `record_usage` consumes it; `authorizationId` becomes a
> REQUIRED field on `CallRequest` so `tsc` refuses an unauthorised call site.
> The check stops being a grep for ordering and becomes a data fact:
> `count(*) where authorization_id is null` must be zero.

The ceiling #93 states is reproduced unchanged in §5 and is not softened
anywhere in this Change.

---

## 2 · Delta record

**Database — one migration, applied to `karant-stage` only.**

| file | what |
|---|---|
| `supabase/migrations/0074_spend_authorizations.sql` | `spend_authorizations` table (RLS enabled + forced, SELECT at clearance ≥ 30, restrictive `agent_cage`, **no write policy and no write grant**) · `spend_authorize()` SECURITY DEFINER under `pg_advisory_xact_lock(hashtext(org‖':'‖kind))` · `usage_ledger.authorization_id` + partial index on the unauthorised-paid rows · `record_usage()` re-issued with `p_authorization_id`, the eleven-argument form DROPPED first (0066's rule) · a structure-only `do $$` block · `karant_lock_down_routines()` and the grants after it |

`spend_gate()` is **untouched** and still exists — `chains/plan/route.ts`
pre-flights a plan nobody has confirmed and must not consume headroom for it.
**No policy in `0001`–`0038` was altered.**

**Application — the compiler becomes the enforcer.**

| file | what |
|---|---|
| `src/lib/usage/authorize.ts` | NEW. `SpendAuthorization` — a branded uuid the type system will not let you write down · `spendAuthorize()` · `authorizeGeneration()` (estimate + authorise + key, one call) · `requestScopedUsageKey()`, the named exception for a step that persists nothing |
| `src/lib/usage/key.ts` | NEW. `usageKey` and `UsageKind` lifted out of `ledger.ts`, which carries `import "server-only"` — four check suites load `authorize.ts` under plain node. `ledger.ts` re-exports both; no caller changed |
| `src/lib/ai/client.ts` | `CallRequest.authorizationId: SpendAuthorization \| null` — **required, no default**. This is what makes `npm run build` refuse an unauthorised paid call site |
| `src/lib/usage/ledger.ts` | `RecordUsageInput.authorizationId` — **required**; passes `p_authorization_id` |

**Call sites — every one, and what changed.** The type change produced 16
compile errors in 9 files; each was read rather than silenced.

| file:line (before) | change |
|---|---|
| `src/lib/answer/answer.ts:487` | **had NO gate and NO ledger row.** Now: estimate → `spendAuthorize` → call → `record_usage` with the id. Metered immediately after the call, *before* the branch into `silent`/`answered`, because a silent refusal costs money too and neither state carries a cost field |
| `src/lib/answer/ask.ts` | resolves `orgId` from the Ctx (never from the form) and passes the required `spend` |
| `src/lib/answer/build-blueprint.ts:106` | **had NO gate and NO ledger row.** Now gated and metered |
| `src/lib/answer/build-sprint-plan.ts:150` and `:215` | **had NO gate and NO ledger row, twice.** Each call gets its OWN authorisation — sharing one is #93's third finding |
| `src/lib/factory/engine.ts:193` | the V1 document line. `grep -n spend_gate` returned nothing before this. Gate added inside `generate()`, the single chokepoint, not at the five stages that call it |
| `src/lib/factory/v2-run.ts:1003/1026/1057` | `spend_gate` → `spend_authorize`; key hoisted above the gate so the reservation and the ledger row share it |
| `src/lib/factory/v2-run.ts:1104/1118` and `:1151/:1162` | **their own authorisations**, closing "consulted once, spent three times" |
| `src/app/api/chains/propose/route.ts:461/503/553` | `spend_authorize`; the chain-budget refusal MOVED ABOVE the org gate so a refused proposal takes no reservation |
| `src/lib/ingest/ocr/ocr-run.ts:131/171` | `spend_authorize` per page, on the page's own key; id passed to `record_usage` |
| `src/lib/ingest/images/caption-run.ts:140/186` | the same, per image |
| `src/lib/ingest/ocr/vision-ocr.ts` · `src/lib/ingest/images/caption.ts` | `authorizationId` threaded through as a required parameter — the runner owns the decision, these own the call |

Not changed, deliberately: `src/app/api/ingest/drain/route.ts` (embeddings,
`p_usd: 0`, a different door — `embedBatch`, not `callModel`). The
unauthorised-spend query is scoped `usd > 0` for that reason and the column
comment says so.

**Checks.**

| file | what |
|---|---|
| `scripts/s4-spend-authorize-checks.mts` | NEW suite, 34 checks, behavioural and rolled back |
| `package.json` | `spend-authorize-checks` |
| `CLAUDE.md` | the suite named in the command ledger (`command-list-is-real` requires it) |
| `scripts/s10-factory-checks.mts` | the `indexOf` ordering check **DELETED**, with the reason in its place. Two checks for one fact means the weaker one is what people read |
| `scripts/s5-answer-checks.mts` | rpc stub made name-aware; a real priced catalogue id; the required `spend` argument |
| `scripts/s4-cache-checks.mts` | `spend_authorize` arm added to the fake db |

---

## 3 · Admission criteria, and their verdicts

Written before the work; each is a command and its output.

**A1 · TypeScript strict, zero errors. — PASS**
```
$ npx tsc --noEmit ; echo "TSC_EXIT=$?"
TSC_EXIT=0
```

**A2 · `npm run build` exits 0. — PASS**
```
$ doppler run --project ai-pilot --config dev -- npm run build ; echo BUILD_EXIT=$?
ƒ Middleware                                                  91.1 kB
BUILD_EXIT=0
```

**A3 · `npm run guards` unchanged at 30/30. — PASS**
```
$ npm run guards | tail -1
SUMMARY guards 30/30 · 4 skipped
```

**A4 · The migration is on stage and reads back as written. — PASS**
Verified by querying the catalog, not by trusting the push.
```
target ref: exdhpltvkxgimdgvzagv | prod ref: (blank)

record_usage(uuid,text,text,numeric,numeric,text,uuid,uuid,uuid,text,smallint,uuid)   ← ONE, no overload
spend_authorize(uuid,text,numeric,text,uuid)
spend_gate(uuid,text,numeric,uuid)                                                    ← survives, untouched

usage_ledger.authorization_id | uuid | nullable YES
spend_authorizations: relrowsecurity=true  relforcerowsecurity=true
policies: agent_cage RESTRICTIVE ALL {authenticated} · sel PERMISSIVE SELECT {authenticated}
grants:   authenticated=SELECT only
proacl:   record_usage / spend_authorize = {postgres=X, service_role=X, authenticated=X}   ← no anon, no PUBLIC
indexes:  spend_authorizations_idempotency_key_key · spend_authorizations_outstanding_idx
          spend_authorizations_pkey · usage_ledger_unauthorized_idx
```

**A5 · The new suite is green, behavioural, and rolls back. — PASS**
```
$ doppler run --project ai-pilot --config dev -- npm run spend-authorize-checks | tail -1
SUMMARY spend-authorize-checks 34/34
```
including `every probe row was rolled back — 0 left behind`.

**A6 · CANARY: a check that cannot fail is not a check. — PASS**
The mechanism was broken on stage on purpose: the reservation term inside
`spend_authorize` (`select coalesce(sum(a.estimated_usd),0) … consumed_at is
null and expires_at > now()`) was replaced with `v_reserved := 0`, the function
having first been snapshotted with `pg_get_functiondef` so the restore is byte
exact.

```
before   SUMMARY spend-authorize-checks 34/34

broken   broken: v_reserved forced to 0
         FAIL  a LIVE reservation reduces headroom for the next caller  —  within_cap, reserved 0
         FAIL  un-consuming it blocks again — the reservation is what is being read  —  within_cap
         SUMMARY spend-authorize-checks 32/34 · 2 failed

after    restored from pg_get_functiondef snapshot
         SUMMARY spend-authorize-checks 34/34
```

**A7 · No existing suite regresses. — PASS, with one PRE-EXISTING failure named**
```
SUMMARY answer-checks 38/38          (fixture updated: rpc stub is now name-aware)
SUMMARY cache-checks 30/30           (fixture updated: spend_authorize arm)
SUMMARY ocr-checks 20/20
SUMMARY factory-checks 36/36
SUMMARY gate-engine-checks 72/72
SUMMARY plan-checks 50/50
SUMMARY spend-checks 15/15
SUMMARY messages-checks 9/9
SUMMARY requirements-checks 17/17
SUMMARY v2-requirements-checks 19/19
SUMMARY chain-checks 39/39
SUMMARY caption-run-checks 11/13 · 2 failed      ← PRE-EXISTING
```
`caption-run-checks` fails on `karant-stage` **before this Change as well** —
verified by `git stash -u`, running it on the untouched tree, and getting the
same `SUMMARY caption-run-checks 11/13 · 2 failed`. The cause is residue in the
stage corpus (`126 vision_image ledger row(s) remain`) driving the probe org
into `cap_reached`, not anything in this Change. Reported, not fixed here, and
not silently passed.

**A8 · Production untouched. — PASS**
`doppler ai-pilot/dev` resolves `DIRECT_URL` to ref `exdhpltvkxgimdgvzagv`.
`npm run rls-test` was NOT run. **Finding, out of scope and worth raising:
`KARANT_PROD_PROJECT_REF` is BLANK in `ai-pilot/dev`**, so the guard CLAUDE.md
calls "the only one that cannot be argued with" is currently switched off in
that config.

---

## 4 · Landing decision

**PENDING.** Nothing is merged and nothing is landed. The branch carries the
work and this contract; the migration is applied to `karant-stage` only, and
`karant-prod` has not been touched.

The decision a human has to take is not "are the verdicts green" — they are —
but the two in §5 that this Change deliberately leaves open.

---

## 5 · Continuation clause

**What a consumer merges or reads.**

- `supabase/migrations/0074_spend_authorizations.sql` — the header carries the
  argument, including what it does NOT prevent. Read it before proposing any
  refusal in `record_usage`; 0020 lines 10–29 is why there is none.
- `src/lib/usage/authorize.ts` — `SpendAuthorization`, `spendAuthorize`,
  `authorizeGeneration`, `requestScopedUsageKey`.
- `scripts/s4-spend-authorize-checks.mts` — the behavioural contract.

**Semantics that survive even if the code is re-expressed.**

1. `spend_gate` refuses BEFORE the call; `record_usage` **never** refuses after
   it. 0074 preserves this and does not reopen it.
2. Headroom = ledger + **outstanding** (unconsumed, unexpired) reservations,
   computed under a transaction-scoped advisory lock on `(org, kind)`.
3. The reservation and the ledger row share **one** idempotency key, so a retry
   reuses its reservation rather than consuming headroom per attempt.
4. A null, unknown or foreign `authorization_id` is **recorded**, never
   refused, and is visible as
   `usage_ledger where usd > 0 and authorization_id is null`.
5. Failing conservative is the point: a crash between authorise and record
   understates headroom for at most thirty minutes. A wrong refusal costs a
   retry; a wrong permission costs money.
6. The compile-time half is the branded required field on `CallRequest`. If it
   is ever made optional or defaulted, the enforcement is gone and only the
   accounting remains.

**What this still does NOT prevent — #93's own words, unsoftened.**

> Postgres is not in the path to the vendor and cannot make a `fetch` fail.
> Every control here governs Karant's *belief* about its spending, not the
> money. Only a limit at the vendor account bounds actual spend.

Specifically, after all of the above:

- **Money that has already left does not come back.**
- **The cap is enforced against an ESTIMATE.** `estimateStationUsd` prices
  `maxTokens` as though every token were produced. A vendor pricing something
  the estimator does not model — cache writes, thinking tokens, a tool call —
  can overshoot. The bound is *one call's estimation error*, not zero.
- **A caller that pays a vendor and records NOTHING is invisible** to the
  ceiling and to `spend_authorizations` alike. This Change makes that omission
  visible only for callers that record at all; `tsc` covers `src/`, and someone
  who writes their own `fetch` to `api.anthropic.com` is outside it.
- **Nothing here observes the vendor.** Reconciliation against an Anthropic or
  Azure invoice is a separate system that does not exist and is not proposed.
- **`no_cap_configured` is still UNLIMITED.** A structural mechanism enforcing
  a ceiling nobody set enforces nothing. Whether absence should mean refusal is
  the single highest-leverage unresolved question in this area — larger than the
  mechanism — and it is deliberately NOT decided here.
- **`spend_gate` itself remains unserialised.** `chains/plan/route.ts` still
  uses it, correctly, and it still takes no lock. It informs; it no longer
  authorises.
- **The concurrency check proves mutual exclusion of the LOCK, not end-to-end
  blocking.** A second session cannot take the same advisory lock while the
  first holds it. It does not prove a second `spend_authorize` blocks to
  completion — that call must see the fixture org, and the fixture transaction
  is never committed. Stated in the suite rather than overclaimed.
- **The `/ask` idempotency key is request-scoped, not derived from persisted
  state.** `/ask` persists nothing before it spends, so there is no resumption
  to protect; a crashed `/ask` records nothing and the reader asks again, which
  is a new purchase. A content hash would have been worse — two readers asking
  the same question would collide and the second purchase would be recorded as
  `charged: false`, under-counting spend in exactly #93's direction. Anything
  that gains a persisted job row should stop using it.
- **The reaper for expired reservations is NOT built.** They stop counting
  against headroom the moment they expire (the `expires_at > now()` term,
  canaried), so nothing is held hostage — but nothing deletes the rows either.
- **`KARANT_PROD_PROJECT_REF` is blank in `ai-pilot/dev`** (§3 A8). Not this
  Change's to fix; named so it is not lost.

**Deliberately not decided:** whether `no_cap_configured` should refuse;
whether embeddings (`usd 0`, a different door) should carry an authorisation;
whether the expired-reservation reaper is worth a cron.
