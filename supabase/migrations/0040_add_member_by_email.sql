/*
  0040 — adding a person to an organisation, from the UI.

  ---------------------------------------------------------------------------
  WHAT WAS MISSING
  ---------------------------------------------------------------------------

  0004 gave `org_members` an INSERT policy — admin and owner, never above your
  own clearance — and nothing in the product ever used it. `/admin/members`
  could change the role of someone already there and assign them projects, but
  had no way to put anyone there in the first place.

  The page said otherwise. Its empty state read "invite them from the Supabase
  dashboard, have them confirm the email, then add them to this org and set
  their role here" — and "here" had no such control. The only working path was
  SQL typed into the Supabase editor as `postgres`, which carries BYPASSRLS and
  is exactly the credential this schema exists to avoid needing.

  ---------------------------------------------------------------------------
  WHY YOU TYPE THE ADDRESS, AND THERE IS NO LIST TO PICK FROM
  ---------------------------------------------------------------------------

  The obvious UI is a dropdown of everyone not yet in the org. It cannot be
  built, and the reason is the product's whole thesis.

  `profiles` — the mirror of `auth.users` that exists because `auth.users` is
  not readable by `authenticated` — is restricted by 0007 to yourself and to
  people who SHARE AN ORG WITH YOU. Its own comment says why: "a profile carries
  an email address". One Supabase project holds every customer of this SaaS, so
  a list of addable users is a list of other software houses' staff. An admin at
  client A must not learn who works at client B, and a dropdown is a directory.

  So the address is typed. You add someone you already know how to contact,
  which is the only case that actually occurs, and no request enumerates anyone.

  ---------------------------------------------------------------------------
  THE FOUR ANSWERS, AND WHY TWO OF THEM ARE THE SAME
  ---------------------------------------------------------------------------

  `not_available` covers three different situations on purpose:

    · no account with that address
    · the account exists but has never confirmed its email
    · the account exists and already belongs to a DIFFERENT organisation

  Separating them would answer "does this person have a Karant account, and
  where do they work" to anyone who can guess an address — which is the same
  leak the missing dropdown avoids, arriving one query at a time. The UI copy
  names all three possibilities so a legitimate admin still knows what to check.

  The third is also refused for a reason beyond privacy. `karant_whoami()`
  returns AT MOST ONE org and picks arbitrarily when there are two — documented
  in `onboarding/page.tsx`. Until that is resolved, creating a second membership
  produces a user whose entire session depends on which row Postgres returns
  first. Refusing is honest; adding would be a bug with a friendly message.
*/

create or replace function org_add_member_by_email(
  p_org_id uuid,
  p_email  text,
  p_role   text
)
returns table (status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing int;
begin
  /*
    The same predicate as 0004's INSERT policy, restated because SECURITY
    DEFINER runs as the owner and the policy would not otherwise apply. This is
    the deliberate hole, and this is the check that closes it.
  */
  if not public.can_manage_permissions(p_org_id) then
    return query select 'not_admin'::text;
    return;
  end if;

  if p_role is null or p_role not in ('junior','senior','manager','admin','owner') then
    return query select 'bad_role'::text;
    return;
  end if;

  /* Never grant above yourself. 0004's policy says the same; so does this. */
  if public.role_rank(p_role) > public.karant_clearance(p_org_id) then
    return query select 'refused_role'::text;
    return;
  end if;

  select p.id into v_user_id
    from public.profiles p
   where lower(p.email) = lower(btrim(p_email))
     and p.email_confirmed_at is not null;

  if v_user_id is null then
    return query select 'not_available'::text;
    return;
  end if;

  select count(*) into v_existing
    from public.org_members m
   where m.user_id = v_user_id;

  if v_existing > 0 then
    /* Already here is worth saying; already SOMEWHERE ELSE is not. */
    if exists (select 1 from public.org_members m
                where m.user_id = v_user_id and m.org_id = p_org_id) then
      return query select 'already_member'::text;
    else
      return query select 'not_available'::text;
    end if;
    return;
  end if;

  insert into public.org_members (org_id, user_id, role)
  values (p_org_id, v_user_id, p_role);

  return query select 'added'::text;
end;
$$;

grant execute on function org_add_member_by_email(uuid, text, text) to authenticated;

/*
  Required by 0011 — a new function carries the built-in PUBLIC EXECUTE grant on
  this database whatever the default privileges say. `db-checks` check 7 fails
  if this is missing.
*/
select karant_lock_down_routines();
