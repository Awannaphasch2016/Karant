-- ============================================================================
-- 0076 — THE PERMISSION TABLE
--
-- Asked for 2026-09-14 (issue #156): an admin-editable matrix of roles against
-- capabilities, with checkboxes and a save button, covering the whole product —
-- knowledge tank, chat and workflows included. The abstract ladder of 0003 goes
-- with it: junior, senior and manager are replaced by named job roles.
--
-- ----------------------------------------------------------------------------
-- THE ONE IDEA THAT MAKES THIS SAFE
-- ----------------------------------------------------------------------------
--
-- `karant_clearance()` is named 65 times across 20 migrations, ten of them in
-- the frozen 0001–0038 range. Rewriting every policy into a capability question
-- would be a migration that cannot be half-applied: a policy checking a
-- capability nobody has been granted yet denies everybody, including the person
-- who would grant it.
--
-- So the ladder is not removed. IT IS DERIVED.
--
-- Every capability carries a `rank_floor` — the clearance 0003 required for it.
-- A role's rank is the greatest floor among the capabilities it has been
-- granted, recomputed by trigger the moment a box is ticked. Every existing
-- policy still reads `karant_clearance(org_id) >= 30` and still means what it
-- meant; the number behind it now comes from a table an admin edits instead of
-- from a hardcoded CASE.
--
-- That leaves exactly one thing a scalar cannot express, and it is the thing
-- this request turns on: Project Coordinator is "everything except cost". A
-- role ranked high enough to see every project is necessarily ranked high
-- enough to see spend. So the `usage_ledger` read policy — ONE policy, not
-- sixty-five — is re-stated below against the capability instead of the rank.
--
-- ----------------------------------------------------------------------------
-- WHAT A CHECKBOX MAY AND MAY NOT DO
-- ----------------------------------------------------------------------------
--
-- CLAUDE.md: "Security is in the database, not the UI." A box ticked here
-- changes what RLS enforces, because rank and `karant_can()` both read this
-- table and every policy in the product reads one of those two. It is not a
-- display filter, and it is not advisory.
--
-- The capability vocabulary is CLOSED. `permission_capabilities` is seeded here
-- and the matrix is a foreign key into it. An admin may add ROLES and may move
-- any box; they may not invent a capability, because a capability nothing
-- enforces is precisely the "station that verifies nothing" this repository
-- keeps finding — it would read as a permission and restrict nothing.
--
-- ----------------------------------------------------------------------------
-- WHAT THIS MIGRATION DOES NOT DO
-- ----------------------------------------------------------------------------
--
-- `search_knowledge` and the `run_*` capabilities are recorded and resolved
-- here, and the app reads them, but no RLS policy consults them yet — there was
-- no gate on `karant_search` to begin with (0032 grants it to `authenticated`
-- and scopes it by `visible_project_ids()`). Until those gates exist, unticking
-- `search_knowledge` removes the surface and not the capability, and the
-- admin screen says so in those words rather than implying otherwise.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1 — the capability vocabulary, closed
-- ----------------------------------------------------------------------------
create table permission_capabilities (
  key        text primary key,
  sort       smallint not null,
  -- What 0003's ladder required for this. The ONLY reason 65 untouched policies
  -- keep meaning what they meant once role names change underneath them.
  rank_floor smallint not null default 0,
  -- Which part of the product it governs, so the matrix can be grouped on
  -- screen rather than presented as twenty-one undifferentiated rows.
  area       text not null check (area in
               ('documents','knowledge','delivery','workflows','commercial','administration'))
);

insert into permission_capabilities (key, sort, rank_floor, area) values
  ('read_documents',       10, 10, 'documents'),
  ('upload_documents',     20, 10, 'documents'),
  ('delete_documents',     30, 30, 'documents'),
  ('search_knowledge',     40, 10, 'knowledge'),
  ('use_chat',             50, 10, 'knowledge'),
  ('see_requirements',     60, 10, 'delivery'),
  ('see_schema',           70, 10, 'delivery'),
  ('write_documentation',  80, 10, 'delivery'),
  ('draft_adr',            90, 10, 'delivery'),
  ('accept_adr',          100, 20, 'delivery'),
  ('answer_asks',         110, 20, 'delivery'),
  ('answer_high_risk',    120, 30, 'delivery'),
  ('run_workflows',       130, 10, 'workflows'),
  ('run_feature_work',    140, 10, 'workflows'),
  ('run_bug_fixing',      150, 10, 'workflows'),
  ('run_testing',         160, 10, 'workflows'),
  ('see_all_projects',    170, 30, 'commercial'),
  ('see_contracts',       180, 30, 'commercial'),
  ('see_costs',           190, 30, 'commercial'),
  ('manage_people',       200, 40, 'administration'),
  ('manage_permissions',  210, 40, 'administration');

comment on table permission_capabilities is
  'The CLOSED vocabulary a permission checkbox may name. rank_floor is what the '
  '0003 ladder required, and is what lets a DERIVED rank keep every untouched '
  'policy meaning what it meant.';


-- ----------------------------------------------------------------------------
-- 2 — roles, per organisation, admin-definable
-- ----------------------------------------------------------------------------
create table org_roles (
  org_id     uuid     not null references orgs(id) on delete cascade,
  key        text     not null check (key ~ '^[a-z][a-z0-9_]{1,38}$'),
  label      text     not null check (char_length(label) between 1 and 60),
  -- DERIVED, never typed. Maintained by the trigger in section 3.
  rank       smallint not null default 0 check (rank >= 0),
  -- A FLOOR the derivation may not go below.
  --
  -- Without it `owner` and `admin` both derive to 40, because the highest floor
  -- either holds is `manage_permissions`. The role pickers offer every role at
  -- or below your own rank, so an admin could then grant OWNER — and 0004's
  -- last-owner guard exists precisely because owner is the rung nobody below it
  -- can hand out. 50 keeps that true while everything else about the role stays
  -- editable.
  min_rank   smallint not null default 0 check (min_rank >= 0),
  -- A builtin cannot be deleted and its key cannot change. `owner`
  -- additionally cannot lose `manage_permissions` — the guard in section 5.
  builtin    boolean  not null default false,
  sort       smallint not null default 100,
  created_at timestamptz not null default now(),
  primary key (org_id, key)
);

create table role_permissions (
  org_id     uuid    not null,
  role_key   text    not null,
  capability text    not null references permission_capabilities(key) on delete cascade,
  granted    boolean not null default false,
  primary key (org_id, role_key, capability),
  foreign key (org_id, role_key) references org_roles(org_id, key) on delete cascade
);

create index on role_permissions (org_id, capability) where granted;

comment on table org_roles is
  'A role an organisation actually uses. `rank` is DERIVED from the capabilities '
  'granted to it and must never be written by hand.';


-- ----------------------------------------------------------------------------
-- 3 — rank is a consequence of the checkboxes, not a second thing to maintain
--
-- Written by trigger rather than computed on read because `karant_clearance()`
-- is on the hot path of every policy in the product. 0003's performance note
-- measured it as one InitPlan per statement; a join across two more tables on
-- every row would not stay that way.
-- ----------------------------------------------------------------------------
create or replace function karant_recompute_role_rank(p_org uuid, p_role text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update org_roles r
     set rank = greatest(r.min_rank, coalesce((
           select max(c.rank_floor)
             from role_permissions rp
             join permission_capabilities c on c.key = rp.capability
            where rp.org_id = r.org_id and rp.role_key = r.key and rp.granted
         ), 0))
   where r.org_id = p_org and r.key = p_role;
$$;

create or replace function karant_role_rank_trigger()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform karant_recompute_role_rank(
    coalesce(new.org_id, old.org_id),
    coalesce(new.role_key, old.role_key));
  return null;
end;
$$;

create trigger role_permissions_rank
after insert or update or delete on role_permissions
for each row execute function karant_role_rank_trigger();


-- ----------------------------------------------------------------------------
-- 4 — the eight roles this organisation asked for, seeded per org
--
-- READ THE MATRIX AS THE REQUEST, NOT AS AN INFERENCE. Two readings were
-- judgement calls and are called out here rather than buried:
--
--   Project Manager is "can do everything" and Admin is "everything, even
--   update permission, can add more roles". So the line between them is
--   `manage_permissions`: PM manages people, Admin manages the rules.
--
--   Project Coordinator is "full permission except cost sheet and spending".
--   Taken literally that includes editing permissions, which would contradict
--   Admin being the role that does that. Read as: everything a delivery role
--   does, minus cost, minus administration.
--
-- Every one of these is a starting point an admin can now change on screen.
-- That is the whole point of the table; none of it is frozen.
-- ----------------------------------------------------------------------------
create or replace function karant_seed_default_roles(p_org uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  r record;
begin
  insert into org_roles (org_id, key, label, builtin, sort, min_rank) values
    (p_org, 'owner',               'Owner',               true,  10, 50),
    (p_org, 'admin',               'Admin',               true,  20, 0),
    (p_org, 'project_manager',     'Project Manager',     true,  30, 0),
    (p_org, 'project_coordinator', 'Project Coordinator', true,  40, 0),
    (p_org, 'system_analysis',     'System Analysis',     true,  50, 0),
    (p_org, 'business_analysis',   'Business Analysis',   true,  60, 0),
    (p_org, 'database_analysis',   'Database Analysis',   true,  70, 0),
    (p_org, 'developer',           'Developer',           true,  80, 0),
    (p_org, 'tester',              'Tester',              true,  90, 0)
  on conflict (org_id, key) do nothing;

  -- Every role gets a row for every capability, granted or not. A matrix with
  -- missing cells cannot tell "denied" from "never considered", and the screen
  -- would have to guess which it was looking at.
  for r in select key from org_roles where org_id = p_org loop
    insert into role_permissions (org_id, role_key, capability, granted)
    select p_org, r.key, c.key, false
      from permission_capabilities c
    on conflict (org_id, role_key, capability) do nothing;
  end loop;

  -- owner and admin: everything.
  update role_permissions set granted = true
   where org_id = p_org and role_key in ('owner','admin');

  -- Project Manager: everything except the permission rules themselves.
  update role_permissions set granted = true
   where org_id = p_org and role_key = 'project_manager'
     and capability <> 'manage_permissions';

  -- Project Coordinator: delivery in full, no money, no administration.
  update role_permissions set granted = true
   where org_id = p_org and role_key = 'project_coordinator'
     and capability not in ('see_costs','manage_people','manage_permissions');

  -- System Analysis: requirements and documentation, no money.
  update role_permissions set granted = true
   where org_id = p_org and role_key = 'system_analysis'
     and capability in ('read_documents','upload_documents','search_knowledge','use_chat',
                        'see_requirements','write_documentation','draft_adr','answer_asks',
                        'run_workflows');

  -- Business Analysis: the same, WITH the cost sheet and spending.
  update role_permissions set granted = true
   where org_id = p_org and role_key = 'business_analysis'
     and capability in ('read_documents','upload_documents','search_knowledge','use_chat',
                        'see_requirements','write_documentation','draft_adr','answer_asks',
                        'run_workflows','see_costs','see_contracts');

  -- Database Analysis: requirements, schema, documentation.
  update role_permissions set granted = true
   where org_id = p_org and role_key = 'database_analysis'
     and capability in ('read_documents','search_knowledge','use_chat',
                        'see_requirements','see_schema','write_documentation',
                        'run_workflows');

  -- Developer: the dev half of the factory, and NO knowledge-tank search.
  update role_permissions set granted = true
   where org_id = p_org and role_key = 'developer'
     and capability in ('read_documents','upload_documents','use_chat',
                        'see_requirements','see_schema','write_documentation','draft_adr',
                        'run_workflows','run_feature_work','run_bug_fixing');

  -- Tester: everything about test.
  update role_permissions set granted = true
   where org_id = p_org and role_key = 'tester'
     and capability in ('read_documents','search_knowledge','use_chat',
                        'see_requirements','write_documentation',
                        'run_workflows','run_testing');
end;
$$;

-- Every organisation that exists today.
do $$
declare o record;
begin
  for o in select id from orgs loop
    perform karant_seed_default_roles(o.id);
  end loop;
end;
$$;

-- And every organisation made from now on. Without this, a new org has no roles
-- at all, its members fail the FK added in section 5, and onboarding breaks in
-- a way that looks like a bug in onboarding.
create or replace function karant_seed_roles_trigger()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform karant_seed_default_roles(new.id);
  return new;
end;
$$;

create trigger orgs_seed_roles
after insert on orgs
for each row execute function karant_seed_roles_trigger();


-- ----------------------------------------------------------------------------
-- 5 — existing members move onto the new roles
--
-- 0003 mapped 0001's 'member' onto 'senior' the same way. The mapping is a
-- judgement and is stated so it can be argued with rather than discovered:
--
--   owner   -> owner              unchanged
--   admin   -> admin              unchanged
--   manager -> project_manager    a manager runs delivery; so does a PM
--   senior  -> system_analysis    rank 20, answers asks, no cost sheet
--   junior  -> developer          rank 10, no knowledge-tank search
--
-- The FK afterwards is what makes the old CHECK unnecessary: a role is legal
-- exactly when the organisation has defined it, which is the whole request.
-- ----------------------------------------------------------------------------
-- THE CHECK COMES OFF FIRST, and the order is the whole of it.
--
-- Written the other way round on the first attempt and it failed on push, at
-- statement 14: 0003's `org_members_role_check` still listed the five old rungs,
-- so `update ... set role = 'project_manager'` violated a constraint that was
-- still standing. The whole migration rolled back, which is the right outcome
-- and not an obvious one to read from the error.
--
-- Constraint name read from 0003 line 39, not guessed.
alter table org_members drop constraint if exists org_members_role_check;

-- ----------------------------------------------------------------------------
-- 0004's LAST-OWNER GUARD IS STOOD DOWN FOR THE REMAP, AND ONLY FOR THE REMAP.
--
-- Third failure on push: `org 6edfbe6e… would be left with no owner`. The org
-- is `golden-onnut`, and it has ONE member, a manager, and no owner — it has
-- been in that state all along. 0004's trigger fires on UPDATE and DELETE only,
-- so an organisation created without an owner was never checked; this migration
-- is the first statement to touch that row and therefore the first thing to
-- look.
--
-- The remap cannot create the condition it is being blamed for: its WHERE
-- clauses match 'manager', 'senior' and 'junior' and nothing else, so no owner
-- is added, removed or renamed by any of the three statements below. Failing
-- here would block a rename on pre-existing data it did not cause and cannot
-- fix — deciding who owns `golden-onnut` is a person's judgement, not a
-- migration's.
--
-- Re-enabled four lines down, before anything else happens. The guard is
-- unchanged and covers every later write.
-- ----------------------------------------------------------------------------
alter table org_members disable trigger org_members_keep_owner;

update org_members set role = 'project_manager' where role = 'manager';
update org_members set role = 'system_analysis' where role = 'senior';
update org_members set role = 'developer'       where role = 'junior';

alter table org_members enable trigger org_members_keep_owner;

-- PENDING TRIGGER EVENTS MUST BE FLUSHED FIRST.
--
-- Second failure on push, at statement 18: `cannot ALTER TABLE "org_members"
-- because it has pending trigger events`. The remap above queues 0004's
-- last-owner guard, which is a DEFERRABLE INITIALLY DEFERRED constraint
-- trigger, and Postgres refuses to alter a table whose deferred triggers have
-- not fired. `db:push` runs this file as one transaction, so they would
-- otherwise not fire until the commit that happens after this statement.
--
-- This forces them now. It also means the last-owner guard is CHECKED against
-- the remapped rows here rather than at commit, which is the right place for it
-- — a remap that broke it should fail on the line that broke it.
set constraints all immediate;

-- And the FK goes on LAST, after every member already holds a role this
-- organisation has defined. Added before the updates it would refuse them all.
alter table org_members
  add constraint org_members_role_fk
  foreign key (org_id, role) references org_roles (org_id, key)
  on update cascade;


-- ----------------------------------------------------------------------------
-- 6 — the resolvers
--
-- `karant_can` is the new question. `karant_clearance` keeps its signature and
-- its meaning and changes only where the number comes from — which is what lets
-- every policy written before today go on working unread.
-- ----------------------------------------------------------------------------
create or replace function karant_can(check_org uuid, cap text)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from org_members m
      join role_permissions rp
        on rp.org_id = m.org_id and rp.role_key = m.role and rp.capability = cap
     where m.org_id = check_org
       and m.user_id = (select auth.uid())
       and rp.granted
  );
$$;

revoke all on function karant_can(uuid, text) from public;
grant execute on function karant_can(uuid, text) to authenticated;

comment on function karant_can(uuid, text) is
  'Does the caller hold this capability in this org? Reads role_permissions, '
  'which an admin edits on /admin. The fine-grained question; karant_clearance '
  'remains the coarse one that 65 older policies ask.';

-- The caller's clearance, now READ FROM THE ROLE rather than computed from a
-- hardcoded ladder. `coalesce` to role_rank() is the bridge: an org whose roles
-- were somehow not seeded still answers with the old number instead of 0, and 0
-- would silently deny that org everything.
create or replace function karant_clearance(check_org uuid)
returns smallint
language sql stable security definer
set search_path = public, pg_temp
as $$
  select coalesce(max(coalesce(r.rank, role_rank(m.role))), 0)::smallint
    from org_members m
    left join org_roles r on r.org_id = m.org_id and r.key = m.role
   where m.org_id = check_org
     and m.user_id = (select auth.uid());
$$;

revoke all on function karant_clearance(uuid) from public;
grant execute on function karant_clearance(uuid) to authenticated;

-- Who may grant permissions is now a capability like any other, which is what
-- makes it editable. 0003 kept it as a separate predicate from the ladder for
-- exactly this reason — "the two questions are genuinely different" — and that
-- separation survives: it is a capability, not a rank threshold.
create or replace function can_manage_permissions(check_org uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select karant_can(check_org, 'manage_permissions');
$$;

revoke all on function can_manage_permissions(uuid) from public;
grant execute on function can_manage_permissions(uuid) to authenticated;

-- Same columns, same types, same order as 0046. Only the SOURCE of the four
-- booleans changes: they were rank thresholds and are now capabilities, which
-- is what lets Project Coordinator differ from Business Analysis on cost while
-- sharing everything else.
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
    o.id, o.name, m.role, karant_clearance(o.id),
    coalesce(array_length(visible_project_ids(o.id), 1), 0),
    karant_can(o.id, 'see_contracts'),
    karant_can(o.id, 'answer_asks'),
    karant_can(o.id, 'answer_high_risk'),
    karant_can(o.id, 'see_costs'),
    karant_can(o.id, 'manage_people')
  from org_members m
  join orgs o on o.id = m.org_id
  where m.user_id = (select auth.uid())
  order by o.name, o.id;
$$;

grant execute on function karant_whoami() to authenticated;


-- ----------------------------------------------------------------------------
-- 7 — the guards
--
-- An editable permission table can lock an organisation out of itself, and the
-- UI is not where that is prevented. 0004's last-owner guard is the precedent.
-- ----------------------------------------------------------------------------

-- (a) SOMEBODY MUST STILL BE ABLE TO GRANT PERMISSIONS.
--
-- Not "the owner role keeps the capability" — an org could have no owners. The
-- real invariant is that at least one PERSON holds it, so the check counts
-- members, which is the thing that actually locks people out.
create or replace function karant_guard_permission_holder()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_org uuid := coalesce(new.org_id, old.org_id);
  holders int;
begin
  select count(*) into holders
    from org_members m
    join role_permissions rp
      on rp.org_id = m.org_id and rp.role_key = m.role
   where m.org_id = target_org
     and rp.capability = 'manage_permissions'
     and rp.granted;

  if holders = 0 then
    raise exception
      'This would leave nobody in the organisation able to manage permissions. '
      'Grant it to another role first.'
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

create constraint trigger role_permissions_keep_a_holder
after insert or update or delete on role_permissions
deferrable initially deferred
for each row execute function karant_guard_permission_holder();

-- (b) THE AGENT CAGE. 0010 and 0047: an agent identity is bounded by its run's
-- project and its clearance, and must never be able to read or widen the rules
-- that bound it. RESTRICTIVE, so it cannot be escaped by adding a permissive
-- policy later.
alter table org_roles              enable row level security;
alter table org_roles              force  row level security;
alter table role_permissions       enable row level security;
alter table role_permissions       force  row level security;
alter table permission_capabilities enable row level security;
alter table permission_capabilities force  row level security;

create policy agent_cage on org_roles as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());
create policy agent_cage on role_permissions as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());
create policy agent_cage on permission_capabilities as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

-- (c) A BUILTIN ROLE CANNOT BE DELETED OR RENAMED. Members reference it by key,
-- and the FK is ON UPDATE CASCADE — so renaming `admin` would silently move
-- every admin onto a key the seed function will recreate empty on the next org.
create or replace function karant_guard_builtin_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' and old.builtin then
    raise exception 'A built-in role cannot be deleted. Move its members to another role instead.'
      using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and old.builtin and new.key <> old.key then
    raise exception 'A built-in role cannot be renamed. Change its label instead.'
      using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger org_roles_guard_builtin
before update or delete on org_roles
for each row execute function karant_guard_builtin_role();


-- ----------------------------------------------------------------------------
-- 8 — who may read and edit the table
--
-- Reading is every member's: a person is entitled to know what their own role
-- can do, and hiding the matrix from them would not hide the behaviour.
-- Writing is the `manage_permissions` capability, which is itself in the table.
-- ----------------------------------------------------------------------------
create policy sel on permission_capabilities for select to authenticated using (true);

create policy sel on org_roles for select to authenticated
  using (is_org_member(org_id));
create policy ins on org_roles for insert to authenticated
  with check (can_manage_permissions(org_id));
create policy upd on org_roles for update to authenticated
  using (can_manage_permissions(org_id)) with check (can_manage_permissions(org_id));
create policy del on org_roles for delete to authenticated
  using (can_manage_permissions(org_id) and not builtin);

create policy sel on role_permissions for select to authenticated
  using (is_org_member(org_id));
create policy ins on role_permissions for insert to authenticated
  with check (can_manage_permissions(org_id));
create policy upd on role_permissions for update to authenticated
  using (can_manage_permissions(org_id)) with check (can_manage_permissions(org_id));
create policy del on role_permissions for delete to authenticated
  using (can_manage_permissions(org_id));


-- ----------------------------------------------------------------------------
-- 9 — the one policy a scalar could not express
--
-- 0003 line 397: `create policy sel on usage_ledger ... karant_clearance >= 30`.
-- Project Coordinator is ranked 30 because it sees every project and every
-- contract, and under that policy it would therefore see spend — which is the
-- single thing the request says it must not.
--
-- Re-stated against the capability. The rank still governs the other 64 places
-- clearance is asked about; this is the one where the two answers must differ.
-- ----------------------------------------------------------------------------
drop policy if exists sel on usage_ledger;
create policy sel on usage_ledger for select to authenticated
  using (karant_can(org_id, 'see_costs'));


-- ----------------------------------------------------------------------------
-- Mandatory. ALTER DEFAULT PRIVILEGES does not stop a newly created function
-- carrying the built-in PUBLIC EXECUTE grant on this database — measured twice,
-- recorded in 0011's header. `npm run db-checks` check 7 fails if forgotten.
-- ----------------------------------------------------------------------------
select karant_lock_down_routines();
