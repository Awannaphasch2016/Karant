/**
 * 0049 — runners, the queue, and the cage. Asked of the live database.
 *
 * ---------------------------------------------------------------------------
 * THE CLAIM THIS SUITE EXISTS TO TEST
 * ---------------------------------------------------------------------------
 *
 * `prompt/RUNNER.md` §4 rests on two things being true at once, and getting
 * them the wrong way round would make forging a claim an ESCALATION:
 *
 *   THE CEILING — a runner's member has role `junior` and no project
 *   assignments, so the corpus is unreachable even with the cage switched off.
 *
 *   THE CAGE — `is_runner()` only ever SUBTRACTS, because every policy that
 *   reads it is RESTRICTIVE. A forged GUC costs its forger access.
 *
 * Both are tested by doing them, as `authenticated`, against real rows. A
 * connection through DIRECT_URL is `postgres` and carries BYPASSRLS, so
 * `set local role authenticated` is what makes this a test of RLS rather than
 * a test of nothing — the lesson connect-checks learned on 2026-08-06.
 *
 * Every fixture row is inside one transaction that is always rolled back.
 *
 * Run: npm run runner-checks
 */
import pg from "pg";
import { readFileSync } from "node:fs";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8").split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, "")]; }),
) as Record<string, string>;

const c = new pg.Client({ connectionString: env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
await c.connect();

async function attempt(sql: string, params: unknown[] = []) {
  await c.query("savepoint probe");
  try {
    const r = await c.query(sql, params);
    await c.query("release savepoint probe");
    return { ok: true, rows: r.rows };
  } catch (e) {
    await c.query("rollback to savepoint probe");
    return { ok: false, error: (e as Error).message, rows: [] as Record<string, unknown>[] };
  }
}

/** Become a signed-in user. Claims alone prove nothing — the ROLE is the test. */
async function beA(userId: string, extra?: { runnerId?: string; runId?: string }) {
  await c.query("reset role");
  const karant = extra?.runnerId
    ? `,"karant":{"runner_id":"${extra.runnerId}"}`
    : extra?.runId
      ? `,"karant":{"run_id":"${extra.runId}"}`
      : "";
  await c.query(
    `select set_config('request.jwt.claims',
       '{"sub":"${userId}","role":"authenticated"${karant}}', true)`);
  await c.query("set local role authenticated");
}

console.log("\n0049 — runners, the queue, and the cage\n");

await c.query("begin");
try {
  /* ---------------------------------------------------------------- schema */
  const { rows: rls } = await c.query(
    `select relname, relrowsecurity, relforcerowsecurity from pg_class
      where relname in ('runners','runner_jobs') order by relname`);
  check("both tables exist with RLS enabled AND forced",
    rls.length === 2 && rls.every((r) => r.relrowsecurity && r.relforcerowsecurity));

  const { rows: cols } = await c.query(
    `select has_column_privilege('authenticated','public.runners','refresh_token','select') as tok,
            has_column_privilege('authenticated','public.runners','label','select')         as lbl`);
  check("the runner's credential is NOT readable", cols[0].tok === false,
    "0041: a column REVOKE cannot subtract from a table GRANT, so it was never granted");
  check("...while its metadata is", cols[0].lbl === true);

  const { rows: setcfg } = await c.query(
    `select coalesce(p.proconfig::text,'') as cfg from pg_proc p
       join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname='is_runner'`);
  check("is_runner() carries its own SET search_path",
    /search_path/.test(setcfg[0]?.cfg ?? ""),
    "0044 measured what happens without one: inlining, then an error naming the wrong function");

  /* --------------------------------------------------------------- fixture */
  const org = (await c.query(
    `insert into orgs (slug,name) values ('runner-probe','Runner Probe') returning id`)).rows[0].id;
  const mkUser = async (email: string) => (await c.query(
    `insert into auth.users (id,instance_id,aud,role,email,email_confirmed_at,created_at,updated_at,
       raw_app_meta_data,raw_user_meta_data)
     values (gen_random_uuid(),'00000000-0000-0000-0000-000000000000','authenticated','authenticated',
             $1,now(),now(),now(),'{}'::jsonb,'{}'::jsonb) returning id`, [email])).rows[0].id;

  const owner = await mkUser("runner-probe-owner@example.test");
  const botUser = await mkUser("runner-probe-bot@example.test");
  await c.query(`insert into org_members (org_id,user_id,role) values ($1,$2,'owner'),($1,$3,'junior')`,
    [org, owner, botUser]);

  const client = (await c.query(
    `insert into clients (org_id,slug,name) values ($1,'p','P') returning id`, [org])).rows[0].id;
  const project = (await c.query(
    `insert into projects (org_id,client_id,slug,name) values ($1,$2,'p','P') returning id`,
    [org, client])).rows[0].id;
  await c.query(`insert into project_members (org_id,project_id,user_id) values ($1,$2,$3)`,
    [org, project, owner]);
  const run = (await c.query(
    `insert into runs (org_id,client_id,project_id,prompt) values ($1,$2,$3,'probe') returning id`,
    [org, client, project])).rows[0].id;
  const req = (await c.query(
    `insert into run_requirements (org_id,run_id,ref,title,quote) values ($1,$2,'R-01','t','q') returning id`,
    [org, run])).rows[0].id;
  await c.query(
    `insert into run_tests (org_id,run_id,requirement_id,ref,title,expected) values ($1,$2,$3,'TC-01','t','e')`,
    [org, run, req]);

  const runner = (await c.query(
    `insert into runners (org_id,label,user_id,refresh_token,registered_by)
     values ($1,'probe-01',$2,'secret-token',$3) returning id`, [org, botUser, owner])).rows[0].id;
  const job = (await c.query(
    `insert into runner_jobs (org_id,run_id,source_key,created_by) values ($1,$2,'k',$3) returning id`,
    [org, run, owner])).rows[0].id;

  /* ------------------------------------------- what registration must refuse */
  console.log("\n  what registration must refuse, and why\n");

  /*
    `registerRunner` reads `org_member_list()` and refuses anything that is not
    a junior with zero project assignments. That is the CEILING, and it is a
    property of a row somebody else created — so the function it reads has to
    actually report both facts, or the check is decorative.
  */
  await beA(owner);
  const { rows: listed } = await c.query(`select * from org_member_list()`);
  const bot = listed.find((m) => String(m.email).includes("runner-probe-bot"));
  check("org_member_list reports the role registration checks",
    bot?.role === "junior", `role=${bot?.role}`);
  check("...and the assignment count it checks",
    Number(bot?.project_count) === 0,
    `${bot?.project_count} project(s) — a runner inherits everything its account can reach`);

  const ownerRow = listed.find((m) => String(m.email).includes("runner-probe-owner"));
  check("CANARY: the same call reports a NON-junior as such",
    ownerRow?.role === "owner",
    "if every row read junior, the refusal above would never fire");
  check("...and a member WITH an assignment as such",
    Number(ownerRow?.project_count) === 1,
    `${ownerRow?.project_count} — the owner was assigned to one project in the fixture`);

  /* ------------------------------------------------------------ the ceiling */
  console.log("\n  the ceiling: a runner cannot reach the corpus at all\n");

  await beA(botUser);
  const visible = (await c.query(`select coalesce(array_length(visible_project_ids(),1),0) as n`)).rows[0].n;
  check("the runner's member sees NO projects", Number(visible) === 0,
    "role junior, no assignments — this is what makes it safe, not the cage");

  const seesRuns = (await c.query(`select count(*)::int n from runs where id=$1`, [run])).rows[0].n;
  check("...and therefore cannot see the run", seesRuns === 0);

  const seesTests = (await c.query(`select count(*)::int n from run_tests where run_id=$1`, [run])).rows[0].n;
  check("...nor the tests it will report on", seesTests === 0,
    "which is why the verdict goes through a definer, not through RLS");

  /* -------------------------------------------------------------- the cage */
  console.log("\n  the cage: a forged GUC can only ever subtract\n");

  await beA(owner);
  const ownerSees = (await c.query(`select count(*)::int n from runner_jobs where id=$1`, [job])).rows[0].n;
  check("CANARY: an owner CAN see the job", ownerSees === 1,
    "without this every refusal below is satisfied by a policy that denies everything");

  await beA(owner, { runnerId: runner });
  const cagedSees = (await c.query(`select count(*)::int n from runner_jobs where id=$1`, [job])).rows[0].n;
  check("the same owner, with a runner claim, sees NOTHING", cagedSees === 0,
    "a forged claim COSTS access — it cannot buy any");

  const cagedRunners = (await c.query(`select count(*)::int n from runners where id=$1`, [runner])).rows[0].n;
  check("...and cannot enumerate runners", cagedRunners === 0,
    "code a model wrote must not find the list of machines that run code");

  /* ------------------------------------------------------------- the queue */
  console.log("\n  claiming, and who may claim\n");

  await beA(botUser);
  const claimed = await attempt(`select * from runner_claim_job($1)`, [runner]);
  check("CANARY: the runner claims its job", claimed.ok && claimed.rows.length === 1,
    claimed.ok ? String(claimed.rows[0]?.source_key) : claimed.error);

  const again = await attempt(`select * from runner_claim_job($1)`, [runner]);
  check("a claimed job is not handed out twice", again.ok && again.rows.length === 0,
    "`for update skip locked`, copied from 0015");

  await beA(owner);
  const notMine = await attempt(`select * from runner_claim_job($1)`, [runner]);
  check("someone else cannot claim as this runner", !notMine.ok,
    notMine.ok ? "CLAIMED — p_runner_id is being trusted" : "refused: no live runner for this principal");

  await beA(botUser, { runId: run });
  const asAgent = await attempt(`select * from runner_claim_job($1)`, [runner]);
  check("an AGENT principal cannot claim runner work", !asAgent.ok,
    "an agent reads the corpus; it does not execute");

  console.log("\n  the one archive a runner may fetch\n");

  await beA(botUser);
  const src = await attempt(`select runner_job_source($1) as k`, [job]);
  check("CANARY: the runner can fetch the source of a job it claimed",
    src.ok && typeof src.rows[0]?.k === "string",
    src.ok ? String(src.rows[0]?.k) : src.error);

  await beA(owner);
  const notYours = await attempt(`select runner_job_source($1) as k`, [job]);
  check("...and nobody else can", !notYours.ok,
    "holding one runner's token must not fetch another's work");

  await beA(botUser, { runId: run });
  const asAgentSrc = await attempt(`select runner_job_source($1) as k`, [job]);
  check("an agent cannot fetch a runner source", !asAgentSrc.ok);

  await beA(botUser);

  /* ------------------------------------------------ the sandbox gate */
  console.log("\n  a third party may not receive this org's code unacknowledged\n");

  await c.query("reset role");
  const sandboxUser = await mkUser("runner-probe-sandbox@example.test");
  await c.query(`insert into org_members (org_id,user_id,role) values ($1,$2,'junior')`,
    [org, sandboxUser]);
  const sandbox = (await c.query(
    `insert into runners (org_id,label,user_id,refresh_token,transport,registered_by)
     values ($1,'sandbox-01',$2,'t','sandbox',$3) returning id`,
    [org, sandboxUser, owner])).rows[0].id;
  await c.query(
    `insert into runner_jobs (org_id,run_id,source_key,created_by) values ($1,$2,'k2',$3)`,
    [org, run, owner]);

  await beA(sandboxUser);
  const unacked = await attempt(`select * from runner_claim_job($1)`, [sandbox]);
  check("a SANDBOX runner cannot claim without an acknowledgement", !unacked.ok,
    unacked.ok
      ? "CLAIMED — a third party would have received this org's generated code"
      : "refused in the database, where no code path can route around it");

  await c.query("reset role");
  await c.query(
    `insert into provider_acknowledgements
       (org_id, provider, notice_version, component_id, model_id, acknowledged_by)
     values ($1,'sandbox','2026-08-07.1','runner_sandbox','managed-sandbox',$2)`,
    [org, owner]);

  await beA(sandboxUser);
  const acked = await attempt(`select * from runner_claim_job($1)`, [sandbox]);
  check("CANARY: ...and CAN once somebody has agreed", acked.ok,
    acked.ok ? "claimed" : String(acked.error));

  /* The self-hosted transport needs no notice at all — nothing leaves the
     customer's network, so there is nobody to disclose. */
  await c.query("reset role");
  await c.query(`delete from provider_acknowledgements where org_id = $1`, [org]);
  await c.query(`insert into runner_jobs (org_id,run_id,source_key,created_by)
                 values ($1,$2,'k3',$3)`, [org, run, owner]);
  await beA(botUser);
  const selfHosted = await attempt(`select * from runner_claim_job($1)`, [runner]);
  check("a SELF-HOSTED runner needs no acknowledgement", selfHosted.ok,
    "nothing leaves the customer's network, so there is nobody to disclose");

  const versioned = (await c.query(
    `select runner_sandbox_acknowledged($1,'2026-01-01.0') as v`, [org])).rows[0].v;
  check("asking for a specific notice version answers about THAT text",
    versioned === false,
    "a rewritten notice re-gates rather than riding on consent to different words");

  /* ------------------------------------------------------------ the verdict */
  console.log("\n  the verdict, and who may write one\n");

  await beA(botUser);
  const posted = await attempt(
    `select runner_post_result($1,'done','{}'::jsonb,null,
       '[{"ref":"TC-01","result":"pass","output":"1 passing"}]'::jsonb) as n`, [job]);
  check("CANARY: the runner posts a verdict", posted.ok && Number(posted.rows[0]?.n) === 1,
    posted.ok ? "1 test updated" : posted.error);

  await c.query("reset role");
  const verdict = (await c.query(
    `select result, ran_by, output_excerpt from run_tests where run_id=$1`, [run])).rows[0];
  check("the verdict names WHO reported it", verdict.ran_by === "probe-01",
    `result=${verdict.result} ran_by=${verdict.ran_by}`);

  await beA(botUser);
  const invented = await attempt(
    `select runner_post_result($1,'done','{}'::jsonb,null,
       '[{"ref":"TC-99","result":"pass","output":""}]'::jsonb) as n`, [job]);
  check("a verdict for a test nobody generated is IGNORED",
    !invented.ok || Number(invented.rows[0]?.n) === 0,
    "the chain is clause -> requirement -> test -> verdict; a verdict with no test breaks it");

  const sixth = await attempt(`select runner_post_result($1,'shipped') as n`, [job]);
  check("a runner cannot invent a sixth job state", !sixth.ok,
    "only done or failed");

  await beA(owner);
  const byHand = await attempt(
    `update runner_jobs set state='done', summary='{"passed":99}'::jsonb where id=$1`, [job]);
  check("a PERSON cannot write a job result by hand", !byHand.ok || byHand.rows.length === 0,
    "'14 tests passed' must not be a sentence anybody can type");
} catch (e) {
  check("the fixture and probes ran", false, (e as Error).message.slice(0, 200));
} finally {
  try { await c.query("rollback"); await c.query("reset role"); } catch { /* gone */ }
  const left = (await c.query(
    `select (select count(*) from orgs where slug='runner-probe')
          + (select count(*) from auth.users where email like 'runner-probe-%') as n`)).rows[0].n;
  check("every probe row was rolled back", Number(left) === 0, `${left} left behind`);
  await c.end();
}

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
console.log();
process.exit(failed ? 1 : 0);
