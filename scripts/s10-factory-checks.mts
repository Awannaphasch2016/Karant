/**
 * 0047 — the Software Factory's objects, asked of the live database.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS BEHAVIOURAL AND NOT A READING OF THE DDL
 * ---------------------------------------------------------------------------
 *
 * 0039 shipped a column-level REVOKE its own comment called load-bearing, and
 * it did nothing — a table-level GRANT already covered every column. The
 * migration applied cleanly, `db push` reported success, and a live credential
 * stayed readable until `has_column_privilege()` was actually asked. Reading
 * SQL proves what someone intended. Only the database says what is true.
 *
 * So the central claim of 0047 — AN AGENT CANNOT OPEN A GATE — is tested by
 * trying it, as `authenticated`, with agent claims set, against a real run.
 *
 * Every fixture row is created inside ONE transaction that is always rolled
 * back. Nothing survives this script, including on failure.
 *
 * A connection through DIRECT_URL is `postgres`, which carries BYPASSRLS, and
 * setting `request.jwt.claims` alone leaves every policy switched OFF while the
 * labels claim otherwise. `set local role authenticated` is what makes this a
 * test of RLS rather than a test of nothing. Found the hard way in
 * connect-checks on 2026-08-06.
 *
 * Run: npm run factory-checks
 */
import pg from "pg";
import { readFileSync } from "node:fs";
import { currentGate, GATES, WORKFLOW_ROWS, LIVE_STATES } from "../src/lib/factory/config.ts";
import { estimateStationUsd } from "../src/lib/factory/spend-estimate.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
let skipped = 0;
const problems: string[] = [];
/*
  A check that could not be RUN is neither a pass (that would claim an
  untested invariant holds) nor a fail (that is the conflation the 2026-08-30
  ten-day false red was made of). summary() counts skips separately, outside
  the denominator. Pattern borrowed from s5-drain-resume-checks the same day.
*/
const skip = (name: string, why: string) => {
  skipped++; console.log(`  \x1b[33mSKIP\x1b[0m  ${name}  —  ${why}`);
};
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

/* .env.local when it exists; otherwise the process env — so
   `doppler run -- npm run <suite>` works with no file on disk. Same
   precedence as node's --env-file-if-exists: an existing file wins. */
const env = (() => {
  try {
    return Object.fromEntries(
      readFileSync(".env.local", "utf8").split(/\r?\n/)
        .filter((l) => l && !l.startsWith("#") && l.includes("="))
        .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, "")]; }),
    );
  } catch {
    return { ...process.env };
  }
})();

const c = new pg.Client({ connectionString: env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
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


/**
 * How many rows a statement actually touched.
 *
 * The distinction this whole section exists for: an INSERT that RLS refuses
 * RAISES, but a DELETE that RLS refuses AFFECTS ZERO ROWS AND SUCCEEDS. Asking
 * only "did it throw?" would pass a delete that deleted nothing — which is
 * exactly the bug that shipped on 2026-08-07, where going back a gate reported
 * destroying artifacts it had no grant to touch.
 */
async function affected(sql: string, params: unknown[] = []): Promise<number> {
  await c.query("savepoint probe");
  try {
    const r = await c.query(sql, params);
    await c.query("release savepoint probe");
    return r.rowCount ?? 0;
  } catch {
    await c.query("rollback to savepoint probe");
    return -1;
  }
}

/** Become a signed-in user. Claims alone are not enough — the ROLE is the test. */
async function beA(userId: string, agentRunId?: string) {
  await c.query("reset role");
  const karant = agentRunId ? `,"karant":{"run_id":"${agentRunId}"}` : "";
  await c.query(
    `select set_config('request.jwt.claims',
       '{"sub":"${userId}","role":"authenticated"${karant}}', true)`);
  await c.query("set local role authenticated");
}

console.log("\n0047 — the Software Factory's objects\n");

/* ------------------------------------------------------------------ the floor
   `currentGate` decides what the floor says a run is doing. It is four lines
   and the rule inside it is easy to get backwards, which is the combination
   that ships broken and stays broken. */
check("a run with no gate log is at gate 1", currentGate([]) === 1,
  "drafting is where a run begins, before anyone presses anything");

check("the current gate is the LATEST row, not the highest stage",
  currentGate([{ stage: 3 }, { stage: 5 }]) === 3,
  "rows arrive newest-first; a run that looped back to 3 is at 3, not still at 5");

check("CANARY: it is not simply returning max(stage)",
  currentGate([{ stage: 3 }, { stage: 5 }]) !== Math.max(3, 5),
  "if these agree, a failed Validate would still claim to be at Release");

check("the eight gates are numbered 1..8 with no gaps",
  GATES.length === 8 && GATES.every((g, i) => g.stage === i + 1),
  GATES.map((g) => g.key).join(" · "));

await c.query("begin");
try {
  /* ---------------------------------------------------------------- schema */
  const { rows: rls } = await c.query(
    `select relname, relrowsecurity, relforcerowsecurity from pg_class
      where relname in ('run_gates','workflow_artifacts','factory_switch',
                        'factory_switch_audit','user_preferences')
      order by relname`);
  check("all five new tables exist with RLS enabled AND forced",
    rls.length === 5 && rls.every((r) => r.relrowsecurity && r.relforcerowsecurity),
    `${rls.length}/5 — ${rls.map((r) => r.relname).join(", ")}`);

  const { rows: cage } = await c.query(
    `select pg_get_expr(polqual, polrelid) as qual from pg_policy
      where polrelid='public.run_gates'::regclass and polname='run_gates_not_agent'`);
  /* `pg_get_expr` renders keywords uppercase — "(NOT is_agent())". Matching
     case-sensitively failed against a policy that was correct all along. */
  check("run_gates' agent cage has NO escape clause",
    /not\s+is_agent\(\)/i.test(cage[0]?.qual ?? "") && !/agent_run\(\)/i.test(cage[0]?.qual ?? ""),
    cage[0]?.qual ?? "policy missing");

  const { rows: g } = await c.query(
    `select has_table_privilege('authenticated','public.run_gates','update') as upd,
            has_table_privilege('authenticated','public.run_gates','delete') as del`);
  check("run_gates was never granted UPDATE or DELETE",
    g[0].upd === false && g[0].del === false, `update=${g[0].upd} delete=${g[0].del}`);

  const { rows: col } = await c.query(
    `select has_column_privilege('authenticated','public.workflow_artifacts','sha256','update') as sha,
            has_column_privilege('authenticated','public.workflow_artifacts','r2_key','update') as key,
            has_column_privilege('authenticated','public.workflow_artifacts','validation','update') as val`);
  check("an artifact's sha256 and r2_key are NOT updatable",
    col[0].sha === false && col[0].key === false, `sha256=${col[0].sha} r2_key=${col[0].key}`);
  check("...while its validation verdict is", col[0].val === true);

  const { rows: pub } = await c.query(
    `select has_function_privilege('public','public.factory_is_open(uuid)','execute') as granted`);
  check("PUBLIC cannot execute factory_is_open", pub[0].granted === false);

  /*
    `WORKFLOW_ROWS` and `LIVE_STATES` are TypeScript copies of CHECK constraints
    in 0001, and a copy drifts. The drift is invisible in both directions: a
    value added to the database renders raw on the floor, and a value removed
    leaves a workflow nothing can ever occupy.
  */
  const constraintOf = async (col: string) =>
    (await c.query(
      `select pg_get_constraintdef(oid) as def from pg_constraint
        where conrelid='public.runs'::regclass and conname = $1`, [`runs_${col}_check`])
    ).rows[0]?.def ?? "";

  const rowDef = await constraintOf("workflow_row");
  const missingRows = WORKFLOW_ROWS.filter((r) => !rowDef.includes(`'${r}'`));
  const extraRows = [...rowDef.matchAll(/'([a-z_]+)'::text/g)]
    .map((m) => m[1]).filter((v) => !(WORKFLOW_ROWS as readonly string[]).includes(v));
  check("WORKFLOW_ROWS matches runs.workflow_row's CHECK exactly",
    missingRows.length === 0 && extraRows.length === 0,
    missingRows.length || extraRows.length
      ? `missing in DB: ${missingRows.join(",") || "none"} · missing in code: ${extraRows.join(",") || "none"}`
      : `${WORKFLOW_ROWS.length} lines agree`);

  const statusDef = await constraintOf("status");
  check("LIVE_STATES are all real runs.status values",
    LIVE_STATES.every((s) => statusDef.includes(`'${s}'`)),
    LIVE_STATES.join(" · "));

  /* --------------------------------------------------------------- fixture */
  const org = (await c.query(
    `insert into orgs (slug,name) values ('factory-probe','Factory Probe') returning id`)).rows[0].id;
  const mkUser = async (email: string) => (await c.query(
    `insert into auth.users (id,instance_id,aud,role,email,email_confirmed_at,
                             created_at,updated_at,raw_app_meta_data,raw_user_meta_data)
     values (gen_random_uuid(),'00000000-0000-0000-0000-000000000000','authenticated',
             'authenticated',$1,now(),now(),now(),'{}'::jsonb,'{}'::jsonb) returning id`,
    [email])).rows[0].id;

  const senior = await mkUser("factory-probe-senior@example.test");
  const junior = await mkUser("factory-probe-junior@example.test");
  const admin = await mkUser("factory-probe-admin@example.test");
  await c.query(`insert into org_members (org_id,user_id,role) values ($1,$2,'system_analysis'),($1,$3,'developer'),($1,$4,'owner')`,
    [org, senior, junior, admin]);

  const client = (await c.query(
    `insert into clients (org_id,slug,name) values ($1,'probe','Probe') returning id`, [org])).rows[0].id;
  const project = (await c.query(
    `insert into projects (org_id,client_id,slug,name) values ($1,$2,'probe','Probe') returning id`,
    [org, client])).rows[0].id;
  await c.query(`insert into project_members (org_id,project_id,user_id) values ($1,$2,$3),($1,$2,$4)`,
    [org, project, senior, junior]);
  const run = (await c.query(
    `insert into runs (org_id,client_id,project_id,prompt) values ($1,$2,$3,'probe run') returning id`,
    [org, client, project])).rows[0].id;

  console.log("\n  a gate is opened by a human, or it is not opened\n");

  const openGate = (by: string, stage = 1) =>
    attempt(`insert into run_gates (org_id,run_id,stage,opened_by) values ($1,$2,$3,$4)`,
      [org, run, stage, by]);

  /* The positive case FIRST. Without it every refusal below is satisfied by a
     policy that simply denies everything, and the suite would prove nothing. */
  await beA(senior);
  const ok = await openGate(senior);
  check("CANARY: a senior CAN open a gate on a run they can see", ok.ok,
    ok.error ?? "inserted — so the refusals below are refusals, not a blanket deny");

  await beA(senior, run);
  const asAgent = await openGate(senior, 2);
  check("an AGENT cannot open a gate — even on its own run", !asAgent.ok,
    asAgent.ok ? "INSERTED. The cage has an escape clause it must not have."
               : "refused by run_gates_not_agent");

  await beA(junior);
  const asJunior = await openGate(junior, 2);
  check("a junior cannot open a gate", !asJunior.ok,
    asJunior.ok ? "INSERTED — clearance floor is not applying" : "refused, clearance < 20");

  await beA(senior);
  const asSomeoneElse = await openGate(junior, 2);
  check("nobody opens a gate in another person's name", !asSomeoneElse.ok,
    asSomeoneElse.ok ? "INSERTED — opened_by is not checked" : "refused, opened_by <> auth.uid()");

  /* --------------------------------------------------- the maintenance stop */
  console.log("\n  the maintenance stop refuses in the database\n");

  await c.query("reset role");
  const openBefore = (await c.query(`select factory_is_open($1) as v`, [org])).rows[0].v;
  check("factory_is_open defaults to true with no row", openBefore === true);

  await c.query(`insert into factory_switch (org_id,is_open,updated_by) values ($1,false,$2)`,
    [org, admin]);

  await beA(senior);
  const whileClosed = await openGate(senior, 3);
  check("a gate cannot be opened while the factory is closed", !whileClosed.ok,
    whileClosed.ok ? "INSERTED — a stale tab can start work mid-maintenance"
                   : "refused by factory_is_open() inside the INSERT policy");

  await c.query("reset role");
  await c.query(`update factory_switch set is_open = true where org_id = $1`, [org]);
  await beA(senior);
  const reopened = await openGate(senior, 3);
  check("CANARY: ...and can again once it is reopened", reopened.ok,
    reopened.error ?? "the switch is the reason, not an unrelated refusal");


  /* ------------------------------------------------- writes that must work */
  console.log("\n  writes that silently did nothing until 0051\n");

  const artifact = (await c.query(
    `insert into workflow_artifacts (org_id, run_id, stage, filename, media_type,
                                     byte_size, sha256, r2_key)
     values ($1,$2,4,'probe.md','text/markdown',3,
             repeat('a',64), 'workflow-output/probe') returning id`,
    [org, run])).rows[0].id;

  await beA(senior);

  /*
    `run_events` had a SELECT policy and an agent cage and NOTHING ELSE from
    0001 until 0051 — no INSERT policy, no INSERT grant. Every `gate.opened`
    written since 0046 was discarded by RLS, and the table held zero rows across
    the entire database. The audit trail was 0046's whole justification.
  */
  const wroteEvent = await affected(
    `insert into run_events (org_id, client_id, run_id, type, payload)
     values ($1,$2,$3,'gate.opened','{"stage":2}'::jsonb)`, [org, client, run]);
  check("a person CAN record a gate event", wroteEvent === 1,
    wroteEvent < 0 ? "refused outright" : `${wroteEvent} row(s)`);

  /*
    And this one has to COUNT, not merely not-throw. `workflow_artifacts` had no
    DELETE policy and no DELETE grant, so going back a gate removed nothing
    while the interface said it had destroyed everything downstream.
  */
  const removed = await affected(
    `delete from workflow_artifacts where id = $1`, [artifact]);
  check("a person CAN delete an artifact when going back a gate", removed === 1,
    removed === 0
      ? "AFFECTED ZERO ROWS — refused by RLS, which does not raise on a delete"
      : `${removed} row(s)`);

  console.log("\n  ...and writes that must not\n");

  const artifact2 = (await c.query(
    `insert into workflow_artifacts (org_id, run_id, stage, filename, media_type,
                                     byte_size, sha256, r2_key)
     values ($1,$2,4,'probe2.md','text/markdown',3,repeat('b',64),'k2') returning id`,
    [org, run])).rows[0].id;

  await beA(junior);
  const juniorEvent = await affected(
    `insert into run_events (org_id, client_id, run_id, type, payload)
     values ($1,$2,$3,'gate.opened','{"stage":2}'::jsonb)`, [org, client, run]);
  check("a junior cannot record a gate event", juniorEvent < 0,
    "clearance 20, the same bar run_gates sets");

  await beA(senior, run);
  const agentEvent = await affected(
    `insert into run_events (org_id, client_id, run_id, type, payload)
     values ($1,$2,$3,'run.failed','{}'::jsonb)`, [org, client, run]);
  check("an AGENT cannot write an event for a run that is not its own",
    agentEvent < 0 || agentEvent === 0,
    "0001's cage restricts an agent to agent_run()");

  /* `mkUser` writes to auth.users, which `authenticated` may not touch — the
     fixture is built as `postgres` and only the PROBES assume a role. */
  await c.query("reset role");
  const stranger2 = await mkUser("factory-probe-outsider@example.test");
  await beA(stranger2);
  const strangerDelete = await affected(
    `delete from workflow_artifacts where id = $1`, [artifact2]);
  check("CANARY: a stranger's delete affects ZERO rows",
    strangerDelete === 0,
    "if this were 1, the count above would prove nothing — and if it raised, RLS would be behaving unlike a delete");

  /* ------------------------------------------------------- cross-tenant */
  console.log("\n  isolation\n");
  await c.query("reset role");
  const stranger = await mkUser("factory-probe-stranger@example.test");
  await beA(stranger);
  const bySt = await openGate(stranger, 1);
  check("a stranger cannot open a gate on someone else's run", !bySt.ok,
    bySt.ok ? "INSERTED — cross-tenant" : "refused");
  const seen = (await c.query(`select count(*)::int as n from run_gates where run_id = $1`, [run])).rows[0].n;
  check("...and cannot even see the gates that exist", seen === 0, `${seen} row(s) visible — must be 0`);

  /* ----------------------------------------------- the spend gate, kind generation */
  /*
    CHAINS.md Phase 0. `spend_gate` existed from 0020 and was reachable from
    ocr-run.ts and caption-run.ts and NOWHERE ELSE — `generation`, the expensive
    kind, was the one kind not gated. These probe the gate on that kind through
    the same argument shape runStation now uses: a project id, falling back to
    the org-wide default cap.
  */
  console.log("\n  the spend gate, on kind generation\n");

  const gate = async (estimate: number, projectId: string | null = project) => (await c.query(
    `select * from spend_gate($1,'generation',$2,$3)`, [org, estimate, projectId])).rows[0];

  const spend = (usd: number, key: string) => c.query(
    `insert into usage_ledger (org_id,project_id,kind,vendor,units,usd,idempotency_key)
     values ($1,$2,'generation','openrouter',1000,$3,$4)`, [org, project, usd, key]);

  await beA(senior);

  /* The CANARY first. 0020 reports "no cap configured" DISTINCTLY from allowed,
     and if this did not answer at all every refusal below would be vacuous. */
  const noCap = await gate(0.10);
  check("CANARY: with no cap configured the gate ANSWERS, and allows",
    noCap.allowed === true && noCap.reason === "no_cap_configured",
    `allowed=${noCap.allowed} reason=${noCap.reason}`);

  await c.query("reset role");
  await c.query(
    `insert into spend_caps (org_id,project_id,kind,cap_usd,updated_by)
     values ($1,null,'generation',1.00,$2)`, [org, admin]);
  await beA(senior);

  const under = await gate(0.10);
  check("a station inside the org-wide cap is allowed",
    under.allowed === true && under.reason === "within_cap",
    `reason=${under.reason} headroom=${under.headroom}`);

  const over = await gate(5.00);
  check("a station whose ESTIMATE exceeds the cap is refused",
    over.allowed === false && over.reason === "would_exceed_cap",
    `reason=${over.reason} — 0020 compares against HEADROOM, not the cap`);

  await c.query("reset role");
  await spend(0.95, `${run}:probe.spent95`);
  await beA(senior);

  const noRoom = await gate(0.10);
  check("a station that fits under the cap but NOT in what is left is refused",
    noRoom.allowed === false && noRoom.reason === "would_exceed_cap",
    `spent=${noRoom.spent_usd} headroom=${noRoom.headroom} — this is how a budget gets spent several times over`);

  await c.query("reset role");
  await spend(0.20, `${run}:probe.spent20`);
  await beA(senior);

  const reached = await gate(0.01);
  check("once spend has reached the cap, even a penny is refused",
    reached.allowed === false && reached.reason === "cap_reached",
    `spent=${reached.spent_usd} reason=${reached.reason}`);

  /* The second CANARY. Without it, every refusal above is satisfied by a gate
     that simply says no — the same trap the gate section at the top avoids. */
  await c.query("reset role");
  await c.query(`update spend_caps set cap_usd = 10.00 where org_id = $1 and kind = 'generation'`, [org]);
  await beA(senior);

  const raised = await gate(0.10);
  check("CANARY: ...and the SAME station is allowed once the cap is raised",
    raised.allowed === true && raised.reason === "within_cap",
    `it was the ceiling refusing, not a blanket deny`);

  await beA(stranger);
  const byStranger = await attempt(`select * from spend_gate($1,'generation',0.10,$2)`, [org, project]);
  check("a stranger cannot read another org's spend through the gate", !byStranger.ok,
    byStranger.ok ? "ANSWERED — a slow read of how much work a tenant is doing" : "refused");

  /* --------------------------------------------- the estimate, before the call */
  console.log("\n  what runStation estimates, and when it asks\n");

  let threw = "";
  try { estimateStationUsd(1000, 1200, undefined); } catch (e) { threw = (e as Error).message; }
  check("a model with no published price REFUSES to be estimated, rather than returning 0",
    threw.length > 0,
    threw ? "throws" : "RETURNED A NUMBER — a zero estimate passes every cap, which is a gate that never fires");

  const priced = { inPerMTok: 1, outPerMTok: 5 };
  const decision = estimateStationUsd(4000, 1200, priced);
  const execute = estimateStationUsd(4000, 16000, priced);
  check("Execute's ceiling estimate exceeds a decision station's",
    execute > decision,
    `decision=$${decision.toFixed(4)} execute=$${execute.toFixed(4)} — output dominates, and maxTokens is exact`);

  /*
    FOLLOW THE POINTER, NEVER MEMORISE THE ADDRESS.

    This check used to read `factory-v2/actions.ts` directly. On 2026-08-20
    the one-door lift (4823c7c) moved 1,665 lines — runStation among them —
    out of that action and into `src/lib/factory/v2-run.ts`. The check was not
    edited, so from that day it read a file with no gate call in it and
    reported "NO spend_gate CALL AT ALL": ten days of a red that was about a
    MOVED FILE, not a missing safeguard. The safeguard was never absent.

    Two fixes, and the second matters more than the first:
      1. resolve the module through the `// one-door:` marker the wrapper
         carries — `npm run guards` already keeps that marker honest, so the
         check now moves whenever the code does;
      2. report "cannot locate" and "not there" as DIFFERENT facts. Conflating
         them is what let a relocation masquerade as a missing spend gate.
  */
  const ACTIONS = "src/app/(app)/factory-v2/actions.ts";
  const marker = /^\/\/ one-door: (\S+)$/m.exec(readFileSync(ACTIONS, "utf8"))?.[1];
  check("the one-door marker names the module runStation lives in",
    Boolean(marker),
    marker ?? `ABSENT in ${ACTIONS} — the module cannot be located, which is NOT the same as a missing gate`);

  const src = marker ? readFileSync(marker, "utf8") : "";
  const askedAt = src.indexOf('rpc("spend_gate"');
  /*
    MATCHED ON THE CALL, NOT ON WHAT SOMEBODY NAMED ITS RESULT.

    This read `const call = await callModel(` and no such line exists — the
    variable is `modelCall`, and was already at HEAD. So `calledAt` was -1, the
    comparison `askedAt < calledAt` was false, and this reported "the gate is
    asked AFTER the model call" about a file where the gate is asked first.

    A red that is about a rename, on a check whose subject is a SPEND GATE, is
    the failure this check's own header records from a previous occasion —
    "a relocation masquerading as a missing spend gate". Naming the callee is
    the part that cannot be renamed without changing what the code does.
  */
  const calledAt = src.search(/await callModel\(/);
  if (!marker) skip("runStation asks the gate BEFORE it calls the model",
    "module not located — see the check above. NOT a statement about the gate");
  else check("runStation asks the gate BEFORE it calls the model",
    askedAt > 0 && calledAt > 0 && askedAt < calledAt,
    askedAt < 0 ? `NO spend_gate CALL in ${marker}`
      : `${marker}: gate@${askedAt} call@${calledAt} — a gate consulted afterwards is a log entry`);
} catch (e) {
  /*
    An aborted transaction turns every later statement into 25P02, which is a
    message about the abort and never about its cause. Reporting the original
    here is the difference between "something failed" and a fixable line.
  */
  check("the fixture and probes ran", false, (e as Error).message.slice(0, 160));
} finally {
  try { await c.query("rollback"); await c.query("reset role"); } catch { /* already gone */ }
  const left = (await c.query(
    `select (select count(*) from orgs where slug='factory-probe')
          + (select count(*) from auth.users where email like 'factory-probe-%') as n`)).rows[0].n;
  check("every probe row was rolled back", Number(left) === 0, `${left} left behind`);
  await c.end();
}

if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "factory-checks", passed, failed, skipped });
