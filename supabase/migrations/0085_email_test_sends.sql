-- ============================================================================
-- 0085 — TEST EMAILS, AND THEIR LIMIT
-- ============================================================================
--
-- The template editor on /admin gets "Send test": an organisation's Owner or
-- Admin sends the version on screen to any address (product owner,
-- 2026-09-18). Sign-up is public, so without a limit that button is a free
-- relay from Karant's verified domain to any address — spam under Karant's
-- name, the Resend quota spent, the domain's reputation with it.
--
-- THE LIMIT: 10 per PERSON in any 24 hours (the product owner's choice),
-- counted here and nowhere else. The count and the claim are ONE function, in
-- one transaction, behind a per-person advisory lock — two clicks at the same
-- moment cannot both see nine and both send.
--
-- WHAT IS KEPT: who sent a test, for which organisation and template, and when.
-- NOT the address it went to — the same rule as the MEMBER_ADDED_EMAIL and
-- RESEND_EVENT log lines: the record exists to count, not to watch.
--
-- The claim is made after the draft is validated and sending is configured,
-- and BEFORE Resend is called: a send Resend then refuses still counts, so a
-- failing send cannot be retried without limit.
-- ============================================================================

create table email_test_sends (
  id           bigint generated always as identity primary key,
  org_id       uuid not null references orgs(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  template_key text not null check (template_key in ('invitation', 'member_added')),
  sent_at      timestamptz not null default now()
);

create index email_test_sends_user_at on email_test_sends (user_id, sent_at desc);

comment on table email_test_sends is
  'One row per test email claimed from the /admin template editor (0085). Written '
  'only by karant_claim_email_test(), which enforces 10 per person per 24 hours. '
  'Holds no recipient address.';

alter table email_test_sends enable row level security;
alter table email_test_sends force row level security;

-- A person may read their OWN rows — the editor shows "7 of 10 left". Nobody
-- writes them except the function below.
create policy sel on email_test_sends for select to authenticated
  using (user_id = (select auth.uid()));

create policy agent_cage on email_test_sends as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

grant select on email_test_sends to authenticated;

-- ----------------------------------------------------------------------------
-- The claim. Returns what happened and how many the caller has used.
--   allowed        — counted; send it
--   not_allowed    — not this organisation's Owner or Admin, or an agent token
--   limit_reached  — 10 already in the last 24 hours
-- ----------------------------------------------------------------------------

create or replace function karant_claim_email_test(p_org uuid, p_key text)
returns table (status text, used int, day_limit int)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_limit constant int := 10;
  v_used  int;
begin
  if v_uid is null or is_agent() or not karant_is_org_owner_or_admin(p_org) then
    return query select 'not_allowed'::text, 0, v_limit;
    return;
  end if;
  if p_key not in ('invitation', 'member_added') then
    return query select 'not_allowed'::text, 0, v_limit;
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext('karant_email_test:' || v_uid::text));

  select count(*)::int into v_used
    from email_test_sends
   where user_id = v_uid
     and sent_at > now() - interval '24 hours';

  if v_used >= v_limit then
    return query select 'limit_reached'::text, v_used, v_limit;
    return;
  end if;

  insert into email_test_sends (org_id, user_id, template_key) values (p_org, v_uid, p_key);
  return query select 'allowed'::text, v_used + 1, v_limit;
end;
$$;

comment on function karant_claim_email_test(uuid, text) is
  'Count-and-claim one test email for the caller: allowed / not_allowed / '
  'limit_reached, 10 per person per 24 hours (0085).';

select karant_lock_down_routines();
