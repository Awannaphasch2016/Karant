-- ============================================================================
-- 0008 — LEAST PRIVILEGE ON public
--
-- Audited 2026-07-31. Every one of the 27 tables in `public` carried this:
--
--   anon:          DELETE INSERT REFERENCES SELECT TRIGGER TRUNCATE UPDATE
--   authenticated: DELETE INSERT REFERENCES SELECT TRIGGER TRUNCATE UPDATE
--
-- Nobody wrote those grants. They come from Supabase's project bootstrap, which
-- runs `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,
-- authenticated, service_role`. The default ACL is still in place, so it also
-- applies to every table any FUTURE migration creates.
--
-- CLAUDE.md bans exactly this ("no blanket ALTER DEFAULT PRIVILEGES"), and the
-- explicit `grant select on orgs, org_members to authenticated` lines in
-- 0001–0007 were being layered on top of a grant of everything to everyone.
--
-- WHAT WAS AND WAS NOT EXPOSED
--
-- Not exposed today. RLS is enabled AND FORCED on all 27 tables, every policy
-- is `to authenticated`, so `anon` matches no policy and reads nothing. A probe
-- confirmed it: `DELETE /rest/v1/usage_ledger?id=gt.0` as anon returns 204
-- having deleted nothing, because RLS filtered every row away.
--
-- The exposure is in the shape, not today's rows:
--
--   1. TRUNCATE IS NOT FILTERED BY RLS. It is a table-level operation; no
--      policy applies. It is not reachable through PostgREST, which has no
--      TRUNCATE verb — but that is one SECURITY INVOKER helper away from being
--      reachable, and "protected because the API happens not to expose it" is
--      not a boundary.
--
--   2. THE DEFAULT ACL MEANS THE NEXT TABLE IS WIDE OPEN. S2 adds tables. One
--      shipped without a policy — an oversight of a single line — is fully
--      readable and writable by anyone holding the publishable key, which is in
--      the browser bundle by design. That is the failure this migration exists
--      to make impossible rather than unlikely.
--
-- Deliberately NOT revoked: SELECT/INSERT/UPDATE/DELETE for `authenticated`.
-- Those are the operations RLS is designed to filter, and removing them would
-- move the boundary out of the policies and into the grant table — the opposite
-- of "security is in the database". The policies stay the boundary.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. Stop the bleeding: future tables no longer get blanket grants.
--
-- Must name the role that owns the default ACL. Supabase's bootstrap runs as
-- `postgres`, so that is the one to alter — altering as anyone else creates a
-- second, unrelated default and changes nothing.
-- ----------------------------------------------------------------------------

alter default privileges in schema public
  revoke all on tables from anon, authenticated;

alter default privileges in schema public
  revoke all on sequences from anon, authenticated;

alter default privileges in schema public
  revoke all on functions from anon, authenticated;


-- ----------------------------------------------------------------------------
-- 2. Existing tables: drop everything anon holds, and the three privileges
--    `authenticated` never needs.
--
-- `anon` is the pre-login principal. It authenticates nothing and no policy
-- names it, so it needs no table access at all — sign-up and sign-in go through
-- /auth/v1, never /rest/v1. Revoking is belt and braces on top of RLS.
--
-- For `authenticated`, TRUNCATE / REFERENCES / TRIGGER are the three that RLS
-- cannot filter or that let a caller attach objects to our tables. None of them
-- is used by PostgREST.
-- ----------------------------------------------------------------------------

/*
  relkind in ('r','v','m','p') — NOT just 'r'.

  The first version of this loop used `relkind = 'r'` and the assertion in
  step 4 rejected the whole migration, correctly: `public` also holds the
  `project_coverage` VIEW, which kept its blanket anon grants. A view over
  RLS-protected tables is not automatically safe — a `security invoker` view
  applies the caller's policies, but a `security definer` one does not, and the
  grant is what decides whether anon can ask at all.

  'm' and 'p' are here for the same reason: the next materialised view or
  partitioned table should not need this file edited again.
*/
do $$
declare t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
  loop
    execute format('revoke all on public.%I from anon', t.relname);
    execute format('revoke truncate, references, trigger on public.%I from authenticated', t.relname);
  end loop;
end $$;


-- ----------------------------------------------------------------------------
-- 3. Re-assert the grants the app actually needs.
--
-- 0001–0007 already grant these; repeating them is not redundancy but the point
-- — step 2 above revoked with a broad brush, and this is the explicit list of
-- what survives. A table missing from here is a table `authenticated` cannot
-- reach, which is the correct default for anything not yet designed.
--
-- Read-only where the ingest worker is the only writer. Writable where a signed
-- in user genuinely creates rows, and RLS decides which.
-- ----------------------------------------------------------------------------

grant select                          on orgs, org_members       to authenticated;
grant select, insert, update, delete  on clients, projects       to authenticated;
grant select, insert, update, delete  on documents               to authenticated;
grant select                          on chunks                  to authenticated;
grant select                          on extraction_artifacts    to authenticated;
grant select, insert, update          on runs, run_events        to authenticated;
grant select, insert, update          on asks                    to authenticated;
grant select, insert, update          on decisions               to authenticated;
grant select                          on usage_ledger            to authenticated;
grant select, insert, update, delete  on project_members         to authenticated;
grant select                          on permission_audit        to authenticated;
grant select, insert, update, delete  on ai_settings             to authenticated;
grant select                          on ai_settings_audit       to authenticated;
grant select                          on profiles                to authenticated;
grant select                          on platform_admins         to authenticated;

-- The eight typed tables from 0005. Derived data: the worker writes, humans
-- read. Same list as the DO block there, kept explicit rather than looped so a
-- new typed table has to be added deliberately.
grant select on corrections, defects, test_cases, risks,
                traceability, cost_lines, payment_milestones, sla_terms
  to authenticated;

-- The coverage view from 0001. Read-only, and it must be re-granted here
-- because the revoke loop above deliberately includes views.
grant select on project_coverage to authenticated;

-- Identity columns need their sequence to be usable by whoever may INSERT.
do $$
declare s record;
begin
  for s in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'S'
  loop
    execute format('grant usage, select on sequence public.%I to authenticated', s.relname);
  end loop;
end $$;


-- ----------------------------------------------------------------------------
-- 4. Prove it took, in the same transaction that did it.
--
-- A migration that silently half-applies its own security fix is worse than one
-- that fails: the audit says "0008 applied" either way.
-- ----------------------------------------------------------------------------

do $$
declare leftover int;
begin
  select count(*) into leftover
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'anon';

  if leftover > 0 then
    raise exception 'least-privilege failed: anon still holds % grant(s) in public', leftover;
  end if;

  select count(*) into leftover
  from information_schema.role_table_grants
  where table_schema = 'public'
    and grantee = 'authenticated'
    and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER');

  if leftover > 0 then
    raise exception 'least-privilege failed: authenticated still holds % TRUNCATE/REFERENCES/TRIGGER grant(s)', leftover;
  end if;
end $$;
