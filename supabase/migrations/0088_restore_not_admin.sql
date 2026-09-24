-- ============================================================================
-- 0088 — A STATUS WORD IS A CONTRACT, AND 0083 RENAMED ONE
-- ============================================================================
--
-- 0083 rewrote `org_decide_join` to change its default role, and while it was in
-- there it renamed the permission refusal from `not_admin` to `not_allowed` —
-- reasonable wording, since 0082 made `project_manager` able to manage
-- permissions and "not_admin" is no longer literally what the check tests.
--
-- IT BROKE THREE CALLERS SILENTLY, and one of them is user-facing.
--
--   src/lib/admin/members.ts  `decideJoinRequest` switches on the word. With
--                             `not_admin` gone, every permission refusal fell to
--                             the `default` branch and rendered
--                             "That request no longer exists."
--
--                             A person without permission was told the request
--                             had vanished. They would go looking for a deleted
--                             row, or ask somebody to re-submit something that is
--                             still sitting in the queue.
--
--   scripts/s8-connect-checks.mjs  two cross-tenant CANARIES assert the word. They
--                             went red — which is the only reason this was found,
--                             and is what a canary is for.
--
-- THE WORD IS RESTORED RATHER THAN THE CALLERS UPDATED, for two reasons. It is
-- the smaller change, and it is the one that cannot be half-done: `not_admin` is
-- also what `org_add_member_by_email` (0040) returns for the same condition, so
-- keeping 0083's rename would have left two words for one state depending on
-- which door you came through.
--
-- What 0083 was right about is the wording, and that is not worth a rename. The
-- word is an internal status code the app translates; the SENTENCE a person reads
-- is in `src/messages/*.json` and can say "you do not have permission" without
-- the code changing at all.
--
-- ----------------------------------------------------------------------------
-- THE GENERAL RULE, since this is the second time in one session
-- ----------------------------------------------------------------------------
--
-- An RPC's status words are an interface. Renaming one is a breaking change with
-- no compiler to catch it: PostgREST returns the new string, the TypeScript
-- `switch` has no case for it, and the `default` branch produces a plausible
-- sentence about something else entirely. It fails in the flattering direction —
-- everything still works, and one message is quietly wrong.
--
-- Earlier the same day a rename in the other direction was caught before
-- shipping: a function was changed to return `requested` where the module
-- switched on `sent`, which would have mapped every SUCCESS to a refusal.
-- ============================================================================

create or replace function org_decide_join(
  p_request_id uuid,
  p_approve    boolean,
  p_role       text default null
)
returns table (status text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org  uuid;
  v_user uuid;
begin
  if (select auth.uid()) is null then
    return query select 'not_signed_in'::text;
    return;
  end if;

  if is_agent() then
    return query select 'refused'::text;
    return;
  end if;

  select r.org_id, r.user_id into v_org, v_user
    from public.org_join_requests r
   where r.id = p_request_id
     and r.state = 'pending';

  if v_org is null then
    return query select 'not_found'::text;
    return;
  end if;

  /* THE WORD 0083 RENAMED. `not_admin` is what `org_add_member_by_email` says
     for the same condition and what every caller reads. See this file's header. */
  if not public.can_manage_permissions(v_org) then
    return query select 'not_admin'::text;
    return;
  end if;

  if p_approve then
    /*
      NO DEFAULT ROLE — 0083's actual fix, kept. It defaulted to 'junior', which
      stopped existing when 0076 replaced the ladder, so approving without naming
      a role raised 23503 (foreign key violation) instead of answering a word.
    */
    if p_role is null or btrim(p_role) = '' then
      return query select 'no_role'::text;
      return;
    end if;

    if not exists (select 1 from public.org_roles r where r.org_id = v_org and r.key = p_role) then
      return query select 'bad_role'::text;
      return;
    end if;

    /* Never grant above yourself — the same clause 0004's INSERT policy carries,
       applied here because this function is definer and that policy will not run. */
    if (select coalesce(r.rank, role_rank(p_role)) from public.org_roles r
         where r.org_id = v_org and r.key = p_role) > public.karant_clearance(v_org) then
      return query select 'refused_role'::text;
      return;
    end if;

    insert into public.org_members (org_id, user_id, role)
    values (v_org, v_user, p_role)
    on conflict (org_id, user_id) do nothing;

    update public.org_join_requests
       set state = 'approved', decided_at = now(), decided_by = (select auth.uid())
     where id = p_request_id;

    return query select 'approved'::text;
  else
    update public.org_join_requests
       set state = 'denied', decided_at = now(), decided_by = (select auth.uid())
     where id = p_request_id;

    return query select 'denied'::text;
  end if;
end;
$$;

revoke all on function org_decide_join(uuid, boolean, text) from public;
grant execute on function org_decide_join(uuid, boolean, text) to authenticated;

select karant_lock_down_routines();
