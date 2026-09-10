-- =============================================================================
-- 0068 — was this request ever read?
-- =============================================================================
--
-- CHAINS.md §4.2. `run_chains.obligations` defaults to `[]`, and that empty
-- array means TWO OPPOSITE THINGS:
--
--   · station 0's paid half was never run. Nobody has read this request, and
--     nothing is known about what it obliges.
--   · it WAS run, and found nothing in the request it could quote.
--
-- The first is an absence of knowledge. The second is a finding — and a real
-- one, because a request that obliges nothing quotable is a request worth
-- questioning before spending eleven human stops on it.
--
-- A closing report that renders both as "no obligations" reports the absence of
-- a reading as the absence of an obligation. CLAUDE.md names that shape — "the
-- absence of a clause as the absence of an obligation" — as the worst output
-- this product can produce, and this is it one level up.
--
-- Same lesson as 0067, one week later: a fact nobody recorded cannot be
-- reported, and defaulting a column is not the same as knowing.
--
-- -----------------------------------------------------------------------------
-- WHY THIS IS A COLUMN AND NOT DERIVED FROM usage_ledger
-- -----------------------------------------------------------------------------
--
-- The proposal's spend IS recorded — `recordUsage` writes it with the
-- idempotency key `{chain_id}:station_0_propose`. So the fact is technically
-- recoverable by matching that string.
--
-- It must not be. That row carries `run_id = NULL` (no run exists at station 0)
-- and `function_id = NULL` (0066's CHECK is stations 1..11 and this is station
-- 0), so the ONLY thing tying it to a chain is the key text. CHAINS.md §13.5
-- states the rule directly: per-station money renders "from
-- `usage_ledger.function_id`, NOT from a parsed idempotency key". A closing
-- report built on string-matching a billing row would break the first time the
-- key format moved, and it would break silently — reporting "never read" for
-- every chain, which is the flattering direction.
-- =============================================================================

alter table run_chains
  add column if not exists proposed_at timestamptz;

comment on column run_chains.proposed_at is
  'When station 0''s PAID half last read this request — CHAINS.md §4. NULL '
  'means it never did, which is why it exists: `obligations` and `questions` '
  'both default to an empty array, and an empty array cannot distinguish "the '
  'request was read and states nothing quotable" from "nobody has read it". '
  'The first is a finding worth acting on, the second is an absence of '
  'knowledge, and rendering them alike reports the absence of a reading as the '
  'absence of an obligation. Set by api/chains/propose in the same UPDATE that '
  'writes obligations, plan and questions, so the four cannot disagree.';

-- No new column grant. 0065 granted `select, insert, update` at TABLE level, and
-- a table-level grant covers columns added later — the same mechanism 0041
-- records from the other direction, where a column-level REVOKE could not
-- subtract from a table-level GRANT.
--
-- No routine is created, so `karant_lock_down_routines()` has nothing to do.
-- Stated rather than omitted, for the reader checking this file against 0011.
