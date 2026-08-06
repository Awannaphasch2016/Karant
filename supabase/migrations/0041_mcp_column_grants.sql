/*
  0041 — 0039's column revoke was a no-op. This is the actual fix.

  ---------------------------------------------------------------------------
  WHAT WENT WRONG, AND HOW IT WAS CAUGHT
  ---------------------------------------------------------------------------

  0039 called `revoke select (refresh_token)` "the load-bearing line of this
  file", and it was right about the stakes and wrong about the mechanism. It
  shipped these two statements, in this order:

      grant select, insert, update, delete on mcp_connections to authenticated;
      revoke select (refresh_token) on mcp_connections from authenticated;

  A TABLE-level `GRANT SELECT` covers every column, present and future. A
  COLUMN-level `REVOKE` can only subtract from COLUMN-level grants — it cannot
  punch a hole in a table-level one. Postgres accepts both statements without
  complaint and the second changes nothing.

  So the migration applied cleanly, `supabase db push` reported success, and a
  live refresh token was readable by `authenticated` through PostgREST. Any XSS
  on any page would have been a permanent account takeover rather than a
  session-length one — the exact outcome 0039's comment said it was preventing.

  Measured immediately after the push, which is the only reason it was found:

      has_column_privilege('authenticated','mcp_connections','refresh_token','SELECT')
        -> true          <- before this migration
        -> false         <- after

  `npm run connect-checks` asserts that, plus the canary that matters: that
  `label` is STILL selectable. Without the canary a revoke aimed at the whole
  table would look like a pass.

  This is CLAUDE.md's rule arriving in person. "Reviewed is not runs" — and a
  migration that runs is still not a migration that did what it said. The only
  evidence that counts came from asking the database afterwards.

  ---------------------------------------------------------------------------
  THE SHAPE THAT ACTUALLY WORKS
  ---------------------------------------------------------------------------

  Never grant table-level SELECT on a table holding a credential. Enumerate the
  readable columns instead, so `refresh_token` is excluded by never being
  included. A column added later is unreadable until someone deliberately adds
  it here, which is the right default for this table specifically.

  UPDATE is narrowed the same way, to the two columns a person actually edits.
  A client could otherwise overwrite its own credential — self-harm rather than
  escalation, but there is no reason to allow it, and `mcp_heartbeat()` writes
  that column as SECURITY DEFINER so it is unaffected.

  INSERT keeps `refresh_token`, because issuing a connection is the one moment
  the value legitimately travels inward. It cannot travel back out: PostgREST's
  `RETURNING` needs SELECT on the columns it returns, and that is exactly what
  is withheld above.
*/

revoke select, insert, update, delete on mcp_connections from authenticated;

/*
  Readable: everything the `/mcp` page lists. `refresh_token` is absent, and its
  absence is the entire point of the statement.
*/
grant select (id, user_id, org_id, label, created_at, last_used_at, revoked_at)
  on mcp_connections to authenticated;

/* Writable on issue. `refresh_token` inward only — see the header. */
grant insert (user_id, org_id, label, refresh_token)
  on mcp_connections to authenticated;

/* Editable afterwards: rename it, or revoke it. Nothing else. */
grant update (label, revoked_at) on mcp_connections to authenticated;

grant delete on mcp_connections to authenticated;

/*
  No routine is created here, so 0011's ritual is not required — but running it
  costs one statement and cannot be wrong, and a migration that skips it because
  "this one has no functions" is the migration someone later adds a function to.
*/
select karant_lock_down_routines();
