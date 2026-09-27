-- ============================================================================
-- 0083 — AN ORGANISATION CHOOSES WHETHER IT CAN BE FOUND
-- ============================================================================
--
-- Ruled by Nordize, 2026-09-21: "let Owner be able to setup either the ORG want
-- to be private or public… if private user need to be invited only like github
-- repo. If public then user can see and click Join and select their position."
--
-- ----------------------------------------------------------------------------
-- WHAT THIS OVERTURNS, AND WHAT IT KEEPS
-- ----------------------------------------------------------------------------
--
-- 0042's header says, of a list of organisations to pick from:
--
--   "It cannot exist, for the reason 0040 already records: one Supabase project
--    holds every client of this product, so a list of joinable organisations is
--    a customer list. A rival signing up would learn who else buys this."
--
-- That reasoning is not wrong and it is not repealed. What changes is WHO
-- DECIDES. It was decided once, for everybody, by the schema. It is now decided
-- per organisation, by the only person who can be said to own the answer.
--
-- An organisation that says nothing stays exactly as private as 0042 made it.
-- That is why the column defaults to 'private' and why every row that exists
-- today is backfilled to 'private' rather than left to a default that might be
-- read as consent. TWELVE organisations exist on stage — Wewebplus, Yuanta,
-- Bogdan, Reach Global, Sandy, Claudio among them. Shipping this with a
-- 'public' default would publish that list as a side effect of a migration,
-- which is precisely the incident 0040 and 0042 were written against.
--
-- ----------------------------------------------------------------------------
-- THE LEAK THIS CLOSES ON THE WAY — AND WHY IT MATTERS MORE NOW, NOT LESS
-- ----------------------------------------------------------------------------
--
-- 0042 promised that "nothing about which organisations exist can be learned by
-- probing", and 0045 was written when that turned out to be false in two steps.
-- It is still false in ONE. `org_join_requests.org_id` is inside 0042's column
-- grant (0042:123), so a requester can read it straight through PostgREST:
--
--   real slug      -> org_id is a uuid
--   nonsense slug  -> org_id is null
--
-- Measured against karant-stage 2026-09-21 and rolled back. `org_my_join_request()`
-- deliberately omits the column; the TABLE hands it over anyway, and
-- `connect-checks` asserts the property of the function only — the exact shape
-- of miss 0045's own header warns about.
--
-- Under 0083 that oracle stops being a general leak and becomes a targeted one:
-- it answers "does this PRIVATE organisation exist" — about the organisations
-- that just chose to be unfindable. So it is closed here rather than deferred.
--
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. The column. Private unless somebody says otherwise.
-- ----------------------------------------------------------------------------

alter table orgs
  add column if not exists visibility text not null default 'private'
    check (visibility in ('private', 'public'));

-- Explicit, not merely defaulted. A default applies to rows written after it;
-- this states the answer for rows that already exist, so no organisation is
-- ever published by omission.
update orgs set visibility = 'private' where visibility is null;

comment on column orgs.visibility is
  'private: findable only by its own members; join is by invitation. '
  'public: listed to any signed-in user, who may ask to join. '
  'DEFAULT private — an organisation that has not chosen has not consented.';

-- ----------------------------------------------------------------------------
-- 2. Reading an organisation
-- ----------------------------------------------------------------------------
--
-- 0001's `org_read` was `using (is_org_member(id))` — the whole of the old
-- rule. It is widened by exactly one disjunct, and the disjunct is the
-- organisation's own choice rather than the reader's identity.
--
-- A public row is readable by ANY signed-in caller, including one who belongs
-- to no organisation at all — which is the point, since that is who the
-- directory is for. It is NOT readable anonymously: `to authenticated` is
-- unchanged, so a scraper still needs an account.
-- ----------------------------------------------------------------------------

drop policy if exists org_read on orgs;
create policy org_read on orgs for select to authenticated
  using (is_org_member(id) or visibility = 'public');

-- ----------------------------------------------------------------------------
-- 3. Only an OWNER changes it, and only for their own organisation
-- ----------------------------------------------------------------------------
--
-- Not `can_manage_permissions`, which since 0082 includes project_manager.
-- Publishing the organisation is not a personnel act: it decides whether the
-- client's NAME is visible to every other client of this product, which is the
-- kind of answer the person who owns the account gives. 0004's reasoning about
-- ownership being its own rung, applied to a different question.
-- ----------------------------------------------------------------------------

create or replace function org_set_visibility(p_org_id uuid, p_visibility text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) is null then return 'not_signed_in'; end if;
  if is_agent() then return 'refused'; end if;

  if p_visibility not in ('private', 'public') then
    return 'bad_visibility';
  end if;

  /* OWNER, not clearance >= 50. The role is the fact; a rank is a derived
     number that 0082 showed can move under a capability edit. */
  if not exists (
    select 1 from org_members m
     where m.org_id = p_org_id
       and m.user_id = (select auth.uid())
       and m.role = 'owner'
  ) then
    return 'not_owner';
  end if;

  update orgs set visibility = p_visibility where id = p_org_id;
  return 'ok';
end;
$$;

revoke all on function org_set_visibility(uuid, text) from public;
grant execute on function org_set_visibility(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. THE ORACLE, CLOSED
-- ----------------------------------------------------------------------------
--
-- `org_id` leaves the column grant. A requester still reads their own row —
-- id, note, state, timestamps and the slug they typed — and learns nothing
-- from it about whether that slug named anything. `org_my_join_request()`
-- already returns what the waiting screen needs and already omits this column,
-- so no surface loses anything it was using.
--
-- REVOKE then re-GRANT the narrowed list rather than revoking one column: a
-- column-level REVOKE cannot subtract from a grant (0041), and the habit of
-- enumerating what MAY be read is what kept this table honest everywhere else.
-- ----------------------------------------------------------------------------

revoke select on org_join_requests from authenticated;
grant select (id, user_id, note, state, created_at, decided_at, decided_by, requested_slug)
  on org_join_requests to authenticated;

-- ----------------------------------------------------------------------------
-- 5. What position the joiner is ASKING for
-- ----------------------------------------------------------------------------
--
-- "user can see and click Join and select their position". A REQUEST, never a
-- grant: a joiner who could name their own role would join a public
-- organisation as an administrator, and the whole approval gate would be
-- decoration. The approver sees what was asked and decides what is given.
--
-- Nullable, because a request that names no role is still a request, and
-- because every join made before this column existed named none.
-- ----------------------------------------------------------------------------

alter table org_join_requests
  add column if not exists requested_role text;

grant select (requested_role) on org_join_requests to authenticated;

comment on column org_join_requests.requested_role is
  'The position the person ASKED for. Advisory only — org_decide_join takes the '
  'role the approver chooses, and never reads this column.';

-- ----------------------------------------------------------------------------
-- 6. PRIVATE MEANS UNLISTED, NOT UNREACHABLE
-- ----------------------------------------------------------------------------
--
-- Ruled 2026-09-21, correcting a first pass that had private organisations
-- refuse join requests outright: "take the request".
--
-- So the two words mean two different things, and only one of them is about
-- the door:
--
--   PUBLIC   listed by org_public_directory(), and joinable by request
--   PRIVATE  listed NOWHERE, and joinable by request IF YOU KNOW THE SLUG
--
-- Refusing a private organisation's requests would have removed the path
-- several people already used to get in — being told a slug by a colleague is
-- how 0042 expected this to work, and it still is. What private withdraws is
-- DISCOVERABILITY, not the door.
--
-- Nothing here reveals which kind an organisation is. `org_id` is resolved
-- from the slug whatever the visibility, exactly as 0045 left it, and the
-- caller cannot read that column any more (section 4). The answer a person
-- sees is the one 0045 settled: a correct slug and a wrong one look the same.
-- ----------------------------------------------------------------------------

create or replace function org_request_join(p_slug text, p_note text default null, p_role text default null)
returns table (status text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_org  uuid;
  v_slug text := lower(btrim(coalesce(p_slug, '')));
begin
  if v_uid is null then
    return query select 'not_signed_in'::text;
    return;
  end if;

  if is_agent() then
    return query select 'refused'::text;
    return;
  end if;

  /*
    KEPT FROM 0045, AND IT IS THE THING MULTI-ORG WILL HAVE TO REMOVE. Nordize
    has ruled that a person may belong to any number of organisations; this
    refusal, and the matching one in org_add_member_by_email, are the two doors
    that forbid it today. They are NOT touched here — multi-org changes what
    karant_whoami() returns and what the org switcher assumes, and bundling it
    with a visibility change would leave both half-done.
  */
  if exists (select 1 from org_members m where m.user_id = v_uid) then
    return query select 'already_member'::text;
    return;
  end if;

  if v_slug = '' then
    return query select 'no_slug'::text;
    return;
  end if;

  /* WHATEVER THE VISIBILITY. Private withdraws listing, not the door — and a
     branch on visibility here would put the oracle back inside the one
     function 0045 was written to keep honest. */
  select o.id into v_org from orgs o where lower(o.slug) = v_slug;

  /*
    A SECOND PRESS IS AN ANSWER, NOT A CRASH.

    `org_join_requests_one_pending` is a partial unique index: one pending
    request per person. The insert was unguarded, so pressing Join twice — or
    returning to the page and pressing again, which is exactly what somebody
    waiting does — raised 23505 out of a function whose every other outcome is
    a word. A person saw a server error for having asked twice.

    Caught and named. The status is deliberately NOT distinguishable from a
    fresh request by anything the caller can act on differently: both mean "you
    have asked and are waiting", and 0045's rule about one answer on the
    success path is the reason it is worded that way rather than as a failure.
  */
  begin
    insert into org_join_requests (org_id, user_id, note, requested_slug, requested_role)
    values (v_org, v_uid, nullif(btrim(coalesce(p_note, '')), ''), v_slug,
            nullif(btrim(coalesce(p_role, '')), ''));
  exception when unique_violation then
    /*
      THE SAME WORD AS A FRESH REQUEST, and that is 0045's rule rather than
      laziness: one answer on the success path. "You asked just now" and "you
      asked earlier and are still waiting" are the same fact to the person
      waiting, and a second status would be a second thing for a caller to
      branch on — which is how the two-step oracle got built the first time.
    */
    return query select 'sent'::text;
    return;
  end;

  /*
    'sent', NOT 'requested'. 0045 returned 'sent' and `src/lib/org/onboarding.ts`
    switches on it; a rename here mapped every SUCCESSFUL join onto that
    module's `default:` branch, which tells the person they were REFUSED.
    Caught before shipping, recorded because the next person renaming a status
    will not think to grep for its readers.
  */
  return query select 'sent'::text;
end;
$$;

revoke all on function org_request_join(text, text, text) from public;
grant execute on function org_request_join(text, text, text) to authenticated;

-- The two-argument form 0045 defined is dropped, so no caller silently keeps
-- the old behaviour while believing it has the new one.
drop function if exists org_request_join(text, text);

-- ----------------------------------------------------------------------------
-- 7. The directory — public organisations only
-- ----------------------------------------------------------------------------
--
-- A function rather than a table read, so the shape of what a stranger may
-- learn is written down in one place instead of being whatever the columns
-- happen to allow. Name and slug: enough to recognise the organisation you were
-- told to join, and nothing about its size, its clients or its spend.
-- ----------------------------------------------------------------------------

create or replace function org_public_directory()
returns table (id uuid, slug text, name text)
language sql stable security definer
set search_path = public, pg_temp
as $$
  select o.id, o.slug, o.name
    from orgs o
   where o.visibility = 'public'
     and (select auth.uid()) is not null
     and not is_agent()
   order by o.name, o.id;
$$;

revoke all on function org_public_directory() from public;
grant execute on function org_public_directory() to authenticated;

comment on function org_public_directory() is
  'Organisations that have chosen to be findable. Never lists a private one — '
  'see 0083 header for why the default is private.';

-- ----------------------------------------------------------------------------
-- 8. "AN OWNER CANNOT REMOVE THEMSELVES" — ALREADY TRUE, SO NOTHING IS ADDED
-- ----------------------------------------------------------------------------
--
-- Ruled the same day: "Owner is still and cannot be able to remove himself out
-- of the ORG, only able to delete ORG."
--
-- A trigger was written for this and then DELETED rather than shipped, because
-- it could never fire. 0004's delete policy on `org_members` already reads:
--
--   can_manage_permissions(org_id)
--   and (user_id <> (select auth.uid()))        <-- here
--   and (role_rank(role) <= karant_clearance(org_id))
--
-- The middle clause forbids deleting YOUR OWN membership, and it does so for
-- everybody rather than only for owners. A trigger checking
-- `old.user_id = auth.uid()` therefore sits behind a policy that has already
-- filtered that row away: measured 2026-09-21, the attempt returns `DELETE 0`
-- and the trigger is never reached.
--
-- Shipping it would have been a check that cannot fail — which this project
-- treats as worse than no check, because a reader seeing the trigger would
-- stop looking for the rule that is actually doing the work. The rule is the
-- policy. It is recorded here so the next person asking this question finds
-- the answer instead of writing the trigger again.
--
-- What is NOT covered, and is a different question: an owner is still removable
-- by another owner or an admin, bounded by 0004's last-owner guard. If the
-- intent is that an owner can only ever leave by deleting the organisation —
-- including at somebody else's hand — that is a change to `del`, inside the
-- protected 0001-0038 range, and it needs its own decision.
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- 9. THE APPROVER NAMES THE ROLE, AND A DEFAULT THAT CANNOT WORK IS REMOVED
-- ----------------------------------------------------------------------------
--
-- Ruled 2026-09-21: the joiner REQUESTS a position and "all those 3 roles can
-- assign it". So the decision belongs to the approver, and this function is
-- where it is taken.
--
-- Found while wiring that: `org_decide_join`'s third argument defaulted to
-- `'junior'` (0042:243) — a role that STOPPED EXISTING when 0076 replaced the
-- five-rung ladder with nine per-org roles. Measured 2026-09-21: `org_roles`
-- holds owner, admin, project_manager, project_coordinator, system_analysis,
-- business_analysis, database_analysis, developer, tester. No junior.
--
-- So an approval that omitted the role tried to write a membership with a role
-- the organisation does not define, and `org_members_role_fk` (0076:392) threw
-- 23503. The admin screen always passes one, so this was reachable only by a
-- bearer or MCP caller — which is exactly the caller least able to read the
-- error and work out what happened.
--
-- The default is removed rather than corrected to a different role. There is no
-- role this function could name on the caller's behalf that would be right: the
-- whole point of the change is that a PERSON chooses. An approval that names
-- none is now refused in words instead of failing on a constraint.
-- ----------------------------------------------------------------------------

create or replace function org_decide_join(
  p_request_id uuid,
  p_approve    boolean,
  p_role       text default null
)
returns table (status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org  uuid;
  v_user uuid;
begin
  /* A refusal needs no role, so the check is only on the approving path. */
  if p_approve and coalesce(btrim(p_role), '') = '' then
    return query select 'no_role'::text;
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

  if not public.can_manage_permissions(v_org) then
    return query select 'not_allowed'::text;
    return;
  end if;

  if p_approve then
    insert into public.org_members (org_id, user_id, role)
    values (v_org, v_user, p_role)
    on conflict (org_id, user_id) do nothing;
  end if;

  update public.org_join_requests
     set state = case when p_approve then 'approved' else 'denied' end,
         decided_at = now(),
         decided_by = (select auth.uid())
   where id = p_request_id;

  return query select case when p_approve then 'approved' else 'denied' end::text;
end;
$$;

revoke all on function org_decide_join(uuid, boolean, text) from public;
grant execute on function org_decide_join(uuid, boolean, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 10. LEAVING — AND HOW AN OWNER EVER DOES
-- ----------------------------------------------------------------------------
--
-- Ruled 2026-09-21: "only admin can become owner then owner remove himself
-- from the ORG". So ownership TRANSFERS before it is vacated: promote somebody
-- to owner, and only then may the original owner go.
--
-- 0004's delete policy forbids deleting your own membership at all —
-- `user_id <> (select auth.uid())` — and that policy is inside the 0001-0038
-- range this project does not edit without raising it. So leaving gets its own
-- door rather than a widened policy: SECURITY DEFINER, which steps past RLS,
-- and therefore restates in plain code every constraint the policy would have
-- applied. 0010's ruling about `record_usage` is the precedent: a SECURITY
-- DEFINER function is a hole in RLS by construction, and the only question is
-- whether what it allows is written out where somebody can read it.
--
-- THE LAST OWNER MAY NOT LEAVE. Not because the row is special, but because an
-- organisation with no owner has nobody who can publish it, delete it, or hand
-- it on — 0004's last-owner guard exists for the same reason and this is the
-- same rule reached from the other side. The answer names the fix rather than
-- refusing flatly: promote somebody first.
-- ----------------------------------------------------------------------------

create or replace function org_leave(p_org_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_role text;
begin
  if v_uid is null then return 'not_signed_in'; end if;

  /* The agent cage, restated. A SECURITY DEFINER function does not inherit it. */
  if is_agent() then return 'refused'; end if;

  select m.role into v_role
    from org_members m
   where m.org_id = p_org_id and m.user_id = v_uid;

  if v_role is null then return 'not_a_member'; end if;

  if v_role = 'owner'
     and (select count(*) from org_members m
           where m.org_id = p_org_id and m.role = 'owner') <= 1 then
    return 'last_owner';
  end if;

  delete from org_members where org_id = p_org_id and user_id = v_uid;

  /* Secondary roles go with the membership — 0082's foreign key cascades, and
     this restates that it is intended rather than incidental. */
  return 'left';
end;
$$;

revoke all on function org_leave(uuid) from public;
grant execute on function org_leave(uuid) to authenticated;

comment on function org_leave(uuid) is
  'Leave an organisation. An owner may only leave once another owner exists — '
  'promote first, then go. See 0083 section 10.';

-- ----------------------------------------------------------------------------
-- 11. THE APPROVER SEES WHAT WAS ASKED FOR
-- ----------------------------------------------------------------------------
--
-- `requested_role` is stored by section 5 and read by nothing, which would make
-- it a column that exists and informs no decision — the shape of a control that
-- looks like it works. The queue carries it so the person deciding can see what
-- the joiner had in mind, and still choose something else.
--
-- Only the column is added. Everything else about this function — the
-- `can_manage_permissions` gate, the empty return for anyone else, the join to
-- `profiles` for the address 0007 otherwise hides — is 0042's and is left
-- exactly as it was.
-- ----------------------------------------------------------------------------

/* Postgres will not replace a function whose OUT columns change, and a column
   is being added — so it is dropped first rather than renamed around. */
drop function if exists org_pending_join_requests(uuid);

create or replace function org_pending_join_requests(p_org_id uuid)
returns table (id uuid, user_id uuid, email text, note text, created_at timestamptz, requested_role text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_permissions(p_org_id) then
    return;
  end if;

  return query
    select r.id, r.user_id, p.email, r.note, r.created_at, r.requested_role
      from public.org_join_requests r
      join public.profiles p on p.id = r.user_id
     where r.org_id = p_org_id
       and r.state = 'pending'
     order by r.created_at;
end;
$$;

revoke all on function org_pending_join_requests(uuid) from public;
grant execute on function org_pending_join_requests(uuid) to authenticated;

select karant_lock_down_routines();
