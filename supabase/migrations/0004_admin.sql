-- ============================================================================
-- Karant — 0004_admin.sql
-- Membership management, and the guards that stop it becoming a privilege
-- escalation path.
--
-- 0001 gave org_members a SELECT policy and nothing else, so as it stands
-- NOBODY can change a role. This adds write access — carefully, because a
-- role-management screen is the single most attackable surface in a
-- multi-tenant product: it is the one place where a user is legitimately
-- allowed to modify authorisation data.
--
-- FOUR INVARIANTS, each with a reason:
--
--   0. ONLY admin and owner may grant permissions at all. A manager runs
--      delivery and sees everything commercial; they still cannot change who
--      has access. That separation is the point of having an admin role.
--
--   1. You cannot edit your own membership row.
--      Otherwise every admin is one UPDATE away from being an owner.
--
--   2. You cannot grant a role above your own, or modify someone who outranks
--      you. A manager may create another manager; only an owner creates owners.
--
--   3. An org must always retain at least one owner.
--      Enforced by trigger, not policy: a policy sees one row at a time and
--      cannot count what remains after the statement.
--
--   4. The membership row and the project assignment are separate grants.
--      Removing someone from a project must not silently change their role,
--      and demoting someone must not silently unassign them from their work.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. WRITE POLICIES ON org_members
-- ----------------------------------------------------------------------------

-- ADMIN AND OWNER ONLY. A manager sees every project, every contract and every
-- cost line, and approves the riskiest escalations — and still cannot add a
-- person, remove a person, or change anyone's role. Granting access is its own
-- job, held by its own role.
create policy ins on org_members for insert to authenticated
  with check (
    can_manage_permissions(org_id)
    and role_rank(role) <= karant_clearance(org_id)   -- never grant above yourself
  );

create policy upd on org_members for update to authenticated
  using (
    can_manage_permissions(org_id)
    and user_id <> (select auth.uid())                -- never your own row
    and role_rank(role) <= karant_clearance(org_id)   -- never touch someone above you
  )
  with check (
    can_manage_permissions(org_id)
    and role_rank(role) <= karant_clearance(org_id)   -- never promote above yourself
  );

create policy del on org_members for delete to authenticated
  using (
    can_manage_permissions(org_id)
    and user_id <> (select auth.uid())
    and role_rank(role) <= karant_clearance(org_id)
  );

create policy agent_cage on org_members as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

grant insert, update, delete on org_members to authenticated;


-- ----------------------------------------------------------------------------
-- 2. THE LAST-OWNER GUARD
--
-- A policy evaluates one row at a time. "at least one owner must remain" is a
-- statement-level fact, so it needs a trigger. CONSTRAINT TRIGGER DEFERRABLE so
-- a transaction that swaps ownership — demote A, promote B — is legal, while
-- one that ends with no owner is not.
-- ----------------------------------------------------------------------------

create or replace function guard_last_owner()
returns trigger
language plpgsql
as $$
declare
  target_org uuid := coalesce(new.org_id, old.org_id);
  owners int;
begin
  select count(*) into owners
  from org_members
  where org_id = target_org and role = 'owner';

  if owners = 0 then
    raise exception 'org % would be left with no owner', target_org
      using errcode = 'check_violation',
            hint = 'Promote another member to owner in the same transaction.';
  end if;
  return null;
end;
$$;

create constraint trigger org_members_keep_owner
  after update or delete on org_members
  deferrable initially deferred
  for each row execute function guard_last_owner();


-- ----------------------------------------------------------------------------
-- 3. READING THE MEMBER LIST
--
-- auth.users is not readable by `authenticated`, so an admin screen cannot show
-- who anyone is without help. SECURITY DEFINER, gated on clearance inside the
-- function body — the gate cannot live in a policy because the function reads a
-- schema the caller has no access to at all.
-- ----------------------------------------------------------------------------

create or replace function org_member_list()
returns table (
  user_id       uuid,
  email         text,
  role          text,
  rank          smallint,
  is_self       boolean,
  joined_at     timestamptz,
  project_count int
)
language plpgsql stable security definer
set search_path = public, auth, pg_temp
as $$
declare
  my_org uuid;
begin
  select m.org_id into my_org
  from org_members m
  where m.user_id = (select auth.uid())
  order by m.created_at
  limit 1;

  if my_org is null then
    return;
  end if;

  -- Admin and owner only. Anyone else gets an empty set, not an error: the
  -- member list is not their business, and a distinguishable error would
  -- confirm the org's shape to someone who should not be probing it.
  if not can_manage_permissions(my_org) then
    return;
  end if;

  return query
  select
    m.user_id,
    u.email::text,
    m.role,
    role_rank(m.role),
    m.user_id = (select auth.uid()),
    m.created_at,
    (select count(*)::int from project_members pm
     where pm.user_id = m.user_id and pm.org_id = my_org)
  from org_members m
  join auth.users u on u.id = m.user_id
  where m.org_id = my_org
  order by role_rank(m.role) desc, u.email;
end;
$$;

revoke all on function org_member_list() from public;
grant execute on function org_member_list() to authenticated;


-- Which projects a given member is assigned to. Same clearance gate.
create or replace function org_member_projects(p_user_id uuid)
returns table (project_id uuid, project_name text, assigned boolean)
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare my_org uuid;
begin
  select m.org_id into my_org from org_members m
  where m.user_id = (select auth.uid()) order by m.created_at limit 1;

  if my_org is null or not can_manage_permissions(my_org) then
    return;
  end if;

  return query
  select p.id, p.name,
         exists (select 1 from project_members pm
                 where pm.project_id = p.id and pm.user_id = p_user_id)
  from projects p
  where p.org_id = my_org
  order by p.name;
end;
$$;

revoke all on function org_member_projects(uuid) from public;
grant execute on function org_member_projects(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- 4. AUDIT — every authorisation change is recorded, permanently
--
-- Append-only. When a client's security reviewer asks "who granted this person
-- access to our project, and when", this table is the answer. Without it the
-- honest reply is "we don't know", which ends the conversation.
-- ----------------------------------------------------------------------------

create table permission_audit (
  id          bigint generated always as identity primary key,
  org_id      uuid not null references orgs(id) on delete cascade,
  actor_id    uuid references auth.users(id),
  target_id   uuid references auth.users(id),
  action      text not null check (action in
                ('role_granted','role_changed','role_revoked',
                 'project_assigned','project_unassigned')),
  from_value  text,
  to_value    text,
  project_id  uuid,
  created_at  timestamptz not null default now()
);
create index on permission_audit (org_id, created_at desc);

alter table permission_audit enable row level security;
alter table permission_audit force row level security;

create policy sel on permission_audit for select to authenticated
  using (can_manage_permissions(org_id));
create policy agent_cage on permission_audit as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

grant select on permission_audit to authenticated;
revoke insert, update, delete on permission_audit from authenticated;

-- Written by trigger, never by application code. An audit log the application
-- can choose not to write is not an audit log.
create or replace function log_role_change()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into permission_audit (org_id, actor_id, target_id, action, to_value)
      values (new.org_id, (select auth.uid()), new.user_id, 'role_granted', new.role);
  elsif tg_op = 'UPDATE' and new.role is distinct from old.role then
    insert into permission_audit (org_id, actor_id, target_id, action, from_value, to_value)
      values (new.org_id, (select auth.uid()), new.user_id, 'role_changed', old.role, new.role);
  elsif tg_op = 'DELETE' then
    insert into permission_audit (org_id, actor_id, target_id, action, from_value)
      values (old.org_id, (select auth.uid()), old.user_id, 'role_revoked', old.role);
  end if;
  return null;
end;
$$;

create trigger org_members_audit
  after insert or update or delete on org_members
  for each row execute function log_role_change();

create or replace function log_project_assignment()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into permission_audit (org_id, actor_id, target_id, action, project_id)
      values (new.org_id, (select auth.uid()), new.user_id, 'project_assigned', new.project_id);
  else
    insert into permission_audit (org_id, actor_id, target_id, action, project_id)
      values (old.org_id, (select auth.uid()), old.user_id, 'project_unassigned', old.project_id);
  end if;
  return null;
end;
$$;

create trigger project_members_audit
  after insert or delete on project_members
  for each row execute function log_project_assignment();


-- ============================================================================
-- WHAT THE /admin PAGE IS AND IS NOT
--
-- It is a management surface. It is NOT the security boundary.
--
-- Hiding the nav link from a junior is presentation. Redirecting them away from
-- the route is courtesy. Neither is what stops them: if a junior types /admin
-- directly, calls the server action by hand, or points curl at PostgREST, the
-- policies above refuse — org_member_list() returns an empty set and every
-- UPDATE affects zero rows.
--
-- Build the page as though the route check did not exist, and it will be
-- correct even when someone later refactors the route check away.
-- ============================================================================
