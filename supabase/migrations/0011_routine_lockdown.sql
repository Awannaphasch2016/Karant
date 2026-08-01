-- ============================================================================
-- 0011 — ROUTINE LOCKDOWN, AND A CORRECTION TO 0009
--
-- 0009 claimed this, and it is WRONG:
--
--   "Consequence, deliberately: every future function needs an explicit
--    `grant execute … to authenticated`. This makes the ones that forget fail
--    loudly instead of working by accident."
--
-- The failure is silent, in the other direction. `ALTER DEFAULT PRIVILEGES …
-- REVOKE EXECUTE ON ROUTINES FROM PUBLIC` does not stop a newly created
-- function from carrying the built-in PUBLIC EXECUTE grant on this database.
--
-- MEASURED, immediately after 0009 and 0010 applied:
--
--   stored default ACL, role postgres, objtype 'f'
--     {postgres=X/postgres, service_role=X/postgres}          <- no PUBLIC
--
--   create function public._acl_probe_a() … ; select proacl
--     {=X/postgres, postgres=X/postgres, service_role=X/postgres}
--      ^^ leading "=X" is PUBLIC=EXECUTE, and anon is a member of PUBLIC
--
--   re-asserting the revoke in the same session and creating a second function
--   produced an identical ACL, so this is not a stale-catalogue effect.
--
-- Confirmed over HTTP with nothing but the publishable key:
--
--   POST /rest/v1/rpc/karant_whoami              -> 401 permission denied  (pre-0009, fixed by 0009's loop)
--   POST /rest/v1/rpc/is_stable_idempotency_key  -> 200 false              (created by 0010, wide open)
--
-- 0009's per-routine loop fixed everything that existed when it ran. It could
-- not fix what had not been created yet, and the default-privileges line it
-- relied on for that does not do the job. So the four functions 0010 added
-- shipped executable by anon.
--
-- WHAT WAS EXPOSED: nothing, again by luck of what those four do.
-- karant_agent_begin() and record_usage() raise 'not authenticated' on a null
-- auth.uid(); agent_search_chunks() enters the cage through the first of those;
-- is_stable_idempotency_key() is a pure regex over its own argument. Verified
-- by calling all four as anon. That is the third time in three migrations the
-- answer has been "wrong shape, harmless today" — which is the argument for
-- fixing the shape rather than the instance.
--
-- THE FIX: a repair function, called at the end of this file and required at
-- the end of every migration that creates a routine. `npm run db-checks` fails
-- if any routine we own is executable by anon or PUBLIC, so forgetting the call
-- is caught by a command rather than by a reviewer.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. The repair.
--
-- Owner-scoped, exactly as 0009's loop is: `public` also holds ~140 pgvector
-- routines owned by supabase_admin. Postgres does not error when you revoke a
-- privilege you have no right to revoke — it warns and continues — so a
-- schema-wide form would report success over a no-op. That is how 0009's first
-- draft passed its own assertion while leaving 149 grants standing.
--
-- SECURITY DEFINER so it runs as the owner. NOT granted to authenticated or
-- anon: it changes privileges, and the only callers are migrations and psql,
-- both of which connect as the owner anyway.
-- ----------------------------------------------------------------------------

create or replace function karant_lock_down_routines()
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  r       record;
  n_fixed int := 0;
begin
  for r in
    select p.oid::regprocedure::text as sig, p.prokind
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where n.nspname = 'public'
      and pg_get_userbyid(p.proowner) = current_user
      and a.privilege_type = 'EXECUTE'
      and (a.grantee = 0 or pg_get_userbyid(a.grantee) = 'anon')
    group by 1, 2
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
    n_fixed := n_fixed + 1;
  end loop;

  return n_fixed;
end $$;

-- Deliberately NOT granted to authenticated. Revoked from PUBLIC by hand
-- because, per the measurement above, it was granted there at creation.
revoke all on function karant_lock_down_routines() from public;
revoke all on function karant_lock_down_routines() from anon;

comment on function karant_lock_down_routines() is
  'Revokes EXECUTE from anon and PUBLIC on every routine this role owns in '
  'public, and re-grants it to authenticated and service_role. Call as the LAST '
  'statement of any migration that creates a routine: ALTER DEFAULT PRIVILEGES '
  'does not strip the built-in PUBLIC EXECUTE grant here — measured, see 0011.';


-- ----------------------------------------------------------------------------
-- 2. Run it, and prove it in the same transaction.
-- ----------------------------------------------------------------------------

do $$
declare
  fixed  int;
  leaked int;
begin
  fixed := karant_lock_down_routines();
  raise notice '0011: locked down % routine(s) that anon or PUBLIC could execute', fixed;

  select count(*) into leaked
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
  where n.nspname = 'public'
    and pg_get_userbyid(p.proowner) = current_user
    and a.privilege_type = 'EXECUTE'
    and (a.grantee = 0 or pg_get_userbyid(a.grantee) = 'anon');

  if leaked > 0 then
    raise exception 'lockdown failed: % routine(s) still executable by anon/PUBLIC', leaked;
  end if;

  -- The other direction: the four functions 0010 created must still be
  -- reachable by a signed-in user, or this migration is an outage.
  if not has_function_privilege('authenticated', 'record_usage(uuid,text,text,numeric,numeric,text,uuid,uuid,uuid,text)', 'execute')
  or not has_function_privilege('authenticated', 'karant_agent_begin(uuid)', 'execute')
  or not has_function_privilege('authenticated', 'karant_whoami()', 'execute') then
    raise exception 'lockdown failed: authenticated lost EXECUTE on a function the app needs';
  end if;

  -- And the repair function itself must NOT be callable by a signed-in user.
  if has_function_privilege('authenticated', 'karant_lock_down_routines()', 'execute') then
    raise exception 'lockdown failed: karant_lock_down_routines() is callable by authenticated';
  end if;
end $$;
