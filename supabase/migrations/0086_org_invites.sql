-- ============================================================================
-- 0086 — INVITING SOMEBODY WHO ALREADY WORKS SOMEWHERE ELSE
-- ============================================================================
--
-- 0084 opened multi-org through ONE of its two doors and said what the other
-- would cost:
--
--   "A true cross-org invite needs an INVITATION the person accepts — answered
--    identically whether or not the account exists — and that is a table, a
--    token and a screen, so it is left for a decision of its own."
--
-- This is that table and those functions. The decision was taken by Nordize on
-- 2026-09-24: build it.
--
-- ----------------------------------------------------------------------------
-- WHY THIS IS NOT AN ORACLE, WHEN add-by-email STILL IS
-- ----------------------------------------------------------------------------
--
-- `org_add_member_by_email` (0040) refuses a cross-org address with
-- `not_available`, deliberately covering three cases at once — no account, an
-- unconfirmed account, an account that belongs somewhere else — because
-- separating them answers "does this person have a Karant account, and where do
-- they work" to anyone who can guess an address.
--
-- AN INVITE ESCAPES THAT BY NEVER ASKING THE QUESTION. `org_invite_create` does
-- not look the address up. It writes a row, and the caller mails a link. There
-- is no branch on whether the account exists, so there is nothing for a prober
-- to read: creating an invite for a stranger, for a colleague, and for an
-- address nobody has ever registered all return the same thing, because the
-- function genuinely did the same work in all three cases.
--
-- That is the whole design. The privacy property comes from the ABSENCE of a
-- lookup, not from a matched pair of answers — which is the weaker construction
-- 0045 had to keep repairing.
--
-- ----------------------------------------------------------------------------
-- THE TOKEN IS NEVER IN THIS DATABASE
-- ----------------------------------------------------------------------------
--
-- The app mints 32 random bytes, shows the link once, and sends only
-- `sha256(token)` here. Every function below takes a HASH, never a token.
--
-- So a reader of this table — including anybody who obtains a backup of it —
-- cannot construct a working invitation link. That matters more than it looks:
-- an invite token is a bearer credential that grants membership of a client's
-- organisation, and the row holding it is readable by every admin of that org.
--
-- It is hashed in the APPLICATION rather than by `digest()` here for a reason
-- worth stating: pgcrypto would put the plaintext token in the statement, and
-- therefore in `pg_stat_statements`, in a log_min_duration_statement log line,
-- and in any query the pooler happens to record. A hash computed before the
-- wire is a hash the database has no opportunity to leak.
--
-- ----------------------------------------------------------------------------
-- WHO MAY INVITE, AND WHAT THEY MAY GRANT
-- ----------------------------------------------------------------------------
--
-- `manage_people`, which since 0082 is owner (50), admin (40) and
-- project_manager (30) — Nordize's ruling of 2026-09-21, unchanged here.
--
-- AND NEVER ABOVE YOURSELF. The role on the invite is checked against the
-- inviter's clearance at CREATE time and again at ACCEPT time, because those are
-- different moments and the inviter may have been demoted in between. An invite
-- is a promise about the future; a demoted admin's outstanding promise to make
-- somebody an owner must not still be keepable.
--
-- `owner` is refused outright as an invited role. 0082 refuses it as a secondary
-- role and 0083 excludes it from the join-request list for the same reason: an
-- organisation acquires an owner by promotion, where a person who already has
-- the company decides, never by a link in a mailbox.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. THE TABLE
-- ----------------------------------------------------------------------------

create table if not exists org_invites (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references orgs(id) on delete cascade,
  -- Lower-cased on write. Addresses are compared case-insensitively at accept.
  email        text not null check (position('@' in email) > 1),
  role         text not null,
  -- sha256(token) as 64 lowercase hex characters. NEVER the token.
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  note         text,
  created_by   uuid not null references auth.users(id),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  accepted_at  timestamptz,
  accepted_by  uuid references auth.users(id),
  revoked_at   timestamptz,
  revoked_by   uuid references auth.users(id),
  foreign key (org_id, role) references org_roles(org_id, key),
  /* An invite may not be both accepted and revoked. Without this the two
     timestamps can disagree and `state` below becomes a matter of which branch
     the reader happens to check first. */
  check (accepted_at is null or revoked_at is null)
);

comment on table org_invites is
  'An invitation to join an organisation, accepted by the person rather than '
  'applied to them. The token is NEVER stored — only sha256(token), computed by '
  'the application. 0086; the other half of 0084''s asymmetric doors.';

/* One OUTSTANDING invite per address per organisation. Re-inviting somebody
   whose invite lapsed or was revoked is allowed and common; two live links to
   the same address are a way to lose track of which one was revoked. */
create unique index if not exists org_invites_one_live
  on org_invites (org_id, lower(email))
  where accepted_at is null and revoked_at is null;

create index if not exists org_invites_by_org on org_invites (org_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 2. RLS — and the column grant, enumerated rather than blanket
-- ----------------------------------------------------------------------------
--
-- `token_hash` is excluded by NEVER BEING INCLUDED. A column-level REVOKE
-- cannot subtract from a table-level GRANT (0041, measured twice), so the grant
-- lists the readable columns and the hash is not among them.
--
-- It is only a hash, so this is defence in depth rather than the barrier — the
-- barrier is that the token itself was never written. But a hash is still a
-- verifier for an offline guess against a weak token, and there is no reason for
-- a browser to hold one.
-- ----------------------------------------------------------------------------

alter table org_invites enable row level security;

/* Managing people is what lets you see who has been invited. A developer has no
   business reading the company's outstanding offers of employment. */
drop policy if exists invite_read on org_invites;
create policy invite_read on org_invites for select to authenticated
  using (karant_can(org_id, 'manage_people'));

/* Writes go exclusively through the functions below, which check the role
   ladder. No INSERT, UPDATE or DELETE policy exists on purpose: a direct write
   could set any role at any rank, and the ladder check would be somewhere the
   database does not enforce. */

drop policy if exists agent_cage on org_invites;
create policy agent_cage on org_invites as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

revoke all on org_invites from authenticated;
grant select (id, org_id, email, role, note, created_by, created_at,
              expires_at, accepted_at, accepted_by, revoked_at, revoked_by)
  on org_invites to authenticated;

-- ----------------------------------------------------------------------------
-- 3. CREATE
-- ----------------------------------------------------------------------------

create or replace function org_invite_create(
  p_org        uuid,
  p_email      text,
  p_role       text,
  p_token_hash text,
  p_days       int default 14,
  p_note       text default null
)
returns table (status text, invite_id uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id    uuid;
begin
  if v_uid is null then
    return query select 'not_signed_in'::text, null::uuid; return;
  end if;

  if is_agent() then
    return query select 'refused'::text, null::uuid; return;
  end if;

  if not karant_can(p_org, 'manage_people') then
    return query select 'not_allowed'::text, null::uuid; return;
  end if;

  if v_email = '' or position('@' in v_email) < 2 then
    return query select 'bad_email'::text, null::uuid; return;
  end if;

  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return query select 'bad_token'::text, null::uuid; return;
  end if;

  /* OWNER IS NOT INVITABLE. See the header: an organisation acquires an owner
     by promotion, decided by somebody who already has the company. */
  if p_role = 'owner' then
    return query select 'owner_not_invitable'::text, null::uuid; return;
  end if;

  if not exists (select 1 from org_roles r where r.org_id = p_org and r.key = p_role) then
    return query select 'no_such_role'::text, null::uuid; return;
  end if;

  /* NEVER ABOVE YOURSELF — the same rule 0004's INSERT policy applies to a
     direct membership write, applied here because this function is definer and
     that policy will not run for it. */
  if (select coalesce(r.rank, role_rank(p_role)) from org_roles r
       where r.org_id = p_org and r.key = p_role) > karant_clearance(p_org) then
    return query select 'above_your_rank'::text, null::uuid; return;
  end if;

  /*
    ALREADY A MEMBER — and this one is safe to answer plainly, unlike
    add-by-email's three-way ambiguity. The caller can manage people in this
    organisation, so they can already read its member list: telling them that
    somebody is in it reveals nothing they could not look up. It is 0084's
    `already_member` reasoning from the other side of the door.
  */
  if exists (
    select 1 from org_members m
      join auth.users u on u.id = m.user_id
     where m.org_id = p_org and lower(u.email) = v_email
  ) then
    return query select 'already_member'::text, null::uuid; return;
  end if;

  if coalesce(p_days, 0) < 1 or p_days > 90 then
    return query select 'bad_expiry'::text, null::uuid; return;
  end if;

  begin
    insert into org_invites (org_id, email, role, token_hash, note, created_by, expires_at)
    values (p_org, v_email, p_role, p_token_hash,
            nullif(btrim(coalesce(p_note, '')), ''), v_uid,
            now() + make_interval(days => p_days))
    returning id into v_id;
  exception when unique_violation then
    /* A live invite already exists for this address. Not an error — the caller
       wants the person invited, and they are. Revoke it to issue a new link. */
    return query select 'already_invited'::text, null::uuid; return;
  end;

  return query select 'ok'::text, v_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. PEEK — what the accept screen may say before anybody signs in
-- ----------------------------------------------------------------------------
--
-- This one DOES name the organisation, and that is not a leak: naming it is the
-- entire function of an invitation. The caller holds a 32-byte token that only
-- somebody with access to the invited mailbox should have.
--
-- It does NOT return the invited address. A link forwarded to the wrong person
-- would otherwise disclose a third party's email, and the person holding a valid
-- link does not need to be told which mailbox it arrived in.
-- ----------------------------------------------------------------------------

create or replace function org_invite_peek(p_token_hash text)
returns table (status text, org_name text, org_slug text, role text, role_label text, expires_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v record;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return query select 'not_found'::text, null::text, null::text, null::text, null::text, null::timestamptz;
    return;
  end if;

  select i.*, o.name as o_name, o.slug as o_slug, r.label as r_label
    into v
    from org_invites i
    join orgs o on o.id = i.org_id
    left join org_roles r on r.org_id = i.org_id and r.key = i.role
   where i.token_hash = p_token_hash;

  if not found then
    return query select 'not_found'::text, null::text, null::text, null::text, null::text, null::timestamptz;
    return;
  end if;

  /*
    THE STATE IS DERIVED, NEVER STORED. A stored `state` column and two
    timestamps are two sources for one fact, and they drift — the accepted row
    whose state still says pending is the classic version of that bug.
  */
  if v.revoked_at is not null then
    return query select 'revoked'::text, null::text, null::text, null::text, null::text, null::timestamptz;
  elsif v.accepted_at is not null then
    return query select 'already_accepted'::text, null::text, null::text, null::text, null::text, null::timestamptz;
  elsif v.expires_at <= now() then
    /* Expired says so, and says nothing else. The organisation's name is not
       owed to a link that has lapsed. */
    return query select 'expired'::text, null::text, null::text, null::text, null::text, v.expires_at;
  else
    return query select 'ok'::text, v.o_name::text, v.o_slug::text, v.role::text,
                        coalesce(v.r_label, v.role)::text, v.expires_at;
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. ACCEPT
-- ----------------------------------------------------------------------------
--
-- THE ADDRESS MUST MATCH, and the refusal is its own word rather than
-- `not_found`. A person who forwards their link to a personal address and is
-- then told "this invitation does not exist" will conclude the system is broken
-- and ask somebody to look; being told the address does not match tells them
-- exactly what to do, and tells them nothing they did not already hold.
--
-- CONSENT IS THE POINT — 0084's second virtue, kept. Nobody lands in another
-- company's organisation without having pressed a button.
-- ----------------------------------------------------------------------------

create or replace function org_invite_accept(p_token_hash text)
returns table (status text, org_slug text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_email  text;
  v record;
begin
  if v_uid is null then
    return query select 'not_signed_in'::text, null::text; return;
  end if;

  if is_agent() then
    return query select 'refused'::text, null::text; return;
  end if;

  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return query select 'not_found'::text, null::text; return;
  end if;

  select lower(u.email) into v_email from auth.users u where u.id = v_uid;

  select i.*, o.slug as o_slug into v
    from org_invites i join orgs o on o.id = i.org_id
   where i.token_hash = p_token_hash
     for update of i;

  if not found then
    return query select 'not_found'::text, null::text; return;
  end if;

  if v.revoked_at is not null then
    return query select 'revoked'::text, null::text; return;
  end if;

  if v.accepted_at is not null then
    return query select 'already_accepted'::text, null::text; return;
  end if;

  if v.expires_at <= now() then
    return query select 'expired'::text, null::text; return;
  end if;

  if v_email is null or v_email <> lower(v.email) then
    return query select 'wrong_account'::text, null::text; return;
  end if;

  if exists (select 1 from org_members m where m.org_id = v.org_id and m.user_id = v_uid) then
    /* Already in. The invite is spent rather than left dangling, so the member
       list and the invite list agree about what happened. */
    update org_invites set accepted_at = now(), accepted_by = v_uid where id = v.id;
    return query select 'already_member'::text, v.o_slug::text; return;
  end if;

  /*
    THE INVITER'S CLEARANCE IS CHECKED AGAIN, HERE, AT ACCEPT TIME.

    An invite is a promise about the future, and the future may have demoted the
    person who made it. Checking only at create time would let a demoted admin's
    outstanding link still install somebody at the rank they no longer command —
    and the link outlives the session that made it by up to ninety days.

    A membership that has SINCE disappeared (the inviter left) reads as
    clearance 0, so the invite stops working. Deliberate: an invitation nobody
    in the organisation still stands behind should not admit anybody.
  */
  if (select coalesce(r.rank, role_rank(v.role)) from org_roles r
       where r.org_id = v.org_id and r.key = v.role)
     > karant_clearance_of(v.org_id, v.created_by) then
    return query select 'inviter_outranked'::text, null::text; return;
  end if;

  insert into org_members (org_id, user_id, role) values (v.org_id, v_uid, v.role);
  update org_invites set accepted_at = now(), accepted_by = v_uid where id = v.id;

  /* Any pending request this person had to the SAME organisation is now moot.
     Leaving it pending puts a decided person in an approver's queue. */
  update org_join_requests
     set state = 'approved', decided_at = now(), decided_by = v_uid
   where user_id = v_uid and org_id = v.org_id and state = 'pending';

  return query select 'ok'::text, v.o_slug::text;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. REVOKE
-- ----------------------------------------------------------------------------

create or replace function org_invite_revoke(p_id uuid)
returns table (status text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v record;
begin
  if v_uid is null then return query select 'not_signed_in'::text; return; end if;
  if is_agent() then  return query select 'refused'::text;       return; end if;

  select * into v from org_invites where id = p_id for update;
  if not found then return query select 'not_found'::text; return; end if;

  if not karant_can(v.org_id, 'manage_people') then
    return query select 'not_allowed'::text; return;
  end if;

  if v.accepted_at is not null then
    /* Revoking an accepted invite would read as removing the member, and it
       does not. Say so rather than silently doing nothing. */
    return query select 'already_accepted'::text; return;
  end if;

  if v.revoked_at is not null then
    return query select 'ok'::text; return;   -- idempotent
  end if;

  update org_invites set revoked_at = now(), revoked_by = v_uid where id = v.id;
  return query select 'ok'::text;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. CLEARANCE OF SOMEBODY ELSE
-- ----------------------------------------------------------------------------
--
-- `karant_clearance` answers for the CALLER. Accept-time re-checking needs the
-- inviter's rank, and the caller at that moment is the invitee — who is not yet
-- a member of anything.
--
-- Definer, and deliberately NOT granted to `authenticated`: it answers a
-- question about another person's standing, and only `org_invite_accept` has a
-- reason to ask it. Granting it would hand every signed-in user a way to probe
-- who outranks whom in an organisation they can see.
-- ----------------------------------------------------------------------------

create or replace function karant_clearance_of(check_org uuid, who uuid)
returns int
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  /* MIRRORS karant_clearance's derivation EXACTLY, including the preference for
     org_roles.rank over role_rank(). Two functions answering "how senior is this
     person" by different arithmetic is how a permission check comes to disagree
     with the screen that displayed it. The ONLY difference is whose id it
     takes. */
  select coalesce(max(rank), 0)::int from (
    select coalesce(r.rank, role_rank(m.role)) as rank
      from org_members m
      left join org_roles r on r.org_id = m.org_id and r.key = m.role
     where m.org_id = check_org and m.user_id = who
    union all
    select coalesce(r.rank, role_rank(mr.role_key))
      from member_roles mr
      join org_members m on m.org_id = mr.org_id and m.user_id = mr.user_id
      left join org_roles r on r.org_id = mr.org_id and r.key = mr.role_key
     where mr.org_id = check_org and mr.user_id = who
  ) ranks;
$$;

revoke all on function karant_clearance_of(uuid, uuid) from public;

revoke all on function org_invite_create(uuid, text, text, text, int, text) from public;
revoke all on function org_invite_peek(text) from public;
revoke all on function org_invite_accept(text) from public;
revoke all on function org_invite_revoke(uuid) from public;

grant execute on function org_invite_create(uuid, text, text, text, int, text) to authenticated;
grant execute on function org_invite_accept(text) to authenticated;
grant execute on function org_invite_revoke(uuid) to authenticated;
/*
  PEEK IS AUTHENTICATED-ONLY, AND THE FIRST VERSION OF THIS MIGRATION GOT IT
  WRONG. Written down because the wrong answer is the appealing one.

  It granted `anon` as well, reasoning that the accept screen has to render for
  somebody not signed in — the link arrives in a mailbox and opens in whatever
  browser is nearest, and a page that can only say "sign in and we will tell you
  what this is" is how an invitation gets mistaken for phishing. The bound seemed
  sound: a caller needs a 32-byte token, so there is no enumeration.

  `invite-checks` FAILED ON IT, and the reason is a project invariant rather than
  a flaw in that argument. `karant_lock_down_routines()` (0011) revokes EXECUTE
  from `anon` on every routine this role owns, unconditionally and with no
  allowlist — it is the sweep that exists because a new function carries the
  built-in PUBLIC grant on this database. 0008 and 0009 removed anon's blanket
  table and routine grants for the same reason. So the grant was written, the
  lockdown on the next line took it away, and the check caught the disagreement.

  The invariant is right and the design changed instead: `anon` gets nothing, and
  the page handles the signed-out case by saying what it IS without naming the
  organisation — "you have been invited to an organisation on Karant; sign in to
  see which and accept". That is not the mystery a bare login wall would be, and
  it reveals less: today a signed-out stranger who intercepts a link learns
  nothing about which client it belongs to.

  Had `anon` been granted after the lockdown line instead, the grant would have
  survived — and an invariant that can be stepped over by reordering two lines is
  one nobody can rely on.
*/
grant execute on function org_invite_peek(text) to authenticated;

select karant_lock_down_routines();
