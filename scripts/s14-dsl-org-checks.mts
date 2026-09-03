/*
  dsl-org-checks — the organization layer of the DSL: roles, performers, and
  the RACI parties on a decision.

  WHY IT IS A SEPARATE SUITE FROM dsl-parity-checks. That suite exists to prove
  compile() still reproduces WORKFLOW_TYPES deep-equally. This one exists to
  prove the things compile() must NOT emit are nonetheless validated and
  projected. Two different contracts; a failure in either means something
  different, and one suite reporting both would blur which.

  THE RULE THIS SUITE IS REALLY ABOUT: a decision may DECLARE that it must be
  independent of a role, and compile() refuses to make that role accountable.
  A finder judging its own finding is self-assessment — filed as a defect
  elsewhere in this project against agent-declared session marks, then
  reproposed in a coordination design without anyone noticing.

  THE FIRST VERSION OF THE RULE WAS WRONG AND THE DOGFOOD CAUGHT IT. It
  inferred independence from the station graph — the performer of a station
  may not be accountable for a decision there — and refused `finding_loop`,
  where a classifier performs the interpretation and answers for it. That is
  ordinary RACI: responsible and accountable are routinely one party, and
  RACI's own rule is "exactly one accountable", not "accountable differs from
  responsible". Independence is a property of a particular judgement and is
  not derivable from adjacency, so it is declared.

  Every check is pure: no database, no vendor, no network.
*/
import assert from "node:assert/strict";
import { summary } from "./lib/summary.mjs";
import {
  line,
  compile,
  roles,
  performers,
  parties,
  delegable,
  canBeFilledBy,
  type Role,
} from "../src/lib/dsl/core.ts";
import { DSL_LINES } from "../src/lib/dsl/lines.ts";
import { OUR_LINES, FINDING_LOOP } from "../src/lib/dsl/our-loop.ts";

let pass = 0;
const ok = (note: string) => {
  pass++;
  console.log(`  ok  ${note}`);
};

/** Assert a call throws, and that the message names the reason. */
function refuses(what: string, fn: () => unknown, needle: string) {
  let msg: string | null = null;
  try {
    fn();
  } catch (e) {
    msg = e instanceof Error ? e.message : String(e);
  }
  assert.ok(msg !== null, `${what}: nothing was thrown`);
  assert.ok(msg.includes(needle), `${what}: wrong reason — ${msg}`);
  ok(what);
}

/* ── the ten shipped lines are untouched ─────────────────────────────────── */

assert.equal(roles(DSL_LINES).size, 0);
ok(`the ${DSL_LINES.length} shipped lines declare no roles yet — absent, not retro-fitted`);

{
  const before = JSON.stringify(compile(DSL_LINES));
  const withRoles = DSL_LINES.map((l) => ({
    ...l,
    roles: [{ id: "author", responsibility: "writes it" }] as readonly Role[],
  }));
  assert.equal(JSON.stringify(compile(withRoles)), before);
  ok("a line that declares roles compiles to the SAME BYTES — the parity contract holds");
}

{
  /* delegable is org-layer classification: declared, projected, NEVER emitted. */
  const before = JSON.stringify(compile(DSL_LINES));
  const withDelegable = DSL_LINES.map((l) => ({
    ...l,
    decisions: l.decisions.map((d, i) => (i === 0 ? { ...d, delegable: true } : d)),
  }));
  assert.equal(JSON.stringify(compile(withDelegable)), before);
  ok("a line that declares `delegable` compiles to the SAME BYTES — parity holds");

  const dl = line("deleg", {
    stations: ["perceive", "decide"],
    decisions: [
      { id: "auto_ok", at: "decide", delegable: true },
      { id: "must_ask", at: "decide", delegable: false },
    ],
  });
  const m = delegable([dl]);
  assert.equal(m.get("deleg.auto_ok"), true);
  assert.equal(m.get("deleg.must_ask"), false);
  assert.ok(!JSON.stringify(compile([dl])).includes("delegable"), "compile() leaked delegable");
  ok("delegable() projects declared decisions (true/false), absent stays undeclared, compile() emits none");
}

/* ── the separation rule, both directions ────────────────────────────────── */

refuses(
  "REFUSES a role that is accountable for a judgement it was declared independent of",
  () =>
    compile([
      line("selfjudge", {
        stations: ["perceive", "decide"],
        roles: [{ id: "finder", responsibility: "finds things" }],
        performers: { perceive: "finder" },
        decisions: [
          { id: "is_it_real", at: "decide", parties: { accountable: "finder", independentOf: ["finder"] } },
        ],
      }),
    ]),
  "self-assessment",
);

compile([
  line("separated", {
    stations: ["perceive", "decide"],
    roles: [
      { id: "finder", responsibility: "finds things" },
      { id: "judge", responsibility: "answers for whether a finding is real" },
    ],
    performers: { perceive: "finder" },
    decisions: [
      {
        id: "is_it_real",
        at: "decide",
        parties: { accountable: "judge", consulted: ["finder"], independentOf: ["finder"] },
      },
    ],
  }),
]);
ok("ALLOWS it once separated — finder is consulted, judge is accountable, independence holds");

/*
  THE REGRESSION THE DOGFOOD FOUND. The rule must NOT refuse a role that both
  performs a station and answers for a decision there — that is ordinary RACI
  and the first version of the rule got it wrong.
*/
compile([
  line("responsible_and_accountable", {
    stations: ["interpret"],
    roles: [{ id: "classifier", responsibility: "classifies, and answers for the classification" }],
    performers: { interpret: "classifier" },
    decisions: [{ id: "what_kind", at: "interpret", parties: { accountable: "classifier" } }],
  }),
]);
ok("ALLOWS responsible and accountable to be one party — RACI's rule is 'exactly one A', not 'A ≠ R'");

refuses(
  "REFUSES an independence requirement naming a role the line does not declare",
  () =>
    compile([
      line("ghost3", {
        stations: ["decide"],
        roles: [{ id: "a", responsibility: "x" }],
        decisions: [{ id: "d", at: "decide", parties: { accountable: "a", independentOf: ["b"] } }],
      }),
    ]),
  "requires independence",
);

/* ── references must resolve ─────────────────────────────────────────────── */

refuses(
  "REFUSES a performer role the line does not declare",
  () => compile([line("ghost", { stations: ["execute"], performers: { execute: "nobody" } })]),
  "does not declare",
);

refuses(
  "REFUSES a consulted or informed role the line does not declare",
  () =>
    compile([
      line("ghost2", {
        stations: ["decide"],
        roles: [{ id: "owner", responsibility: "owns it" }],
        decisions: [{ id: "d", at: "decide", parties: { accountable: "owner", informed: ["ops"] } }],
      }),
    ]),
  'names role "ops"',
);

refuses(
  "REFUSES a performer named for a station the line does not walk",
  () =>
    compile([
      {
        id: "offline",
        stations: ["trigger", "execute"],
        decisions: [],
        roles: [{ id: "r", responsibility: "x" }],
        performers: { verify: "r" },
      },
    ]),
  "does not walk",
);

/* ── agent equivalence ───────────────────────────────────────────────────── */

{
  const r: Role = { id: "reviewer", responsibility: "reviews the work" };
  assert.ok(canBeFilledBy(r, "agent") && canBeFilledBy(r, "person"));
  ok("AGENT EQUIVALENCE: an undeclared filledBy means BOTH — a position does not care who holds it");
}

{
  const r: Role = { id: "signatory", responsibility: "signs the contract", filledBy: ["person"] };
  assert.ok(!canBeFilledBy(r, "agent"));
  assert.ok(canBeFilledBy(r, "person"));
  ok("a role restricted to a person excludes an agent — and the restriction must be DECLARED, never inferred");
}

/* ── the projections ─────────────────────────────────────────────────────── */

{
  const l = line("proj", {
    stations: ["perceive", "decide"],
    roles: [
      { id: "worker", responsibility: "does it" },
      { id: "boss", responsibility: "answers for it" },
    ],
    performers: { perceive: "worker" },
    decisions: [{ id: "call", at: "decide", parties: { accountable: "boss", consulted: ["worker"] } }],
  });
  const emitted = JSON.stringify(compile([l])[0]);
  assert.ok(!emitted.includes("worker") && !emitted.includes("boss"), "compile() leaked a role");
  assert.equal(performers([l]).get("proj.perceive"), "worker");
  assert.equal(parties([l]).get("proj.call")?.accountable, "boss");
  assert.equal(roles([l]).get("proj")?.length, 2);
  ok("roles are ABSENT from compile() and PRESENT in all three projections");
}

{
  const l = line("bare", { stations: ["execute"], decisions: [{ id: "d", at: "execute" }] });
  assert.ok(!performers([l]).has("bare.execute"));
  assert.ok(!parties([l]).has("bare.d"));
  assert.ok(!roles([l]).has("bare"));
  ok("an absent declaration stays ABSENT — not-yet-assigned differs from assigned-to-nobody");
}

/* ── the dogfood: our own loop ───────────────────────────────────────────── */

compile(OUR_LINES);
ok("THE DOGFOOD compiles — our own coordination is expressible in the DSL");

{
  /* The separation that was inexpressible this morning, now asserted. */
  const perf = performers(OUR_LINES);
  const par = parties(OUR_LINES);
  assert.equal(perf.get("finding_loop.perceive"), "finder");
  assert.equal(perf.get("finding_loop.interpret"), "classifier");
  assert.equal(par.get("finding_loop.what_kind")?.accountable, "classifier");
  assert.deepStrictEqual([...(par.get("finding_loop.what_kind")?.consulted ?? [])], ["finder"]);
  ok("THE FINDER IS NOT THE JUDGE — finder perceives, classifier is accountable, finder is consulted");
}

{
  const sponsor = (roles(OUR_LINES).get("finding_loop") ?? []).find((r) => r.id === "sponsor");
  assert.ok(sponsor, "the sponsor role is missing");
  assert.ok(!canBeFilledBy(sponsor, "agent"));
  assert.equal(parties(OUR_LINES).get("finding_loop.what_it_means")?.accountable, "sponsor");
  ok("what the project MEANS is accountable to a role no agent may fill");
}

assert.ok(
  !DSL_LINES.some((l) => l.id === FINDING_LOOP.id),
  "our own loop leaked into DSL_LINES and would break the product's vocabulary",
);
ok("our loop is a SEPARATE export — it cannot widen the product's ten workflow types");

/* ── the canary ──────────────────────────────────────────────────────────── */

{
  let refused = false;
  try {
    compile([
      line("canary", {
        stations: ["decide"],
        roles: [{ id: "one", responsibility: "does everything" }],
        decisions: [{ id: "d", at: "decide", parties: { accountable: "one", independentOf: ["one"] } }],
      }),
    ]);
  } catch {
    refused = true;
  }
  assert.ok(refused, "the independence rule did not fire — every PASS above would be vacuous");
  ok("CANARY: driven on purpose into the independence rule and it refused");
}

summary({ name: "dsl-org-checks", passed: pass, failed: 0 });
