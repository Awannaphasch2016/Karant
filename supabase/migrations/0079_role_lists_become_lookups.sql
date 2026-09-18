-- ============================================================================
-- 0079 — two more hardcoded role ladders, replaced
--
-- `npm run connect-checks` failed with `status=bad_role` after 0076. Two
-- SECURITY DEFINER functions validate a role against a literal list:
--
--   org_add_member_by_email  (0040, line 82)
--   org_decide_join          (0042, line 277)
--
-- both spelling it `p_role not in ('junior','senior','manager','admin','owner')`.
-- 0076 replaced those five names with named job roles, so after it landed
-- NOBODY COULD BE ADDED TO AN ORGANISATION and NO JOIN REQUEST COULD BE
-- APPROVED — the two doors into a team, closed by a rename.
--
-- This is the third place the ladder was written down (role_rank was the
-- second, 0078). The lesson is the one 0076's own header states and did not
-- finish acting on: a vocabulary with several copies has no single answer, and
-- only the copy nobody remembers is the one that breaks.
--
-- THE LIST BECOMES A LOOKUP. A role is legal exactly when the organisation has
-- defined it — the same rule `org_members_role_fk` enforces on the column, now
-- asked before the insert so the answer is `bad_role` rather than a foreign-key
-- violation surfacing as a 500.
--
-- Both bodies are otherwise VERBATIM from `pg_get_functiondef` against the live
-- database, not reassembled from the migration files. Every other line — the
-- not_admin check, `role_rank(p_role) > karant_clearance(...)`, the
-- not_available response that keeps this from being an account oracle — is
-- unchanged.
-- ============================================================================


-- ---------------------------------------------------------------------------
-- org_add_member_by_email
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.org_add_member_by_email(p_org_id uuid, p_email text, p_role text)
 RETURNS TABLE(status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  if p_role is null or not exists (select 1 from public.org_roles r
                      where r.org_id = p_org_id and r.key = p_role) then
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
$function$
;

-- ---------------------------------------------------------------------------
-- org_decide_join
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.org_decide_join(p_request_id uuid, p_approve boolean, p_role text DEFAULT 'junior'::text)
 RETURNS TABLE(status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  if p_role is null or not exists (select 1 from public.org_roles r
                      where r.org_id = v_org and r.key = p_role) then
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
$function$
;

select karant_lock_down_routines();
