-- ============================================================================
-- 0009 — LEAST PRIVILEGE ON public, PART 2: ROUTINES
--
-- 0008 revoked `anon`'s blanket grants on TABLES, VIEWS, MATERIALISED VIEWS and
-- PARTITIONED TABLES. It did not touch FUNCTIONS, and the audit that followed
-- found the same default sitting there:
--
--   functions in public : 179
--   executable by anon  : 179   <- all of them
--     of which DEFINER  :  18
--
-- Two separate grants produce that, and both have to go:
--
--   1. Supabase's bootstrap runs `ALTER DEFAULT PRIVILEGES IN SCHEMA public
--      GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role`, which is a
--      DIRECT grant to anon. Measured: has_function_privilege('anon', …) is
--      true while the PUBLIC grant is absent for the 11 functions that matter,
--      so this is the path, not PUBLIC.
--   2. Postgres itself grants EXECUTE on every new function to PUBLIC. That is
--      the database-wide default and covers the other 7.
--
-- WHAT WAS AND WAS NOT EXPOSED
--
-- Not exposed today. All 18 SECURITY DEFINER functions were re-read line by
-- line for this migration and every one is keyed on `auth.uid()`, directly or
-- through `is_org_member()` / `karant_clearance()` / `is_platform_admin()`. For
-- `anon`, auth.uid() is null, so each returns false, an empty set, or raises
-- 'not authenticated'. The seven trigger functions cannot be invoked outside a
-- trigger at all — Postgres refuses.
--
-- The exposure is the same shape as 0008's, and worse here. A table without a
-- policy leaks rows. A SECURITY DEFINER function without an auth check leaks
-- whatever it was written to do, with the OWNER's rights, to an unauthenticated
-- caller holding nothing but the publishable key that ships in the browser
-- bundle. Every function added from S2 onward would have inherited that default.
--
-- All 18 DEFINER functions pin `search_path` — checked, zero without it — so
-- this migration is not covering for a second problem.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. Stop the bleeding: a routine created after this gets no PUBLIC grant.
--
-- 0008 already handled the anon/authenticated defaults. FUNCTIONS and ROUTINES
-- are one object class to ALTER DEFAULT PRIVILEGES; PUBLIC is the third grantee
-- and the one that is Postgres's own default rather than Supabase's.
--
-- ⚠ THE PARAGRAPH THAT WAS HERE WAS WRONG. SEE 0011.
--
-- It said this line means every future function needs an explicit grant, so the
-- ones that forget "fail loudly instead of working by accident". Measured after
-- this migration applied: a newly created function still comes out carrying the
-- built-in PUBLIC EXECUTE grant, even though the stored default ACL for this
-- role no longer lists PUBLIC. The four functions 0010 created shipped
-- executable by anon because of it.
--
-- The line stays — it is correct as far as it goes and costs nothing — but it
-- is NOT the mechanism. 0011 adds karant_lock_down_routines(), which every
-- migration creating a routine must call as its last statement, and
-- `npm run db-checks` fails if one forgets.
-- ----------------------------------------------------------------------------

alter default privileges in schema public
  revoke execute on routines from public;


-- ----------------------------------------------------------------------------
-- 2. Existing routines: take EXECUTE away from anon and PUBLIC, give it back
--    to the two roles that need it.
--
-- ONLY ROUTINES THIS ROLE OWNS. The first version of this file used the whole-
-- schema form:
--
--   revoke all on all routines in schema public from anon, public;
--
-- and its own step-3 assertion rejected the migration — correctly. `public`
-- also holds ~140 pgvector routines (array_to_vector, halfvec casts, the vector
-- `avg` aggregate …) owned by `supabase_admin`, not by us. Postgres does not
-- error when you revoke a privilege you have no right to revoke; it emits a
-- warning and moves on, so the whole-schema form reported success and left 149
-- anon grants and 149 PUBLIC grants standing.
--
-- Leaving those alone is right, not a compromise: they are pure type
-- constructors and operators. Reaching one buys nothing without a table to
-- point it at, and after 0008 `anon` has no table in `public` at all.
--
-- Per-routine so the object kind cannot be missed the way 0008's first attempt
-- missed a view by relkind. prokind 'f' function, 'a' aggregate, 'w' window,
-- 'p' procedure — the first three take ON FUNCTION, the last takes ON PROCEDURE.
-- ----------------------------------------------------------------------------

do $$
declare
  r        record;
  n_routine int := 0;
begin
  for r in
    select p.oid::regprocedure::text as sig, p.prokind
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and pg_get_userbyid(p.proowner) = current_user
  loop
    if r.prokind = 'p' then
      execute format('revoke all on procedure %s from anon', r.sig);
      execute format('revoke all on procedure %s from public', r.sig);
      execute format('grant execute on procedure %s to authenticated', r.sig);
      execute format('grant execute on procedure %s to service_role', r.sig);
    else
      execute format('revoke all on function %s from anon', r.sig);
      execute format('revoke all on function %s from public', r.sig);
      execute format('grant execute on function %s to authenticated', r.sig);
      execute format('grant execute on function %s to service_role', r.sig);
    end if;
    n_routine := n_routine + 1;
  end loop;

  raise notice '0009: re-granted % routines owned by %', n_routine, current_user;
end $$;

/*
  THE RE-GRANT IS NOT OPTIONAL AND THE ORDER MATTERS.

  PUBLIC was the ONLY path `authenticated` had to karant_claims(), is_agent(),
  agent_org(), agent_client(), agent_project() and agent_run() — none of the six
  carries an explicit grant in 0001. They are called from inside the RESTRICTIVE
  agent-cage policies, and a policy expression runs with the querying user's
  function privileges. Revoking from PUBLIC without the grant back would make
  every SELECT by a signed-in user fail with "permission denied for function
  karant_claims" the moment a cage policy is evaluated.

  Blanket over what we own, rather than an 18-line list: these are the functions
  the app is built out of, RLS decides what they return, and an omission here
  presents as an outage, not as a leak. The DEFAULT stays revoked, so this
  covers what exists today and nothing that arrives later.

  service_role is not used by `src/` or `mcp/` and must never be — it carries
  BYPASSRLS. It is re-granted because the Supabase dashboard, the SQL editor and
  `db push` act through it, and a half-privileged service_role fails in
  confusing places far from this file.
*/


-- ----------------------------------------------------------------------------
-- 3. Prove it took, in the same transaction that did it.
--
-- aclexplode rather than information_schema, for two reasons: PUBLIC appears as
-- grantee OID 0 and has no role to name, and a NULL proacl means "the default
-- ACL applies" — which INCLUDES the implicit EXECUTE to PUBLIC. Reading proacl
-- directly and missing that would report a clean 0 for every function nobody
-- had touched, i.e. exactly the ones at risk.
-- ----------------------------------------------------------------------------

do $$
declare
  leaked int;
  kept   int;
begin
  select count(*) into leaked
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
  where n.nspname = 'public'
    and pg_get_userbyid(p.proowner) = current_user
    and a.privilege_type = 'EXECUTE'
    and (a.grantee = 0 or pg_get_userbyid(a.grantee) = 'anon');

  if leaked > 0 then
    raise exception 'least-privilege failed: % EXECUTE grant(s) to anon/PUBLIC survive on routines we own', leaked;
  end if;

  -- The other direction. A migration that revoked everything and granted
  -- nothing back would also report 0 leaked, and would take the app down.
  select count(*) into kept
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and pg_get_userbyid(p.proowner) = current_user
    and has_function_privilege('authenticated', p.oid, 'execute');

  if kept = 0 then
    raise exception 'least-privilege failed: authenticated can execute NOTHING — step 2 did not re-grant';
  end if;

  raise notice '0009 verified: anon/PUBLIC = 0, authenticated = % routines', kept;
end $$;
