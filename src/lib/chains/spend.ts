/**
 * WHAT A CHAIN HAS ACTUALLY SPENT — ONE ANSWER, READ FROM THE LEDGER.
 *
 * -----------------------------------------------------------------------------
 * MEASURED 2026-08-28 (trail 1, #87 F1/F11): FOUR SURFACES, THREE NUMBERS
 * -----------------------------------------------------------------------------
 *
 * Chain 9d6fab48 spent $0.8565 across 18 `usage_ledger` rows, and the two
 * `runs.spend_usd` values agreed with it exactly (0.5289 + 0.3276). Two other
 * surfaces disagreed:
 *
 *   · `run_chains.spend_usd` said $0.464 — the $25 chain fuse was metering
 *     54% of truth, because the walk added only per-OUTCOME numbers. A station
 *     that billed a model call and then refused returns before the accumulator
 *     ever runs (F2: station 8's first call billed $0.135, `segment.done`
 *     written, note stored — and the walk reported the whole station refused).
 *     Money left the account; the fuse never saw it.
 *
 *   · `/api/chains/summary` said $0.517 — a THIRD number, from a different
 *     mistake: it matched one ledger row per station with `.find()`. Execute
 *     bills once per model call and makes several per pass, so every station
 *     that looped reported its FIRST call's cost as the station's cost.
 *
 * A budget fuse that under-reads does not fail loudly. It silently lets a
 * request run past the ceiling a person authorised, and the discovery arrives
 * as a bill. That is why this reads the ledger rather than anything the walk
 * believes about itself: `usage_ledger` is written by `record_usage()` at the
 * moment money is committed, so it cannot be desynchronised by control flow
 * that returns early, throws, or refuses.
 *
 * Both the fuse (`/api/chains/walk`) and the report (`/api/chains/summary`)
 * import THIS function, so "the summary and the fuse derive from the same
 * source" is structural rather than a convention two files promise separately.
 */

type LedgerRow = { usd: number | string | null };

/** Sum a set of ledger rows. Exported so callers holding rows need not re-query. */
export function sumLedger(rows: readonly LedgerRow[] | null | undefined): number {
  return (rows ?? []).reduce((total, r) => total + Number(r.usd ?? 0), 0);
}

/**
 * Every run of one chain. A chain's spend is the spend of its runs — there is
 * no chain-level billing, so anything else is a derived guess.
 */
export async function runIdsOfChain(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the PostgREST client type differs per caller; only .from() is used
  supabase: any,
  chainId: string,
): Promise<string[]> {
  const { data, error } = await supabase.from("runs").select("id").eq("chain_id", chainId);
  if (error) throw new Error(`chain spend: cannot read runs (${error.message})`);
  return (data ?? []).map((r: { id: string }) => r.id as string);
}

/**
 * WHAT THE CHAIN HAS SPENT, from `usage_ledger`.
 *
 * THROWS rather than returning 0 when the ledger cannot be read. A spend fuse
 * that reports zero because it could not look would open the gate it exists to
 * close — absent and zero are different facts, and only one of them is safe to
 * treat as "keep going".
 */
export async function chainSpendUsd(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see runIdsOfChain
  supabase: any,
  chainId: string,
  knownRunIds?: string[],
): Promise<number> {
  const runIds = knownRunIds ?? (await runIdsOfChain(supabase, chainId));
  if (!runIds.length) return 0; // a chain whose first run does not exist yet has spent nothing

  /*
    TWO SOURCES, AND THE FUSE TAKES THE LARGER. THIS IS NOT BELT-AND-BRACES —
    IT CLOSES A HOLE THAT WOULD HAVE BEEN WORSE THAN THE BUG THIS FILE FIXES.

    `usage_ledger`'s only permissive policy is `sel`, clearance >= 30 (0003),
    under a restrictive `agent_cage` (0001). A caller below that clearance —
    or an agent — does NOT get an error from PostgREST. RLS FILTERS, AND A
    FILTERED READ IS A SUCCESS WITH NO ROWS. Summing it would return $0.00 and
    the ceiling would never blow: a fuse reading 54% of truth replaced by one
    reading none of it, silently, for exactly the callers least able to notice.

    `runs.spend_usd` is visible to anyone who can walk the chain (the walk
    already reads these rows to find its position) and trail 1 measured it in
    exact agreement with the ledger: 0.5289 + 0.3276 = 0.8565. So the ledger
    is the finer source and the run rows are the reachable one, and MAX is the
    only combination that is safe in a fuse: whichever source can see the
    money, the ceiling is enforced against it. They agree when both are
    visible, so MAX costs nothing in the normal case.
  */
  const { data: ledgerRows, error: ledgerError } = await supabase
    .from("usage_ledger").select("usd").in("run_id", runIds);
  const { data: runRows, error: runsError } = await supabase
    .from("runs").select("spend_usd").in("id", runIds);

  /* Only refuse when BOTH sources are unreadable — then nothing can be said
     about spend at all, and a fuse must never read "I could not look" as 0. */
  if (ledgerError && runsError) {
    throw new Error(
      `chain spend: neither usage_ledger (${ledgerError.message}) nor runs (${runsError.message}) could be read`,
    );
  }

  const fromLedger = ledgerError ? 0 : sumLedger(ledgerRows as LedgerRow[]);
  const fromRuns = runsError
    ? 0
    : (runRows ?? []).reduce((t: number, r: { spend_usd: number | string | null }) =>
        t + Number(r.spend_usd ?? 0), 0);
  return Math.max(fromLedger, fromRuns);
}
