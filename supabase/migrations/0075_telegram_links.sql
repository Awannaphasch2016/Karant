-- =============================================================================
-- 0075 — WHICH TELEGRAM ACCOUNT IS WHICH KARANT USER
-- =============================================================================
--
-- The Mini App (`/tg`) authenticates the way every other client does: the
-- browser inside Telegram holds a `krnt_v1` connection issued by `0039`, and
-- every request is an ordinary bearer call under RLS. Karant mints nothing on
-- anyone's behalf and reads nobody else's refresh token, which is the reason
-- this design needs neither the service-role key nor `JWT_SECRET`.
--
-- What it does need is the binding: the Telegram user id, so the same person
-- opening the app tomorrow is recognised, and so a bot can one day message the
-- right person. That is this table, and this table is ALL it is.
--
-- -----------------------------------------------------------------------------
-- WHY A SEPARATE TABLE RATHER THAN A COLUMN ON `mcp_connections`
-- -----------------------------------------------------------------------------
--
-- `mcp_connections` holds `refresh_token`, and `0041` is the record of what
-- that costs: `0039` revoked SELECT on that one column while a table-level
-- GRANT was still in force, and **a column-level REVOKE cannot subtract from a
-- table-level GRANT** — the secret was readable the whole time and the
-- migration that "protected" it was a no-op. The fix was to stop granting the
-- table and enumerate the readable columns instead.
--
-- Every future column on that table must therefore be added to an enumeration,
-- and forgetting is silent in the direction that leaks. This table holds no
-- secret, so it can carry an ordinary table grant and be reasoned about
-- without that hazard. The credential stays where the enumeration already
-- guards it.
--
-- -----------------------------------------------------------------------------
-- ONE TELEGRAM ACCOUNT, ONE KARANT USER
-- -----------------------------------------------------------------------------
--
-- `unique (telegram_user_id)`. A phone is a person, and letting one Telegram
-- account resolve to two Karant users would make "who is this" a question with
-- two answers at the moment the app has to pick one. Re-linking replaces the
-- row rather than adding a second — the DELETE policy below is what makes that
-- possible without an admin.
--
-- `connection_id` is ON DELETE CASCADE: revoking the connection on `/mcp`
-- removes the link with it. A link pointing at a revoked credential would be a
-- row that says "this Telegram account is paired" about a pairing that can no
-- longer authenticate.

create table if not exists telegram_links (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  org_id           uuid not null references orgs(id) on delete cascade,

  /* Telegram's own id, as TEXT. It is documented as fitting in 52 bits and is
     already beyond what a JS number holds safely, so it is never a bigint on
     the way through this product. `verify.ts` stringifies it at the boundary. */
  telegram_user_id text not null,

  /* Display only, and refreshed on every open — a person changes their
     Telegram handle and the label on /mcp should not go stale. Never used to
     decide anything. */
  username         text,

  connection_id    uuid not null references mcp_connections(id) on delete cascade,

  created_at       timestamptz not null default now(),
  last_seen_at     timestamptz,

  constraint telegram_links_one_account unique (telegram_user_id)
);

create index if not exists telegram_links_user on telegram_links (user_id, created_at desc);

alter table telegram_links enable row level security;
alter table telegram_links force row level security;

/*
  YOUR OWN ROWS, AND NOBODY ELSE'S — the same rule `0039` states for
  connections, for the same reason. An admin can change what a person's
  connections READ by changing their role; enumerating which Telegram accounts
  a colleague has paired is a different power, and nothing here needs it.
  `can_manage_people` deliberately does not reach this table.
*/
create policy telegram_links_sel on telegram_links
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy telegram_links_ins on telegram_links
  for insert to authenticated
  with check (user_id = (select auth.uid()));

/* `last_seen_at` and `username` only — see the column grants below. */
create policy telegram_links_upd on telegram_links
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy telegram_links_del on telegram_links
  for delete to authenticated
  using (user_id = (select auth.uid()));

/*
  THE AGENT CAGE. An agent reads the corpus; it does not pair devices, and it
  must never be able to discover which messaging account belongs to which
  person. RESTRICTIVE, so it ANDs with every policy above rather than offering
  an alternative route in.
*/
create policy telegram_links_not_agent on telegram_links
  as restrictive to authenticated
  using (not is_agent())
  with check (not is_agent());

/*
  Enumerated rather than table-level — not because a secret lives here, but
  because `user_id` and `org_id` are set at INSERT and must not be UPDATE-able
  afterwards. A row that can change its own owner is a row that can be given
  away.
*/
grant select (id, user_id, org_id, telegram_user_id, username, connection_id,
              created_at, last_seen_at)
  on telegram_links to authenticated;
grant insert (user_id, org_id, telegram_user_id, username, connection_id)
  on telegram_links to authenticated;
grant update (username, last_seen_at) on telegram_links to authenticated;
grant delete on telegram_links to authenticated;

comment on table telegram_links is
  'Binds a Telegram user id to the Karant user and the mcp_connections row the '
  'Mini App authenticates with. Holds no credential: the token lives in the '
  'connection (0039/0041) and in Telegram CloudStorage on the client. '
  'FACTORY.md has nothing to say about this; see docs/adr/ for the Mini App.';
