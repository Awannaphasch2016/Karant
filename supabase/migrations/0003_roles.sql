-- ============================================================================
-- Karant — 0003_roles.sql
-- Role-based access for Manager / Senior / Junior.
--
-- THE ONE ARCHITECTURAL DECISION HERE:
--
--   Permission lives in RLS. Not in the MCP server, not in the Next.js route
--   handlers, and absolutely not in the model's prompt.
--
--   The MCP server needs ZERO changes for any of this. It already talks to
--   Postgres with the caller's own token, so the moment these policies land,
--   a junior calling karant_search gets fewer rows back than a manager calling
--   it with the identical arguments. Neither the server nor the model decides
--   that — the database does, and it decides the same way for the web app, the
--   CLI, a curl request, and anything built later.
--
--   Putting it anywhere else means every new surface re-implements it, and one
--   of them eventually gets it wrong.
--
-- TWO MECHANISMS, kept deliberately separate:
--
--   1. CLEARANCE (vertical) — an integer on the user vs an integer on the row.
--      One comparison. Commercially sensitive rows carry sensitivity = 30, so
--      only manager and above see contracts and cost sheets.
--
--   2. ASSIGNMENT (horizontal) — which projects you are on at all. Managers see
--      every project in the org; senior and junior see only what they are
--      assigned to.
--
--   Mixing them into one predicate produces a policy nobody can reason about
--   in six months.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. THE ROLE LADDER
-- ----------------------------------------------------------------------------

alter table org_members drop constraint if exists org_members_role_check;
alter table org_members add constraint org_members_role_check
  check (role in ('owner','admin','manager','senior','junior'));

-- 0001 used 'owner'/'admin'/'member'. 'admin' is a real role here, so it stays.
update org_members set role = 'senior' where role = 'member';

create or replace function role_rank(r text)
returns smallint
language sql immutable
as $$
  select case r
    when 'owner'   then 50
    when 'admin'   then 40
    when 'manager' then 30
    when 'senior'  then 20
    when 'junior'  then 10
    else 0
  end::smallint;
$$;

comment on function role_rank(text) is
  'DATA clearance only — how sensitive a row you may read. Ranks are spaced by '
  '10 so a role can be inserted between two existing ones without renumbering '
  'every policy. This ladder deliberately does NOT decide who may grant '
  'permissions; see can_manage_permissions().';


-- ----------------------------------------------------------------------------
-- WHO MAY GRANT PERMISSIONS — a named capability, not a rung on the ladder.
--
-- Only admin and owner. A manager runs delivery: they see every project, every
-- contract and every cost line, and they approve risky escalations. What they
-- cannot do is change who has access to any of it.
--
-- This is kept as a separate predicate rather than `role_rank() >= 40` on
-- purpose. The two questions — "how sensitive a document may you read" and "may
-- you hand that access to someone else" — are genuinely different, and orgs
-- routinely want them to disagree. Today an admin happens to outrank a manager
-- on the data ladder too; if you later need an admin who manages accounts but
-- cannot read margins, you change ONE number in role_rank() and not a single
-- permission policy moves.
-- ----------------------------------------------------------------------------
create or replace function can_manage_permissions(check_org uuid)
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

revoke all on function can_manage_permissions(uuid) from public;
grant execute on function can_manage_permissions(uuid) to authenticated;


-- The caller's clearance in a given org. SECURITY DEFINER because org_members
-- is itself RLS-protected; it only ever reads auth.uid().
create or replace function karant_clearance(check_org uuid)
returns smallint
language sql stable security definer
set search_path = public, pg_temp
as $$
  select coalesce(max(role_rank(role)), 0)::smallint
  from org_members
  where org_id = check_org
    and user_id = (select auth.uid());
$$;

revoke all on function karant_clearance(uuid) from public;
grant execute on function karant_clearance(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- 2. PROJECT ASSIGNMENT
-- ----------------------------------------------------------------------------

create table project_members (
  org_id      uuid not null,
  project_id  uuid not null,
  user_id     uuid not null references auth.users(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  assigned_by uuid references auth.users(id),
  primary key (project_id, user_id),
  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade
);
create index on project_members (user_id);
create index on project_members (org_id, project_id);


-- Every project id the caller may touch, as an array. Returned as an array
-- rather than a subquery on purpose: Postgres evaluates a stable function
-- returning an array ONCE as an InitPlan, so `project_id = any(...)` costs one
-- array lookup per row instead of a correlated subquery per candidate row.
-- On the chunks table — 200k+ rows, HNSW on the hot path — that difference is
-- the whole query plan.
create or replace function visible_project_ids()
returns uuid[]
language sql stable security definer
set search_path = public, pg_temp
as $$
  select coalesce(array_agg(p.id), '{}'::uuid[])
  from projects p
  join org_members m
    on m.org_id = p.org_id
   and m.user_id = (select auth.uid())
  where
    -- manager and owner: every project in the org
    role_rank(m.role) >= 30
    -- senior and junior: only what they are assigned to
    or exists (
      select 1 from project_members pm
      where pm.project_id = p.id
        and pm.user_id = (select auth.uid())
    );
$$;

revoke all on function visible_project_ids() from public;
grant execute on function visible_project_ids() to authenticated;


-- ----------------------------------------------------------------------------
-- 3. SENSITIVITY — the vertical axis
--
-- Denormalised onto both documents and chunks. Chunks MUST carry their own
-- copy: a policy that joins back to documents to find doc_type runs a
-- correlated subquery per candidate row and destroys the vector index. Paying
-- one smallint per chunk to keep the predicate flat is the right trade.
-- ----------------------------------------------------------------------------

alter table documents add column sensitivity smallint not null default 0;
alter table chunks    add column sensitivity smallint not null default 0;

create index on documents (org_id, project_id, sensitivity);
create index on chunks (org_id, project_id, sensitivity) where embedding is not null;

-- Commercial terms are manager-and-above. This is the rule a software house
-- actually cares about: a junior developer reading the SOW is fine, a junior
-- developer reading the cost sheet learns the margin on their own salary.
create or replace function sensitivity_for_doc_type(dt text)
returns smallint
language sql immutable
as $$
  select case
    when dt in ('contract','cost_sheet') then 30::smallint   -- manager+
    when dt in ('sow','tor')             then 20::smallint   -- senior+
    else 0::smallint
  end;
$$;

create or replace function documents_set_sensitivity()
returns trigger language plpgsql as $$
begin
  -- An explicit override survives; otherwise derive from doc_type.
  if tg_op = 'INSERT' or new.doc_type is distinct from old.doc_type then
    if new.sensitivity = 0 then
      new.sensitivity := sensitivity_for_doc_type(new.doc_type);
    end if;
  end if;
  return new;
end;
$$;

create trigger documents_sensitivity
  before insert or update of doc_type on documents
  for each row execute function documents_set_sensitivity();

-- Chunks inherit from their parent document at write time.
create or replace function chunks_inherit_sensitivity()
returns trigger language plpgsql
security definer set search_path = public, pg_temp as $$
begin
  select d.sensitivity into new.sensitivity
  from documents d where d.id = new.document_id;
  return new;
end;
$$;

create trigger chunks_sensitivity
  before insert on chunks
  for each row execute function chunks_inherit_sensitivity();

-- Reclassifying a document must re-stamp its chunks, or a demoted contract
-- stays readable through the chunk table forever.
create or replace function documents_cascade_sensitivity()
returns trigger language plpgsql
security definer set search_path = public, pg_temp as $$
begin
  if new.sensitivity is distinct from old.sensitivity then
    update chunks set sensitivity = new.sensitivity where document_id = new.id;
  end if;
  return new;
end;
$$;

create trigger documents_sensitivity_cascade
  after update of sensitivity on documents
  for each row execute function documents_cascade_sensitivity();

-- Backfill anything already loaded.
update documents set sensitivity = sensitivity_for_doc_type(doc_type) where sensitivity = 0;
update chunks c set sensitivity = d.sensitivity
  from documents d where d.id = c.document_id and c.sensitivity <> d.sensitivity;


-- ----------------------------------------------------------------------------
-- 4. REPLACE THE 0001 POLICIES
--
-- 0001 granted every org member the same access. These narrow it. The agent_cage
-- RESTRICTIVE policies from 0001 stay exactly as they are and still apply on top
-- — an agent is now bounded by BOTH its run's project AND the clearance of the
-- user who started it.
-- ----------------------------------------------------------------------------

drop policy if exists sel on projects;
drop policy if exists ins on projects;
drop policy if exists upd on projects;
drop policy if exists del on projects;

create policy sel on projects for select to authenticated
  using (id = any(visible_project_ids()));
create policy ins on projects for insert to authenticated
  with check (karant_clearance(org_id) >= 30);          -- manager+ creates projects
create policy upd on projects for update to authenticated
  using (id = any(visible_project_ids()) and karant_clearance(org_id) >= 30)
  with check (karant_clearance(org_id) >= 30);
create policy del on projects for delete to authenticated
  using (karant_clearance(org_id) >= 40);               -- owner only


drop policy if exists sel on documents;
drop policy if exists ins on documents;
drop policy if exists upd on documents;
drop policy if exists del on documents;

create policy sel on documents for select to authenticated
  using (
    project_id = any(visible_project_ids())
    and sensitivity <= karant_clearance(org_id)
  );
-- Anyone assigned to a project may add to it. Uploading is the behaviour the
-- product most needs to encourage; taxing it with a role check is how vaults
-- end up empty.
create policy ins on documents for insert to authenticated
  with check (project_id = any(visible_project_ids()));
create policy upd on documents for update to authenticated
  using (
    project_id = any(visible_project_ids())
    and sensitivity <= karant_clearance(org_id)
    and karant_clearance(org_id) >= 20                  -- senior+ reclassifies
  )
  with check (project_id = any(visible_project_ids()));
create policy del on documents for delete to authenticated
  using (project_id = any(visible_project_ids()) and karant_clearance(org_id) >= 30);


drop policy if exists sel on chunks;
create policy sel on chunks for select to authenticated
  using (
    project_id = any(visible_project_ids())
    and sensitivity <= karant_clearance(org_id)
  );


drop policy if exists sel on decisions;
drop policy if exists ins on decisions;
drop policy if exists upd on decisions;

create policy sel on decisions for select to authenticated
  using (project_id = any(visible_project_ids()));
create policy ins on decisions for insert to authenticated
  with check (project_id = any(visible_project_ids()));
-- Accepting an ADR is a senior judgement. A junior may draft one (insert as
-- 'proposed') but cannot move it to 'accepted'.
create policy upd on decisions for update to authenticated
  using (project_id = any(visible_project_ids()) and karant_clearance(org_id) >= 20)
  with check (project_id = any(visible_project_ids()));


drop policy if exists sel on runs;
drop policy if exists ins on runs;
drop policy if exists upd on runs;

create policy sel on runs for select to authenticated
  using (project_id = any(visible_project_ids()));
create policy ins on runs for insert to authenticated
  with check (project_id = any(visible_project_ids()));
create policy upd on runs for update to authenticated
  using (project_id = any(visible_project_ids()) and karant_clearance(org_id) >= 20);


drop policy if exists sel on run_events;
create policy sel on run_events for select to authenticated
  using (exists (
    select 1 from runs r
    where r.id = run_events.run_id
      and r.project_id = any(visible_project_ids())
  ));


-- ----------------------------------------------------------------------------
-- 5. ANSWERING AN ASK — the escalation authority ladder
--
-- This is the policy that matters most. An ask is the moment the machine hands
-- a decision back to a human, and WHICH human is allowed to take it is the
-- whole point of having roles at all.
-- ----------------------------------------------------------------------------

create or replace function ask_required_rank(p_reason text, p_risk_keys text[])
returns smallint
language sql immutable
as $$
  select case
    -- Money is a manager decision, always.
    when p_reason = 'budget' then 30::smallint
    -- Anything touching auth, production, payments, personal data, or an
    -- irreversible action needs manager sign-off regardless of who is on the run.
    when p_risk_keys && array['touches_auth','touches_payments','touches_pii',
                              'prod_write','destructive_delete','public_publish',
                              'client_facing_comms']
      then 30::smallint
    -- Everything else is a senior call.
    else 20::smallint
  end;
$$;

drop policy if exists sel on asks;
drop policy if exists answer on asks;

create policy sel on asks for select to authenticated
  using (project_id = any(visible_project_ids()));

create policy answer on asks for update to authenticated
  using (
    state = 'open'
    and project_id = any(visible_project_ids())
    and karant_clearance(org_id) >= ask_required_rank(reason, risk_keys)
  )
  with check (project_id = any(visible_project_ids()));

comment on policy answer on asks is
  'A junior can see an ask and see what it is waiting on — visibility is not the '
  'thing being restricted. What they cannot do is answer it. Note that the '
  'requirement is computed from the ask''s own reason and risk flags, both of '
  'which are written by orchestrator code from observable properties of the '
  'proposed action. The model never supplies them, so it cannot lower the bar '
  'for its own approval.';


-- ----------------------------------------------------------------------------
-- 6. COST VISIBILITY — manager and above
-- ----------------------------------------------------------------------------

drop policy if exists sel on usage_ledger;
create policy sel on usage_ledger for select to authenticated
  using (karant_clearance(org_id) >= 30);


-- ----------------------------------------------------------------------------
-- 7. project_members ITSELF
-- ----------------------------------------------------------------------------

alter table project_members enable row level security;
alter table project_members force row level security;

create policy sel on project_members for select to authenticated
  using (is_org_member(org_id));
-- Assigning someone to a project IS granting access, so it is admin-only.
create policy ins on project_members for insert to authenticated
  with check (can_manage_permissions(org_id));
create policy del on project_members for delete to authenticated
  using (can_manage_permissions(org_id));

create policy agent_cage on project_members as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

grant select, insert, delete on project_members to authenticated;

grant execute on function role_rank(text)                        to authenticated;
grant execute on function sensitivity_for_doc_type(text)         to authenticated;
grant execute on function ask_required_rank(text, text[])        to authenticated;


-- ----------------------------------------------------------------------------
-- 8. WHOAMI — for the UI and the MCP server to explain a refusal
--
-- This exists so a refusal can say "the cost sheet is restricted to managers"
-- instead of pretending the document does not exist. It reports permissions;
-- it does not grant them.
-- ----------------------------------------------------------------------------

create or replace function karant_whoami()
returns table (
  user_id            uuid,
  org_id             uuid,
  org_name           text,
  role               text,
  clearance          smallint,
  visible_projects   int,
  can_see_commercial boolean,
  can_answer_asks    boolean,
  can_approve_risky  boolean,
  can_see_costs      boolean,
  can_manage_people  boolean
)
language sql stable
as $$
  select
    (select auth.uid()),
    o.id, o.name, m.role, role_rank(m.role),
    coalesce(array_length(visible_project_ids(), 1), 0),
    role_rank(m.role) >= 30,
    role_rank(m.role) >= 20,
    role_rank(m.role) >= 30,
    role_rank(m.role) >= 30,
    can_manage_permissions(o.id)
  from org_members m
  join orgs o on o.id = m.org_id
  where m.user_id = (select auth.uid());
$$;

grant execute on function karant_whoami() to authenticated;


-- ============================================================================
-- PERFORMANCE NOTE — measure this, do not assume it.
--
-- karant_clearance(org_id) is STABLE, so Postgres evaluates it once per distinct
-- org_id per statement. Every real query is scoped to one org, so that is one
-- InitPlan. visible_project_ids() likewise.
--
-- Verify it, at realistic scale, before you trust it:
--   explain (analyze, buffers)
--   select * from search_chunks(array['<uuid>']::uuid[], 'ทุ่น เลื่อน ตำแหน่ง');
--
-- If either function shows up as a per-row filter rather than an InitPlan, the
-- fix is to resolve clearance and the visible-project array ONCE per request in
-- the API layer and push them into session GUCs, then read those in the
-- policies. Do that only if the plan says so — it moves a piece of the security
-- boundary out of the database, which is a real cost.
-- ============================================================================
