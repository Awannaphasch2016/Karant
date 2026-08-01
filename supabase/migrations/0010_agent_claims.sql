-- ============================================================================
-- 0010 — THE AGENT-TOKEN ROUTE, DECIDED AND IMPLEMENTED
--
-- SPRINTS.md S1 item 5, PHASE-1.md §12A. The cage in 0001 reads a namespaced
-- `karant` object out of `request.jwt.claims` and assumes something can mint a
-- token carrying it. Nothing could. This file is the resolution.
--
-- ----------------------------------------------------------------------------
-- THE DECISION: user token + a transaction-local `karant.claims` GUC.
-- The alternative — minting agent JWTs ourselves — is closed, twice over.
-- ----------------------------------------------------------------------------
--
-- MEASURED 2026-07-31, GET /v1/projects/{ref}/config/auth/signing-keys:
--
--   HS256  status = "previously_used"   <- no longer signs anything
--   ES256  status = "in_use"            <- signs every access token today
--
-- and GET /auth/v1/.well-known/jwks.json publishes exactly one key, the ES256
-- one, with key_ops ["verify"].
--
-- 1. ES256 IS ASYMMETRIC AND THE PRIVATE HALF NEVER LEAVES SUPABASE. The JWKS
--    publishes `x` and `y` — a verify key. There is no supported way to sign a
--    token the platform will accept. So "mint agent JWTs yourself" is not a
--    design choice on this project; it is unavailable.
--
-- 2. THE LEGACY HS256 SECRET IS A SERVICE-ROLE MINTING ORACLE. It is symmetric,
--    so whoever holds it can sign `{"role":"service_role"}` — and service_role
--    carries BYPASSRLS, which turns off every policy in 0001–0009 including the
--    cage this file exists to switch on. CLAUDE.md bans the service-role key
--    from `src/` and `mcp/`; a secret that can MINT one is strictly worse than
--    the key itself, because it leaves no key to rotate away from.
--
--    Note this argument does not depend on whether PostgREST still accepts
--    HS256 tokens. If it does, the secret is a live escalation path and must
--    not be deployed. If it does not, the route does not exist. Either way the
--    answer is the same, which is why that experiment was not run.
--
--    Consequence for whoever operates this: `SUPABASE_ACCESS_TOKEN` can read
--    that secret in plaintext from the Management API. Treat it as sensitive as
--    the service-role key, and revoke the legacy HS256 signing key in the
--    dashboard once nothing verifies against it.
--
-- ----------------------------------------------------------------------------
-- WHY THE GUC IS SAFE, AND WHAT IT DOES NOT PROTECT AGAINST
-- ----------------------------------------------------------------------------
--
-- Every use of is_agent() in this schema was enumerated before writing this —
-- 0001 (14 policies + the bootstrap raise), 0003, 0004 (x2), 0005, 0006 (x2),
-- 0007 (x2). WITHOUT EXCEPTION each is a RESTRICTIVE policy of the form
--
--     using (not is_agent() or <narrower predicate>)
--
-- and RESTRICTIVE policies AND with the permissive ones. Nothing anywhere
-- grants a right on the basis of is_agent() being TRUE. So claims can only ever
-- subtract from what the signed-in user could already reach. A forged GUC costs
-- its forger access; it cannot buy any.
--
-- What this does NOT defend against: a compromised worker process simply not
-- calling karant_agent_begin(). That is correct and worth stating plainly — the
-- cage defends against the model, not against the host. The model reaches the
-- database only through the functions below, and every one of them enters the
-- cage before it reads anything. Prompt injection in a pasted transcript cannot
-- reach another client's corpus because the tool it would have to use has
-- already narrowed the transaction before the injected text is ever seen.
--
-- ----------------------------------------------------------------------------
-- THE ONE CONSTRAINT THAT SHAPES EVERYTHING BELOW
-- ----------------------------------------------------------------------------
--
-- set_config(..., is_local => true) lasts until the end of the TRANSACTION, and
-- PostgREST gives every HTTP request its own transaction. So:
--
--   * Calling karant_agent_begin() as a standalone RPC and then querying is
--     USELESS — the claims are gone before the second request starts.
--   * is_local => false is not the fix. It would be a disaster: PostgREST pools
--     connections, so a session-level GUC would leak the previous caller's
--     scope into an unrelated user's next request.
--
-- Therefore the cage is entered INSIDE the function that does the work, as its
-- first statement, and the agent's database vocabulary is exactly the set of
-- functions that do that. There is no uncaged agent API to forget to wrap.
-- `scripts/guards.mjs` fails the build if anything under src/lib/agent/ reaches
-- for a table directly.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. karant_claims() learns to read the GUC.
--
-- Same signature, same STABLE volatility, same absence of SECURITY DEFINER, so
-- `create or replace` keeps the existing ACL and every policy that references
-- it keeps working without being redefined.
--
-- ORDER: JWT FIRST, GUC SECOND — the reverse of the sketch in PHASE-1.md §12A,
-- which says "read that GUC first". Deliberate, and behaviourally identical
-- today because no token in existence carries a `karant` object. It matters
-- only in a future where both exist at once, and there JWT-first is the one
-- that preserves the can-only-narrow property exactly: a GUC can fill a vacuum
-- but can never REPLACE claims that were signed. GUC-first would allow a
-- lateral move from one narrow scope to a different narrow scope, which is not
-- a widening but is not a narrowing either. PHASE-1.md §12A is updated to match.
-- ----------------------------------------------------------------------------

create or replace function karant_claims()
returns jsonb
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'karant',
    nullif(current_setting('karant.claims', true), '')::jsonb,
    '{}'::jsonb
  );
$$;


-- ----------------------------------------------------------------------------
-- 2. Entering the cage.
--
-- SECURITY INVOKER — the absence of `security definer` here is the whole point
-- and is not an oversight. The `select … from runs` below is filtered by the
-- caller's own SELECT policy (`project_id = any(visible_project_ids())`), so a
-- caller can only ever cage themselves to a run they could already see. The
-- function therefore holds no privilege of its own, and "can only narrow" stops
-- being an argument about policy shape and becomes a property of the code.
--
-- The claims are built from the RUN ROW, never from arguments. A caller cannot
-- pass an org_id or a project_id; they pass a run id and get that run's scope.
-- ----------------------------------------------------------------------------

create or replace function karant_agent_begin(p_run_id uuid)
returns jsonb
language plpgsql
as $$
declare
  r         record;
  v_claims  jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Re-entry with a different run would be a lateral move, not a widening, but
  -- one transaction serving two runs is a bug in the caller either way. Refuse
  -- rather than silently re-scope. Re-entering the SAME run is a no-op.
  if is_agent() then
    if agent_run() = p_run_id then
      return karant_claims();
    end if;
    raise exception 'this transaction is already caged to run %', agent_run()
      using errcode = '42501';
  end if;

  select id, org_id, client_id, project_id
    into r
    from runs
   where id = p_run_id;

  if not found then
    -- Deliberately does not distinguish "no such run" from "not yours".
    raise exception 'run % is not visible to you', p_run_id using errcode = '42501';
  end if;

  v_claims := jsonb_build_object(
    'org_id',     r.org_id,
    'client_id',  r.client_id,
    'project_id', r.project_id,
    'run_id',     r.id
  );

  perform set_config('karant.claims', v_claims::text, true);
  return v_claims;
end $$;

grant execute on function karant_agent_begin(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- 3. The first caged read.
--
-- A thin wrapper on search_chunks() from 0002, and thin on purpose: retrieval
-- itself belongs to S3. What this establishes now is the SHAPE — enter the
-- cage, then work, in one transaction — and it gives the isolation suite
-- something real to attack.
--
-- The project list is taken from the claims, not from an argument. There is no
-- way to ask this function for a project other than the run's own.
-- ----------------------------------------------------------------------------

create or replace function agent_search_chunks(
  p_run_id     uuid,
  p_query_seg  text,
  p_embedding  vector(1024) default null,
  p_limit      int default 8
)
returns table (
  chunk_id      bigint,
  document_id   uuid,
  filename      text,
  doc_type      text,
  project_id    uuid,
  text          text,
  anchor_kind   text,
  anchor        jsonb,
  page_index    int,
  citable       boolean,
  quality_flag  text,
  score         real
)
language plpgsql
as $$
declare v_project uuid;
begin
  v_project := (karant_agent_begin(p_run_id) ->> 'project_id')::uuid;

  return query
    select * from search_chunks(array[v_project], p_query_seg, p_embedding, p_limit);
end $$;

grant execute on function agent_search_chunks(uuid, text, vector, int) to authenticated;


-- ----------------------------------------------------------------------------
-- 4. The idempotency key, as a shape the database can check.
--
-- 0001 says of usage_ledger.idempotency_key:
--
--   '{job_id}:{step_name}' derived from persisted state — never a timestamp,
--   never a random value.
--
-- A comment cannot enforce that, and the failure mode is silent: every
-- Date.now() key is unique, so `unique (idempotency_key)` never fires, every
-- retry inserts a fresh row, and the ledger over-counts spend with no error
-- anywhere. The first symptom is a bill.
--
-- This is a SHAPE check, not a proof of stability — nothing in the database can
-- prove a value was derived from persisted state. It catches the specific
-- mistake that produces the silent failure, and it is canary-testable.
-- ----------------------------------------------------------------------------

create or replace function is_stable_idempotency_key(k text)
returns boolean
language sql
immutable
as $$
  select k is not null
     and length(k) between 5 and 200
     -- at least two colon-separated segments, each starting alphanumeric
     and k ~ '^[A-Za-z0-9][A-Za-z0-9._-]*(:[A-Za-z0-9][A-Za-z0-9._-]*)+$'
     -- a 10-13 digit leading segment is epoch seconds or millis, i.e. a clock
     and k !~ '^[0-9]{10,13}:';
$$;

grant execute on function is_stable_idempotency_key(text) to authenticated;


-- ----------------------------------------------------------------------------
-- 5. The only way to write the ledger.  (S1 item 8)
--
-- usage_ledger has exactly one permissive policy — `sel`, clearance >= 30 — and
-- no INSERT policy at all, for anyone. That is deliberate: spend is recorded by
-- the system, never by a user. So the writer has to be SECURITY DEFINER.
--
-- AND THAT MEANS THE CAGE DOES NOT APPLY INSIDE IT. Measured: `postgres` owns
-- every table in public and has rolbypassrls = true, so a SECURITY DEFINER
-- function it owns skips RLS entirely — FORCE ROW LEVEL SECURITY does not
-- change that, because BYPASSRLS wins. Every constraint the policies would have
-- imposed is therefore restated below in plain code. A SECURITY DEFINER
-- function is a hole in RLS by construction; the only question is whether it
-- was dug deliberately and filled in.
-- ----------------------------------------------------------------------------

create or replace function record_usage(
  p_org_id          uuid,
  p_kind            text,
  p_vendor          text,
  p_units           numeric,
  p_usd             numeric,
  p_idempotency_key text,
  p_project_id      uuid default null,
  p_run_id          uuid default null,
  p_document_id     uuid default null,
  p_model           text default null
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

  insert into usage_ledger (
    org_id, project_id, run_id, document_id,
    kind, vendor, model, units, usd, idempotency_key
  )
  values (
    p_org_id, p_project_id, p_run_id, p_document_id,
    p_kind, p_vendor, p_model, p_units, p_usd, p_idempotency_key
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
    return query select v_id, true;
  else
    -- Already paid for. Hand back the original row rather than the new numbers:
    -- a retry that reused a persisted artifact cost nothing the second time,
    -- and the caller must be able to tell the difference.
    return query
      select l.id, false from usage_ledger l where l.idempotency_key = p_idempotency_key;
  end if;
end $$;

grant execute on function record_usage(uuid, text, text, numeric, numeric, text, uuid, uuid, uuid, text)
  to authenticated;


-- ----------------------------------------------------------------------------
-- 6. Prove it took, in the same transaction that did it.
--
-- Both directions for each claim. A check that only ever asserts the happy path
-- cannot fail, and a check that cannot fail is not a check.
-- ----------------------------------------------------------------------------

do $$
declare
  fake_run uuid := '11111111-1111-1111-1111-111111111111';
begin
  -- (a) The GUC is now read. Before this migration, setting it left
  --     is_agent() false — that was the whole gap.
  perform set_config('karant.claims',
    jsonb_build_object('run_id', fake_run, 'org_id', fake_run,
                       'client_id', fake_run, 'project_id', fake_run)::text, true);

  if not is_agent() then
    raise exception '0010 failed: karant.claims GUC does not engage the cage';
  end if;
  if agent_run() <> fake_run then
    raise exception '0010 failed: agent_run() did not read the GUC';
  end if;

  -- (b) …and clearing it puts the cage back to sleep, so a human request that
  --     never sets the GUC is unaffected.
  perform set_config('karant.claims', '', true);
  if is_agent() then
    raise exception '0010 failed: cage stayed on after the GUC was cleared';
  end if;

  -- (c) The key shape check bites, and does not reject legitimate keys.
  if is_stable_idempotency_key('1753900000000:ocr_page') then
    raise exception '0010 failed: an epoch-millis key was accepted';
  end if;
  if is_stable_idempotency_key('no-colon-here') then
    raise exception '0010 failed: a single-segment key was accepted';
  end if;
  if not is_stable_idempotency_key('9f1c2d3e-4a5b-6c7d-8e9f-0a1b2c3d4e5f:ocr_page.7') then
    raise exception '0010 failed: a well-formed {job_id}:{step} key was rejected';
  end if;

  raise notice '0010 verified: GUC cage on/off, idempotency key shape both ways';
end $$;
