-- ============================================================================
-- 0078 — role_rank() reads the roles table
--
-- `npm run clearance-checks` crashed after 0076 with `karant_search: 1 of 1
-- project(s) are not available to you` — for a PROJECT MANAGER, who is supposed
-- to see every project in the organisation.
--
-- 0076 redefined `karant_clearance()` to read `org_roles.rank` and stopped
-- there. It should not have: `role_rank(text)` is called DIRECTLY in twenty-odd
-- places, and it was still a hardcoded CASE over the five names 0003 knew —
-- owner, admin, manager, senior, junior. Every role 0076 introduced fell
-- through to `else 0`.
--
-- `visible_project_ids()` is the one that bit: `role_rank(m.role) >= 30` is how
-- "manager and owner see every project" is written, and a project_manager
-- ranked 0 saw none. 0004's four permission policies read it the same way
-- (`never grant above yourself`), as does `org_add_member_by_email` and the
-- join-request path — so after 0076 an admin could not add a member either.
--
-- Replacing the function is the fix, and replacing it is ALSO why 0076 was
-- wrong to leave it: the ladder is one question, and it had two answers.
--
-- ----------------------------------------------------------------------------
-- THREE PROPERTIES OF THE REPLACEMENT
-- ----------------------------------------------------------------------------
--
-- STABLE, not IMMUTABLE. It reads a table now, so it cannot promise the same
-- answer forever — which is the honest volatility and is what a role an admin
-- can re-rank actually means. Checked before changing it: no index in this
-- schema is defined over `role_rank`, which is the thing IMMUTABLE would have
-- been load-bearing for.
--
-- SECURITY DEFINER, because `org_roles` is RLS-protected and this is called
-- from inside policies that must not depend on whether the caller may read the
-- roles table. It returns a small integer about a role NAME and nothing about
-- a person; an agent calling it learns a rank it could already compute from its
-- own clearance.
--
-- THE OLD LADDER SURVIVES AS A FALLBACK for a key no organisation defines.
-- Nothing stores those five names any more — 0076 remapped them — but a caller
-- may still PASS one (a stale client, an API request typed by hand), and
-- answering 0 would silently mean "no clearance" where "unknown role" was
-- meant. The refusal that follows is then about the rank being too low rather
-- than about the name being wrong, which is the harder failure to read.
-- ============================================================================

create or replace function role_rank(r text)
returns smallint
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    /* MAX across orgs: `rank` is per (org_id, key), and this signature has only
       the key. Every built-in carries the same rank in every organisation, so
       the only way two rows disagree is a CUSTOM role that happens to share a
       key with another org's. Taking the greater is the conservative read for
       the comparisons this feeds — `role_rank(p_role) <= karant_clearance(org)`
       is "never grant above yourself", and over-reporting a rank REFUSES a
       grant that under-reporting would have allowed. */
    (select max(rank) from org_roles where key = r),
    case r
      when 'owner'   then 50
      when 'admin'   then 40
      when 'manager' then 30
      when 'senior'  then 20
      when 'junior'  then 10
      else 0
    end
  )::smallint;
$$;

revoke all on function role_rank(text) from public;
grant execute on function role_rank(text) to authenticated;

comment on function role_rank(text) is
  'The rank of a role KEY, read from org_roles since 0078. Was a hardcoded CASE '
  'over 0003''s five rungs, which returned 0 for every role 0076 introduced — '
  'and visible_project_ids() spells "sees every project" as role_rank >= 30.';

select karant_lock_down_routines();
