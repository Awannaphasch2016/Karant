/*
  0045 — a request is recorded even when the slug matches nothing.

  ---------------------------------------------------------------------------
  THE HOLE 0042 LEFT, AND WHY ITS TEST DID NOT CATCH IT
  ---------------------------------------------------------------------------

  0042 makes `org_request_join()` answer `sent` whether or not the slug exists,
  and `connect-checks` proves it: a real slug and a nonexistent one produce the
  same status. That check is correct and it measured the wrong moment.

  A correct slug also created a PENDING ROW, and `join_req_sel_own` lets the
  requester read their own rows. So the response was identical and the resulting
  STATE was not:

      guess a slug -> revisit /onboarding
        "Waiting for approval"  -> that organisation exists
        the join form again     -> it does not

  Enumeration in two steps instead of one, against a product whose customer list
  is the thing being protected. Withdraw and repeat, and one account walks the
  whole namespace.

  ---------------------------------------------------------------------------
  THE FIX: RECORD THE ASK, NOT THE MATCH
  ---------------------------------------------------------------------------

  A row is now written for every request, with `org_id` NULL when the slug
  resolved to nothing. The requester sees "waiting for approval" in both cases,
  which is true in the sense that matters to them — they asked, and nobody has
  answered — and identical in the sense that matters here.

  An unresolved row is invisible to every approver, because
  `org_pending_join_requests()` filters on `org_id = p_org_id` and NULL matches
  no organisation. It costs one dead row per typo, which the requester can
  withdraw, and it buys a property that cannot be measured away.

  ---------------------------------------------------------------------------
  AND THE NAME IS NEVER SHOWN
  ---------------------------------------------------------------------------

  0042's UI tried to name the organisation on the waiting screen, and could not:
  `orgs` is readable only by members (0001), and a pending requester is not one.
  Measured — the embedded join returned NULL every time.

  Rather than reach for a definer function to fetch it, the screen now shows the
  SLUG THE PERSON TYPED. They already know it; it is the only thing they can
  check against a colleague; and showing a name would re-open the leak this
  migration closes, by confirming a guess resolved to something real.

  `requested_slug` is therefore not a convenience column. It is what makes the
  waiting screen useful without telling anyone anything.
*/

alter table org_join_requests
  add column if not exists requested_slug text;

alter table org_join_requests
  alter column org_id drop not null;

/*
  ONE PENDING REQUEST PER PERSON, not per organisation.

  The old index was `(org_id, user_id) where state = 'pending'`, and NULL never
  equals NULL in a unique index — so unresolved rows would not deduplicate and a
  determined typist could accumulate hundreds. A person can only belong to one
  organisation anyway, so waiting on more than one was never meaningful.
*/
drop index if exists org_join_requests_one_pending;
create unique index if not exists org_join_requests_one_pending
  on org_join_requests (user_id)
  where state = 'pending';

grant select (id, org_id, user_id, note, state, created_at, decided_at, decided_by, requested_slug)
  on org_join_requests to authenticated;

create or replace function org_request_join(p_slug text, p_note text default null)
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

  if exists (select 1 from org_members m where m.user_id = v_uid) then
    return query select 'already_member'::text;
    return;
  end if;

  if v_slug = '' then
    return query select 'no_slug'::text;
    return;
  end if;

  select o.id into v_org from orgs o where lower(o.slug) = v_slug;

  /*
    INSERTED WHETHER OR NOT v_org IS NULL. That is the entire point — see the
    header. A branch here that skipped the write would restore the two-step
    oracle this migration exists to close.
  */
  insert into org_join_requests (org_id, user_id, note, requested_slug)
  values (v_org, v_uid, nullif(btrim(coalesce(p_note, '')), ''), v_slug)
  on conflict (user_id) where state = 'pending' do nothing;

  return query select 'sent'::text;
end;
$$;

/**
 * The caller's own pending request, for the waiting screen.
 *
 * A function rather than a table read only because it should return exactly one
 * row and the page should not have to know that. It reveals nothing the caller
 * did not supply: their own slug, their own note, their own timestamp. Notably
 * it does NOT return `org_id` — whether the slug resolved is the fact being
 * withheld.
 */
create or replace function org_my_join_request()
returns table (id uuid, requested_slug text, created_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.id, r.requested_slug, r.created_at
    from org_join_requests r
   where r.user_id = (select auth.uid())
     and r.state = 'pending'
   order by r.created_at desc
   limit 1;
$$;

grant execute on function org_request_join(text, text) to authenticated;
grant execute on function org_my_join_request() to authenticated;

select karant_lock_down_routines();
