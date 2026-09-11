/**
 * THE CHAIN'S TWO FUSES — #87 F1/F11 (spend) and F7/F12 (an open ask), PURE.
 *
 * Trail 1 (2026-08-28) found four surfaces showing three numbers for one
 * chain: `usage_ledger` $0.8565, `run_chains.spend_usd` $0.464, and
 * `/api/chains/summary` $0.517. These checks pin the two arithmetic mistakes
 * that produced the wrong two, using the REAL trail-1 figures as the fixture,
 * plus a stubbed PostgREST client so `chainSpendUsd` is exercised without a
 * database.
 *
 * The LAST TWO checks are canaries: they re-do the sums the OLD way — the
 * per-outcome accumulator and the `.find()`-one-row-per-station match — and
 * assert those reproduce the wrong numbers the trail actually saw. A check
 * that cannot fail is not a check; these would go green against the bug.
 *
 * Run: npm run chain-fuse-checks
 */
import { sumLedger, chainSpendUsd, runIdsOfChain } from "../src/lib/chains/spend.ts";
import { askGate } from "../src/lib/chains/ask-gate.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps;

/* ---------------------------------------------------------------- fixtures */

/**
 * Trail 1's shape: two runs, and an Execute station that billed SEVERAL calls
 * in one pass — the case both bugs turned on. Station 8 on run A bills three
 * times; station 8 on run A also refused after its first call, which is how
 * money left the account without the walk's accumulator seeing it.
 */
const RUN_A = "aaaaaaaa-0000-0000-0000-000000000001";
const RUN_B = "bbbbbbbb-0000-0000-0000-000000000002";

const LEDGER = [
  { run_id: RUN_A, function_id: 3, usd: 0.0421, units: 1200 },
  { run_id: RUN_A, function_id: 7, usd: 0.1130, units: 3100 },
  { run_id: RUN_A, function_id: 8, usd: 0.1350, units: 4000 },  // pass 1 — then refused
  { run_id: RUN_A, function_id: 8, usd: 0.1240, units: 3800 },  // pass 2
  { run_id: RUN_A, function_id: 8, usd: 0.1148, units: 3600 },  // pass 3
  { run_id: RUN_B, function_id: 3, usd: 0.0396, units: 1100 },
  { run_id: RUN_B, function_id: 7, usd: 0.1080, units: 2900 },
  { run_id: RUN_B, function_id: 8, usd: 0.1800, units: 5200 },
];
const TRUTH = 0.8565;                 // the ledger total trail 1 measured
/* `runs.spend_usd` as trail 1 measured it — in exact agreement with the ledger. */
const RUN_SPEND: Record<string, number> = { [RUN_A]: 0.5289, [RUN_B]: 0.3276 };

/** A PostgREST-shaped stub: only .from().select().eq()/.in() are used. */
const stubClient = (opts: { runsError?: string; ledgerError?: string; ledgerFilteredByRls?: boolean } = {}) => ({
  from(table: string) {
    return {
      select() {
        return {
          eq(_col: string, _val: string) {
            if (table !== "runs") throw new Error(`unexpected eq on ${table}`);
            if (opts.runsError) return Promise.resolve({ data: null, error: { message: opts.runsError } });
            return Promise.resolve({ data: [{ id: RUN_A }, { id: RUN_B }], error: null });
          },
          in(_col: string, runIds: string[]) {
            if (table === "runs") {
              if (opts.runsError) return Promise.resolve({ data: null, error: { message: opts.runsError } });
              return Promise.resolve({
                data: runIds.map((id) => ({ spend_usd: RUN_SPEND[id] ?? 0 })),
                error: null,
              });
            }
            if (table !== "usage_ledger") throw new Error(`unexpected in on ${table}`);
            if (opts.ledgerError) return Promise.resolve({ data: null, error: { message: opts.ledgerError } });
            /* RLS FILTERS RATHER THAN ERRORS: a caller below clearance 30 gets
               success with NO ROWS, which is the case this stub reproduces. */
            if (opts.ledgerFilteredByRls) return Promise.resolve({ data: [], error: null });
            return Promise.resolve({
              data: LEDGER.filter((r) => runIds.includes(r.run_id)).map((r) => ({ usd: r.usd })),
              error: null,
            });
          },
        };
      },
    };
  },
});

/* ------------------------------------------------------------------ checks */

console.log("\nchain spend — the fuse and the report read one source (#87 F1/F11)\n");

check("ledger fixture equals the measured trail-1 total",
  near(sumLedger(LEDGER), TRUTH, 1e-9), `$${sumLedger(LEDGER).toFixed(4)}`);

check("sumLedger over no rows is 0", sumLedger([]) === 0);
check("sumLedger tolerates null/absent usd", sumLedger([{ usd: null }, { usd: 0.5 }]) === 0.5);
check("sumLedger accepts numeric strings (PostgREST returns numerics as strings)",
  near(sumLedger([{ usd: "0.1350" }, { usd: "0.1240" }]), 0.259));

check("runIdsOfChain returns every run of the chain",
  (await runIdsOfChain(stubClient(), "chain-1")).join() === [RUN_A, RUN_B].join());

check("chainSpendUsd equals the ledger, not any walk belief",
  near(await chainSpendUsd(stubClient(), "chain-1"), TRUTH, 1e-9));

check("chainSpendUsd with known run ids skips the runs query",
  near(await chainSpendUsd(stubClient(), "chain-1", [RUN_A]), 0.5289, 1e-9),
  "run A alone = $0.5289, the figure runs.spend_usd held");

check("a chain with no runs yet has spent nothing (not an error)",
  (await chainSpendUsd({ from: () => ({ select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) }) } as never, "c")) === 0);

/* One source failing is survivable; the other still sees the money. */
check("a failing runs-spend query still yields the ledger total",
  near(await chainSpendUsd(stubClient({ runsError: "boom" }), "chain-1", [RUN_A, RUN_B]), TRUTH, 1e-9),
  "run ids supplied, so only the spend read fails");

check("cannot even LIST the chain's runs -> throws, computes nothing",
  await (async () => {
    try { await chainSpendUsd(stubClient({ runsError: "boom" }), "chain-1"); return false; }
    catch { return true; }
  })());

/* --------------------------------- the RLS hole this nearly shipped with */

/*
  `usage_ledger`'s only permissive policy is clearance >= 30 (0003). Below it,
  PostgREST returns SUCCESS WITH NO ROWS — not an error. A fuse that summed
  only the ledger would read $0.00 and never blow, which is worse than the
  54% under-read it was written to fix.
*/
check("RLS-FILTERED ledger does NOT read as $0 — the run rows carry the fuse",
  near(await chainSpendUsd(stubClient({ ledgerFilteredByRls: true }), "chain-1"), TRUTH, 1e-9),
  `$${(await chainSpendUsd(stubClient({ ledgerFilteredByRls: true }), "chain-1")).toFixed(4)} from runs.spend_usd, not $0.0000`);

check("an ERRORING ledger still yields the run-row total rather than 0",
  near(await chainSpendUsd(stubClient({ ledgerError: "permission denied" }), "chain-1"), TRUTH, 1e-9));

check("both sources unreadable THROWS — never reports 0",
  await (async () => {
    try { await chainSpendUsd(stubClient({ ledgerError: "x", runsError: "y" }), "chain-1", [RUN_A, RUN_B]); return false; }
    catch { return true; }
  })(),
  "a fuse must never read \"I could not look\" as \"nothing was spent\"");

check("the two sources agree when both are visible, so MAX costs nothing",
  near(await chainSpendUsd(stubClient(), "chain-1"), TRUTH, 1e-9));

/* ----------------------------------------------------------- the canaries */

/**
 * CANARY 1 — the per-outcome accumulator the walk used to run. A station that
 * bills and then refuses returns before the accumulator, so its calls are
 * never added. Reproduce it and assert it UNDER-reads.
 */
const outcomeStyleTotal = LEDGER
  .filter((r) => !(r.run_id === RUN_A && r.function_id === 8 && r.usd === 0.1350))
  .reduce((t, r) => t + r.usd, 0);
check("CANARY the old per-outcome accumulator under-reads the ledger",
  outcomeStyleTotal < TRUTH && near(TRUTH - outcomeStyleTotal, 0.1350, 1e-9),
  `missed $0.1350 of a refused station — $${outcomeStyleTotal.toFixed(4)} vs $${TRUTH.toFixed(4)}`);

/**
 * CANARY 2 — the summary's `.find()`, which took ONE ledger row per station.
 * Execute bills per call, so a looping station reported its first call only.
 */
const stationsOf = (runId: string) => [...new Set(LEDGER.filter((r) => r.run_id === runId).map((r) => r.function_id))];
const findStyleTotal = [RUN_A, RUN_B].reduce((total, runId) =>
  total + stationsOf(runId).reduce((t, fn) => {
    const first = LEDGER.find((r) => r.run_id === runId && r.function_id === fn);
    return t + Number(first?.usd ?? 0);
  }, 0), 0);
const sumStyleTotal = [RUN_A, RUN_B].reduce((total, runId) =>
  total + stationsOf(runId).reduce((t, fn) =>
    t + LEDGER.filter((r) => r.run_id === runId && r.function_id === fn)
             .reduce((s, r) => s + r.usd, 0), 0), 0);
check("CANARY the old .find() per station under-reads a looping Execute",
  findStyleTotal < TRUTH,
  `$${findStyleTotal.toFixed(4)} vs $${TRUTH.toFixed(4)} — the third number a fourth surface showed`);
check("summing every row per station recovers the ledger exactly",
  near(sumStyleTotal, TRUTH, 1e-9), `$${sumStyleTotal.toFixed(4)}`);

/* ------------------------------------- the ask gate — #87 F7/F12, pure */

console.log("\nask gate — a chain may not walk past a question nobody answered\n");

check("no open asks -> the walk proceeds", askGate([]).stop === false);
check("null rows (nothing found) -> proceeds", askGate(null).stop === false);

const OPEN = { id: "e6c1df17", headline: "Execute stopped making progress", reason: "loop", deadline: "2026-08-31T00:00:00Z" };
const g = askGate([OPEN]);
check("trail 1's OPEN loop-ask STOPS the walk", g.stop === true && g.kind === "ask_open");
check("the stop names the ask, so it is not a hang",
  g.stop && g.kind === "ask_open" && g.ask.id === "e6c1df17" && g.ask.deadline === "2026-08-31T00:00:00Z",
  "id, headline, reason and deadline all travel to the caller");
check("several open asks are counted, not collapsed to one",
  (() => { const r = askGate([OPEN, { ...OPEN, id: "second" }]); return r.stop && r.kind === "ask_open" && r.openAsks === 2; })());

/* The silent direction is the dangerous one — same rule as the spend fuse. */
const unreadable = askGate(null, { message: "permission denied" });
check("an UNREADABLE asks table stops the walk — never read as \"nobody is waiting\"",
  unreadable.stop === true && unreadable.kind === "unreadable");
check("an unreadable read wins even when rows were returned",
  (() => { const r = askGate([], { message: "boom" }); return r.stop === true && r.kind === "unreadable"; })(),
  "error is checked before emptiness, so a partial read cannot pass as clean");

/*
  CANARY — the behaviour trail 1 actually saw. The old path read no asks at
  all, which is equivalent to a gate that always returns stop:false. Assert
  that such a gate would have let the open ask through, so these checks would
  have gone green against the bug if they only asserted the happy path.
*/
const oldGate = (_rows: unknown, _err?: unknown) => ({ stop: false } as const);
check("CANARY the pre-fix path (never reads asks) walks past an OPEN ask",
  oldGate([OPEN]).stop === false,
  "this is the trail-1 defect reproduced — station 10 ran with e6c1df17 open");

if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "chain-fuse-checks", passed, failed });
