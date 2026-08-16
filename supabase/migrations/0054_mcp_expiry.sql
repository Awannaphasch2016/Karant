/*
  =============================================================================
  0054 — MCP CONNECTION EXPIRY
  =============================================================================

  EXPIRY IS REVOCATION WITH A CLOCK.

  Nothing new is invented here. 0039 already built the part that is hard: a
  credential that lives outside this database, on a machine nobody can walk
  over to, and that CHECKS IN on every refresh and stops when told to. All this
  migration does is give the check-in a second reason to say stop.

  So the enforcement point is `mcp_heartbeat()` — not the MCP server, and not
  the page. Same reason RLS is the boundary rather than the nav bar: the client
  is the thing being restrained, and a restraint the client evaluates is a
  request. A connection whose time has run out is refused by this database on
  its next refresh, bounded by jwt_exp (3600s, measured 2026-08-07), and the
  process exits.

  -----------------------------------------------------------------------------
  WHY NULL AND NOT A DEFAULT
  -----------------------------------------------------------------------------

  `expires_at` is nullable and NULL means never. Every connection issued before
  today keeps working, with no backfill and no migration-day surprise for a
  laptop in someone's bag. The 90-day default lives in the ISSUING code, where
  a person is present to see it and change it — not in a DDL default that would
  silently re-date rows nobody chose it for.

  The CHECK stops a row being born already dead, which is the only way a
  timestamp arriving from outside can be nonsense in a direction that matters.
  It is a backstop: the value is computed server-side from a whitelist of day
  counts (see src/app/(app)/mcp/actions.ts) and never taken from the client,
  because a crafted form that posts its own timestamp gives itself the year
  2400 and the dropdown becomes decoration.

  -----------------------------------------------------------------------------
  WHY THE HEARTBEAT NOW RETURNS A REASON
  -----------------------------------------------------------------------------

  It returned a bare `revoked boolean`, and the server printed "this connection
  has been revoked. Issue a new one." Telling somebody whose 90 days ran out
  that their connection was REVOKED sends them to an administrator to ask what
  they did wrong, about a thing that worked exactly as they configured it.

  It is the same shape of error this product exists to avoid — a fact about the
  system, reported as a fact about the user.

  `create or replace` CANNOT do this: Postgres refuses a return-type change with
  `cannot change return type of existing function`. Hence the drop. The new
  column is ADDITIVE and `revoked` keeps its name and position, so an already
  installed @karant/mcp that reads `rows[0].revoked` carries on working and only
  its wording improves when it updates. That is the compatible direction; the
  reverse would have stranded every paired client until someone re-ran npx.

  -----------------------------------------------------------------------------
  WHAT THIS DOES NOT DO, WRITTEN DOWN RATHER THAN IMPLIED
  -----------------------------------------------------------------------------

  It does not reach Supabase. The refresh token inside the pasted credential can
  still mint access tokens directly, for as long as its family lives, because
  expiry has no person present to run the logout that `mcp_revoke` exists for.

  That gap is not new — it is true of `revoked_at` too, which is why 0039 made
  `mcp_revoke` hand the token back. What is new is that a timer has nobody to
  hand it to. The answer is the LAZY SWEEP in the app: the next time the owner
  opens /mcp, their own past-due rows go through the ordinary revoke path,
  logout and all. Owner-scoped, no scheduler, no service-role key, no new
  privilege — and late by exactly as long as the owner stays away.

  So the honest claim is: the client stops within the hour, the Supabase session
  dies on the owner's next visit. It defends against a laptop that leaves the
  company with an honest client on it. It does not defend against someone who
  strips out the Karant server and uses the raw token, and the page says so.

  `sessions_timebox` would close it properly and is the wrong tool: it is
  project-wide, so it would sign every person out of the web app on the same
  fixed clock. Read 2026-08-07 — it is 0, along with
  `sessions_inactivity_timeout`. Do not set them to solve this.
*/

alter table mcp_connections
  add column if not exists expires_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'mcp_connections_expires_after_created'
  ) then
    alter table mcp_connections
      add constraint mcp_connections_expires_after_created
      check (expires_at is null or expires_at > created_at);
  end if;
end $$;

comment on column mcp_connections.expires_at is
  'When this connection stops being accepted. NULL means never. Enforced by '
  'mcp_heartbeat(), swept to Supabase by the app on the owner''s next visit.';

/*
  -----------------------------------------------------------------------------
  THREE GRANT DECISIONS, AND 0041 IS WHY THERE ARE ANY
  -----------------------------------------------------------------------------

  The grants on this table are ENUMERATED PER COLUMN, because it holds a secret
  and 0041 established that a column-level REVOKE cannot subtract from a
  table-level GRANT. The consequence is easy to forget and it is this: a new
  column is readable by nobody and writable by nobody until it is named here.

  SELECT — yes. A date is not a secret, and the page cannot show "expires in 12
  days" without it.

  INSERT — yes. It is chosen at issue.

  UPDATE — deliberately NOT. `expires_at` is immutable once set. Not because
  changing it would be an escalation (it would not: anyone may issue themselves
  a fresh connection, so extending one grants nothing new) but because the date
  on the card should be the date that was chosen. "Issue a new one" is the
  honest workflow, and it leaves a row behind saying the old one existed.
*/
grant select (expires_at) on mcp_connections to authenticated;
grant insert (expires_at) on mcp_connections to authenticated;

/*
  =============================================================================
  THE HEARTBEAT
  =============================================================================

  Dropped and recreated rather than replaced — see the header. Everything else
  about it is 0039's and unchanged: SECURITY DEFINER because it must read and
  write `refresh_token`, which no role may touch; owner-scoped through
  auth.uid() so it can only ever see one person's row; search_path = '' with
  every reference schema-qualified.
*/
drop function if exists mcp_heartbeat(uuid, text);

create function mcp_heartbeat(p_connection_id uuid, p_refresh_token text)
returns table (revoked boolean, reason text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revoked timestamptz;
  v_expires timestamptz;
  v_found   boolean;
begin
  select c.revoked_at, c.expires_at, true
    into v_revoked, v_expires, v_found
    from public.mcp_connections c
   where c.id = p_connection_id
     and c.user_id = (select auth.uid());

  /* An unknown id is reported as stopped. A deleted connection is a revoked one
     from the client's point of view, and saying so needs no second code path in
     the server. The reason distinguishes them for the person reading the log. */
  if not coalesce(v_found, false) then
    return query select true, 'unknown'::text;
    return;
  end if;

  /* Revoked first. If a person revoked a connection that had also run out, the
     deliberate act is the one worth reporting — it is the one they will
     remember taking, and the one a support conversation will be about. */
  if v_revoked is not null then
    return query select true, 'revoked'::text;
    return;
  end if;

  if v_expires is not null and v_expires <= now() then
    return query select true, 'expired'::text;
    return;
  end if;

  update public.mcp_connections
     set last_used_at  = now(),
         refresh_token = coalesce(nullif(btrim(p_refresh_token), ''), refresh_token)
   where id = p_connection_id
     and user_id = (select auth.uid());

  return query select false, null::text;
end;
$$;

grant execute on function mcp_heartbeat(uuid, text) to authenticated;

/*
  Required by 0011. `ALTER DEFAULT PRIVILEGES … REVOKE EXECUTE ON ROUTINES FROM
  PUBLIC` does not stop a NEW function carrying the built-in PUBLIC EXECUTE
  grant on this database — measured twice, and this migration creates one.
  `npm run db-checks` check 7 fails if it is missing.
*/
select karant_lock_down_routines();
