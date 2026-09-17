-- ============================================================================
-- 0082 — ONE PERSON, SEVERAL ROLES  (#169)
-- ============================================================================
--
-- Asked for from the chain form: "solexskub90@gmail.com is an Admin but can be
-- a Tester role as well", and "Test can be DBA as well". Plus: owner, admin and
-- project_manager should all be able to hand roles out.
--
-- ----------------------------------------------------------------------------
-- WHY A SECOND TABLE AND NOT A SECOND `org_members` ROW
-- ----------------------------------------------------------------------------
--
-- `org_members` is `primary key (org_id, user_id)` — 0001, and therefore inside
-- the range CLAUDE.md says to stop at. Dropping that key is not merely a
-- protected edit, it is a wide one. Measured before choosing:
--
--   · `visible_project_ids()` is `array_agg(p.id)` over a join to org_members
--     with NO DISTINCT (0046_factory_prerequisites.sql:92). Two rows per member
--     and every project appears twice — `array_length` doubles, and the number
--     `karant_whoami` reports as "visible projects" doubles with it.
--   · `karant_whoami()` returns one row per membership and orders by
--     `(o.name, o.id)` (0076:491). Two memberships in ONE org tie on both keys,
--     so their order is undefined — which is the exact bug 0046's ORDER BY was
--     added to close.
--   · `org_member_list()` would show one human twice, with two different ranks.
--   · `org_add_member_by_email` counts rows for the user and answers
--     `already_member`, so the second role could not be added by the door that
--     exists for adding people.
--
-- None of those are hard to fix. All of them are load-bearing, and fixing four
-- functions to add one feature is how a security model acquires a quiet hole.
-- So the primary role stays exactly where it is, and ADDITIONAL roles live
-- here. Every function above keeps reading `org_members` and keeps its current
-- answer; only the two that decide POWER are widened, below.
--
-- ----------------------------------------------------------------------------
-- WHAT A SECOND ROLE DOES, AND WHAT IT DELIBERATELY DOES NOT
-- ----------------------------------------------------------------------------
--
-- It grants CAPABILITIES — what a person may DO. It does not change PROJECT
-- VISIBILITY — what they may SEE. `visible_project_ids()` still reads the
-- primary role alone.
--
-- That line is drawn on purpose. Visibility is the tenancy boundary this
-- product exists to hold; power is the thing an organisation edits on /admin.
-- Widening the second quietly widening the first is the failure worth avoiding,
-- and a person who genuinely needs to see every project should hold a primary
-- role that says so.
--
-- ----------------------------------------------------------------------------
-- A ROLE CAN ONLY EVER ADD POWER
-- ----------------------------------------------------------------------------
--
-- `karant_clearance` merges with `max()` and `karant_can` with `exists()`. Both
-- are monotone: a second role can raise clearance and grant capabilities, and
-- it can never lower or revoke. So "Admin who is also a Tester" means an admin
-- who ALSO appears as a tester — NOT an admin restricted while testing. If
-- restriction is ever wanted, it is a different feature and it needs a
-- different shape; nothing here should be mistaken for it.
--
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. The table
-- ----------------------------------------------------------------------------

create table if not exists member_roles (
  org_id     uuid not null,
  user_id    uuid not null,
  role_key   text not null,
  -- WHO handed it out. An added role is an act, and 0004's reasoning about
  -- permission changes applies: the grant is worth attributing.
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),

  primary key (org_id, user_id, role_key),

  -- A SECONDARY ROLE CANNOT OUTLIVE THE MEMBERSHIP IT DECORATES. Without this
  -- FK, removing somebody from an organisation would leave rows that
  -- `karant_can` still reads — an ex-member holding a capability, which is the
  -- worst kind of leftover.
  foreign key (org_id, user_id) references org_members(org_id, user_id) on delete cascade,

  -- The organisation must actually define the role. Same rule
  -- `org_members_role_fk` enforces on the primary role (0076:392), and the same
  -- reason: the database decides, so PostgREST and the MCP server are covered
  -- by the same copy the app is.
  foreign key (org_id, role_key) references org_roles(org_id, key) on delete cascade
);

create index if not exists member_roles_user_idx on member_roles (user_id);
create index if not exists member_roles_org_role_idx on member_roles (org_id, role_key);

comment on table member_roles is
  'ADDITIONAL roles a person holds in an organisation, beside the primary role '
  'in org_members. Grants capabilities and clearance; never project visibility. '
  'A role here can only ADD power — see 0082 header.';

-- ----------------------------------------------------------------------------
-- 2. `owner` IS NEVER A SECONDARY ROLE
-- ----------------------------------------------------------------------------
--
-- 0004's last-owner guard counts owners in `org_members`. A secondary `owner`
-- row would be invisible to it, so an organisation could reach a state the
-- guard believes is impossible: no owner in org_members, an owner in
-- member_roles, and a guard reporting the org ownerless while somebody still
-- holds owner power. Ownership stays one thing, in one place.
-- ----------------------------------------------------------------------------

create or replace function member_roles_no_owner()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.role_key = 'owner' then
    raise exception 'owner cannot be a secondary role — set it as the primary role instead'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists member_roles_no_owner_trg on member_roles;
create trigger member_roles_no_owner_trg
  before insert or update on member_roles
  for each row execute function member_roles_no_owner();

-- ----------------------------------------------------------------------------
-- 3. RLS — read it if you are in the org, write it if you may manage people
-- ----------------------------------------------------------------------------

alter table member_roles enable row level security;
alter table member_roles force row level security;

-- The agent cage, restated. Every table 0001 created carries one; a table added
-- later without one is a hole the cage does not cover.
drop policy if exists agent_cage on member_roles;
create policy agent_cage on member_roles as restrictive for all to authenticated
  using (not is_agent())
  with check (not is_agent());

drop policy if exists sel on member_roles;
create policy sel on member_roles for select to authenticated
  using (is_org_member(org_id));

drop policy if exists ins on member_roles;
create policy ins on member_roles for insert to authenticated
  with check (can_manage_permissions(org_id));

drop policy if exists del on member_roles;
create policy del on member_roles for delete to authenticated
  using (can_manage_permissions(org_id));

-- No UPDATE policy, deliberately: a role is added or removed, never edited into
-- a different one. An UPDATE path would be a second way to reach the same state
-- with none of the trigger's attention on it.

grant select, insert, delete on member_roles to authenticated;

-- ----------------------------------------------------------------------------
-- 4. THE TWO FUNCTIONS THAT DECIDE POWER NOW READ BOTH TABLES
-- ----------------------------------------------------------------------------
--
-- Both were already shaped for this. `karant_clearance` aggregates with max()
-- over rows rather than selecting a scalar, and `karant_can` asks exists().
-- Neither needed rewriting — only a second source unioned in.
-- ----------------------------------------------------------------------------

create or replace function karant_clearance(check_org uuid)
returns smallint
language sql stable security definer
set search_path = public, pg_temp
as $$
  select coalesce(max(rank), 0)::smallint from (
    -- the primary role
    select coalesce(r.rank, role_rank(m.role)) as rank
      from org_members m
      left join org_roles r on r.org_id = m.org_id and r.key = m.role
     where m.org_id = check_org
       and m.user_id = (select auth.uid())
    union all
    -- every additional role
    select coalesce(r.rank, role_rank(mr.role_key))
      from member_roles mr
      join org_members m
        on m.org_id = mr.org_id and m.user_id = mr.user_id
      left join org_roles r on r.org_id = mr.org_id and r.key = mr.role_key
     where mr.org_id = check_org
       and mr.user_id = (select auth.uid())
  ) ranks;
$$;

revoke all on function karant_clearance(uuid) from public;
grant execute on function karant_clearance(uuid) to authenticated;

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
  ) or exists (
    select 1
      from member_roles mr
      join org_members m
        on m.org_id = mr.org_id and m.user_id = mr.user_id
      join role_permissions rp
        on rp.org_id = mr.org_id and rp.role_key = mr.role_key and rp.capability = cap
     where mr.org_id = check_org
       and mr.user_id = (select auth.uid())
       and rp.granted
  );
$$;

revoke all on function karant_can(uuid, text) from public;
grant execute on function karant_can(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. OWNER, ADMIN **AND PROJECT MANAGER** MAY HAND ROLES OUT
-- ----------------------------------------------------------------------------
--
-- Asked for directly. It cannot be done by granting the capabilities alone, and
-- the reason is arithmetic rather than policy:
--
--   rank = greatest(min_rank, max(rank_floor of granted capabilities))   0076:163
--
-- `manage_people` and `manage_permissions` are the ONLY capabilities with
-- rank_floor 40. Grant either to project_manager and its derived rank becomes
-- 40 — identical to admin, everywhere, including the two policies that gate on
-- `karant_clearance(...) >= 40` (0003:270, 0063:106). "Project Manager can add
-- people" would silently also mean "Project Manager is an Admin".
--
-- So the floors come DOWN to 30, and `admin` is pinned at 40 by its own
-- min_rank so it does not come down with them. Without the pin, admin derives
-- to 30 — because those two capabilities were the only thing holding it at 40 —
-- and the ladder collapses in the other direction.
--
-- Net: owner 50 · admin 40 · project_manager 30, all three able to manage
-- people and permissions, and the >= 40 policies still mean owner and admin.
-- ----------------------------------------------------------------------------

update permission_capabilities
   set rank_floor = 30
 where key in ('manage_people', 'manage_permissions');

-- The pin. `min_rank` is described in 0076 as "a FLOOR the derivation may not
-- go below", and owner already uses it for exactly this purpose.
update org_roles set min_rank = 40 where key = 'admin' and min_rank < 40;

-- Grant both capabilities to project_manager in every organisation that has the
-- role. `on conflict` because 0076 seeds a row per (role, capability) whether
-- granted or not — the cell exists, it is the value that changes.
insert into role_permissions (org_id, role_key, capability, granted)
select r.org_id, r.key, c.key, true
  from org_roles r
  cross join (values ('manage_people'), ('manage_permissions')) as c(key)
 where r.key = 'project_manager'
on conflict (org_id, role_key, capability) do update set granted = true;

-- Re-derive every rank, since both the floors and one min_rank moved.
do $$
declare rec record;
begin
  for rec in select org_id, key from org_roles loop
    perform karant_recompute_role_rank(rec.org_id, rec.key);
  end loop;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. NEW ORGANISATIONS GET THE SAME SHAPE
-- ----------------------------------------------------------------------------
--
-- The seed in 0076 writes admin with `min_rank 0` and grants project_manager
-- nothing. An org created after this migration would therefore come up with the
-- old arrangement, and the difference between two orgs would be the date one of
-- them was made. Patched at the source instead.
-- ----------------------------------------------------------------------------

create or replace function karant_seed_org_permissions_0082()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  /*
    RUNS AFTER `orgs_seed_roles`, and the name is what makes that true:
    Postgres fires triggers of the same event in ALPHABETICAL order, and
    `orgs_seed_roles_0082` sorts after `orgs_seed_roles`. A second trigger
    rather than a rewritten `karant_seed_default_roles` because rewriting it
    means copying sixty lines that 0076 owns, and the copy is what drifts.
  */
  update org_roles set min_rank = 40
   where org_id = new.id and key = 'admin' and min_rank < 40;

  /* 0076 grants project_manager everything EXCEPT manage_permissions. #169
     wants it too, so the exclusion goes. */
  update role_permissions set granted = true
   where org_id = new.id and role_key = 'project_manager'
     and capability in ('manage_people', 'manage_permissions');

  perform karant_recompute_role_rank(new.id, 'admin');
  perform karant_recompute_role_rank(new.id, 'project_manager');
  return new;
end;
$$;

revoke all on function karant_seed_org_permissions_0082() from public;

drop trigger if exists orgs_seed_roles_0082 on orgs;
create trigger orgs_seed_roles_0082
  after insert on orgs
  for each row execute function karant_seed_org_permissions_0082();

comment on function karant_seed_org_permissions_0082() is
  'Applies 0082''s arrangement to a NEW organisation, after 0076''s seeding '
  'trigger. Without it an org created after 0082 comes up with admin at rank '
  '30 — because 0082 lowered the only two floors that held admin at 40.';

select karant_lock_down_routines();
