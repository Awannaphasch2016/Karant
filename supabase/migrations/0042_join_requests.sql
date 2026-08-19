/*
  0042 — asking to join, instead of being typed in by an administrator.

  ---------------------------------------------------------------------------
  WHY THIS EXISTS ALONGSIDE 0040 AND NOT INSTEAD OF IT
  ---------------------------------------------------------------------------

  0040 lets an admin add someone by address. It works and it is the wrong shape
  for the common case: the admin has to be at a keyboard at the moment the new
  hire is, and has to type an address correctly that they were told verbally.

  This inverts it. The newcomer signs in, names the organisation they were told
  to join, and an admin approves at their leisure. Both directions stay — Slack
  and GitHub carry both for the same reason — but this is the one that scales
  past a five-person software house.

  ---------------------------------------------------------------------------
  THE SLUG IS TYPED, AND THE ANSWER IS ALWAYS THE SAME
  ---------------------------------------------------------------------------

  The obvious UI is a list of organisations to pick from. It cannot exist, for
  the reason 0040 already records: one Supabase project holds every client of
  this product, so a list of joinable organisations is a customer list. A rival
  signing up would learn who else buys this.

  So the newcomer types a slug a colleague gave them, and `org_request_join()`
  returns `sent` WHETHER OR NOT THAT SLUG EXISTS. A guess is indistinguishable
  from a correct one. Nothing about which organisations exist can be learned by
  probing, and the approval gate absorbs whatever a lucky guess produces — a
  pending row an admin does not recognise, which they deny.

  This is the same discipline as `requestPasswordReset` in `(auth)/actions.ts`:
  one answer on the success path, not conditional on anything the database
  knows about who exists.

  ---------------------------------------------------------------------------
  ADMIN AND OWNER APPROVE. NOT MANAGER.
  ---------------------------------------------------------------------------

  Asked and settled 2026-08-06. Extending approval to managers was proposed and
  declined, so 0004's rule stands unamended and is restated here rather than
  softened:

    "A manager sees every project, every contract and every cost line, and
     approves the riskiest escalations — and still cannot add a person, remove a
     person, or change anyone's role. Granting access is its own job, held by
     its own role."

  Approving a join request IS adding a person. `can_manage_permissions()` is the
  same predicate 0004 uses, so if that threshold ever moves, this moves with it.

  ---------------------------------------------------------------------------
  WHY THE TABLE HAS NO INSERT OR UPDATE POLICY
  ---------------------------------------------------------------------------

  Writes go through the two functions below and nowhere else, for a reason
  specific to this table: an INSERT policy would require the requester to supply
  `org_id`, and to know an `org_id` they would first have to resolve a slug —
  which is the lookup this design exists to withhold. Reads have policies; writes
  have a single path. Same argument as `write_document_chunks` in 0014.
*/

create table if not exists org_join_requests (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references orgs(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,

  /* "I'm the new QA lead, Ploy asked me to join." Optional, and shown verbatim. */
  note        text check (note is null or length(note) <= 280),

  state       text not null default 'pending'
              check (state in ('pending', 'approved', 'denied', 'withdrawn')),

  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references auth.users(id)
);

/*
  One OPEN request per person per organisation, and no more. A partial index
  rather than a plain unique constraint on purpose: a denied request must not
  block a second attempt, because the commonest reason for a denial is that the
  admin did not recognise the name yet.
*/
create unique index if not exists org_join_requests_one_pending
  on org_join_requests (org_id, user_id)
  where state = 'pending';

create index if not exists org_join_requests_org on org_join_requests (org_id, created_at desc);

alter table org_join_requests enable row level security;
alter table org_join_requests force row level security;

/* Your own requests, in any state — so the onboarding page can say where it is. */
create policy join_req_sel_own on org_join_requests
  for select to authenticated
  using (user_id = (select auth.uid()));

/*
  And the people who can act on it. Deliberately `can_manage_permissions` and
  not `is_org_member`: a pending request carries a stranger's identity, and
  every member of the org has no business reading it.
*/
create policy join_req_sel_admin on org_join_requests
  for select to authenticated
  using (can_manage_permissions(org_id));

/* Withdrawing your own request is the one write a policy allows. */
create policy join_req_upd_own on org_join_requests
  for update to authenticated
  using (user_id = (select auth.uid()) and state = 'pending')
  with check (user_id = (select auth.uid()) and state = 'withdrawn');

create policy join_req_not_agent on org_join_requests
  as restrictive for all to authenticated
  using (not is_agent())
  with check (not is_agent());

/*
  SELECT is column-enumerated for the same reason 0041 had to be written: a
  table-level grant covers every column now and every column added later. There
  is no secret here today, and the habit is cheaper than the incident.
*/
grant select (id, org_id, user_id, note, state, created_at, decided_at, decided_by)
  on org_join_requests to authenticated;
grant update (state) on org_join_requests to authenticated;

-- ---------------------------------------------------------------------------
-- Asking
-- ---------------------------------------------------------------------------

/*
  Always answers `sent` on the success path. See the header: the point is that a
  wrong slug and a right one are indistinguishable from outside.

  `already_member` and `pending` ARE distinguished, because both are facts about
  the caller themselves, which they are entitled to know and which reveal nobody
  else. Telling someone "you are already in an organisation" leaks nothing.
*/
create or replace function org_request_join(p_slug text, p_note text default null)
returns table (status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_org uuid;
begin
  if v_uid is null then
    return query select 'not_signed_in'::text;
    return;
  end if;

  /* The cage: an agent principal has no business joining anything. */
  if public.is_agent() then
    return query select 'refused'::text;
    return;
  end if;

  /*
    Already somewhere. `karant_whoami()` returns at most ONE org and picks
    arbitrarily when there are two, so a second membership is a bug with a
    friendly face. Refused until that is resolved.
  */
  if exists (select 1 from public.org_members m where m.user_id = v_uid) then
    return query select 'already_member'::text;
    return;
  end if;

  select o.id into v_org
    from public.orgs o
   where lower(o.slug) = lower(btrim(p_slug));

  /*
    NO BRANCH ON v_org BEING NULL that the caller can observe. An unknown slug
    falls through to the same `sent` a real one produces.
  */
  if v_org is not null then
    insert into public.org_join_requests (org_id, user_id, note)
    values (v_org, v_uid, nullif(btrim(coalesce(p_note, '')), ''))
    on conflict (org_id, user_id) where state = 'pending' do nothing;
  end if;

  return query select 'sent'::text;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reading, as an approver
-- ---------------------------------------------------------------------------

/*
  The pending list, WITH the requester's email.

  A function rather than a view because of 0007: `profiles` is readable only by
  people who already share an org with you, and a pending requester by
  definition does not. The admin needs an address to recognise them by, and the
  requester supplied it by asking. Gated on the same predicate as approval, so
  seeing the queue and acting on it are one permission, not two.
*/
create or replace function org_pending_join_requests(p_org_id uuid)
returns table (id uuid, user_id uuid, email text, note text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_permissions(p_org_id) then
    return;
  end if;

  return query
    select r.id, r.user_id, p.email, r.note, r.created_at
      from public.org_join_requests r
      join public.profiles p on p.id = r.user_id
     where r.org_id = p_org_id
       and r.state = 'pending'
     order by r.created_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- Deciding
-- ---------------------------------------------------------------------------

/*
  Approve or deny. Approving inserts the membership, which is why this restates
  0004's two rules rather than trusting the policy: SECURITY DEFINER runs as the
  owner, so the INSERT policy on `org_members` does not apply and its predicate
  has to live here instead.

    can_manage_permissions(org_id)                  -- admin and owner only
    role_rank(p_role) <= karant_clearance(org_id)   -- never grant above yourself

  The membership insert and the state change are one statement each inside one
  function, so a failure cannot leave a request marked approved with nobody
  added — the transaction takes both or neither.
*/
create or replace function org_decide_join(
  p_request_id uuid,
  p_approve    boolean,
  p_role       text default 'junior'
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
  select r.org_id, r.user_id into v_org, v_user
    from public.org_join_requests r
   where r.id = p_request_id
     and r.state = 'pending';

  if v_org is null then
    return query select 'not_found'::text;
    return;
  end if;

  if not public.can_manage_permissions(v_org) then
    return query select 'not_admin'::text;
    return;
  end if;

  if not p_approve then
    update public.org_join_requests
       set state = 'denied', decided_at = now(), decided_by = (select auth.uid())
     where id = p_request_id;
    return query select 'denied'::text;
    return;
  end if;

  if p_role is null or p_role not in ('junior','senior','manager','admin','owner') then
    return query select 'bad_role'::text;
    return;
  end if;

  if public.role_rank(p_role) > public.karant_clearance(v_org) then
    return query select 'refused_role'::text;
    return;
  end if;

  /* They may have joined elsewhere while the request sat in the queue. */
  if exists (select 1 from public.org_members m where m.user_id = v_user) then
    update public.org_join_requests
       set state = 'denied', decided_at = now(), decided_by = (select auth.uid())
     where id = p_request_id;
    return query select 'already_elsewhere'::text;
    return;
  end if;

  insert into public.org_members (org_id, user_id, role)
  values (v_org, v_user, p_role);

  update public.org_join_requests
     set state = 'approved', decided_at = now(), decided_by = (select auth.uid())
   where id = p_request_id;

  return query select 'approved'::text;
end;
$$;

grant execute on function org_request_join(text, text) to authenticated;
grant execute on function org_pending_join_requests(uuid) to authenticated;
grant execute on function org_decide_join(uuid, boolean, text) to authenticated;

/*
  0011's ritual. A new function carries the built-in PUBLIC EXECUTE grant on this
  database whatever the default privileges say — `db-checks` check 7 fails if
  this is forgotten.
*/
select karant_lock_down_routines();
