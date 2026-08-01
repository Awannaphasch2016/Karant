-- ============================================================================
-- 0012 — LEAST PRIVILEGE, PART 3: WRITE GRANTS NO POLICY BACKS
--
-- Found by an assertion in what is now 0013. That migration ends with
--
--   if has_table_privilege('authenticated', 'chunks', 'insert') then
--     raise exception '... which defeats the point of this function';
--
-- and it fired. `authenticated` holds INSERT on `chunks`, even though 0008's
-- explicit re-grant list says `grant select on chunks to authenticated` and
-- nothing else.
--
-- WHY 0008 LEFT IT. That migration revoked everything from `anon`, and from
-- `authenticated` revoked only TRUNCATE, REFERENCES and TRIGGER — the three RLS
-- cannot filter. It deliberately kept SELECT/INSERT/UPDATE/DELETE, reasoning
-- that "those are the operations RLS is designed to filter, and removing them
-- would move the boundary out of the policies and into the grant table".
--
-- That reasoning is right for a table with write policies. It is wrong for a
-- table with none, because there is no policy there to be the boundary. The
-- explicit `grant select` lines read like a restriction and were not one: they
-- ADD a privilege, they do not remove the others.
--
-- MEASURED, before this migration — 18 tables where `authenticated` holds a
-- write grant with no matching permissive policy:
--
--   asks INSERT/DELETE · chunks INSERT/UPDATE/DELETE · decisions DELETE
--   extraction_artifacts · orgs · project_coverage · project_members UPDATE
--   run_events INSERT/UPDATE · runs DELETE · usage_ledger INSERT
--   and the 8 typed tables from 0005
--
-- WHAT WAS AND WAS NOT EXPOSED
--
-- Nothing, today. RLS denies by default: with no permissive policy for a
-- command, that command is refused for every row regardless of the grant. Every
-- one of these writes fails with 42501 right now.
--
-- The exposure is the shape, and here it is sharper than in 0008. These are the
-- tables most likely to GAIN a narrow policy later — `asks` needs one when S5
-- builds the orchestrator, `run_events` likewise. On the day someone writes
--
--   create policy ins on chunks for insert to authenticated
--     with check (project_id = any(visible_project_ids()));
--
-- for some perfectly good reason, they will believe they granted one narrow
-- ability. They will have granted three, because UPDATE and DELETE were already
-- sitting there waiting for a policy to switch them on.
--
-- `chunks` is the one that matters most. A chunk is what an answer CITES —
-- verbatim Thai plus an anchor into a real file. User-writable chunks means a
-- fabricated passage attributed to a government document, with every downstream
-- citation check passing because the row genuinely exists.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- Revoke every write privilege that no permissive policy backs.
--
-- COMPUTED, not a list of 18 tables. A hard-coded list is correct on the day it
-- is written and wrong after the next migration; this asks the catalogue the
-- same question every time it runs, so re-running it after S5 adds policies to
-- `asks` will correctly leave those alone.
--
-- It cannot revoke something that is in use: a table with a matching policy is
-- excluded by construction. SECURITY DEFINER functions are unaffected — they
-- run as the owner, not as `authenticated`, which is exactly how record_usage()
-- and create_manual_document() write tables no user can.
-- ----------------------------------------------------------------------------

do $$
declare
  r       record;
  n_fixed int := 0;
begin
  for r in
    with granted as (
      select table_name, privilege_type
      from information_schema.role_table_grants
      where table_schema = 'public'
        and grantee = 'authenticated'
        and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
    ),
    policed as (
      select c.relname as table_name,
             case pol.polcmd
               when 'a' then 'INSERT' when 'w' then 'UPDATE'
               when 'd' then 'DELETE' when '*' then 'ALL'
             end as cmd
      from pg_policy pol
      join pg_class c on c.oid = pol.polrelid
      where pol.polpermissive          -- RESTRICTIVE policies never GRANT
    )
    select g.table_name, g.privilege_type
    from granted g
    where not exists (
      select 1 from policed p
      where p.table_name = g.table_name
        and (p.cmd = g.privilege_type or p.cmd = 'ALL')
    )
  loop
    execute format('revoke %s on public.%I from authenticated', r.privilege_type, r.table_name);
    raise notice '  revoked % on %', r.privilege_type, r.table_name;
    n_fixed := n_fixed + 1;
  end loop;

  raise notice '0012: revoked % unbacked write grant(s) from authenticated', n_fixed;
end $$;


-- ----------------------------------------------------------------------------
-- Prove it, in the same transaction — both directions.
-- ----------------------------------------------------------------------------

do $$
declare
  leftover int;
  kept     int;
begin
  select count(*) into leftover
  from information_schema.role_table_grants g
  where g.table_schema = 'public'
    and g.grantee = 'authenticated'
    and g.privilege_type in ('INSERT', 'UPDATE', 'DELETE')
    and not exists (
      select 1
      from pg_policy pol
      join pg_class c on c.oid = pol.polrelid
      where c.relname = g.table_name
        and pol.polpermissive
        and (case pol.polcmd
               when 'a' then 'INSERT' when 'w' then 'UPDATE'
               when 'd' then 'DELETE' when '*' then 'ALL' end = g.privilege_type
             or pol.polcmd = '*')
    );

  if leftover > 0 then
    raise exception 'least-privilege failed: % write grant(s) still have no backing policy', leftover;
  end if;

  /*
    The other direction, and it is the one that matters. A migration that
    revoked EVERYTHING would also report 0 leftover, and would silently break
    every upload, every project creation and every ask answered.

    `documents` INSERT is the canary: it is the write the whole of S2 depends
    on, and it is backed by a real policy in 0003.
  */
  if not has_table_privilege('authenticated', 'documents', 'insert') then
    raise exception '0012 failed: authenticated lost INSERT on documents — uploads would stop';
  end if;
  if not has_table_privilege('authenticated', 'projects', 'insert') then
    raise exception '0012 failed: authenticated lost INSERT on projects';
  end if;
  if not has_table_privilege('authenticated', 'clients', 'insert') then
    raise exception '0012 failed: authenticated lost INSERT on clients';
  end if;

  -- And the specific one that started this: chunks must now be SELECT-only.
  if has_table_privilege('authenticated', 'chunks', 'insert')
  or has_table_privilege('authenticated', 'chunks', 'update')
  or has_table_privilege('authenticated', 'chunks', 'delete') then
    raise exception '0012 failed: chunks is still writable by authenticated';
  end if;

  select count(*) into kept
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'authenticated';

  raise notice '0012 verified: no unbacked write grants; % grant(s) remain', kept;
end $$;
