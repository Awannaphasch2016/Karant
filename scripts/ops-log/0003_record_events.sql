-- record_events: the SHARED RECORD. One ordered, un-editable log that every
-- machine writes to and reads from, so "what happened" is a single fact rather
-- than each body's recollection.
--
-- THIRD project only (anak-ops), beside ops_log. Never karant-stage — the
-- destructive suite wipes it, and a record a test suite deletes is not a
-- record. Never karant-prod. Compare refs, not names.
--
-- ---------------------------------------------------------------------------
-- WHY A SIBLING TABLE AND NOT A WIDENED ops_log
-- ---------------------------------------------------------------------------
-- Ruled 2026-09-12 by Anak. Widening ops_log would leave every pre-existing
-- row NULL in each new column, and that NULL is OVERLOADED: it cannot be told
-- apart from "this kind of row has no such property" or "nothing was stamped
-- at write time". The query still succeeds and still returns well-formed rows;
-- the wrongness lives only in the reader's interpretation, against an
-- assumption nobody recorded. That is the exact failure class this record
-- exists to end, so admitting it in the record's own first column would defeat
-- the purpose. A sibling table is SEMANTICALLY BOUNDED: its meaning is carried
-- entirely by its own constraints, so a second machine reading it needs no
-- context from the first — no "which era is this row from". History is
-- precisely the thing that does not travel between machines.
--
-- The general rule this instance settles: WIDEN ONLY WHEN A VALUE EXISTS THAT
-- IS HONESTLY TRUE OF THE ROWS ALREADY THERE. If one would have to be
-- invented, the invariant earns a new table.
--
-- ---------------------------------------------------------------------------
-- APPEND-ONLY AND SEQUENCING ARE TWO PROPERTIES, AND BOTH ARE REQUIRED
-- ---------------------------------------------------------------------------
-- APPEND-ONLY is the write rule: insert only, never UPDATE, never DELETE. It
-- is enforced BY GRANTS (the ops_log pattern, 0001) — there is not even a
-- direct INSERT grant here; the only way in is record_append(). So "the past
-- cannot be quietly edited" is a property of the database, not a promise.
--
-- SEQUENCING is the read guarantee: every landed row carries a total order a
-- reader can follow with NO GAPS. `bigint generated always as identity` DOES
-- NOT give this — a sequence value is drawn BEFORE commit and is never rolled
-- back, so transactions can commit out of sequence order. A reader tailing
-- "seq > last_seen" then skips a row permanently, and a hole is ambiguous
-- (rolled back? in flight? lost?). ops_log.id has exactly this defect today.
--
-- The fix here: record_append() takes pg_advisory_xact_lock BEFORE computing
-- seq, and an xact lock is held until COMMIT. A second writer blocks until the
-- first has committed, so SEQ ASSIGNMENT ORDER IS COMMIT ORDER by
-- construction. Holes therefore mean loss and nothing else, which is what
-- makes completeness DETECTABLE rather than merely hoped for.
--
-- ---------------------------------------------------------------------------
-- THE CLAIMED / STAMPED SPLIT — read this before trusting any column
-- ---------------------------------------------------------------------------
-- Every row carries what the writer SAID and what the store OBSERVED, side by
-- side, so the gap between them is readable without an error ever being
-- raised: at vs landed_at, body vs landed_by, actor+trust vs landed_by.
--
-- landed_by is stamped as session_user TODAY, which is the same value for
-- every caller until per-body tokens exist. It is here from row one anyway,
-- because a column added later can only be backfilled with fiction — the very
-- thing the sibling ruling above rejects. Its value SHARPENS when the door
-- (src/lib/record/ + api/v1) lands; it does not change meaning.
--
-- ---------------------------------------------------------------------------
-- NAMES, NEVER ADDRESSES
-- ---------------------------------------------------------------------------
-- ref is the NAME of a referent under a declared scheme (urn-shaped:
-- "document:<uuid>", "run:<uuid>", "chunk:<doc>:<idx>"). It is never a URL, a
-- presigned link, or a filesystem path — a field that would become wrong by
-- moving the bytes is an address and does not belong in a record. ref_hash is
-- the VERSION PIN of that referent: the row says which thing AND which state
-- of it, because append-only makes this log tamper-evident about its own rows
-- and says nothing about what its referents did afterwards.

-- ---------------------------------------------------------------------------
-- SENSITIVITY AND CLEARANCE — ruled 2026-09-12 (option C), and it is now-or-never
-- ---------------------------------------------------------------------------
-- Some rows name real people and carry third-party content (the leak ledger,
-- parts of the poke ledger and seat identity). Today those are protected by
-- living on ONE machine; the moment a second body holds a token that
-- protection is gone. So the column exists from row one — added later it could
-- only be backfilled with a guess, which is the ambiguity the sibling ruling
-- above rejects.
--
-- The vocabulary is BORROWED VERBATIM from Karant's own: a row carries
-- `sensitivity smallint` (0 = ordinary) and a reader carries a clearance on
-- the same 0/10/20/30/40/50 ladder as role_rank() in 0003. Read requires
-- clearance >= sensitivity. A second scale would be a second vocabulary, and
-- two vocabularies for one idea is exactly the drift this record exists to end.
--
-- FILTERED IS NOT LOST. A low-clearance reader sees holes in seq where
-- restricted rows are, and holes otherwise mean damage. So record_read() is
-- paired with record_withheld(), which counts what the same window filtered
-- out — a reader can always say "40 of 43, 3 withheld" and is never in a
-- position to report unreachable as absent.
--
-- ---------------------------------------------------------------------------
-- WHICH MIND ACTED — the knowledge base AND the engine (ruled 2026-09-12)
-- ---------------------------------------------------------------------------
-- Two bodies with divergent records disagree about what happened, which is
-- detectable and repairable. Two bodies with divergent KNOWLEDGE BASES mean
-- DIFFERENT THINGS BY THE SAME WORD — both resolve, both produce well-formed
-- reasoning, nothing is raised. So every act attests which mind performed it.
--
-- A mind is TWO parts, and stamping only the first was the error caught here:
-- the expert-systems triad (knowledge base · working memory · inference
-- engine) always kept the engine separate and swappable. `kb` pins the
-- knowledge base; `engine` pins the model. The same CONTEXT.md read by two
-- different models is two minds, and a log that recorded only the file would
-- show them as identical participants.
--
-- kb is per-PART, not one sha, because the parts diverge at different rates:
-- vocabulary changes by ratification, law by decision, procedure by practice,
-- lessons by append. A single repository sha would report drift in all four
-- every time any one moved, which is drift detection that cries wolf.
--
-- BOTH ARE NOT NULL, and that is the point. A row whose writer did not know
-- its own mind must say so — engine 'unknown', kb '{"state":"unknown"}' —
-- because a sentinel that states ignorance is readable, while a NULL is
-- overloaded three ways (predates the column / not applicable / unreported).
-- The rows replayed from docs/record/events.jsonl land exactly this way: we
-- genuinely do not know which model wrote most of them, and the log will say
-- so rather than imply it knows.

-- Who may read how sensitive a row. Keyed by the database session today;
-- keyed by a token claim once the door (src/lib/record/) lands. UNKNOWN BODY
-- MEANS CLEARANCE 0 — it fails closed, never open.
create table if not exists record_bodies (
  body      text primary key,
  clearance smallint not null default 0 check (clearance between 0 and 50),
  note      text,
  added_at  timestamptz not null default now()
);

create table if not exists record_events (
  -- identity & ordering
  event_id    uuid primary key,                    -- CLIENT-minted: a retry is idempotent
  seq         bigint not null unique,              -- assigned under the xact lock; commit order

  -- time: claimed, then stamped
  at          timestamptz not null,                -- when the body says it happened
  landed_at   timestamptz not null default now(),  -- when the store saw it

  -- origin: claimed, then stamped
  body        text not null,                       -- which machine/seat claims to have sent it
  landed_by   text not null,                       -- who the store authenticated

  -- who originated, and at what grade of proof
  actor       text not null,
  trust       text not null
              check (trust ~ '^(declared|authenticated:[a-z][a-z-]*|system)$'),

  -- vocabulary
  channel     text not null check (channel in (
                'telegram','line','gdrive','email','seat','app','cloud-routine','system')),
  kind        text not null check (kind in (
                'message','file','reply','invite-sent','channel-live','binding',
                'casualty','signal','beat','conformance')),

  -- the referent: which thing, and which state of it
  ref         text,
  ref_hash    text,

  -- causal honesty: the highest seq this body had already seen when it wrote
  prev_seq    bigint,

  -- how sensitive this row is; read needs clearance >= this (0003's ladder)
  sensitivity smallint not null default 0 check (sensitivity between 0 and 50),

  -- which mind acted: the engine that reasoned, and the knowledge base it held
  engine      text  not null default 'unknown',
  kb          jsonb not null default '{"state":"unknown"}'::jsonb,

  payload     jsonb not null default '{}'::jsonb,

  constraint record_events_actor_nonblank  check (length(btrim(actor)) > 0),
  constraint record_events_body_nonblank   check (length(btrim(body)) > 0),
  -- a version pin with nothing to pin is meaningless
  constraint record_events_hash_needs_ref  check (ref_hash is null or ref is not null),
  -- a NAME, never an ADDRESS
  constraint record_events_ref_is_a_name   check (ref is null or ref !~ '^(https?://|/|[a-z]+://)'),
  constraint record_events_payload_small   check (pg_column_size(payload) < 16384),
  constraint record_events_engine_nonblank check (length(btrim(engine)) > 0),
  -- either every part is pinned, or the row says plainly that it does not know
  constraint record_events_kb_complete     check (
    kb ? 'state' or kb ?& array['vocabulary','law','procedure','lessons'])
);

create index if not exists record_events_seq_idx     on record_events (seq);
create index if not exists record_events_body_idx    on record_events (body, seq desc);
create index if not exists record_events_channel_idx on record_events (channel, seq desc);

create or replace function record_clearance()
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select clearance from public.record_bodies where body = session_user), 0)::smallint;
$$;

-- ---------------------------------------------------------------------------
-- THE ONLY WRITER
-- ---------------------------------------------------------------------------
create or replace function record_append(
  p_event_id uuid,
  p_at       timestamptz,
  p_body     text,
  p_actor    text,
  p_trust    text,
  p_channel  text,
  p_kind     text,
  p_payload  jsonb    default '{}'::jsonb,
  p_ref      text     default null,
  p_ref_hash text     default null,
  p_prev_seq bigint   default null,
  p_sensitivity smallint default 0,
  p_engine   text     default 'unknown',
  p_kb       jsonb    default '{"state":"unknown"}'::jsonb
) returns public.record_events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seq bigint;
  v_row public.record_events;
begin
  -- Idempotency BEFORE the lock: a retry of a landed event must not queue
  -- behind live writers, and must not consume a seq.
  select * into v_row from public.record_events where event_id = p_event_id;
  if found then return v_row; end if;

  -- Held to COMMIT. This — not a sequence — is what makes assignment order
  -- equal landing order. The key is an arbitrary constant naming this log.
  perform pg_advisory_xact_lock(hashtext('record_events'));

  select coalesce(max(seq), 0) + 1 into v_seq from public.record_events;

  insert into public.record_events
    (event_id, seq, at, body, landed_by, actor, trust, channel, kind,
     ref, ref_hash, prev_seq, sensitivity, engine, kb, payload)
  values
    (p_event_id, v_seq, p_at, p_body, session_user, p_actor, p_trust,
     p_channel, p_kind, p_ref, p_ref_hash, p_prev_seq, p_sensitivity,
     p_engine, p_kb, p_payload)
  returning * into v_row;

  return v_row;
end
$$;

-- ---------------------------------------------------------------------------
-- READING: a watermark, and completeness a reader can CHECK rather than assume
-- ---------------------------------------------------------------------------
create or replace function record_read(p_after bigint default 0, p_limit int default 500)
returns setof public.record_events
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.record_events
   where seq > p_after
     and sensitivity <= public.record_clearance()
   order by seq
   limit least(greatest(p_limit, 1), 5000);
$$;

-- The companion that keeps a filtered read honest: how many rows in the SAME
-- window this caller was not cleared to see. Returns a count and nothing else.
create or replace function record_withheld(p_after bigint default 0, p_limit int default 500)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) from (
    select sensitivity from public.record_events
     where seq > p_after order by seq
     limit least(greatest(p_limit, 1), 5000)) w
   where w.sensitivity > public.record_clearance();
$$;

-- Holes mean LOSS here and nothing else (see the sequencing note above), so a
-- reader that calls this is entitled to treat a non-empty result as damage.
create or replace function record_gaps()
returns table (missing_from bigint, missing_to bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select prev + 1, seq - 1
    from (select seq, lag(seq) over (order by seq) as prev from public.record_events) t
   where prev is not null and seq <> prev + 1;
$$;

-- Which minds have acted, and when each was last seen. A second body running a
-- different vocabulary sha shows up here as a separate line — which is the
-- whole reason the columns exist.
create or replace function record_minds()
returns table (body text, engine text, vocabulary text, last_seq bigint, acts bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select body, engine, kb->>'vocabulary', max(seq), count(*)
    from public.record_events
   group by 1, 2, 3
   order by max(seq) desc;
$$;

-- ---------------------------------------------------------------------------
-- THE CAGE — append-only by GRANTS, and no direct INSERT at all
-- ---------------------------------------------------------------------------
revoke all on record_events from public, anon, authenticated, service_role;
grant select on record_events to authenticated;
-- No anon read: unlike ops_log, these rows name people and channels.

revoke all on function record_append(uuid, timestamptz, text, text, text, text, text, jsonb, text, text, bigint, smallint, text, jsonb) from public;
revoke all on function record_read(bigint, int) from public;
revoke all on function record_gaps() from public;
revoke all on function record_withheld(bigint, int) from public;
revoke all on function record_clearance() from public;
revoke all on function record_minds() from public;
grant execute on function record_append(uuid, timestamptz, text, text, text, text, text, jsonb, text, text, bigint, smallint, text, jsonb) to authenticated;
grant execute on function record_read(bigint, int) to authenticated;
grant execute on function record_gaps() to authenticated;
grant execute on function record_withheld(bigint, int) to authenticated;
grant execute on function record_clearance() to authenticated;
grant execute on function record_minds() to authenticated;
revoke all on record_bodies from public, anon, authenticated, service_role;

alter table record_events enable row level security;
-- Per-command, never FOR ALL. No INSERT policy exists on purpose: the only way
-- in is record_append(), which is SECURITY DEFINER and bypasses this.
-- Defence in depth: record_read() already filters, but a direct SELECT on the
-- table must obey the same rule rather than relying on everyone using the
-- function.
create policy record_events_read_auth on record_events for select to authenticated
  using (sensitivity <= record_clearance());
