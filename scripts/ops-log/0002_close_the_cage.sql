-- The canary on 0001 caught the cage open: UPDATE 0 / DELETE 0 — successes
-- affecting zero rows, not refusals. Supabase's ALTER DEFAULT PRIVILEGES
-- grants ALL on every new public table to authenticated AND service_role;
-- 0001 revoked from public and anon only, so the default grant survived and
-- the GRANT added nothing. Same lesson family as karant's 0041: what you
-- never revoked, you still granted. Close it BY GRANTS, both roles.

revoke all on ops_log from authenticated;
revoke all on ops_log from service_role;
grant insert, select on ops_log to authenticated;
grant select on ops_log to service_role;   -- read-only even for the bypass role

-- And stop the NEXT table from being born open in this schema:
alter default privileges in schema public
  revoke all on tables from authenticated, service_role, anon;
