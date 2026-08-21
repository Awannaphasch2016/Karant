/**
 * Step 1 — traced requirements and the acceptance tests derived from them.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS SUITE IS DEFENDING
 * ---------------------------------------------------------------------------
 *
 * `docs/spec/RUNNER.md` step 1 exists so the generation can be judged BEFORE an
 * execution environment is built: if the tests are not faithfully attached to
 * the clauses, a runner just produces confidently green nonsense, faster.
 *
 * The grounding itself — retrieval, verbatim quote containment, dropping a
 * requirement whose quote is not in the passages — belongs to
 * `validateRequirements` and is covered by `plan-checks`. What is new, and
 * therefore what is here, is the ATTACHMENT: a test with no requirement above
 * it breaks the chain from clause to verdict while still counting in the total.
 *
 * Run: npm run requirements-checks
 */
import pg from "pg";
import { readFileSync } from "node:fs";
import { attachTests, coverage, requirementBlock } from "../src/lib/factory/requirements.ts";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const REQS = [{ ref: "R-01" }, { ref: "R-02" }, { ref: "R-03" }];

console.log("\nAttaching a test to the clause it came from\n");

const clean = attachTests({
  proposed: [
    { forRef: "R-01", title: "Buoy position updates", steps: "Move a buoy", expected: "The map shows the new position within 60 seconds" },
    { forRef: "R-02", title: "Operator sign-in", steps: "Sign in", expected: "An audit row is written" },
  ],
  requirements: REQS,
});

check("a test naming a real requirement attaches", clean.tests.length === 2,
  clean.tests.map((t) => `${t.ref}->${t.requirementRef}`).join(", "));
check("refs number the SURVIVORS, in order",
  clean.tests[0].ref === "TC-01" && clean.tests[1].ref === "TC-02",
  "a model-supplied ref would leave a hole the matrix references and no reader can find");

/* The chain from clause to verdict is the entire product. A test that entered
   with no requirement above it would still count in every total. */
const orphan = attachTests({
  proposed: [{ forRef: "R-99", title: "Invented", expected: "Something" }],
  requirements: REQS,
});
check("a test naming a requirement that does not exist is DROPPED",
  orphan.tests.length === 0 && orphan.dropped === 1);

check("a test with no expectation is dropped",
  attachTests({ proposed: [{ forRef: "R-01", title: "x" }], requirements: REQS }).dropped === 1,
  "'the system works correctly' is what this is trying to prevent one step earlier");

check("a second test for the same requirement is dropped",
  attachTests({
    proposed: [
      { forRef: "R-01", title: "a", expected: "x" },
      { forRef: "R-01", title: "b", expected: "y" },
    ],
    requirements: REQS,
  }).dropped === 1,
  "keeping it would double-count that requirement in every total");

console.log("\nWhat has no test at all\n");

check("requirements with no test are REPORTED, not swallowed",
  clean.uncovered.join(",") === "R-03",
  "an obligation nobody proposed a way to demonstrate is the most important row on the matrix");

const cov = clean ? coverage(clean) : null;
check("coverage counts the gap", cov!.total === 3 && cov!.uncovered === 1,
  `${cov!.testable} testable · ${cov!.untestable} untestable · ${cov!.uncovered} uncovered`);

/* A requirement whose quote does not state enough to test is a finding about
   the DOCUMENT. Counting it as covered would hide exactly what a software house
   needs to raise with a client before signing. */
const vague = attachTests({
  proposed: [{ forRef: "R-01", title: "Response time", expected: "UNTESTABLE: the clause gives no threshold" }],
  requirements: [{ ref: "R-01" }],
});
check("an UNTESTABLE expectation is flagged, not silently accepted",
  vague.tests[0]?.untestable === true);
check("...and counts apart from testable coverage",
  coverage(vague).testable === 0 && coverage(vague).untestable === 1,
  "a gap in the DOCUMENT, reported as one");

check("CANARY: a normal expectation is NOT flagged untestable",
  clean.tests.every((t) => !t.untestable),
  "if everything were flagged, the check above would pass for the wrong reason");

check("the requirement block shows refs and quotes",
  requirementBlock([
    { ref: "R-01", title: "T", quote: "Q", area: "A", filename: "f", documentId: "d", chunkId: "c", page: null, citable: true },
  ]).includes("R-01") ,
  "rule 1 is only checkable if the model can see the refs");

console.log("\n0048, in the live database\n");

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
})() as Record<string, string>;

const c = new pg.Client({ connectionString: env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
try {
  const { rows: rls } = await c.query(
    `select relname, relrowsecurity, relforcerowsecurity from pg_class
      where relname in ('run_requirements','run_tests') order by relname`);
  check("both tables exist with RLS enabled AND forced",
    rls.length === 2 && rls.every((r) => r.relrowsecurity && r.relforcerowsecurity),
    rls.map((r) => r.relname).join(", "));

  const { rows: def } = await c.query(
    `select column_default, is_nullable from information_schema.columns
      where table_name='run_tests' and column_name='result'`);
  check("run_tests.result defaults to 'not_run'",
    String(def[0]?.column_default ?? "").includes("not_run"),
    `${def[0]?.column_default} — the honest state; Karant cannot run anything`);

  /* The vocabulary is shared with test_cases ON PURPOSE, so a generated suite
     and a delivered one can be read side by side the day a runner exists. */
  const vocab = async (table: string) => (await c.query(
    `select pg_get_constraintdef(oid) as def from pg_constraint
      where conrelid = $1::regclass and contype='c'
        and pg_get_constraintdef(oid) like '%not_run%'`, [`public.${table}`])).rows[0]?.def ?? "";
  const a = await vocab("run_tests");
  const b = await vocab("test_cases");
  const values = (d: string) => [...d.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]).sort().join(",");
  check("run_tests.result shares test_cases.result's vocabulary exactly",
    values(a) === values(b) && values(a).length > 0, values(a) || "(none found)");

  const { rows: cols } = await c.query(
    `select has_column_privilege('authenticated','public.run_tests','expected','update') as expected_upd,
            has_column_privilege('authenticated','public.run_tests','result','update')   as result_upd`);
  check("a test's EXPECTATION cannot be edited after it reports",
    cols[0].expected_upd === false,
    "a test whose expectation can change after it ran is not evidence of anything");
  check("...but its verdict can, so a runner has somewhere to write",
    cols[0].result_upd === true);

  const { rows: fk } = await c.query(
    `select is_nullable from information_schema.columns
      where table_name='run_tests' and column_name='requirement_id'`);
  check("a test cannot exist without a requirement", fk[0]?.is_nullable === "NO",
    "the chain clause -> requirement -> test -> verdict is the product");
} finally {
  await c.end();
}

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
console.log();
process.exit(failed ? 1 : 0);
