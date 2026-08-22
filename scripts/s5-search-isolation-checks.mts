import pg from "pg";
import { summary } from "./lib/summary.mjs";

/**
 * S5 box 10: "Cross-CLIENT retrieval is blocked server-side — `karant_search`
 * asserts all `project_ids` in one call resolve to a single `client_id`, with a
 * test."
 *
 * ---------------------------------------------------------------------------
 * THE CANARY IS THE POINT
 * ---------------------------------------------------------------------------
 *
 * Showing `karant_search` refuse a two-client call proves very little on its
 * own — a function that refused everything would pass that. What matters is
 * that the SAME call succeeds through `search_chunks`, which is what the answer
 * path would have used and what every RLS policy in the database permits.
 *
 * So this suite runs both, on the same project ids, and asserts they DISAGREE.
 * If they ever agree, either the wrapper stopped adding anything or the corpus
 * stopped having two clients in it, and both are worth failing over.
 *
 * Read-only. It searches; it writes nothing.
 */

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const URL_ = process.env.DIRECT_URL;
if (!URL_) { console.error("DIRECT_URL is not set — this suite needs the live schema."); process.exit(1); }

const c = new pg.Client({ connectionString: URL_ });
await c.connect();
const { rows: [me] } = await c.query(
  `select m.user_id from org_members m order by role_rank(m.role) desc limit 1`);

await c.query("begin");
await c.query("set local role authenticated");
await c.query("select set_config($1,$2,true)",
  ["request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);

const { rows: projects } = await c.query(
  `select p.id, p.name, p.client_id, cl.name as client
     from projects p left join clients cl on cl.id = p.client_id
    order by cl.name, p.name`);

console.log("\nKarant — cross-client search isolation\n");
for (const p of projects) {
  console.log(`  ${String(p.name).slice(0, 24).padEnd(26)} client: ${p.client}`);
}
console.log("");

/** Two projects belonging to DIFFERENT clients, and two sharing one. */
const byClient = new Map<string, string[]>();
for (const p of projects) {
  if (!p.client_id) continue;
  byClient.set(p.client_id, [...(byClient.get(p.client_id) ?? []), p.id]);
}
const clients = [...byClient.keys()];
const sameClientPair = [...byClient.values()].find((ids) => ids.length >= 2);

/*
  ANTI-VACUITY. Every assertion below needs two clients and a client holding two
  projects. Without them this suite would print green while testing nothing.
*/
check("the corpus has at least two clients to isolate", clients.length >= 2, `${clients.length} client(s)`);
check("and a client with two projects, so cross-PROJECT can be allowed",
  Boolean(sameClientPair), sameClientPair ? `${sameClientPair.length} projects` : "none");

/*
  A token that genuinely appears under MORE THAN ONE CLIENT, discovered from the
  index rather than guessed.

  The first version searched "penalty" — English, against a Thai corpus — and
  matched nothing. The canary still passed, because `search_chunks` ALLOWING the
  call is what it asserts, but a leak demonstrated with zero rows is a leak
  nobody has actually seen. This finds a term that returns evidence from two
  clients at once, so the canary shows the blend rather than describing it.
*/
const { rows: [common] } = await c.query(`
  select w.word
    from chunks k
    join projects p on p.id = k.project_id
    cross join lateral (select unnest(string_to_array(k.text_seg, ' ')) as word) w
   where length(w.word) between 4 and 18
   group by w.word having count(distinct p.client_id) > 1
   order by count(*) desc limit 1`);
const QUERY: string = common?.word ?? "penalty";
console.log(`  probe term: ${JSON.stringify(QUERY)} (appears under more than one client)
`);

/*
  The cross-client pair is chosen from PROJECTS THAT BOTH MATCH the probe term,
  not alphabetically.

  Picking the first two clients gave GIT Conf and the fixtures project — and the
  fixtures project holds one chunk, which does not contain the term. The search
  then returned 330 rows from a single client and the canary failed while
  describing the situation accurately: those two projects genuinely cannot blend
  on this query. A demonstration has to use two projects that can.
*/
const { rows: matching } = await c.query(`
  select distinct p.id, p.client_id
    from chunks k join projects p on p.id = k.project_id
   where k.fts @@ websearch_to_tsquery('simple', $1)`, [QUERY]);

let crossClientPair: string[] | null = null;
for (const a of matching) {
  const b = matching.find((x) => x.client_id !== a.client_id);
  if (b) { crossClientPair = [a.id, b.id]; break; }
}

/*
  EACH CALL GETS A SAVEPOINT.

  This suite deliberately provokes exceptions, and a raised exception aborts the
  enclosing transaction — every subsequent statement then fails with 25P02
  "current transaction is aborted". Without savepoints the first refusal would
  make the rest of the suite fail for a reason that has nothing to do with what
  it is testing, which is how a test suite ends up reporting a cascade instead
  of a result.
*/
let sp = 0;
async function tryCall(fn: "karant_search" | "search_chunks", ids: string[]) {
  const name = `sp_${sp++}`;
  await c.query(`savepoint ${name}`);
  try {
    const { rows } = await c.query(
      `select count(*) n from ${fn}($1::uuid[], $2, null, 8${fn === "karant_search" ? ", 50, 2" : ""})`,
      [ids, QUERY]);
    await c.query(`release savepoint ${name}`);
    return { ok: true as const, rows: Number(rows[0].n) };
  } catch (e) {
    await c.query(`rollback to savepoint ${name}`);
    return { ok: false as const, error: (e as Error).message };
  }
}

// --- 1. cross-client is refused ---------------------------------------------
if (crossClientPair) {
  const r = await tryCall("karant_search", crossClientPair);
  check("karant_search REFUSES two projects from different clients", !r.ok,
    r.ok ? `returned ${r.rows} row(s)` : r.error.slice(0, 76));

  /*
    --- THE CANARY -------------------------------------------------------

    The same two ids through `search_chunks`, which is what the answer path
    would otherwise call and what RLS alone permits. It must SUCCEED — that is
    the hole, and it is the entire reason 0032 exists.
  */
  const raw = await tryCall("search_chunks", crossClientPair);
  check("CANARY: search_chunks ALLOWS the same cross-client call", raw.ok,
    raw.ok ? `${raw.rows} row(s) — the hole karant_search closes` : raw.error.slice(0, 70));

  /*
    And a blend is genuinely REACHABLE, not merely permitted.

    Measured at the answer path's own limit of 8, this returns rows from one
    client only — GIT Conf holds 52 documents to the buoy project's 1, so it
    fills every slot. That is worth knowing and worth not overstating: at
    realistic limits the bigger project crowds the smaller one out, so the leak
    is unlikely rather than impossible.

    Which is exactly why the refusal cannot rest on it. `karant_search` denies
    the call on PERMISSION, not on whether this particular query happened to
    surface two clients — a rule that only bites when the ranking cooperates is
    not a rule. The wider limit here proves the mixing is real; the narrow one
    above proves it is not what you would notice first.
  */
  await c.query("savepoint sp_leak");
  const { rows: [narrow] } = await c.query(
    `select count(distinct p.client_id) clients, count(*) n
       from search_chunks($1::uuid[], $2, null, 8) s
       join projects p on p.id = s.project_id`, [crossClientPair, QUERY]);
  const { rows: [wide] } = await c.query(
    `select count(distinct p.client_id) clients, count(*) n
       from search_chunks($1::uuid[], $2, null, 400, 500, 50) s
       join projects p on p.id = s.project_id`, [crossClientPair, QUERY]);
  await c.query("release savepoint sp_leak");

  check("CANARY: a cross-client blend is REACHABLE through search_chunks",
    Number(wide.clients) > 1,
    `${wide.n} row(s) spanning ${wide.clients} client(s) at a wide limit`);
  console.log(`         at the answer path's limit of 8 it returned ${narrow.n} row(s) from ` +
    `${narrow.clients} client(s) — the larger project crowds the smaller out, which is ` +
    `why the refusal rests on permission rather than on ranking`);
}

// --- 2. same-client, multiple projects, is allowed --------------------------
if (sameClientPair) {
  const r = await tryCall("karant_search", sameClientPair);
  check("karant_search ALLOWS two projects of the same client", r.ok,
    r.ok ? `${r.rows} row(s)` : r.error.slice(0, 76));
}

// --- 3. one project is the ordinary case ------------------------------------
{
  const r = await tryCall("karant_search", [projects[0].id]);
  check("a single project is allowed", r.ok, r.ok ? `${r.rows} row(s)` : r.error.slice(0, 70));
}

// --- 4. the same project twice is not two clients ---------------------------
{
  const r = await tryCall("karant_search", [projects[0].id, projects[0].id]);
  check("the same project passed twice is not mistaken for two", r.ok,
    r.ok ? "allowed" : r.error.slice(0, 76));
}

// --- 5. a project the caller cannot see -------------------------------------
{
  const ghost = "00000000-0000-0000-0000-0000000000ff";
  const r = await tryCall("karant_search", [projects[0].id, ghost]);
  check("a project that does not resolve is refused, not silently dropped", !r.ok,
    r.ok ? `returned ${r.rows} row(s) — the invisible id was DISCARDED` : r.error.slice(0, 76));
}

// --- 6. an empty request ----------------------------------------------------
{
  const r = await tryCall("karant_search", []);
  check("an empty project list is refused", !r.ok, r.ok ? "allowed" : r.error.slice(0, 60));
}

// --- 7. it did not become a way around RLS ----------------------------------
{
  const { rows } = await c.query(
    "select prosecdef from pg_proc where proname = 'karant_search'");
  check("karant_search is SECURITY INVOKER, so RLS still decides every row",
    rows[0].prosecdef === false, `prosecdef=${rows[0].prosecdef}`);

  const { rows: g } = await c.query(
    `select grantee from information_schema.routine_privileges
      where routine_name = 'karant_search' and grantee = 'PUBLIC'`);
  check("PUBLIC holds no EXECUTE on it", g.length === 0, `${g.length} PUBLIC grant(s)`);
}

await c.query("rollback");
await c.end();

if (failed) { console.log("\nProblems:"); for (const p of problems) console.log(`  · ${p}`); }
summary({ name: "search-isolation-checks", passed, failed });
