-- ============================================================================
-- 0084 — A PERSON MAY BELONG TO SEVERAL ORGANISATIONS
-- ============================================================================
--
-- Ruled by Nordize, 2026-09-21: "Yes of course, can be in any ORG user want."
--
-- ----------------------------------------------------------------------------
-- TWO DOORS REFUSED THIS, AND ONLY ONE OF THEM IS OPENED
-- ----------------------------------------------------------------------------
--
-- `org_request_join` (a person asks) and `org_add_member_by_email` (an admin
-- adds) both refused a second membership. They look like the same rule and are
-- not, because the refusals were written for different reasons — and only one
-- of those reasons has expired.
--
-- 0040's header gives BOTH of its reasons, and they are worth quoting because
-- the difference is the whole of this migration:
--
--   "`not_available` covers three different situations on purpose:
--      · no account with that address
--      · the account exists but has never confirmed its email
--      · the account exists and already belongs to a DIFFERENT organisation
--    Separating them would answer 'does this person have a Karant account, and
--    where do they work' to anyone who can guess an address"
--
--   "The third is also refused for a reason beyond privacy. `karant_whoami()`
--    returns AT MOST ONE org and picks arbitrarily when there are two…
--    Until that is resolved, creating a second membership produces a user whose
--    entire session depends on which row Postgres returns first."
--
-- THE SECOND REASON IS SPENT. `karant_whoami()` has ordered its rows since 0046,
-- `pickOrg` resolves which membership a reader is looking at against the
-- `karant-org` cookie, and `OrgSwitcher` already renders the list. A second
-- membership no longer produces an arbitrary session; it produces a choice.
--
-- THE FIRST REASON IS NOT. Letting an admin add an address that belongs to
-- another organisation answers "does this person have a Karant account" to
-- anyone who can guess an address — one query at a time, which is exactly the
-- leak the missing dropdown avoids. Nothing about multi-org changes that.
--
-- ----------------------------------------------------------------------------
-- SO: MULTI-ORG HAPPENS BY ASKING, NOT BY BEING ADDED
-- ----------------------------------------------------------------------------
--
--   org_request_join            refusal REMOVED — a person may ask any number
--                               of organisations, and leaks nothing, because
--                               they already know their own account exists
--
--   org_add_member_by_email     refusal KEPT — `not_available` still covers all
--                               three cases, and an admin still cannot learn
--                               where an address works
--
-- That split has a second virtue nobody asked for and which is worth keeping:
-- CONSENT. Being placed into another company's organisation without having
-- asked is a thing that should not happen quietly, and under this shape it
-- cannot — the person initiates, and an approver agrees.
--
-- What it costs, stated plainly: inviting somebody who already works at another
-- client is still impossible, and the admin doing it sees `not_available` with
-- no way to tell which of the three cases they hit. That is 0040's deliberate
-- ambiguity and it is preserved rather than repaired. A true cross-org invite
-- needs an INVITATION the person accepts — answered identically whether or not
-- the account exists — and that is a table, a token and a screen, so it is left
-- for a decision of its own rather than smuggled in here.
--
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ASKING TO JOIN, WITH NO CEILING ON MEMBERSHIPS
-- ----------------------------------------------------------------------------
--
-- Carries forward every property 0083 gave this function: private is unlisted
-- rather than shut, a wrong slug and a right one answer the same word, a second
-- press is answered rather than thrown, and the requested position is advisory.
--
-- What changes is one branch. `already_member` no longer means "you belong to
-- an organisation"; it means "you belong to THIS one", which is what the word
-- says and what a reader would assume it had always meant.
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

  if v_slug = '' then
    return query select 'no_slug'::text;
    return;
  end if;

  /* Private is unlisted, not shut — 0083 section 6. */
  select o.id into v_org from orgs o where lower(o.slug) = v_slug;

  /*
    ALREADY IN **THIS** ORGANISATION — 0084.

    The test was `where m.user_id = v_uid`, with no org at all: belonging
    anywhere refused you everywhere. It is now scoped, so a person may ask a
    second organisation while remaining in the first.

    IT STILL SAYS NOTHING. The branch is only reachable when `v_org` resolved,
    and it resolves for an organisation the caller is already in — which they
    plainly know about. A slug that named nothing leaves `v_org` null and falls
    past this to the same 'sent' as always, so the answer set a prober can
    reach is unchanged.
  */
  if v_org is not null and exists (
    select 1 from org_members m where m.user_id = v_uid and m.org_id = v_org
  ) then
    return query select 'already_member'::text;
    return;
  end if;

  begin
    insert into org_join_requests (org_id, user_id, note, requested_slug, requested_role)
    values (v_org, v_uid, nullif(btrim(coalesce(p_note, '')), ''), v_slug,
            nullif(btrim(coalesce(p_role, '')), ''));
  exception when unique_violation then
    /* One pending request at a time, still — and the same word as a fresh one,
       per 0045's rule about one answer on the success path. */
    return query select 'sent'::text;
    return;
  end;

  return query select 'sent'::text;
end;
$$;

revoke all on function org_request_join(text, text, text) from public;
grant execute on function org_request_join(text, text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 2. WHAT STILL HOLDS A PERSON TO ONE ORGANISATION AT A TIME
-- ----------------------------------------------------------------------------
--
-- `org_join_requests_one_pending` — one PENDING request per person, not per
-- organisation. Deliberately left as it is.
--
-- A person who may join several organisations could reasonably have two
-- requests outstanding, and widening the index to (user_id, org_id) would allow
-- it. It is not widened, because a queue of requests from one person to several
-- clients is a shape nobody has asked for and every approver would read as
-- noise — and because the index is also what makes "press Join twice" a
-- non-event rather than a duplicate row.
--
-- So: ask, wait, be answered, ask again. If somebody genuinely needs to queue
-- two at once, widening this index is the whole change and it can be made then.
-- ----------------------------------------------------------------------------

select karant_lock_down_routines();
