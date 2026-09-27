/**
 * THE CROSS-LINE HANDOFF LEAVES A TRACE — 0085, #87 F8.
 * BEHAVIOURAL against the live schema, and rolled back.
 *
 * Trail 1 (2026-08-28) found line 2 showing zero trace of line 1, and the
 * finding could not be diagnosed: an evaporated handoff and an unreadable note
 * produce the identical symptom, and neither left a row. 0085 adds the event
 * type that separates them.
 *
 * WHAT THIS CAN ESTABLISH: that the type is writable, that the constraint is
 * still live rather than quietly dropped, and that the disambiguating payload
 * survives a round trip through jsonb.
 *
 * WHAT IT CANNOT: whether a real chain walk writes one. That needs a paid walk,
 * and this suite spends nothing. The next trail is the test of that, which is
 * the whole reason the event exists.
 *
 * THE CANARY IS A SECOND INSERT, NOT A READ OF THE CONSTRAINT TEXT. A check
 * that reads `pg_get_constraintdef` and finds the word would pass against a
 * constraint that had been dropped and recreated NOT VALID — and CLAUDE.md
 * records that a check canary touching zero rows tests nothing.
 *
 * Run: npm run context-event-checks
 */
import { summary } from "./lib/summary.mjs";
import pg from "pg";

const conn = process.env.DIRECT_URL;
if (!conn) {
  console.error("context-event-checks: DIRECT_URL is not set — refusing rather than reporting a pass.");
  process.exit(3);
}

const c = new pg.Client({ connectionString: conn, ssl: { rejectUnauthorized: false } });
await c.connect();
await c.query("begin");

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (n: string, ok: boolean, d = "") => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${n}${d ? `  —  ${d}` : ""}`); }
  else { failed++; problems.push(n); console.log(`  \x1b[31mFAIL\x1b[0m  ${n}${d ? `  —  ${d}` : ""}`); }
};

async function attempt(sql: string, params: unknown[] = []): Promise<{ ok: boolean; error?: string }> {
  await c.query("savepoint probe");
  try {
    await c.query(sql, params);
    await c.query("release savepoint probe");
    return { ok: true };
  } catch (e) {
    await c.query("rollback to savepoint probe");
    return { ok: false, error: (e as Error).message };
  }
}

console.log("\ncross-line context leaves a trace — 0085 / #87 F8\n");

const run = (await c.query(`select id, org_id, client_id from runs limit 1`)).rows[0];

if (!run) {
  console.log("  \x1b[33mSKIP\x1b[0m  no run on this database to write an event against");
} else {
  const INSERT = `insert into run_events (org_id, client_id, run_id, type, function_id, payload)
                  values ($1,$2,$3,$4,3,$5)`;

  /* The evaporated handoff: notes existed on neither side. */
  const empty = await attempt(INSERT, [run.org_id, run.client_id, run.id, "context.injected",
    JSON.stringify({ source: "factory_v2", from_line: "feature_development", stations_carried: [], chars_carried: 0, unreadable: [] })]);
  check("a context.injected row is accepted", empty.ok, empty.error?.slice(0, 120) ?? "");

  /* The other mechanism, which the old code could not distinguish from it. */
  const unread = await attempt(INSERT, [run.org_id, run.client_id, run.id, "context.injected",
    JSON.stringify({ source: "factory_v2", from_line: "feature_development", stations_carried: [], chars_carried: 0,
                     unreadable: [{ station: 10, fromLine: "feature_development", reason: "HTTP 403" }] })]);
  check("so is one naming an UNREADABLE note", unread.ok, unread.error?.slice(0, 120) ?? "");

  const rows = (await c.query(
    `select payload from run_events where run_id=$1 and type='context.injected' order by id`, [run.id])).rows;
  check("both rows came back", rows.length === 2, `${rows.length} found`);

  /*
    THE DISAMBIGUATION ITSELF, which is the entire point of the event. Two rows
    with an identical empty `stations_carried` mean different things, and the
    only thing separating them is `unreadable`. If these two ever read the same,
    the event has stopped answering the question it was added for.
  */
  const a = rows[0]?.payload as { stations_carried: number[]; unreadable: unknown[] } | undefined;
  const b = rows[1]?.payload as { stations_carried: number[]; unreadable: unknown[] } | undefined;
  check("both report nothing carried", a?.stations_carried.length === 0 && b?.stations_carried.length === 0);
  check("and they are STILL distinguishable",
    (a?.unreadable.length ?? -1) === 0 && (b?.unreadable.length ?? -1) === 1,
    "empty + empty = the previous line wrote nothing; empty + a reason = it wrote and could not be read");

  /*
    CANARY. A constraint that had been dropped would let this through, and every
    check above would still pass — they only ever ask whether a write SUCCEEDS.
    This one must be refused, and it touches a row to find out.
  */
  const bogus = await attempt(INSERT, [run.org_id, run.client_id, run.id, "context.injectedd",
    JSON.stringify({ source: "factory_v2" })]);
  check("CANARY a near-miss type is REFUSED", !bogus.ok,
    bogus.ok ? "ACCEPTED — run_events_type_check is not enforcing" : "run_events_type_check held");
}

await c.query("rollback");

const left = Number((await c.query(
  `select count(*) from run_events where type = 'context.injected'`)).rows[0].count);
check("every probe row was rolled back", left === 0, `${left} left behind`);

await c.end();

console.log("");
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "context-event-checks", passed, failed });
