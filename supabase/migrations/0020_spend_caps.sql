-- ============================================================================
-- 0020 — per-project spend caps, ENFORCED BEFORE THE SPEND
-- ============================================================================
--
-- SPRINTS.md S4: "Vision spend is capped per project and the cap is enforced,
-- not logged." Those are two different systems and only one of them is a cap.
--
-- ----------------------------------------------------------------------------
-- WHY THE GATE IS SEPARATE FROM record_usage(), AND MUST STAY SEPARATE
-- ----------------------------------------------------------------------------
--
-- The obvious design is to make `record_usage()` refuse once the cap is
-- reached. It is also the worst one available.
--
-- `record_usage()` runs AFTER the vendor call returns. By the time it is
-- reached, Azure has already analysed the page and Anthropic has already
-- captioned the image — the money is spent whatever Postgres now says. A
-- refusal at that point does not prevent the charge; it destroys the only
-- record that the charge happened. The ledger drifts below the invoice, the
-- next call sees false headroom, and the overspend accelerates precisely
-- because the cap "worked".
--
-- So the two halves are split, and the asymmetry is deliberate:
--
--   spend_gate()    runs BEFORE the call. Refuses. This is the cap.
--   record_usage()  runs AFTER the call. NEVER refuses. This is the truth.
--
-- `record_usage()` is deliberately left alone by this migration. It gains no
-- cap check, and anyone adding one later should read the paragraph above first.
--
-- ----------------------------------------------------------------------------
-- WHY AN ESTIMATE IS PASSED IN
-- ----------------------------------------------------------------------------
--
-- The gate is asked "may I spend about this much?" before a cost is known
-- exactly — page counts and image counts are known, per-unit prices are known,
-- the product is an estimate. That is fine for a ceiling and would be wrong for
-- an invoice, which is why the ledger records actuals and the gate never
-- writes to it.
--
-- A caller that under-estimates does not defeat the cap: the NEXT gate call
-- sees the real spend, because headroom is computed from `usage_ledger`, not
-- from what previous callers claimed they were about to do.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0 — who may set a ceiling
-- ----------------------------------------------------------------------------

/*
  A THIRD question, and a third predicate — following 0003's own argument.

  0003 keeps `can_manage_permissions()` separate from `role_rank() >= 40`
  because "how sensitive a document may you read" and "may you hand that access
  to someone else" are genuinely different questions that orgs routinely want to
  disagree. "May you commit the company's money" is a third, and folding it into
  either of the others is the thing that makes it un-separable later.

  Today it returns exactly what `can_manage_permissions()` returns — owner and
  admin. The point is not that it differs now; it is that a client who wants a
  finance-approver who cannot grant access changes ONE function and no policy.
*/
create or replace function can_manage_spend(check_org uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from org_members
    where org_id = check_org
      and user_id = (select auth.uid())
      and role in ('owner','admin')
  );
$$;

revoke all on function can_manage_spend(uuid) from public;
grant execute on function can_manage_spend(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- 1 — the caps themselves
-- ----------------------------------------------------------------------------

create table spend_caps (
  org_id      uuid not null references orgs(id) on delete cascade,

  /*
    NULL project_id is the ORG-WIDE DEFAULT for that kind — the row a new
    project inherits until someone sets one for it. Modelled as a nullable
    column with two partial unique indexes rather than a sentinel uuid, because
    a sentinel would need a matching row in `projects` that does not exist.
  */
  project_id  uuid references projects(id) on delete cascade,

  /*
    Same vocabulary as usage_ledger.kind, and checked against it, so a cap can
    never be written for a kind that cannot be billed. A cap on a misspelled
    kind is a cap that silently never fires.
  */
  kind        text not null check (kind in
                ('ocr_page','vision_image','embedding','generation','rerank')),

  cap_usd     numeric(10,6) not null check (cap_usd >= 0),

  note        text,
  updated_by  uuid references auth.users(id),
  updated_at  timestamptz not null default now(),

  constraint spend_caps_note_len check (note is null or char_length(note) <= 500)
);

-- One cap per (org, project, kind) and one per (org, kind) default. Two partial
-- indexes because NULL is never equal to NULL in a unique constraint, so a
-- plain UNIQUE would happily accept a hundred org-wide defaults.
create unique index spend_caps_project_key
  on spend_caps (org_id, project_id, kind) where project_id is not null;
create unique index spend_caps_org_default_key
  on spend_caps (org_id, kind) where project_id is null;

create index on spend_caps (org_id);

alter table spend_caps enable row level security;

/*
  Readable by any member — a junior about to trigger an ingest is entitled to
  know the ceiling they are working under, and hiding it produces a refusal
  they cannot explain.

  Writable only by admin and above. Spending someone else's money is an
  administrative act.
*/
create policy spend_caps_select on spend_caps
  for select to authenticated
  using (is_org_member(org_id));

create policy spend_caps_insert on spend_caps
  for insert to authenticated
  with check (can_manage_spend(org_id));

create policy spend_caps_update on spend_caps
  for update to authenticated
  using (can_manage_spend(org_id))
  with check (can_manage_spend(org_id));

create policy spend_caps_delete on spend_caps
  for delete to authenticated
  using (can_manage_spend(org_id));

/*
  RESTRICTIVE, matching every other table: an agent principal reads the corpus
  and spends against its own run. It does not set its own ceiling.
*/
create policy agent_cage on spend_caps
  as restrictive for all to authenticated
  using (not is_agent() or org_id = agent_org())
  with check (not is_agent());


/*
  THE GRANT, WHICH IS NOT OPTIONAL AND IS NOT THE POLICY.

  A policy decides WHICH ROWS a role may touch. A grant decides whether the role
  may touch the table at all, and 0008 removed the blanket grants that used to
  make this invisible. With policies and no grant, every statement fails with
  `permission denied for table spend_caps` — measured, on the first run of
  `npm run spend-checks`, before this line existed.

  Each verb here is backed by a policy above and none is granted beyond them:
  0012's rule is that a write grant no policy backs is a hole waiting for
  someone to add a permissive policy later and not notice what it opened.
*/
grant select, insert, update, delete on spend_caps to authenticated;


-- ----------------------------------------------------------------------------
-- 2 — what has been spent
-- ----------------------------------------------------------------------------

/*
  Spend to date, from the ledger, for one project and kind.

  SECURITY DEFINER because `usage_ledger` is readable only through policies
  keyed on auth.uid(), and this must answer for the caller without handing them
  the whole ledger. Membership is restated below, as every definer in this
  schema must — `postgres` owns these tables and carries BYPASSRLS, so a
  definer that forgets is a hole, not a shortcut.
*/
create or replace function spend_to_date(
  p_org_id     uuid,
  p_kind       text,
  p_project_id uuid default null
)
returns numeric
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare v_total numeric;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if not is_org_member(p_org_id) then
    raise exception 'not a member of org %', p_org_id using errcode = '42501';
  end if;

  select coalesce(sum(usd), 0) into v_total
    from usage_ledger
   where org_id = p_org_id
     and kind = p_kind
     and (p_project_id is null or project_id = p_project_id);

  return v_total;
end $$;


-- ----------------------------------------------------------------------------
-- 3 — the gate
-- ----------------------------------------------------------------------------

/*
  Ask BEFORE spending. Returns a decision and the numbers behind it, so a
  refusal can be shown to a user as a sentence rather than a 403.

  `allowed = false` means DO NOT MAKE THE CALL. It is not advisory, and the
  route that ignores it is the bug.

  NO CAP CONFIGURED IS NOT UNLIMITED — it is `allowed = true` with
  `cap_usd = null` and reason 'no_cap_configured', reported distinctly so a
  project running without a ceiling is visible as such rather than looking
  identical to one comfortably inside its budget. S4 sets a default at
  onboarding; until then, absence is reported, not assumed.
*/
create or replace function spend_gate(
  p_org_id        uuid,
  p_kind          text,
  p_estimated_usd numeric,
  p_project_id    uuid default null
)
returns table (
  allowed     boolean,
  reason      text,
  cap_usd     numeric,
  spent_usd   numeric,
  headroom    numeric,
  estimated   numeric
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_cap   numeric;
  v_spent numeric;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if not is_org_member(p_org_id) then
    raise exception 'not a member of org %', p_org_id using errcode = '42501';
  end if;

  if p_estimated_usd is null or p_estimated_usd < 0 then
    raise exception 'estimated spend must be zero or more, got %', p_estimated_usd
      using errcode = '22023';
  end if;

  /*
    A caged agent may only ask about its own org. It cannot probe another
    tenant's budget, which would otherwise be a slow read of how much work that
    tenant is doing.
  */
  if is_agent() and p_org_id <> agent_org() then
    raise exception 'caged agent cannot read spend for org %', p_org_id
      using errcode = '42501';
  end if;

  -- Project cap first, org-wide default second. Most specific wins.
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

  if v_cap is null then
    return query select
      true, 'no_cap_configured'::text, null::numeric, v_spent, null::numeric, p_estimated_usd;
    return;
  end if;

  if v_spent >= v_cap then
    return query select
      false, 'cap_reached'::text, v_cap, v_spent, 0::numeric, p_estimated_usd;
    return;
  end if;

  /*
    The estimate must fit in what is LEFT, not merely be smaller than the cap.
    Comparing against the cap rather than the headroom is how a budget gets
    spent several times over, one call at a time, each of them individually
    "under the cap".
  */
  if v_spent + p_estimated_usd > v_cap then
    return query select
      false, 'would_exceed_cap'::text, v_cap, v_spent, v_cap - v_spent, p_estimated_usd;
    return;
  end if;

  return query select
    true, 'within_cap'::text, v_cap, v_spent, v_cap - v_spent, p_estimated_usd;
end $$;


-- ----------------------------------------------------------------------------
-- 4 — setting a cap
-- ----------------------------------------------------------------------------

/*
  Written through a function rather than a bare INSERT so that "org-wide
  default" and "this project" are one call with one upsert target, and so the
  admin check is stated once. The policies above still apply — this is
  SECURITY INVOKER on purpose, so an admin's own permissions are what decide.
*/
create or replace function set_spend_cap(
  p_org_id     uuid,
  p_kind       text,
  p_cap_usd    numeric,
  p_project_id uuid default null,
  p_note       text default null
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if p_project_id is null then
    insert into spend_caps (org_id, project_id, kind, cap_usd, note, updated_by, updated_at)
    values (p_org_id, null, p_kind, p_cap_usd, p_note, (select auth.uid()), now())
    on conflict (org_id, kind) where project_id is null
    do update set cap_usd = excluded.cap_usd,
                  note = excluded.note,
                  updated_by = excluded.updated_by,
                  updated_at = now();
  else
    insert into spend_caps (org_id, project_id, kind, cap_usd, note, updated_by, updated_at)
    values (p_org_id, p_project_id, p_kind, p_cap_usd, p_note, (select auth.uid()), now())
    on conflict (org_id, project_id, kind) where project_id is not null
    do update set cap_usd = excluded.cap_usd,
                  note = excluded.note,
                  updated_by = excluded.updated_by,
                  updated_at = now();
  end if;
end $$;


-- 0011: a new routine carries PUBLIC EXECUTE on this database whatever the
-- default privileges say. Measured twice. Never omit this.
select karant_lock_down_routines();
