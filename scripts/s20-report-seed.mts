/**
 * Three chains, one per branch of the closing report — so it can be LOOKED AT.
 *
 * ---------------------------------------------------------------------------
 * WHY SEEDING IS THE ONLY WAY TO CHECK THIS
 * ---------------------------------------------------------------------------
 *
 * `s20-chain-obligation-checks` proves what `closingReport()` RETURNS. It cannot
 * prove what the page DRAWS, and the three branches here differ precisely in the
 * way that is easy to get wrong on screen:
 *
 *   1. NEVER READ        proposed_at is NULL. There is no report, and saying so
 *                        IS the report. This branch exists because an empty
 *                        obligations array otherwise reads as "nothing was
 *                        asked for" about a request nobody has looked at.
 *   2. READ, NONE FOUND  proposed_at set, obligations []. A FINDING.
 *   3. READ, FOUR FOUND  every state at once, including `unaddressed`.
 *
 * Branches 1 and 2 render from the same empty array and must not look alike.
 * That is a judgement about a screen, so a person has to see it.
 *
 * ---------------------------------------------------------------------------
 * IT PRINTS WHAT EACH PAGE SHOULD SAY
 * ---------------------------------------------------------------------------
 *
 * Below each URL it prints the states `closingReport()` computes for that row,
 * so the screen can be compared against them rather than merely admired. A
 * seed script that only inserts rows tests nothing.
 *
 * Run:      npm run report-seed
 * Clean up: npm run report-seed -- --clean
 */
import pg from "pg";
import { closingReport, completedLines, type Obligation }
  from "../src/lib/factory/chain-obligations.ts";

const DIRECT_URL = process.env.DIRECT_URL;
if (!DIRECT_URL) {
  console.error("DIRECT_URL is not set. This script needs the session pooler on 5432.");
  process.exit(1);
}

/** Every seeded chain carries this, so cleanup deletes exactly what was made. */
const MARK = "[report-seed]";
const clean = process.argv.includes("--clean");

const c = new pg.Client({ connectionString: DIRECT_URL, ssl: { rejectUnauthorized: false } });
await c.connect();

/*
  run_chains HAS NO DELETE POLICY AND NO DELETE GRANT — 0065 says so at length,
  and that is right for the product. This connects as `postgres`, which carries
  BYPASSRLS, so cleanup is possible here and nowhere else. It is the same
  privilege s11-chain-checks uses and the same reason it is confined to scripts.
*/
if (clean) {
  const runs = await c.query(
    `delete from runs where chain_id in (select id from run_chains where prompt like $1) returning id`,
    [MARK + "%"]);
  const chains = await c.query(
    `delete from run_chains where prompt like $1 returning id`, [MARK + "%"]);
  console.log(`\nremoved ${chains.rowCount} chain(s) and ${runs.rowCount} run(s)\n`);
  await c.end();
  process.exit(0);
}

/* A real project, so the page's own queries and RLS behave as they will in
   production. The newest one, which is the one somebody is likely looking at. */
const target = await c.query(
  `select p.id, p.org_id, p.client_id, p.name, o.slug
     from projects p join orgs o on o.id = p.org_id
    order by p.created_at desc limit 1`);
if (target.rowCount === 0) {
  console.error("No project exists in this database. Seed a project first.");
  await c.end();
  process.exit(1);
}
const { id: projectId, org_id: orgId, client_id: clientId, name, slug } = target.rows[0];
console.log(`\nseeding into project "${name}" (org ${slug})\n`);

/** §4's worked request, so the quotes below are genuinely cut from it. */
const REQUEST =
  "Build me an accountant application that can record the history of the credit " +
  "card transaction, points and everything that Business need to use. You can have " +
  "this ABC app for the reference. After everything finish, please generate me a " +
  "good document as well. and please give an idea on how to sell and marketing " +
  "this application.";

/*
  FOUR OBLIGATIONS PRODUCING FOUR DIFFERENT STATES, deliberately.

  `sales_deal_closing` is named by OBL-04 and left OUT of the plan, so the row
  renders `unaddressed` — the one verdict the report states without hedging, and
  the thing most worth looking at.
*/
const PLAN = ["requirement_discovery", "feature_development", "documentation"];
const OBLIGATIONS: Obligation[] = [
  { ref: "OBL-01", title: "the application",
    quote: "record the history of the credit card transaction, points",
    lines: ["requirement_discovery", "feature_development"] },
  { ref: "OBL-02", title: "the reference",
    quote: "You can have this ABC app for the reference",
    lines: ["requirement_discovery"] },
  { ref: "OBL-03", title: "the document",
    quote: "please generate me a good document as well",
    lines: ["documentation"] },
  { ref: "OBL-04", title: "the go-to-market",
    quote: "give an idea on how to sell and marketing",
    lines: ["sales_deal_closing"] },
];
const QUESTIONS = [
  { ref: "Q-01", question: "What is the ABC app, and where can we get it?",
    about: "this ABC app for the reference", unanchored: false },
  { ref: "Q-02", question: "Thai tax rules or IFRS?", about: "", unanchored: true },
];

/* Every obligation quote must really be in the request, or the seed is showing
   a state the product would never produce. Checked rather than assumed. */
const bad = OBLIGATIONS.filter((o) => !REQUEST.toLowerCase().includes(o.quote.toLowerCase()));
if (bad.length) {
  console.error(`Seed is dishonest — not in the request: ${bad.map((b) => b.ref).join(", ")}`);
  await c.end();
  process.exit(1);
}

type Seed = {
  label: string;
  prompt: string;
  proposedAt: string | null;
  obligations: Obligation[];
  questions: typeof QUESTIONS;
  plan: string[];
  position: number;
  status: string;
};

const SEEDS: Seed[] = [
  {
    label: "1 — NEVER READ (proposed_at NULL)",
    prompt: `${MARK} never read — ${REQUEST}`,
    proposedAt: null, obligations: [], questions: [],
    plan: PLAN, position: 1, status: "running",
  },
  {
    label: "2 — READ, NOTHING QUOTABLE FOUND",
    prompt: `${MARK} read, none found — please just have a look at things and tidy up`,
    proposedAt: new Date().toISOString(), obligations: [], questions: [],
    plan: ["code_review"], position: 0, status: "running",
  },
  {
    label: "3 — READ, FOUR OBLIGATIONS, EVERY STATE AT ONCE",
    prompt: `${MARK} ${REQUEST}`,
    proposedAt: new Date().toISOString(), obligations: OBLIGATIONS, questions: QUESTIONS,
    /*
      POSITION 1, AND THE 1 IS CHOSEN TO PRODUCE ALL FOUR STATES.

      At position 2 only three of the four appear — every obligation is either
      fully finished, untouched or uncovered, and `in_progress` never renders.
      At 1, requirement_discovery has finished and feature_development has not,
      so OBL-01 (which names both) is genuinely part way. A seed that cannot
      produce a state leaves that state's rendering unlooked-at.
    */
    plan: PLAN, position: 1, status: "blocked",
  },
];

for (const s of SEEDS) {
  const inserted = await c.query(
    `insert into run_chains
       (org_id, client_id, project_id, prompt, plan, plan_lines,
        obligations, questions, proposed_at, position, status)
     values ($1,$2,$3,$4,$5::jsonb,$6::text[],$7::jsonb,$8::jsonb,$9,$10,$11)
     returning id`,
    [orgId, clientId, projectId, s.prompt,
     JSON.stringify(s.plan.map((l) => ({ line: l, quote: "seeded" }))),
     s.plan, JSON.stringify(s.obligations), JSON.stringify(s.questions),
     s.proposedAt, s.position, s.status]);

  const id = inserted.rows[0].id as string;
  console.log(`\x1b[1m${s.label}\x1b[0m`);
  /* THE CANONICAL ADDRESS — CHAINS.md §14. The org-less `/chains/<id>` still
     resolves, by redirect, but a script that prints URLs for somebody to open
     should print the one they will end up at rather than the one they bounce
     off. */
  console.log(`   http://localhost:3000/factory/${slug}/chains/${id}`);

  if (!s.proposedAt) {
    console.log(`   expect: "Nobody has read this request" — NOT an empty table`);
  } else if (s.obligations.length === 0) {
    console.log(`   expect: "read, and nothing could be quoted" — a FINDING, worded differently from 1`);
  } else {
    const done = completedLines(s.plan, s.position);
    for (const o of closingReport(s.obligations, s.plan, done)) {
      console.log(`   expect: ${o.ref} ${o.title.padEnd(18)} -> \x1b[33m${o.state}\x1b[0m` +
        (o.lines.length ? `  (${o.completed.length}/${o.lines.length} lines finished)` : "  (no line covers it)"));
    }
  }
  console.log();
}

console.log("Look at all three. 1 and 2 render from the SAME empty array and must");
console.log("not look alike — that is the whole reason 0068 exists.\n");
console.log("Then: npm run report-seed -- --clean\n");

await c.end();
