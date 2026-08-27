-- =============================================================================
-- 0067 — the questions nobody answered
-- =============================================================================
--
-- CHAINS.md §4.4. 0065 gave `run_chains` a column for obligations and none for
-- the clarifying questions station 0 raises, because at the time station 0's
-- paid half was not built and the questions had nowhere to come from.
--
-- -----------------------------------------------------------------------------
-- WHY THEY ARE STORED AT ALL, WHEN THEY ARE ANSWERED BEFORE THE CHAIN STARTS
-- -----------------------------------------------------------------------------
--
-- The obvious reading is that a clarifying question is transient: it is shown at
-- the one human stop, a person answers it by editing the request, and it has no
-- life afterwards. That reading loses the fact worth keeping.
--
-- A chain can be started with questions OUTSTANDING. Nothing prevents it and
-- nothing should — §4.4's argument is that asking is cheaper than discovering at
-- line two, not that a person may never proceed on an assumption. But then the
-- closing report has to be able to say *this ran with three questions
-- unanswered*, and a question that was never written down cannot say it. That is
-- the same distinction §6.3 draws between a station that checked nothing and one
-- that found nothing, and the same one the chain detail page draws between a
-- dash and a zero: ABSENT IS NOT ZERO, and it is only knowable if it was
-- recorded.
--
-- -----------------------------------------------------------------------------
-- NO CHECK ON THE JSON'S SHAPE, AND THAT IS DELIBERATE
-- -----------------------------------------------------------------------------
--
-- `obligations` in 0065 carries none either. The shape is enforced in
-- `chain-obligations.ts`, where an unanchored question is FLAGGED rather than
-- refused and the reasoning for that asymmetry lives beside the code that does
-- it. A CHECK here would be a second copy of a rule with no prose behind it,
-- which CLAUDE.md names as its own failure mode: "If you find another decision
-- in a CHECK constraint with no prose behind it, that is the same failure."
--
-- What IS constrained is the size, because this column is written from a model's
-- output and an unbounded jsonb column fed by a model is a way to fill a disk.
-- =============================================================================

alter table run_chains
  add column if not exists questions jsonb not null default '[]'::jsonb;

comment on column run_chains.questions is
  'Clarifying questions station 0 raised about the request — CHAINS.md §4.4. '
  'Each is { ref, question, about, unanchored }. `about` is the words in the '
  'request that prompted it, quoted verbatim, and EMPTY where the question is '
  'about something the request does not say — which is the most valuable kind '
  '("Thai tax rules or IFRS?" about a request naming neither). Such a question '
  'is kept and flagged, never dropped: an invented OBLIGATION asserts something '
  'and gets planned for, an unanchored QUESTION costs a person ten seconds. '
  'Stored rather than shown once, so the closing report can say a chain ran '
  'with questions outstanding.';

-- A model wrote this. `chain-obligations.ts` caps it at six questions of 500
-- characters each; this is the floor under that, for the day somebody writes a
-- second producer and forgets.
alter table run_chains
  drop constraint if exists run_chains_questions_size;
alter table run_chains
  add constraint run_chains_questions_size
  check (pg_column_size(questions) <= 65536);

-- The same floor under `obligations`, which 0065 left unbounded for the same
-- reason it left the shape unconstrained — the producer did not exist yet.
alter table run_chains
  drop constraint if exists run_chains_obligations_size;
alter table run_chains
  add constraint run_chains_obligations_size
  check (pg_column_size(obligations) <= 262144);

-- No new column grant. 0065 granted `select, insert, update` at TABLE level, and
-- a table-level grant covers every column including ones added later — which is
-- the mechanism 0041 records from the other direction, where a column-level
-- REVOKE could not subtract from a table-level GRANT and a live credential stayed
-- readable. Measured here rather than assumed: db-checks asks
-- has_column_privilege() rather than reading this comment.

-- No routine is created, so `karant_lock_down_routines()` has nothing to do.
-- Stated rather than omitted: 0011's rule is that any migration creating a
-- routine ends with that call, and a reader checking this file for it should
-- find the reason it is absent rather than wonder.
