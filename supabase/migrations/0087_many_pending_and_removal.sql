-- ============================================================================
-- 0087 — SEVERAL REQUESTS IN FLIGHT, AND REMOVING A PERSON
-- ============================================================================
--
-- Two changes that both follow from 0084. Nordize, 2026-09-24: build them.
--
-- ============================================================================
-- PART 1 — ONE PENDING REQUEST PER ORGANISATION, NOT PER PERSON
-- ============================================================================
--
-- 0084 opened multi-org and deliberately did NOT widen this index, saying:
--
--   "A person who may join several organisations could reasonably have two
--    requests outstanding, and widening the index to (user_id, org_id) would
--    allow it. It is not widened, because a queue of requests from one person to
--    several clients is a shape nobody has asked for."
--
-- Somebody has now asked for it. What that note got right is the reason the
-- obvious widening is WRONG, and it is worth restating because it is a trap:
--
--   0045: "The old index was `(org_id, user_id) where state = 'pending'`, and
--    NULL never equals NULL in a unique index — so unresolved rows would not
--    deduplicate and a determined typist could accumulate hundreds."
--
-- `org_id` is NULL whenever the slug matched nothing, which is the whole
-- mechanism by which a wrong slug and a right one look identical (0045). So
-- `(user_id, org_id)` would restore the accumulation bug 0045 closed: every
-- press of Join on a nonsense slug writes another row, because NULL is distinct
-- from NULL every time.
--
-- THE FIX IS TO COALESCE THE NULL INTO A REAL VALUE. `(user_id,
-- coalesce(org_id, uuid_nil))` gives both properties at once:
--
--   · one pending request per (person, organisation) — several clients at once
--   · at most ONE pending unresolved request per person — the typist is capped
--
-- The all-zero UUID is not a valid `orgs.id` (it is not version 4 and no row
-- carries it), so it cannot collide with a real organisation. It is used as a
-- sentinel INSIDE an index expression only; no column ever holds it.
--
-- ----------------------------------------------------------------------------

drop index if exists org_join_requests_one_pending;

create unique index org_join_requests_one_pending
  on org_join_requests (user_id, coalesce(org_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where state = 'pending';

comment on index org_join_requests_one_pending is
  'One pending request per person per organisation (0087), with unresolved '
  'requests — org_id NULL, the 0045 ambiguity — collapsed onto a sentinel so a '
  'wrong slug cannot be pressed a hundred times. Never per person alone: that '
  'was 0045''s shape and it made multi-org asking impossible.';

-- ----------------------------------------------------------------------------
-- `org_request_join` needs no change and gets none.
--
-- Its `unique_violation` handler already answers 'sent' for a second press,
-- which is now reached only when the second press names the SAME organisation.
-- A press naming a different one inserts, as it should. The function's
-- indistinguishable-answer property (0045, 0083, 0084) is untouched: every path
-- still returns 'sent'.
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- Every pending request a person has, not the newest one.
--
-- `org_my_join_request()` (0045) is `order by created_at desc limit 1` — correct
-- while one was the maximum, and now a screen built on it would show one of
-- several and silently drop the rest. It is KEPT, unchanged, because callers
-- outside this repo may hold it; the plural is a new function rather than a
-- changed return type, which 0083 already learned costs a DROP FUNCTION.
--
-- IT STILL OMITS org_id. That column is the one-step oracle 0045 withheld and
-- 0083 closed at the grant level; a function handing it back would reopen it.
-- ----------------------------------------------------------------------------

create or replace function org_my_join_requests()
returns table (id uuid, requested_slug text, requested_role text, created_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.id, r.requested_slug, r.requested_role, r.created_at
    from org_join_requests r
   where r.user_id = (select auth.uid())
     and r.state = 'pending'
   order by r.created_at desc;
$$;

revoke all on function org_my_join_requests() from public;
grant execute on function org_my_join_requests() to authenticated;

-- ============================================================================
-- PART 2 — REMOVING A PERSON FROM AN ORGANISATION
-- ============================================================================
--
-- NO POLICY IS ADDED OR CHANGED, AND THAT IS THE FINDING.
--
-- The question raised was whether an owner can be removed by somebody else.
-- 0004's delete policy on `org_members` already answers it:
--
--   create policy del on org_members for delete to authenticated
--     using (
--       can_manage_permissions(org_id)
--       and user_id <> (select auth.uid())
--       and role_rank(role) <= karant_clearance(org_id)
--     );
--
-- Read against the ladder 0082 settled (owner 50, admin 40, manager 30):
--
--   · an OWNER removing another owner    50 <= 50   ALLOWED
--   · an ADMIN removing an owner         50 <= 40   refused
--   · a MANAGER removing an admin        40 <= 30   refused
--   · anybody removing THEMSELVES        second clause   refused
--
-- So the capability has existed since 0004 and nothing in the product ever
-- offered it. That is the `shipped-unshipped` class: a control that exists in the
-- database and never reached a person.
--
-- THE LAST OWNER IS SAFE WITHOUT A GUARD, and this is worth writing down because
-- it looks like an omission. To remove an owner you must be an owner (rank 50),
-- and you may not remove yourself. So a removal of an owner requires TWO owners
-- to exist, and leaves one. There is no reachable state in which this policy
-- empties the last owner — which is why no `last_owner` check appears below,
-- while `org_leave` (0083) needs one: leaving is self-directed and the same
-- arithmetic does not apply.
--
-- What this migration adds is therefore a FUNCTION, not a permission: one place
-- that performs the delete, reports which of the policy's clauses refused, and
-- cleans up what a bare DELETE would leave behind.
--
-- WHY A FUNCTION AT ALL, when the policy already allows the DELETE:
--
--   · a refused DELETE returns SUCCESS AFFECTING ZERO ROWS (CLAUDE.md), so a
--     caller issuing it directly cannot tell "refused" from "already gone", and
--     the UI would have to guess which sentence to show
--   · `member_roles` rows cascade (0082) but a PENDING JOIN REQUEST does not,
--     and a removed person with a pending row re-appears in the approver's queue
--   · the reason for a refusal is worth a word, and a policy cannot return one
-- ----------------------------------------------------------------------------

create or replace function org_remove_member(p_org uuid, p_user uuid)
returns table (status text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_role text;
  v_rank int;
  v_n    int;
begin
  if v_uid is null then return query select 'not_signed_in'::text; return; end if;
  if is_agent() then  return query select 'refused'::text;       return; end if;

  if p_user = v_uid then
    /* 0004's second clause, named. "Only able to delete ORG" — Nordize,
       2026-09-21 — and `org_leave` is the door for everybody else. */
    return query select 'not_yourself'::text; return;
  end if;

  if not can_manage_permissions(p_org) then
    return query select 'not_allowed'::text; return;
  end if;

  select m.role into v_role from org_members m
   where m.org_id = p_org and m.user_id = p_user;

  if v_role is null then
    return query select 'not_a_member'::text; return;
  end if;

  select coalesce(r.rank, role_rank(v_role)) into v_rank
    from org_roles r where r.org_id = p_org and r.key = v_role;

  if coalesce(v_rank, role_rank(v_role)) > karant_clearance(p_org) then
    /* Named rather than reported as a generic failure: an admin trying to remove
       an owner has hit a rule, not a bug, and the word says which. */
    return query select 'outranks_you'::text; return;
  end if;

  /*
    THE PENDING REQUEST GOES FIRST, while the person is still a member.

    Order matters here and it is not obvious. `org_join_requests` has no cascade
    from `org_members` — it cannot, since a request exists precisely when a
    membership does not — so a removal would otherwise leave a pending row that
    puts the person straight back into the approver's queue looking like a new
    applicant.
  */
  update org_join_requests
     set state = 'withdrawn', decided_at = now(), decided_by = v_uid
   where user_id = p_user and org_id = p_org and state = 'pending';

  /* Any outstanding invite to this organisation is spent too, or the link they
     were mailed yesterday silently re-admits them tomorrow. */
  update org_invites
     set revoked_at = now(), revoked_by = v_uid
   where org_id = p_org
     and accepted_at is null and revoked_at is null
     and lower(email) = (select lower(u.email) from auth.users u where u.id = p_user);

  delete from org_members where org_id = p_org and user_id = p_user;
  get diagnostics v_n = row_count;

  /*
    COUNTING THE ROWS, not asking whether it threw — and being precise about WHY,
    because the obvious reading of this line is wrong.

    A refused DELETE returns success affecting zero rows, which is the rule this
    count exists for elsewhere in the codebase. It is NOT what is happening here.
    This function is `security definer`, so it runs as its owner — `postgres`,
    which carries BYPASSRLS — and 0004's `del` policy therefore does not run at
    all. The three checks above ARE the enforcement, not a preview of it.

    That is a real cost and it is taken deliberately: revoking the invite needs
    `auth.users`, which `authenticated` cannot read, so an invoker function could
    not do this job. The price is that the ladder is now expressed in two places
    — 0004's policy and this function — and they can drift. `member-removal-checks`
    exists to compare them, arranging each case against BOTH doors.

    So a zero count here means the row went away between the SELECT and the
    DELETE: somebody else removed them, or they left. Reported rather than
    claimed as success, because "ok" would tell a person their press did
    something it did not do.
  */
  if v_n = 0 then
    return query select 'vanished'::text; return;
  end if;

  return query select 'ok'::text;
end;
$$;

revoke all on function org_remove_member(uuid, uuid) from public;
grant execute on function org_remove_member(uuid, uuid) to authenticated;

select karant_lock_down_routines();
