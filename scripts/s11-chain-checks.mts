/**
 * 0062 — the chain outbox, asked of the live database.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS BEHAVIOURAL, AND WHY THE FIXTURE MATTERS MORE THAN USUAL
 * ---------------------------------------------------------------------------
 *
 * 0062's first draft hung its triggers off `run_gates` and `runs.status`, and a
 * review killed it on one fact: FACTORY V2 WRITES NEITHER. A suite that
 * fabricated those transitions by hand would have passed anyway — which is the
 * `retrieve.ts` cast failure in a new place. Fixtures built by hand cannot catch
 * a code path production never produces.
 *
 * So the events here are written the way the application writes them: a
 * `run_events` row of type `gate.opened`, as `recordDecision` does, by a member
 * at clearance 20 with the project visible. Nothing sets `runs.status` by hand.
 *
 * Every fixture row is created inside ONE transaction that is always rolled
 * back. Nothing survives this script, including on failure.
 *
 * A connection through DIRECT_URL is `postgres`, which carries BYPASSRLS, and
 * setting `request.jwt.claims` alone leaves every policy switched OFF while the
 * labels claim otherwise. `set local role authenticated` is what makes this a
 * test of RLS rather than a test of nothing.
 *
 * Run: npm run chain-checks
 */
import { summary } from "./lib/summary.mjs";
import pg from "pg";
import { readFileSync, existsSync } from "node:fs";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const env = Object.fromEntries(
  (existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "").split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, "")]; }),
);

const c = new pg.Client({ connectionString: env.DIRECT_URL ?? process.env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
await c.connect();

/** Run a statement inside a savepoint so an expected refusal does not abort. */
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

/** Become a signed-in user. Claims alone are not enough — the ROLE is the test. */
async function beA(userId: string, agent?: { run: string; org: string; client: string; project: string }) {
  await c.query("reset role");
  const karant = agent
    ? `,"karant":{"run_id":"${agent.run}","org_id":"${agent.org}","client_id":"${agent.client}","project_id":"${agent.project}"}`
    : "";
  await c.query(`select set_config('request.jwt.claims','{"sub":"${userId}","role":"authenticated"${karant}}', true)`);
  await c.query("set local role authenticated");
}
const asPostgres = () => c.query("reset role");

console.log("\n0062 — the chain outbox\n");
await c.query("begin");

try {
  /* --------------------------------------------------------------- fixture */
  const org = (await c.query(`insert into orgs (slug,name) values ('chain-probe','Chain Probe') returning id`)).rows[0].id;
  const mkUser = async (email: string) => (await c.query(
    `insert into auth.users (id,instance_id,aud,role,email,email_confirmed_at,created_at,updated_at,raw_app_meta_data,raw_user_meta_data)
     values (gen_random_uuid(),'00000000-0000-0000-0000-000000000000','authenticated','authenticated',$1,now(),now(),now(),'{}','{}') returning id`,
    [email])).rows[0].id;

  const senior = await mkUser("chain-probe-senior@example.test");
  const junior = await mkUser("chain-probe-junior@example.test");
  const other = await mkUser("chain-probe-other@example.test");
  await c.query(`insert into org_members (org_id,user_id,role) values ($1,$2,'system_analysis'),($1,$3,'developer'),($1,$4,'system_analysis')`,
    [org, senior, junior, other]);

  const client = (await c.query(`insert into clients (org_id,slug,name) values ($1,'p','P') returning id`, [org])).rows[0].id;
  const project = (await c.query(`insert into projects (org_id,client_id,slug,name) values ($1,$2,'p','P') returning id`, [org, client])).rows[0].id;
  await c.query(`insert into project_members (org_id,project_id,user_id) values ($1,$2,$3),($1,$2,$4),($1,$2,$5)`,
    [org, project, senior, junior, other]);

  /*
    ONE REAL CHAIN FOR THE FIXTURE.

    This used to write `chain_id = gen_random_uuid()` — a marker pointing at
    nothing, which was legal until 0065 added the foreign key 0062 promised. The
    FK failed this suite on its first run after being applied, which is the
    constraint doing exactly what it is for: the fixture had been modelling a
    state the schema now says cannot exist.
  */
  const fixtureChain = (await c.query(
    `insert into run_chains (org_id,client_id,project_id,prompt,plan_lines,created_by)
     values ($1,$2,$3,'fixture chain',array['feature_development'],$4) returning id`,
    [org, client, project, senior])).rows[0].id;

  const mkRun = async (chained: boolean) => (await c.query(
    `insert into runs (org_id,client_id,project_id,prompt${chained ? ",chain_id" : ""})
     values ($1,$2,$3,'probe'${chained ? ",$4" : ""}) returning id`,
    chained ? [org, client, project, fixtureChain] : [org, client, project])).rows[0].id;

  const chained = await mkRun(true);
  const solo = await mkRun(false);

  /** Write a run_event the way recordDecision does. */
  const gateEvent = (run: string, type = "gate.opened") =>
    c.query(`insert into run_events (org_id,client_id,run_id,type,function_id,payload)
             values ($1,$2,$3,$4,3,'{"source":"chain-checks"}')`, [org, client, run, type]);
  const pointers = async (run: string) =>
    (await c.query(`select count(*)::int n from chain_outbox where run_id=$1`, [run])).rows[0].n;

  /* ------------------------------------------------------------ the trigger */
  console.log("  the trigger fires on what a person does, and nothing else\n");

  await beA(senior);
  await gateEvent(chained);
  await asPostgres();
  check("a gate.opened on a chained run writes one pointer", await pointers(chained) === 1,
    `${await pointers(chained)} row(s)`);

  await beA(senior);
  await gateEvent(solo);
  await asPostgres();
  check("THE NEGATIVE CASE: a hand-driven run writes none", await pointers(solo) === 0,
    "chain_id is NULL, so /factory-v2 runs never enter the queue");

  const before = await pointers(chained);
  await beA(senior);
  await gateEvent(chained, "segment.done");
  await asPostgres();
  check("segment.done does NOT enqueue the run already running", await pointers(chained) === before,
    "the driver writes it after EVERY station; a duplicate here is inert and therefore silent");

  await beA(senior);
  await gateEvent(chained, "gate.reopened");
  await asPostgres();
  check("a second gate event collapses onto the pending pointer", await pointers(chained) === 1,
    "one pending per run");

  /* 0047's property, restored analytically. Measured before it was fixed. */
  const agentRun = await mkRun(true);
  await beA(senior, { run: agentRun, org, client, project });
  const agentWrote = await attempt(
    `insert into run_events (org_id,client_id,run_id,type,function_id,payload)
     values ($1,$2,$3,'gate.opened',3,'{}')`, [org, client, agentRun]);
  await asPostgres();
  check("a CAGED AGENT's gate.opened produces NO pointer", await pointers(agentRun) === 0,
    agentWrote.ok ? "the event was written and no pointer followed — 0047's property, restored" : "the event itself was refused");
  const agentEvents = (await c.query(`select count(*)::int n from run_events where run_id=$1`, [agentRun])).rows[0].n;
  check("...and the attempt is still in the audit trail", agentEvents >= 1,
    "the enqueue is suppressed, the record is not");

  /* -------------------------------------------------------- one transaction */
  console.log("\n  the pointer and the event are one write\n");

  const txRun = await mkRun(true);
  await c.query("savepoint tx");
  await beA(senior);
  await gateEvent(txRun);
  await asPostgres();
  const inside = await pointers(txRun);
  await c.query("rollback to savepoint tx");
  const after = await pointers(txRun);
  check("rolling back the event removes the pointer too", inside === 1 && after === 0,
    `${inside} inside the savepoint, ${after} after — neither can exist without the other`);

  /* --------------------------------------------------------------- the RPCs */
  console.log("\n  the drain's functions refuse what they should\n");

  await beA(senior, { run: chained, org, client, project });
  const agentClaim = await attempt(`select * from chain_outbox_claim(5)`);
  check("a caged agent cannot claim", !agentClaim.ok,
    agentClaim.ok ? "CLAIMED — the cage is decorative through a definer" : "refused by name");

  await beA(senior);
  const badLimit = await attempt(`select * from chain_outbox_claim(500)`);
  check("a claim above the batch ceiling is refused", !badLimit.ok,
    "50 is the ceiling: a batch must resolve inside the lease");

  const nullIdle = await attempt(`select reap_orphaned_chains(null, 100)`);
  check("the orphan reaper validates its parameters", !nullIdle.ok,
    "it is the only function here that CREATES work");

  /* claim → mark, as the drain does */
  const claimed = (await c.query(`select * from chain_outbox_claim(10)`)).rows;
  check("a senior can claim pending pointers", claimed.length >= 1, `${claimed.length} claimed`);

  const one = claimed[0];
  await beA(other);
  const notMine = (await c.query(`select chain_outbox_mark_sent($1) ok`, [one.out_id])).rows[0].ok;
  check("only the claim HOLDER may mark it sent", notMine === false,
    "another member with the same clearance cannot resolve someone else's lease");

  await beA(senior);
  const mine = (await c.query(`select chain_outbox_mark_sent($1) ok`, [one.out_id])).rows[0].ok;
  check("...and the holder can", mine === true);

  /* ------------------------------------------------- the poisoning fix (0062 §3) */
  console.log("\n  a pointer at the ceiling retires instead of poisoning the run\n");

  const poisonRun = await mkRun(true);
  await beA(senior);
  await gateEvent(poisonRun);
  await asPostgres();
  const pid = (await c.query(`select id from chain_outbox where run_id=$1`, [poisonRun])).rows[0].id;

  /* Drive it to the ceiling the way a killed drain would: claimed, never marked. */
  await c.query(`update chain_outbox set attempts = (select karant_chain_outbox_max_attempts()),
                    claimed_at = now() - interval '1 hour', claimed_by = $2 where id = $1`, [pid, senior]);
  await beA(senior);
  const reaped = (await c.query(`select reap_stale_chain_outbox(100) n`)).rows[0].n;
  await asPostgres();
  const row = (await c.query(`select failed_at, sent_at from chain_outbox where id=$1`, [pid])).rows[0];
  check("the lease reaper RETIRES a pointer at the attempt ceiling", row.failed_at !== null,
    `reaped ${reaped}; failed_at ${row.failed_at ? "set" : "NULL — the run would be un-enqueueable for life"}`);

  await beA(senior);
  await gateEvent(poisonRun);
  await asPostgres();
  const afterPoison = await pointers(poisonRun);
  check("...so a later gate event can enqueue that run again", afterPoison === 2,
    `${afterPoison} pointers — a retired row leaves the pending index`);

  /* ------------------------------------------------------- the orphan reaper */
  console.log("\n  the orphan reaper leaves a normally-parked chain alone\n");

  const parked = await mkRun(true);
  await beA(senior);
  await gateEvent(parked);
  const parkedClaim = (await c.query(`select * from chain_outbox_claim(10)`)).rows
    .find((r: { out_run_id: string }) => r.out_run_id === parked);
  if (parkedClaim) await c.query(`select chain_outbox_mark_sent($1)`, [parkedClaim.out_id]);
  /*
    SCOPED TO THE RUN THIS TEST NAMES.

    reap_orphaned_chains scans EVERY chained run the caller can see, so a global
    count proves nothing about `parked` — an earlier version of this check
    reported "first pass 1, second pass 0" and passed, while the 1 was a
    different fixture run entirely. A check that passes for the wrong reason is
    worse than one that fails.
  */
  const parkedBefore = await pointers(parked);
  await c.query(`select reap_orphaned_chains('5 minutes', 100)`);
  await c.query(`select reap_orphaned_chains('5 minutes', 100)`);
  await asPostgres();
  const parkedAfter = await pointers(parked);
  check("a chain whose pointer was delivered is not re-enqueued", parkedAfter === parkedBefore,
    `${parkedBefore} -> ${parkedAfter} for THIS run — a parked chain is the NORMAL steady state, not a fault`);

  /*
    THIS CHECK USED TO ASSERT THE OPPOSITE, AND IT WAS THE HOLE.

    It deleted a pointer, aged the gate event, and required the reaper to write a
    fresh one — "a person opened a gate and no pointer followed". 0064 removed
    exactly that behaviour, and the check went red, which is how a superseded
    assertion should announce itself.

    Two things were wrong with it. The state it simulated cannot occur: the
    enqueue is transactional, and `chain_outbox` has no DELETE policy or grant,
    so a pointer cannot go missing while its event survives. And the one way to
    OBSERVE that state is the trigger having declined — which today means an
    agent wrote the event. The check was demanding recovery from the only case
    that must never be recovered.

    The positive case it was reaching for is the delivered-but-never-ran canary
    further down, which reasons about a delivery this subsystem made rather than
    about an event a caller wrote.
  */
  const declined = await mkRun(true);
  await beA(senior);
  await gateEvent(declined);
  await asPostgres();
  await c.query(`delete from chain_outbox where run_id=$1`, [declined]);
  await c.query(`update run_events set ts = now() - interval '30 minutes' where run_id=$1`, [declined]);
  await beA(senior);
  await c.query(`select reap_orphaned_chains('5 minutes', 100)`);
  await asPostgres();
  check("a gate event with no delivery behind it is NOT re-enqueued", await pointers(declined) === 0,
    `${await pointers(declined)} — the reaper reasons about deliveries, never about run_events`);


  /* ------------------------------------------- the trigger AND the reaper, together */
  /*
    THESE TWO CONTROLS WERE TESTED SEPARATELY AND NEVER COMPOSED, AND THAT IS
    EXACTLY HOW THE HOLE SURVIVED.

    0062 refuses an agent's gate event at the trigger, and that was canaried.
    reap_orphaned_chains then reconstructed a pointer from the same event
    fifteen minutes later, because run_events carries no actor column and the
    old predicate asked only whether a gate event was newer than the last
    pointer. 0064 repoints it at deliveries. Measured before and after.
  */
  console.log("\n  what the trigger refuses, the reaper must not restore\n");

  const ghost = await mkRun(true);
  await beA(senior, { run: ghost, org, client, project });
  await attempt(`insert into run_events (org_id,client_id,run_id,type,function_id,payload)
                 values ($1,$2,$3,'gate.opened',3,'{}')`, [org, client, ghost]);
  await asPostgres();
  check("an agent's gate event still produces no pointer", await pointers(ghost) === 0);

  await c.query(`update run_events set ts = now() - interval '30 minutes' where run_id=$1`, [ghost]);
  await beA(senior);
  await c.query(`select reap_orphaned_chains('5 minutes', 100)`);
  await asPostgres();
  check("...and the orphan reaper does NOT resurrect it", await pointers(ghost) === 0,
    `${await pointers(ghost)} — this was 1 before 0064`);

  /* The canary. Without it, the check above is satisfied by a reaper that never
     enqueues anything at all, which is a different outage. */
  const undelivered = await mkRun(true);
  await beA(senior);
  await gateEvent(undelivered);
  const uClaim = (await c.query(`select * from chain_outbox_claim(10)`)).rows
    .find((r: { out_run_id: string }) => r.out_run_id === undelivered);
  if (uClaim) await c.query(`select chain_outbox_mark_sent($1)`, [uClaim.out_id]);
  await asPostgres();
  await c.query(`update chain_outbox set sent_at = now() - interval '30 minutes',
                    created_at = now() - interval '31 minutes' where run_id=$1`, [undelivered]);
  await c.query(`update run_events set ts = now() - interval '32 minutes' where run_id=$1`, [undelivered]);
  const uBefore = await pointers(undelivered);
  await beA(senior);
  await c.query(`select reap_orphaned_chains('5 minutes', 100)`);
  await asPostgres();
  check("CANARY: a DELIVERED event that never ran is still recovered", await pointers(undelivered) === uBefore + 1,
    `${uBefore} -> ${await pointers(undelivered)} — send() resolving is not the function running`);

  /* And the other direction: proof of receipt must stop it. */
  const moved = await mkRun(true);
  await beA(senior);
  await gateEvent(moved);
  const mClaim = (await c.query(`select * from chain_outbox_claim(10)`)).rows
    .find((r: { out_run_id: string }) => r.out_run_id === moved);
  if (mClaim) await c.query(`select chain_outbox_mark_sent($1)`, [mClaim.out_id]);
  await asPostgres();
  await c.query(`update chain_outbox set sent_at = now() - interval '30 minutes',
                    created_at = now() - interval '31 minutes' where run_id=$1`, [moved]);
  await c.query(`update run_events set ts = now() - interval '32 minutes' where run_id=$1`, [moved]);
  await beA(senior);
  await gateEvent(moved, "segment.done");                       // the function ran
  const mBefore = await pointers(moved);
  await c.query(`select reap_orphaned_chains('5 minutes', 100)`);
  await asPostgres();
  check("a chain that moved after delivery is left alone", await pointers(moved) === mBefore,
    "a later run_event is proof the event was received");

  const stranger2 = await mkUser("chain-probe-stranger2@example.test");

  /* ------------------------------------------------------------------- 0065 */
  /*
    run_chains, and the invariant that lets it be the ONLY path.

    CHAINS.md §7: a chain of ONE must behave exactly like a /factory-v2 run.
    That is what removes the `run` versus `chain` branch, and it is easy to lose
    the first time somebody adds a "quick run" shortcut.
  */
  console.log("\n  run_chains\n");

  const mkChain = async (lines: string[], by = senior) => {
    await beA(by);
    const r = await c.query(
      `insert into run_chains (org_id,client_id,project_id,prompt,plan_lines,created_by)
       values ($1,$2,$3,'build me something',$4,$5) returning id`,
      [org, client, project, lines, by]);
    await asPostgres();
    return r.rows[0].id;
  };

  const oneLine = await mkChain(["feature_development"]);
  check("a chain of ONE is a legal chain", Boolean(oneLine),
    "the invariant that lets run_chains be the only path");

  await beA(senior);
  const badPlan = await attempt(
    `insert into run_chains (org_id,client_id,project_id,prompt,plan_lines,created_by)
     values ($1,$2,$3,'x',array['not_a_line'],$4)`, [org, client, project, senior]);
  await asPostgres();
  check("a plan naming an unknown line is refused", !badPlan.ok,
    "karant_workflow_rows() is the vocabulary, and guards keeps it in step with 0055 and v2-model.ts");

  await beA(junior);
  const juniorChain = await attempt(
    `insert into run_chains (org_id,client_id,project_id,prompt,plan_lines,created_by)
     values ($1,$2,$3,'x',array['code_review'],$4)`, [org, client, project, junior]);
  await asPostgres();
  check("a junior cannot start a chain", !juniorChain.ok,
    "clearance 20 — starting one spends money, the same bar a gate sets");

  await beA(senior);
  const notMe = await attempt(
    `insert into run_chains (org_id,client_id,project_id,prompt,plan_lines,created_by)
     values ($1,$2,$3,'x',array['code_review'],$4)`, [org, client, project, junior]);
  await asPostgres();
  check("nobody starts a chain in another person's name", !notMe.ok,
    "created_by = auth.uid(), the shape run_gates uses for opened_by");

  await beA(senior);
  const del = await attempt(`delete from run_chains where id=$1`, [oneLine]);
  await asPostgres();
  check("a chain cannot be DELETED by anyone", !del.ok,
    "no delete policy and no delete grant — `abandoned` is the status for one nobody wants");

  /* The FK 0062 promised and 0065 kept. */
  const fkRun = await mkRun(true);
  await asPostgres();
  const orphanFk = await attempt(`update runs set chain_id = gen_random_uuid() where id=$1`, [fkRun]);
  check("runs.chain_id cannot point at a chain that does not exist", !orphanFk.ok,
    "0062 wrote the column as a marker and promised the FK would land with run_chains");

  await beA(stranger2);
  const seenChains = (await c.query(`select count(*)::int n from run_chains`)).rows[0].n;
  await asPostgres();
  check("a stranger sees no chains", seenChains === 0, `${seenChains} visible — must be 0`);


  /* ------------------------------------------------------------------- 0066 */
  /*
    usage_ledger LEARNS WHICH STATION SPENT THE MONEY — and the regressions.

    0066 added `function_id` and had to DROP the ten-argument record_usage first,
    because a create-or-replace with a longer list makes an OVERLOAD and PostgREST
    would have gone on calling the old one while the new column stayed empty.

    A first draft of that migration RETYPED 0010's body and silently dropped five
    guards, including `update runs set spend_usd = spend_usd + p_usd` — without
    which `runs.budget_usd` is never reached and every budget check in the product
    passes forever. Nothing failed to catch it; reading 0010 did. These are the
    permanent version of that reading.
  */
  console.log("\n  usage_ledger knows which station spent it\n");

  const uRun = await mkRun(true);
  await beA(senior);
  const recorded = await attempt(
    `select * from record_usage($1,'generation','openrouter',100,0.05,$2,$3,$4,null,'haiku',8::smallint)`,
    [org, `${uRun}:execute.1`, project, uRun]);
  await asPostgres();
  check("a station is recorded against the spend", recorded.ok,
    recorded.ok ? "" : recorded.error?.slice(0, 90));

  const led = (await c.query(
    `select function_id, usd from usage_ledger where run_id=$1`, [uRun])).rows[0];
  check("...and it lands in function_id", Number(led?.function_id) === 8,
    `function_id=${led?.function_id}`);

  const spent = (await c.query(`select spend_usd from runs where id=$1`, [uRun])).rows[0].spend_usd;
  check("REGRESSION: runs.spend_usd still accumulates", Number(spent) === 0.05,
    `${spent} — without this every budget check in the product passes forever`);

  await beA(senior);
  const unstable = await attempt(
    `select * from record_usage($1,'generation','openrouter',1,0.01,$2,$3,$4,null,'haiku',3::smallint)`,
    [org, `${Date.now()}`, project, uRun]);
  await asPostgres();
  check("REGRESSION: an unstable idempotency key is still refused", !unstable.ok,
    unstable.ok ? "ACCEPTED — the guard CLAUDE.md calls non-negotiable is gone" : "refused");

  await beA(senior);
  const negative = await attempt(
    `select * from record_usage($1,'generation','openrouter',1,-5,$2,$3,$4,null,'haiku',3::smallint)`,
    [org, `${uRun}:neg.1`, project, uRun]);
  const outOfRange = await attempt(
    `select * from record_usage($1,'generation','openrouter',1,0.01,$2,$3,$4,null,'haiku',99::smallint)`,
    [org, `${uRun}:bad.1`, project, uRun]);
  await asPostgres();
  check("REGRESSION: a negative amount is still refused", !negative.ok);
  check("a station outside 1..11 is refused", !outOfRange.ok, "0066's own guard");

  await beA(senior);
  const noStation = await attempt(
    `select * from record_usage($1,'ocr_page','azure',1,0.01,$2,$3,null,null,'x')`,
    [org, `${uRun}:ocr.1`, project]);
  await asPostgres();
  check("CANARY: spend with NO station still records", noStation.ok,
    "OCR, captioning and embedding have no station — the column is nullable on purpose");

  const sigs = (await c.query(
    `select count(*)::int n from pg_proc where proname='record_usage'`)).rows[0].n;
  check("there is exactly ONE record_usage", sigs === 1,
    `${sigs} — two would let PostgREST silently keep calling the old one`);

  /* ------------------------------------------------------------- isolation */
  console.log("\n  isolation\n");

  await c.query("reset role");
  const stranger = await mkUser("chain-probe-stranger@example.test");
  await beA(stranger);
  const seen = (await c.query(`select count(*)::int n from chain_outbox`)).rows[0].n;
  check("a stranger sees no pointers at all", seen === 0, `${seen} visible — must be 0`);

  await beA(junior);
  const juniorClaim = (await c.query(`select * from chain_outbox_claim(10)`)).rows;
  check("a junior claims nothing", juniorClaim.length === 0,
    "clearance 20 is the floor, the same bar run_events sets for writing the event");
} catch (e) {
  check("the fixture and probes ran", false, (e as Error).message.slice(0, 200));
} finally {
  try { await c.query("rollback"); await c.query("reset role"); } catch { /* already gone */ }
  const left = (await c.query(
    `select (select count(*) from orgs where slug='chain-probe')
          + (select count(*) from auth.users where email like 'chain-probe-%') as n`)).rows[0].n;
  check("every probe row was rolled back", Number(left) === 0, `${left} left behind`);
  await c.end();
}

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
console.log();
summary({ name: "chain-checks", passed, failed });
