-- ops_log: the append-only record store. An executive override, recorded as
-- Nordize/karant#80 — read its four fields before touching this file.
--
-- THIRD project only. Never karant-stage (the destructive suite wipes it) and
-- never karant-prod (migrations-only; personal/ops config stays out of the
-- product's blast radius). The pattern is usage_ledger / 0006 verbatim:
-- append-only BY GRANTS, not by convention — the writer cannot UPDATE or
-- DELETE, so "the past cannot be quietly edited" is a property of the
-- database, not a promise in a document.

create table if not exists ops_log (
  id      bigint generated always as identity primary key,
  ts      timestamptz not null default now(),
  actor   text not null,                      -- who wrote: 'anak', 'agent:<session>', later a real auth uid
  kind    text not null check (kind in ('lens_run','shelve_run','override','note')),
  payload jsonb not null default '{}'::jsonb,
  constraint ops_log_payload_small check (pg_column_size(payload) < 16384)
);

-- The cage: INSERT and SELECT only. No UPDATE, no DELETE, for anyone below
-- the postgres superuser — including the table owner's API roles.
-- CANARY-CAUGHT (2026-08-26, first live run): Supabase's default privileges
-- grant ALL on new public tables to authenticated AND service_role. Revoke
-- from EVERY role, then grant back the minimum — revoking only public/anon
-- leaves the cage open while RLS's missing-policy denial masquerades as
-- safety (UPDATE 0, the refused-write-as-success lesson).
revoke all on ops_log from public;
revoke all on ops_log from anon;
revoke all on ops_log from authenticated;
revoke all on ops_log from service_role;
grant insert, select on ops_log to authenticated;
grant select on ops_log to service_role;
alter default privileges in schema public
  revoke all on tables from authenticated, service_role, anon;
grant select on ops_log to anon;              -- read-open within the project; tighten later if it ever holds anything sensitive

-- RLS on, with per-command policies (never FOR ALL), so a future multi-person
-- phase can scope writes per actor without a schema change.
alter table ops_log enable row level security;
create policy ops_log_insert on ops_log for insert to authenticated with check (true);
create policy ops_log_read_auth on ops_log for select to authenticated using (true);
create policy ops_log_read_anon on ops_log for select to anon using (true);

-- Canary the cage before believing it (the check-that-cannot-fail rule):
--   insert one row, then attempt UPDATE and DELETE as authenticated;
--   both must be refused. A canary that touches zero rows tests nothing —
--   verify rowCount on the insert first. wizard.sh runs this.
