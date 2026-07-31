-- ============================================================================
-- 0007 — PROFILES, and a break-glass platform admin
--
-- Two small things that both exist because `auth.users` is invisible to
-- `authenticated`. That single fact is why `org_member_list()` had to be
-- SECURITY DEFINER in 0004, and why a signed-in user cannot currently be shown
-- their own email by a policy-checked query.
--
-- WHAT THIS IS NOT
--
-- It is NOT cross-tenant platform access. `is_platform_admin()` grants no read
-- over any org's documents, chunks, projects or decisions. Retrofitting
-- `OR is_platform_admin()` into the 73 policies of 0001–0006 would punch a hole
-- through the entire isolation model — the thing 12/12 invariants exist to
-- prove — and doing that before the answer path exists is the worst possible
-- moment. When a real support workflow needs it, it gets its own migration, its
-- own invariants, and its own review.
--
-- What a platform admin CAN do here is exactly one thing: see that orgs exist,
-- so a locked-out operator can diagnose. That is the break-glass case, and it
-- is bounded to org id/name/slug — never to tenant content.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. PROFILES — a readable mirror of the parts of auth.users the app needs
--
-- Trigger-populated, never written by the application. Kept minimal on purpose:
-- every column here is a column that has to stay in sync with a table we do not
-- own, and each one is a chance to drift.
-- ----------------------------------------------------------------------------

create table profiles (
  id                 uuid primary key references auth.users(id) on delete cascade,
  email              text not null,
  -- NULL until the confirmation link is clicked. `mailer_autoconfirm` is false
  -- on this project, so a row exists before the address is proven.
  email_confirmed_at timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index on profiles (email);

comment on table profiles is
  'Mirror of auth.users, maintained by trigger. Exists because auth.users is not '
  'readable by the `authenticated` role, so no RLS policy can join against it. '
  'Never written by application code — a mirror the app can edit is not a mirror.';


-- ----------------------------------------------------------------------------
-- The sync trigger.
--
-- Fires on INSERT (signup) and on UPDATE (confirmation, email change). Written
-- as one function for both so there is one definition of what a profile is.
--
-- SECURITY DEFINER because it writes a table the auth service's role has no
-- grant on. `on conflict do update` rather than a bare insert: Supabase emits
-- more than one UPDATE per confirmation, and a trigger that throws on the
-- second one breaks signup with an error the user cannot act on.
-- ----------------------------------------------------------------------------

create or replace function sync_profile_from_auth()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  insert into profiles (id, email, email_confirmed_at, created_at, updated_at)
  values (new.id, new.email, new.email_confirmed_at, coalesce(new.created_at, now()), now())
  on conflict (id) do update
    set email              = excluded.email,
        email_confirmed_at = excluded.email_confirmed_at,
        updated_at         = now();
  return null;
end;
$$;

create trigger auth_users_sync_profile
  after insert or update of email, email_confirmed_at on auth.users
  for each row execute function sync_profile_from_auth();

-- Backfill anyone who signed up before this migration. Idempotent.
insert into profiles (id, email, email_confirmed_at, created_at, updated_at)
select u.id, u.email, u.email_confirmed_at, u.created_at, now()
from auth.users u
where u.email is not null
on conflict (id) do nothing;


alter table profiles enable row level security;
alter table profiles force row level security;

-- Your own row, always.
create policy sel_self on profiles for select to authenticated
  using (id = (select auth.uid()));

-- Anyone who shares an org with you. Scoped through org_members rather than a
-- blanket read: a profile carries an email address, and an email address of
-- every user of the platform is a list worth not handing out.
create policy sel_orgmates on profiles for select to authenticated
  using (exists (
    select 1
    from org_members mine
    join org_members theirs on theirs.org_id = mine.org_id
    where mine.user_id = (select auth.uid())
      and theirs.user_id = profiles.id
  ));

-- Written by trigger only. No insert/update/delete policy exists, and none
-- should: an audit-shaped mirror the application can edit is not one.
create policy agent_cage on profiles as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

grant select on profiles to authenticated;
revoke insert, update, delete on profiles from authenticated;


-- ----------------------------------------------------------------------------
-- 2. PLATFORM ADMINS — break-glass only
--
-- A table rather than an env var, because `process.env` is invisible to
-- Postgres. A policy cannot read ADMIN_USER_IDS, so an env list can only ever
-- gate a route — and CLAUDE.md is explicit that a route check is presentation,
-- not security. If this is to mean anything at the boundary, it has to be a row.
--
-- Seeded from ADMIN_USER_IDS by `npm run admin:sync`, then owned by the
-- database. The env var is the seed, never the gate.
-- ----------------------------------------------------------------------------

create table platform_admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  note       text,
  created_at timestamptz not null default now()
);

comment on table platform_admins is
  'Break-glass operator access. Deliberately NOT wired into tenant policies: it '
  'grants no read over documents, chunks, projects or decisions. Cross-tenant '
  'support access is a separate migration with its own invariants.';

create or replace function is_platform_admin()
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from platform_admins
    where user_id = (select auth.uid())
  );
$$;

revoke all on function is_platform_admin() from public;
grant execute on function is_platform_admin() to authenticated;

alter table platform_admins enable row level security;
alter table platform_admins force row level security;

-- You may see whether YOU are one. Nobody reads the whole list from the app;
-- that is a psql question, deliberately.
create policy sel_self on platform_admins for select to authenticated
  using (user_id = (select auth.uid()));

create policy agent_cage on platform_admins as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

grant select on platform_admins to authenticated;
revoke insert, update, delete on platform_admins from authenticated;


-- ----------------------------------------------------------------------------
-- The one break-glass capability: see that orgs exist.
--
-- Bounded to id, name, slug and a member count. No documents, no chunks, no
-- projects, no decisions, no contract values. Enough to diagnose "did my org
-- actually get created", which is the situation this exists for.
-- ----------------------------------------------------------------------------

create or replace function platform_org_list()
returns table (
  org_id     uuid,
  name       text,
  slug       text,
  members    int,
  created_at timestamptz
)
language sql stable security definer
set search_path = public, pg_temp
as $$
  select o.id, o.name, o.slug,
         (select count(*)::int from org_members m where m.org_id = o.id),
         o.created_at
  from orgs o
  where is_platform_admin()          -- the gate lives IN the body, not in a policy
  order by o.created_at desc
  limit 200;
$$;

revoke all on function platform_org_list() from public;
grant execute on function platform_org_list() to authenticated;


-- ----------------------------------------------------------------------------
-- What a normal user sees on /onboarding: the orgs THEY belong to.
--
-- Not break-glass — this is the ordinary path, and it returns nothing for a
-- user with no memberships. SECURITY DEFINER only so it can read `orgs`, which
-- carries a select policy but is otherwise not joinable from the client.
-- ----------------------------------------------------------------------------

create or replace function my_org_list()
returns table (
  org_id     uuid,
  name       text,
  slug       text,
  role       text,
  created_at timestamptz
)
language sql stable security definer
set search_path = public, pg_temp
as $$
  select o.id, o.name, o.slug, m.role, o.created_at
  from org_members m
  join orgs o on o.id = m.org_id
  where m.user_id = (select auth.uid())
  order by o.created_at;
$$;

revoke all on function my_org_list() from public;
grant execute on function my_org_list() to authenticated;
