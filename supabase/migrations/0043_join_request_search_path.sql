/*
  0043 — `search_path = ''` and inlinable helpers do not mix. 0042's fix.

  ---------------------------------------------------------------------------
  THE FAILURE
  ---------------------------------------------------------------------------

  0042 shipped `org_request_join()` with `set search_path = ''` and a cage check:

      if public.is_agent() then ...

  Every reference in that function is schema-qualified, which is exactly what
  `search_path = ''` asks for. It still failed on the first call:

      ERROR 42883: function karant_claims() does not exist
      SQL function "is_agent" during inlining
      SQL expression "public.is_agent()"

  ---------------------------------------------------------------------------
  WHY, AND THE RULE THAT FALLS OUT OF IT
  ---------------------------------------------------------------------------

  Postgres INLINES a `LANGUAGE sql` function when it is simple enough — and an
  inlined body is parsed in the CALLER'S search_path, not its own. `is_agent()`
  is one line:

      select coalesce(karant_claims() ->> 'run_id', '') <> ''

  `karant_claims()` is unqualified there, which is correct in every normal
  context and unresolvable inside a function whose search_path is empty.
  Qualifying the CALL site as `public.is_agent()` does not help: it is the
  inlined BODY that fails to resolve, after the qualification has done its job.

  Postgres refuses to inline a SQL function that carries its own `SET` clause,
  which is why the other helpers in this schema were unaffected — measured:

      can_manage_permissions   sql   search_path=public, pg_temp   -> not inlined, fine
      karant_clearance         sql   search_path=public, pg_temp   -> not inlined, fine
      is_org_member            sql   search_path=public, pg_temp   -> not inlined, fine
      role_rank                sql   (none)  -> inlined, but its body calls nothing
      is_agent                 sql   (none)  -> inlined, body calls karant_claims()  <- this one
      karant_claims            sql   (none)

  So: **a `search_path = ''` function may not call a SQL helper that has no SET
  clause of its own.** `search_path = public, pg_temp` is the convention the rest
  of this schema already uses for definer functions that lean on helpers — 0001's
  `is_org_member` and 0004's `can_manage_permissions` both do — and this joins
  them rather than inventing a third pattern.

  The alternative, giving `is_agent()` its own SET clause, would work and would
  mean editing a function 0001 defines and fourteen policies depend on. CLAUDE.md
  says to raise that rather than do it in passing. Raising it: it is worth doing
  eventually, because the next `search_path = ''` function to reach for the cage
  will hit exactly this, and the error names `karant_claims` rather than the
  thing that is actually wrong.

  Caught by `npm run connect-checks`, which CALLS each new function rather than
  asserting it exists. 0039 taught that lesson at some expense; this is the
  second dividend.
*/

create or replace function org_request_join(p_slug text, p_note text default null)
returns table (status text)
language plpgsql
security definer
set search_path = public, pg_temp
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
  if is_agent() then
    return query select 'refused'::text;
    return;
  end if;

  /*
    Already somewhere. `karant_whoami()` returns at most ONE org and picks
    arbitrarily when there are two, so a second membership is a bug with a
    friendly face. Refused until that is resolved.
  */
  if exists (select 1 from org_members m where m.user_id = v_uid) then
    return query select 'already_member'::text;
    return;
  end if;

  select o.id into v_org
    from orgs o
   where lower(o.slug) = lower(btrim(p_slug));

  /*
    NO BRANCH ON v_org BEING NULL that the caller can observe. An unknown slug
    falls through to the same `sent` a real one produces — see 0042's header.
  */
  if v_org is not null then
    insert into org_join_requests (org_id, user_id, note)
    values (v_org, v_uid, nullif(btrim(coalesce(p_note, '')), ''))
    on conflict (org_id, user_id) where state = 'pending' do nothing;
  end if;

  return query select 'sent'::text;
end;
$$;

grant execute on function org_request_join(text, text) to authenticated;

select karant_lock_down_routines();
