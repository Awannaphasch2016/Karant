-- ============================================================================
-- 0074 — THE GATE WRITES SOMETHING DOWN
-- ============================================================================
--
-- Closes Nordize/karant#93. Implements the reservation design recommended in
-- docs/record/deltas/spend-gate-c/PROPOSAL.md §3 — candidate (d), adopted
-- together with (e), the required `authorizationId` on the call request type
-- in src/lib/ai/client.ts. Neither half is worth much alone: (d) makes an
-- ungated dollar a ROW, (e) makes an ungated CALL SITE a compile error.
--
-- ----------------------------------------------------------------------------
-- WHAT WAS ACTUALLY WRONG
-- ----------------------------------------------------------------------------
--
-- 0020 split the cap in two and was right to: spend_gate() refuses BEFORE the
-- call, record_usage() never refuses AFTER it. What 0020 did not do — and had
-- no reason to — is connect them. Nothing recorded that the gate had been
-- asked, so "was this dollar authorised?" was not a question the database
-- could answer, and the ordering was enforced by scripts/s10-factory-checks.mts
-- running `indexOf` over a source file. That check was stale for ten days
-- (repaired in ca5dd91, 2026-08-30) while reporting a missing safeguard that
-- was never missing — a grep over an EXPECTED ORDERING has a false negative
-- the moment a module moves.
--
-- #93 then found the larger half: three answer-side paths (src/lib/answer/
-- answer.ts, build-blueprint.ts, build-sprint-plan.ts) called a paid model
-- with no gate AND no ledger row at all. That is worse than an ungated spend.
-- spend_gate() computes headroom by SUMMING usage_ledger (0020 §2), so a
-- missing row does not merely under-count once: it makes every org's
-- `generation` cap read HIGH for every future caller, permanently, and the
-- cap errs in the permissive direction with nothing surfacing it.
--
-- ----------------------------------------------------------------------------
-- WHAT THIS MIGRATION DOES NOT DO, AND WHY
-- ----------------------------------------------------------------------------
--
-- IT DOES NOT MAKE record_usage() REFUSE. Read 0020 lines 10-29 before
-- proposing that. record_usage() runs after the vendor has already been paid;
-- its only available refusal is refusing to write down a fact, which drifts
-- the ledger below the invoice and makes the NEXT caller see false headroom.
-- The overspend then accelerates precisely because the cap "worked". A row
-- arriving with a null, unknown or foreign authorization_id is still written,
-- still counted, and still increments runs.spend_usd. It is MARKED, never
-- refused.
--
-- IT DOES NOT ADD A TRIGGER ON usage_ledger. The proposal's candidate (b) was
-- rejected on three grounds and all three still hold: a BEFORE INSERT trigger
-- fires before `on conflict (idempotency_key) do nothing` resolves, so a
-- replay of an already-paid step at the ceiling would raise instead of
-- returning charged = false; the zero-cost embedding rows at
-- src/app/api/ingest/drain/route.ts would start failing for an ingest reason
-- that does not exist; and the row that must most certainly be written is the
-- one that breached.
--
-- IT DOES NOT TOUCH spend_gate(). That function survives unchanged and is
-- still the right call for src/app/api/chains/plan/route.ts, which pre-flights
-- a plan nobody has confirmed. Reserving headroom for work that may never run
-- is exactly the wrong direction, and is why this migration ADDS a function
-- rather than editing one.
--
-- IT ALTERS NO POLICY IN 0001-0038. CLAUDE.md requires that such a change be
-- raised rather than made; nothing here needs one. spend_caps' policies,
-- usage_ledger's policies and 0012's revoked write grants are untouched.
--
-- ----------------------------------------------------------------------------
-- WHY A RESERVATION AND NOT A SECOND SUM
-- ----------------------------------------------------------------------------
--
-- spend_gate() is `stable` and takes no lock. Two stations of one org that ask
-- at the same moment both read the same spend-to-date, both see headroom, and
-- both spend it. The overspend is bounded by concurrency, not by the cap —
-- #93's second finding. A reservation is the smallest thing that makes the
-- arithmetic serialisable: headroom = ledger + outstanding reservations,
-- computed under an advisory lock keyed on (org, kind). The lock is
-- pg_advisory_xact_lock and not a plain advisory lock because a transaction-
-- scoped lock is released by the commit OR the rollback and can never leak on
-- an error path; a session-scoped one survives an exception and would wedge
-- every subsequent authorisation for that org on a pooled connection.
--
-- FAILING CONSERVATIVE IS THE POINT. A crash between authorise and record
-- leaves a reservation nobody consumes, and until it expires the org is
-- refused work it could have afforded. A wrong refusal costs a retry. A wrong
-- permission costs money.
--
-- ----------------------------------------------------------------------------
-- WHAT THIS STILL DOES NOT PREVENT — stated here so it is not softened later
-- ----------------------------------------------------------------------------
--
-- Postgres is not in the path between Karant and Anthropic. It never sees the
-- HTTP request, it never sees the invoice, and it cannot make a `fetch` fail.
-- Everything here is a control on Karant's BELIEF about its own spending.
--
--   * Money that has already left does not come back.
--   * The cap is enforced against an ESTIMATE. estimateStationUsd prices
--     maxTokens as though every token were produced; a vendor pricing
--     something the estimator does not model (cache writes, thinking tokens,
--     a tool call) can overshoot. The bound is "one call's estimation error",
--     not zero, and only because headroom is recomputed from actuals each time.
--   * A caller that pays a vendor and records NOTHING is invisible to the
--     ceiling and to this table alike. This migration converts that omission
--     from undetectable to detectable only for callers that record at all.
--     The compiler half — the required authorizationId on CallRequest — is
--     what covers src/; it is worth exactly what `one-door` in npm run guards
--     is worth, which is a good deal and is not absolute.
--   * Nothing here observes the vendor. Reconciliation against an Anthropic or
--     Azure invoice is a separate system that does not exist.
--   * no_cap_configured is still UNLIMITED. A structural mechanism enforcing a
--     ceiling nobody set enforces nothing. Whether absence should mean refusal
--     is a product decision and is deliberately not taken here.
--   * The only control that makes overspend genuinely impossible is a spend
--     limit on the VENDOR ACCOUNT. That is a boundary at the provider and
--     Karant cannot implement it in its own schema.
--
-- The honest claim after this is "a paid call from src/ cannot be made without
-- a live database reservation, and any dollar recorded without one is visible
-- as a row" — NOT "the spend limit cannot be exceeded".
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0 — the reservations
-- ----------------------------------------------------------------------------

create table if not exists spend_authorizations (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references orgs(id) on delete cascade,
  project_id      uuid references projects(id) on delete cascade,

  /*
    Same closed vocabulary as usage_ledger.kind and spend_caps.kind, restated
    for the same reason 0020 restated it: a reservation for a kind that cannot
    be billed is a reservation that silently never matches a cap.
  */
  kind            text not null check (kind in
                    ('ocr_page','vision_image','embedding','generation','rerank')),

  estimated_usd   numeric(10,6) not null check (estimated_usd >= 0),

  /*
    THE SAME KEY THE LEDGER ROW WILL CARRY, and UNIQUE for the same reason.

    A retry of an already-authorised step must reuse its reservation rather
    than reserve a second time — otherwise a resumable step consumes headroom
    once per attempt and a flaky network becomes a budget refusal. `collate "C"`
    matches usage_ledger.idempotency_key: a key is an identifier, and a
    locale-sensitive collation on an identifier is a comparison whose answer
    depends on a server setting.
  */
  idempotency_key text collate "C" not null unique,

  authorized_by   uuid not null references auth.users(id),
  created_at      timestamptz not null default now(),

  /*
    Thirty minutes. Long enough for the slowest station — V2 Execute at 16000
    output tokens is the worst case this has to cover — and short enough that
    one crashed run does not hold an org's ceiling hostage for a working day.
    It is a ceiling on how wrong the conservative direction can be, not a
    timeout on anything.
  */
  expires_at      timestamptz not null default now() + interval '30 minutes',

  consumed_at        timestamptz,
  consumed_ledger_id bigint
);

/*
  The only query that runs on every paid call: outstanding reservations for one
  (org, kind). Partial on `consumed_at is null` because a consumed reservation
  is history — its money is in the ledger now and counting it again would
  double-charge the headroom against itself.
*/
create index if not exists spend_authorizations_outstanding_idx
  on spend_authorizations (org_id, kind)
  where consumed_at is null;

alter table spend_authorizations enable row level security;
alter table spend_authorizations force row level security;

/*
  READ: restated from 0003's usage_ledger line — clearance >= 30 — rather than
  widened. A reservation is a cost fact, and the people who may see what was
  spent are the people who may see what is about to be.

  WRITE: nobody. There is no INSERT, UPDATE or DELETE policy and no such grant.
  The only writers are spend_authorize() and record_usage(), both SECURITY
  DEFINER. 0012's rule — a write grant no policy backs is a hole waiting for
  someone to add a permissive policy later and not notice what it opened — is
  satisfied here by construction rather than by computation.
*/
drop policy if exists sel on spend_authorizations;
create policy sel on spend_authorizations
  for select to authenticated
  using (karant_clearance(org_id) >= 30);

/*
  RESTRICTIVE, matching every other table. A caged agent may see the
  reservations of its own org and may write nothing at all — the `with check`
  is an unconditional refusal because the agent has no INSERT grant to use it
  with, and stating it means a future permissive policy cannot open one.
*/
drop policy if exists agent_cage on spend_authorizations;
create policy agent_cage on spend_authorizations
  as restrictive for all to authenticated
  using (not is_agent() or org_id = agent_org())
  with check (not is_agent());

grant select on spend_authorizations to authenticated;


-- ----------------------------------------------------------------------------
-- 1 — the gate, now with a receipt
-- ----------------------------------------------------------------------------

/*
  Same decision and the same numbers 0020's spend_gate returns, plus the id of
  the reservation it wrote and the reserved total that is now part of the
  arithmetic. The column list is a SUPERSET of spend_gate's, in the same order,
  so a reader comparing the two is comparing like with like.

  `volatile` — the default, stated by omission — and NOT `stable`. spend_gate
  is stable because it only reads; this one writes a row and takes a lock, and
  marking it stable would let the planner treat it as repeatable.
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
  /*
    Every guard 0020's spend_gate states, restated. SECURITY DEFINER means RLS
    does not apply inside this body — postgres owns these tables and carries
    BYPASSRLS, which beats FORCE ROW LEVEL SECURITY — so a definer that forgets
    a check is a hole, not a shortcut.
  */
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if not is_org_member(p_org_id) then
    raise exception 'not a member of org %', p_org_id using errcode = '42501';
  end if;

  /*
    A caged agent may only authorise for its own org. Without this it could
    probe another tenant's budget, which is a slow read of how much work that
    tenant is doing — and, here, could also WRITE a row into that tenant's
    headroom, which spend_gate could not do.
  */
  if is_agent() and p_org_id <> agent_org() then
    raise exception 'caged agent cannot spend for org %', p_org_id using errcode = '42501';
  end if;

  if p_estimated_usd is null or p_estimated_usd < 0 then
    raise exception 'estimated spend must be zero or more, got %', p_estimated_usd
      using errcode = '22023';
  end if;

  /*
    The ledger's own key rule, restated here so a bad key is refused BEFORE the
    vendor is called rather than one round trip after the money is gone. 0010
    owns the rule; this is the earlier of the two places it is applied, and the
    earlier place is the one that can still prevent something.
  */
  if not is_stable_idempotency_key(p_idempotency_key) then
    raise exception
      'idempotency_key % is not a stable key. Use ''{job_id}:{step_name}'' derived from persisted state — never a timestamp, never a random value.',
      coalesce(p_idempotency_key, '<null>')
      using errcode = '22023';
  end if;

  /*
    A REPLAY OF AN ALREADY-AUTHORISED STEP REUSES ITS RESERVATION.

    Returned before the lock is taken, because it needs neither: the unique
    index on idempotency_key is what makes this correct, and a replay that
    queued behind an unrelated org-wide lock would serialise retries for no
    reason. The cap columns come back null on this branch on purpose — no
    arithmetic was done, and returning a stale cap would invite a caller to
    display a number nobody computed.
  */
  select a.id into v_id from spend_authorizations a
   where a.idempotency_key = p_idempotency_key;
  if v_id is not null then
    return query select true, 'already_authorized'::text, v_id,
      null::numeric, null::numeric, null::numeric, null::numeric, p_estimated_usd;
    return;
  end if;

  /*
    SERIALISE THE ARITHMETIC. Everything from here to the insert must be one
    indivisible read-compare-write, or two concurrent stations of one org read
    the same headroom and both spend it — #93's second finding, and the defect
    a reservation exists to close. Transaction-scoped: released by the commit
    or the rollback, never leaked onto a pooled connection.
  */
  perform pg_advisory_xact_lock(hashtext(p_org_id::text || ':' || p_kind));

  -- Project cap first, org-wide default second. Most specific wins. 0020.
  select c.cap_usd into v_cap
    from spend_caps c
   where c.org_id = p_org_id
     and c.kind = p_kind
     and c.project_id is not distinct from p_project_id;

  if v_cap is null and p_project_id is not null then
    select c.cap_usd into v_cap
      from spend_caps c
     where c.org_id = p_org_id
       and c.kind = p_kind
       and c.project_id is null;
  end if;

  v_spent := spend_to_date(p_org_id, p_kind, p_project_id);

  /*
    THE RESERVED TERM. Unconsumed AND unexpired: a consumed reservation's money
    is already in v_spent, and counting it twice would refuse work the org can
    afford. An expired one is released — that is what the expiry is FOR, and
    the checks canary this by ageing a live reservation and re-asking rather
    than by trusting the predicate to be read correctly.
  */
  select coalesce(sum(a.estimated_usd), 0) into v_reserved
    from spend_authorizations a
   where a.org_id = p_org_id
     and a.kind = p_kind
     and (p_project_id is null or a.project_id = p_project_id)
     and a.consumed_at is null
     and a.expires_at > now();

  if v_cap is not null then
    if v_spent + v_reserved >= v_cap then
      return query select false, 'cap_reached'::text, null::uuid,
        v_cap, v_spent, v_reserved, 0::numeric, p_estimated_usd;
      return;
    end if;

    /*
      The estimate must fit in what is LEFT. 0020's argument, with the
      reservation term added: comparing against the cap rather than the
      headroom is how a budget gets spent several times over, one call at a
      time, each of them individually "under the cap".
    */
    if v_spent + v_reserved + p_estimated_usd > v_cap then
      return query select false, 'would_exceed_cap'::text, null::uuid,
        v_cap, v_spent, v_reserved, v_cap - v_spent - v_reserved, p_estimated_usd;
      return;
    end if;
  end if;

  /*
    NO CAP IS NOT UNLIMITED — it is REPORTED, exactly as 0020 reports it, and a
    reservation is still written. An org nobody has set a ceiling for still
    shows its authorised traffic as rows, which is the difference between "we
    do not limit this tenant" and "we have no idea what this tenant is doing".
  */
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

comment on function spend_authorize(uuid, text, numeric, text, uuid) is
  'Ask BEFORE spending, and leave a receipt. Returns spend_gate''s decision '
  'plus the id of the reservation it wrote. allowed = false means DO NOT MAKE '
  'THE CALL; the route that ignores it is the bug. spend_gate() survives for '
  'read-only pre-flights that must not consume headroom.';

revoke all on function spend_authorize(uuid, text, numeric, text, uuid) from public;
grant execute on function spend_authorize(uuid, text, numeric, text, uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- 2 — the ledger learns whether it was authorised. IT STILL NEVER REFUSES.
-- ----------------------------------------------------------------------------

alter table usage_ledger
  add column if not exists authorization_id uuid references spend_authorizations(id);

comment on column usage_ledger.authorization_id is
  'The reservation spend_authorize() wrote before the vendor was called. NULL '
  'means this dollar was spent without asking — which is RECORDED, never '
  'refused (0020 lines 10-29), and is what spend-authorize-checks asserts is '
  'zero for any row with usd > 0. NULL is also correct for every row written '
  'before 0074, and for the zero-cost embedding rows, which meter a free '
  'budget rather than a purchase.';

/*
  The dashboard question this exists to make answerable: which spend was never
  authorised. Partial, because the answer is expected to be the empty set and
  an index over the whole ledger to find nothing is a waste of the whole ledger.
*/
create index if not exists usage_ledger_unauthorized_idx
  on usage_ledger (org_id, created_at)
  where authorization_id is null and usd > 0;


/*
  0066's rule, applied again: a new parameter is added with a DROP by exact
  argument list, never a `create or replace`. A different argument list is a
  DIFFERENT FUNCTION, so Postgres would keep both, and PostgREST resolves an
  RPC by the NAMES in the JSON body — a caller that omits the new parameter
  would silently keep hitting the OLD function while the new column sat empty,
  looking like nothing was authorised. That is 0039's shape: a change that
  applies cleanly, reports success, and does nothing.
*/
drop function if exists record_usage(
  uuid, text, text, numeric, numeric, text, uuid, uuid, uuid, text, smallint);

/*
  ----------------------------------------------------------------------------
  THE BODY BELOW IS 0066's, PATCHED — NOT REWRITTEN.
  ----------------------------------------------------------------------------

  0066's own header records what happened when it was retyped: a first draft
  silently dropped FIVE things, including the
  `update runs set spend_usd = spend_usd + p_usd` that makes runs.budget_usd
  reachable at all. Without that line every budget check in the product would
  have passed forever and nothing would have said so.

  So this is generated from 0066's exact text with THREE edits: one parameter,
  one column/value pair in the insert, and one consume block. Everything else
  is byte-for-byte 0066's.
*/
create or replace function record_usage(
  p_org_id           uuid,
  p_kind             text,
  p_vendor           text,
  p_units            numeric,
  p_usd              numeric,
  p_idempotency_key  text,
  p_project_id       uuid default null,
  p_run_id           uuid default null,
  p_document_id      uuid default null,
  p_model            text default null,
  p_function_id      smallint default null,
  p_authorization_id uuid default null
)
returns table (ledger_id bigint, charged boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id bigint;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if not is_stable_idempotency_key(p_idempotency_key) then
    raise exception
      'idempotency_key % is not a stable key. Use ''{job_id}:{step_name}'' derived from persisted state — never a timestamp, never a random value.',
      coalesce(p_idempotency_key, '<null>')
      using errcode = '22023';
  end if;

  if p_function_id is not null and (p_function_id < 1 or p_function_id > 11) then
    raise exception 'station must be between 1 and 11, got %', p_function_id
      using errcode = '22023';
  end if;

  if p_usd < 0 or p_units < 0 then
    raise exception 'usage cannot be negative (units=%, usd=%)', p_units, p_usd
      using errcode = '22023';
  end if;

  -- RLS restated, part 1: the human boundary. is_org_member() is itself
  -- SECURITY DEFINER and keyed on auth.uid(), so it answers for the CALLER even
  -- though current_user is now the owner.
  if not is_org_member(p_org_id) then
    raise exception 'not a member of org %', p_org_id using errcode = '42501';
  end if;

  -- RLS restated, part 2: the agent cage on usage_ledger, which reads
  --   with check (not is_agent() or org_id = agent_org())
  -- and would have been skipped here.
  if is_agent() then
    if p_org_id <> agent_org() then
      raise exception 'caged agent cannot bill org %', p_org_id using errcode = '42501';
    end if;
    if p_run_id is distinct from agent_run() then
      raise exception 'caged agent cannot bill run %', p_run_id using errcode = '42501';
    end if;
  end if;

  -- Referential consistency the FKs do not cover: usage_ledger.run_id and
  -- .project_id are bare uuids with no foreign key, so a mismatched org would
  -- otherwise be accepted and quietly bill the wrong tenant.
  if p_run_id is not null
     and not exists (select 1 from runs where id = p_run_id and org_id = p_org_id) then
    raise exception 'run % does not belong to org %', p_run_id, p_org_id using errcode = '23503';
  end if;

  if p_project_id is not null
     and not exists (select 1 from projects where id = p_project_id and org_id = p_org_id) then
    raise exception 'project % does not belong to org %', p_project_id, p_org_id using errcode = '23503';
  end if;

  /*
    0074: A FOREIGN OR UNKNOWN AUTHORISATION IS DROPPED, NOT RAISED ON.

    This is the one place where the temptation to refuse is strongest and the
    argument against it is unchanged: the vendor has already been paid. If the
    id does not belong to this org, the honest outcome is a ledger row with a
    NULL authorization_id — which is the alarm — and not an exception thrown at
    a caller holding bytes it has nowhere to put. Resolved BEFORE the insert so
    the foreign key never sees a value this function has not vouched for.
  */
  if p_authorization_id is not null
     and not exists (select 1 from spend_authorizations a
                      where a.id = p_authorization_id and a.org_id = p_org_id) then
    p_authorization_id := null;
  end if;

  insert into usage_ledger (
    org_id, project_id, run_id, document_id,
    kind, vendor, model, units, usd, idempotency_key, function_id, authorization_id
  )
  values (
    p_org_id, p_project_id, p_run_id, p_document_id,
    p_kind, p_vendor, p_model, p_units, p_usd, p_idempotency_key, p_function_id, p_authorization_id
  )
  on conflict (idempotency_key) do nothing
  returning id into v_id;

  if v_id is not null then
    -- Counters live on the row, never in worker memory across a suspend (0001
    -- §6). Incremented only on a real insert, so a replay does not double it
    -- here either — which is the half of idempotency that is easy to forget.
    if p_run_id is not null then
      update runs set spend_usd = spend_usd + p_usd where id = p_run_id;
    end if;

    /*
      0074: consume the reservation. `consumed_at is null` in the predicate so a
      replay cannot re-stamp a reservation that a previous attempt already
      consumed, which would otherwise move consumed_ledger_id off the row that
      actually paid.
    */
    if p_authorization_id is not null then
      update spend_authorizations
         set consumed_at = now(), consumed_ledger_id = v_id
       where id = p_authorization_id
         and org_id = p_org_id
         and consumed_at is null;
    end if;

    return query select v_id, true;
  else
    -- Already paid for. Hand back the original row rather than the new numbers:
    -- a retry that reused a persisted artifact cost nothing the second time,
    -- and the caller must be able to tell the difference.
    return query
      select l.id, false from usage_ledger l where l.idempotency_key = p_idempotency_key;
  end if;
end $$;

comment on function record_usage(uuid, text, text, numeric, numeric, text, uuid, uuid, uuid, text, smallint, uuid) is
  'The ONLY way usage_ledger is written. 0010 established that; 0066 added '
  'p_function_id; 0074 added p_authorization_id and DROPPED the eleven-argument '
  'form first, for 0066''s reason — a create-or-replace with a longer argument '
  'list makes an OVERLOAD and PostgREST would go on calling the old one while '
  'the new column stayed empty. It NEVER refuses a row.';


-- ----------------------------------------------------------------------------
-- 3 — prove what can be proved WITHOUT a signed-in user
-- ----------------------------------------------------------------------------
/*
  0010 §6's rule is that a check which only asserts the happy path cannot fail,
  and a check that cannot fail is not a check. That rule is honoured, but NOT
  here: every behavioural assertion about spend_authorize needs auth.uid(), a
  real org_members row and forged request.jwt.claims, none of which exist
  inside a migration running as postgres. Asserting them here would mean
  fabricating auth.users and orgs rows in a migration and deleting them again —
  a fixture pretending to be a schema.

  So this block asserts only STRUCTURE, which is exactly what a migration can
  honestly know about itself, and the behaviour is asserted in
  scripts/s4-spend-authorize-checks.mts, which has a role, claims, fixtures and
  a rollback. Both directions are canaried there; see that file.
*/
do $$
declare n int;
begin
  -- The old eleven-argument record_usage is GONE, not shadowed. If this were
  -- wrong, every caller omitting p_authorization_id would keep hitting it and
  -- the new column would stay empty while everything reported success.
  select count(*) into n
    from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname = 'public' and p.proname = 'record_usage';
  if n <> 1 then
    raise exception '0074: expected exactly one record_usage, found %', n;
  end if;

  select count(*) into n
    from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname = 'public' and p.proname = 'record_usage'
     and pg_get_function_identity_arguments(p.oid) like '%p_authorization_id uuid%';
  if n <> 1 then
    raise exception '0074: record_usage does not take p_authorization_id';
  end if;

  -- The column, and the FK behind it.
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'usage_ledger'
                    and column_name = 'authorization_id') then
    raise exception '0074: usage_ledger.authorization_id is missing';
  end if;

  -- RLS is ON and FORCED. A definer-only-writer table whose RLS is off is a
  -- table the app can read across tenants.
  if not exists (select 1 from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
                  where ns.nspname = 'public' and c.relname = 'spend_authorizations'
                    and c.relrowsecurity and c.relforcerowsecurity) then
    raise exception '0074: spend_authorizations does not have RLS enabled AND forced';
  end if;

  -- No write policy exists, so no write grant may. Asserted as an absence
  -- because that is the shape of the guarantee.
  select count(*) into n from pg_policies
   where schemaname = 'public' and tablename = 'spend_authorizations'
     and cmd in ('INSERT','UPDATE','DELETE');
  if n <> 0 then
    raise exception '0074: spend_authorizations has % write policies; it must have none', n;
  end if;

  raise notice '0074 structure verified: one record_usage taking p_authorization_id, usage_ledger.authorization_id present, spend_authorizations RLS forced with no write policy';
end $$;


-- 0011: a new routine carries PUBLIC EXECUTE on this database whatever the
-- default privileges say. Measured twice. Never omit this.
select karant_lock_down_routines();

/*
  AFTER the lockdown, which revokes from PUBLIC and would otherwise take this
  with it. 0066 ends the same way for the same reason.
*/
grant execute on function record_usage(
  uuid, text, text, numeric, numeric, text, uuid, uuid, uuid, text, smallint, uuid) to authenticated;
grant execute on function spend_authorize(uuid, text, numeric, text, uuid) to authenticated;
