/*
  0039 — self-service MCP credentials, revocable, scoped by the user's own role.

  ---------------------------------------------------------------------------
  THE PROBLEM THIS REPLACES
  ---------------------------------------------------------------------------

  `KARANT_MCP_ACCESS_TOKEN` was a Supabase access token pasted into a `.env`
  file by hand. It expires in about an hour. Measured 2026-08-06: the token in
  this repo had been dead for 2,485 minutes and `npm run mcp-checks` failed six
  of ten — while looking, from the outside, like a broken server.

  Worse than the expiry is the failure mode. A stale token does NOT error: the
  server starts, all seven tools list, and every query comes back EMPTY because
  RLS filters every row. An AI client told "this project has no documents" will
  repeat that to a person, confidently, about a corpus that is fully indexed.
  That is the same class of error as reporting absence of a clause as absence of
  an obligation, arriving through a different door.

  ---------------------------------------------------------------------------
  WHY A TOKEN OF OUR OWN, AND NOT A LONGER SUPABASE ONE
  ---------------------------------------------------------------------------

  0010 settled that Karant CANNOT MINT JWTs. ES256 signs every access token and
  its private half never leaves Supabase; the legacy HS256 secret is symmetric
  and can sign `{"role":"service_role"}`, which carries BYPASSRLS and switches
  off every policy in this schema. Neither route is available, and that is not a
  limitation to work around — it is the reason RLS can be trusted at all.

  What IS available, measured 2026-08-06 against this project:

      POST /auth/v1/token?grant_type=refresh_token
      apikey: sb_publishable_…          ->  400 "Refresh token is not valid"

  A 400 rather than a 401 proves the publishable key is accepted for the refresh
  grant. So a refresh token mints user access tokens indefinitely with NO
  service-role key anywhere. That is the whole mechanism.

  ---------------------------------------------------------------------------
  WHY THE EXCHANGE IS NOT AN API ROUTE, AND WHAT THAT BOUGHT
  ---------------------------------------------------------------------------

  The obvious design is a Karant-issued `krnt_…` token posted to an endpoint
  that looks it up and hands back a JWT. It was written, and then abandoned on a
  measurement: that endpoint has no user session, so its lookup function must be
  executable by `anon` — and `db-checks` check 7 asserts ZERO EXECUTE grants to
  anon or PUBLIC on anything this role owns in `public` (0008, 0009, 0011). The
  endpoint could only exist by re-opening a door three migrations were spent
  closing.

  So the exchange moved to where a session already exists. The MCP server holds
  the refresh token, refreshes directly against Supabase, and then CHECKS IN
  with this database as the signed-in user — through `mcp_heartbeat()` below,
  which is `authenticated`, owner-scoped, and needs no hole at all.

  That constraint made revocation stronger rather than weaker:

    · the heartbeat returns `revoked`, and the server exits when it sees true.
      Revocation therefore bites on the next refresh — about an hour, bounded —
      without anyone having to reach the machine the client runs on.
    · the heartbeat carries the ROTATED refresh token back. Supabase rotates on
      every grant, so without this the stored copy goes stale and `Revoke` could
      no longer kill the session it names.
    · a client that cannot reach this database cannot refresh either, because
      the server treats a failed heartbeat as a stop. It fails CLOSED.

  ---------------------------------------------------------------------------
  WHAT THIS TABLE HOLDS, AND THE HONEST COST
  ---------------------------------------------------------------------------

  `refresh_token` is a live credential for its owner's session. Storing it means
  a Karant database compromise is worse than it was yesterday. That is real and
  is written down rather than glossed:

    · the column is REVOKED from `authenticated` and `anon` at column level, so
      PostgREST cannot return it — not to an attacker, and not to the owner
      either. No request shape reads it.
    · the only readers are the two SECURITY DEFINER functions below, both
      owner-scoped through `auth.uid()`, neither reachable by anon.
    · a stolen token still shows up: every use stamps `last_used_at`, so a
      session the owner does not recognise is visible in their own list.

  Encrypting the column with an application key was considered and rejected: it
  moves the secret from the database to the environment, and the application
  that decrypts it is the application that would be compromised.

  ---------------------------------------------------------------------------
  WHAT A CONNECTION CAN DO IS NOT DECIDED HERE
  ---------------------------------------------------------------------------

  Nothing in this file grants a capability. A connection mints the OWNER'S OWN
  access token, so every policy in 0001–0038 applies exactly as it does in the
  browser: a junior's MCP client sees what a junior sees. Changing someone's
  role changes what their existing connections read, immediately and with no
  re-issue, because the role is read at query time by `role_rank()` and is never
  baked into a token.
*/

create table if not exists mcp_connections (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  org_id        uuid not null references orgs(id) on delete cascade,

  /* What the person calls it: "work laptop", "Cline at home". */
  label         text not null check (length(btrim(label)) between 1 and 60),

  /* The credential. Column-revoked below; reachable only via the functions. */
  refresh_token text not null,

  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);

create index if not exists mcp_connections_user on mcp_connections (user_id, created_at desc);

alter table mcp_connections enable row level security;
alter table mcp_connections force row level security;

/*
  YOUR OWN ROWS, AND NOBODY ELSE'S — not even an org admin's.

  An admin can change what a person's connections READ, by changing their role.
  Enumerating the devices someone has paired is a different power, and nothing
  in this product needs it. `can_manage_people` deliberately does not reach here.
*/
create policy mcp_connections_sel on mcp_connections
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy mcp_connections_ins on mcp_connections
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and is_org_member(org_id)
  );

/* Renaming and revoking. No path rewrites a token through this policy. */
create policy mcp_connections_upd on mcp_connections
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy mcp_connections_del on mcp_connections
  for delete to authenticated
  using (user_id = (select auth.uid()));

/*
  THE AGENT MAY NOT TOUCH THIS TABLE AT ALL.

  Same shape as every other restrictive policy here: it can only subtract. An
  agent reading a corpus has no business enumerating the devices its operator
  paired, and prompt injection in a pasted transcript must not reach a
  credential.
*/
create policy mcp_connections_not_agent on mcp_connections
  as restrictive for all to authenticated
  using (not is_agent())
  with check (not is_agent());

grant select, insert, update, delete on mcp_connections to authenticated;

/*
  COLUMN-LEVEL REVOKE. The load-bearing line of this file.

  Without it the owner's own SELECT policy would return the refresh token to the
  browser, and any XSS on any page would be a permanent account takeover rather
  than a session-length one. With it there is no request shape — authenticated
  or anonymous — that yields the column.
*/
revoke select (refresh_token) on mcp_connections from authenticated;
revoke select (refresh_token) on mcp_connections from anon;

-- ---------------------------------------------------------------------------
-- The two functions that may read the credential
-- ---------------------------------------------------------------------------

/*
  Called by the MCP server after every successful refresh, as the signed-in
  user. Three jobs in one round trip, deliberately: a client that reports usage
  but forgets to persist the rotated token would break revocation an hour later,
  and the shape of this function makes that impossible to get half right.

  SECURITY DEFINER only to reach the column-revoked `refresh_token`. It is NOT a
  privilege escalation: the WHERE clause pins `user_id = auth.uid()`, so a
  caller can only ever touch a row it already owns, and `anon` cannot execute it.

  Returns `revoked` so the caller learns it has been cut off. A revoked row is
  not updated — `last_used_at` on a revoked connection would be a lie about a
  session that is no longer allowed to exist.
*/
create or replace function mcp_heartbeat(p_connection_id uuid, p_refresh_token text)
returns table (revoked boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revoked timestamptz;
  v_found   boolean;
begin
  select c.revoked_at, true
    into v_revoked, v_found
    from public.mcp_connections c
   where c.id = p_connection_id
     and c.user_id = (select auth.uid());

  /* An unknown id is reported as revoked. A deleted connection is a revoked
     one from the client's point of view, and saying so needs no second code
     path in the server. */
  if not coalesce(v_found, false) or v_revoked is not null then
    return query select true;
    return;
  end if;

  update public.mcp_connections
     set last_used_at  = now(),
         refresh_token = coalesce(nullif(btrim(p_refresh_token), ''), refresh_token)
   where id = p_connection_id
     and user_id = (select auth.uid());

  return query select false;
end;
$$;

/*
  Hand the stored refresh token back to its OWNER, once, so the app can end that
  Supabase session for real.

  Marking `revoked_at` alone would stop the heartbeat and nothing else — the
  refresh token would keep minting access tokens against Supabase directly for
  as long as its family lives. Revocation has to reach Supabase, and reaching
  Supabase needs the token. So this exists, and it is the narrowest thing that
  works: owner-scoped, single row, and the row is marked revoked in the same
  statement that reveals it, so a second call returns nothing.
*/
create or replace function mcp_revoke(p_connection_id uuid)
returns table (refresh_token text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  update public.mcp_connections c
     set revoked_at = now()
   where c.id = p_connection_id
     and c.user_id = (select auth.uid())
     and c.revoked_at is null
  returning c.refresh_token;
end;
$$;

/*
  `authenticated` only. Neither function is granted to `anon`, and
  karant_lock_down_routines() below would take it away again if one were —
  which is the reason the exchange-endpoint design was abandoned rather than
  argued with.
*/
grant execute on function mcp_heartbeat(uuid, text) to authenticated;
grant execute on function mcp_revoke(uuid) to authenticated;

/*
  Required by 0011. `ALTER DEFAULT PRIVILEGES … REVOKE EXECUTE ON ROUTINES FROM
  PUBLIC` does not stop a NEW function carrying the built-in PUBLIC EXECUTE
  grant on this database — measured twice. `npm run db-checks` check 7 fails if
  this line is missing.
*/
select karant_lock_down_routines();
