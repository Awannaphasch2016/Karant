import pg from "pg";
import { classify, type CoverageRow, type DocTypeLabel } from "../src/lib/answer/gate.ts";
import { summary } from "./lib/summary.mjs";

/**
 * The coverage gate's refusal contract.
 *
 * The one thing this suite exists to prove is the trap S5 box 3 names: two of
 * the three refusing states report `ready = true`, so an answer path that
 * branches on the boolean answers commercial questions about a project holding
 * nothing. The last check is a CANARY that demonstrates that failure rather than
 * describing it.
 *
 * `classify()` is pure, so most of this needs no database. One live check at the
 * end confirms the real function still returns the shape the pure code expects —
 * a contract test, because the pure tests are worthless if the SQL drifts.
 */

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

/** A Thai filename, as it appears on the user's own disk. */
// guard-allow:no-thai-in-ui — corpus fixture, the filename a refusal must name
const THAI_FILE = "สัญญาจ้างทำของ.pdf";

const row = (over: Partial<CoverageRow>): CoverageRow => ({
  allowed: true, reason: "ok", message: null, missing_files: [], absent_doc_types: [],
  docs_total: 0, docs_embedded: 0, critical_total: 0, critical_embedded: 0, ...over,
});

console.log("\nKarant — coverage gate refusal contract\n");

// --- 1. the only state that proceeds ---------------------------------------
check("reason 'ok' proceeds", classify(row({ reason: "ok" })).state === "proceed");

// --- 2. the two states that report ready = true and must still refuse -------
for (const reason of ["no_documents", "no_commercial_documents_uploaded"]) {
  const v = classify(row({ reason, allowed: true, missing_files: [THAI_FILE] }));
  check(`'${reason}' refuses despite allowed = true`, v.state === "absent", v.state);
}

// --- 3. present but not indexed --------------------------------------------
{
  const v = classify(row({ reason: "commercial_documents_not_ready", allowed: false, missing_files: [THAI_FILE] }));
  check("'commercial_documents_not_ready' refuses as pending, not absent", v.state === "pending", v.state);
  check("pending does not tell the user to go and find a file they already gave us",
    v.state === "pending" && /Nothing is missing/.test(v.sentence));
}

// --- 4. fail closed ---------------------------------------------------------
{
  const v = classify(row({ reason: "some_future_reason", allowed: true }));
  check("an unrecognised reason REFUSES rather than proceeding", v.state !== "proceed", v.state);
}

// --- 5. the refusal names the file, verbatim --------------------------------
{
  const v = classify(row({ reason: "no_commercial_documents_uploaded", missing_files: [THAI_FILE] }));
  const s = v.state === "absent" ? v.sentence : "";
  check("the absent refusal names the missing file VERBATIM", s.includes(THAI_FILE),
    s.includes(THAI_FILE) ? "verbatim" : "NOT FOUND");

  /*
    The sentence is English apart from the filename. A translated filename is
    useless — the user has to match it against what is on their own disk — but
    the prose around it must be the interface language.
  */
  // guard-allow:no-thai-in-ui — Thai character class, used to assert absence
  const withoutFile = s.split(THAI_FILE).join("");
  check("the refusal prose around it carries no Thai", !/[฀-๿]/.test(withoutFile));
  check("the absent refusal says the silence is not the reason",
    /not that they are silent/.test(s));
}

// --- 6. several missing files read as a sentence, not an array --------------
{
  const v = classify(row({ reason: "no_commercial_documents_uploaded", missing_files: ["a.pdf", "b.pdf", "c.pdf"] }));
  const s = v.state === "absent" ? v.sentence : "";
  check("multiple missing files are listed readably", s.includes("a.pdf, b.pdf and c.pdf"),
    s.slice(-60));
}

/*
  --- 7. THE CANARY ---------------------------------------------------------

  Everything above shows the gate refusing. None of it shows that branching on
  the boolean would have been WRONG — and that is the actual claim box 3 makes.

  So: count how many refusing states report `allowed = true`. If the answer is
  zero, either the fixtures are wrong or the trap does not exist, and this suite
  has been asserting something vacuous.
*/
{
  const refusing = ["no_documents", "no_commercial_documents_uploaded", "commercial_documents_not_ready"];
  const wouldAnswer = refusing.filter((reason) => {
    const r = row({ reason, allowed: reason !== "commercial_documents_not_ready" });
    return r.allowed && classify(r).state !== "proceed";
  });
  check("CANARY: refusing states that a boolean branch would have ANSWERED",
    wouldAnswer.length === 2, `${wouldAnswer.length} of 3: ${wouldAnswer.join(", ")}`);
}

/*
  --- 8. A REQUIRED TYPE THAT WAS NEVER UPLOADED --------------------------

  The case S5 box 1 describes, and the one `reason` alone cannot catch:
  `reason = 'ok'` while the document the QUESTION needs is absent.
*/
{
  // guard-allow:no-thai-in-ui — fixture mirroring 0031's seeded label
  const LABELS: DocTypeLabel[] = [
    { doc_type: "contract", label_en: "Contract", label_th: "สัญญาจ้างทำของ" },
    { doc_type: "sow", label_en: "Statement of work", label_th: null },
  ];
  const okRow = row({ reason: "ok", allowed: true, absent_doc_types: ["contract", "cost_sheet", "sow"] });

  const v = classify(okRow, { requiredDocTypes: ["contract"], labels: LABELS });
  check("a required type that is absent OVERRIDES reason 'ok'", v.state === "absent", v.state);
  const s8 = v.state === "absent" ? v.sentence : "";
  check("the refusal names the missing type in Thai, verbatim", s8.includes("สัญญาจ้างทำของ"),
    s8.includes("สัญญาจ้างทำของ") ? "named" : "NOT NAMED");
  check("and in English too, so the sentence reads", s8.includes("Contract"));
  check("it says the silence is not the reason", /not that they are silent/.test(s8));

  // A type with no settled Thai name is named in English alone, not invented.
  const v2 = classify(okRow, { requiredDocTypes: ["sow"], labels: LABELS });
  const s9 = v2.state === "absent" ? v2.sentence : "";
  check("a type with no Thai label is named in English alone",
    s9.includes("Statement of work") && !/\(\s*\)/.test(s9), s9.slice(-60));

  // A question needing something the project HAS is unaffected.
  const v3 = classify(okRow, { requiredDocTypes: ["tor"], labels: LABELS });
  check("a question needing a type that is present proceeds", v3.state === "proceed", v3.state);

  /*
    THE CANARY. Without the required-type check the very same row proceeds —
    which is the bug: a penalty question would retrieve, find nothing, and
    report SILENCE about a project that never held the contract.
  */
  check("CANARY: the same row proceeds when no type is required",
    classify(okRow).state === "proceed",
    "so the required-type branch is what makes the difference");
}

// --- 9. contract test against the live function -----------------------------
const URL_ = process.env.DIRECT_URL;
if (!URL_) {
  console.log("\n  \x1b[33mSKIP\x1b[0m  live contract test — DIRECT_URL is not set");
} else {
  const c = new pg.Client({ connectionString: URL_ });
  await c.connect();
  const { rows: [me] } = await c.query(
    `select m.user_id from org_members m order by role_rank(m.role) desc limit 1`);
  await c.query("begin");
  await c.query("set local role authenticated");
  await c.query("select set_config($1,$2,true)",
    ["request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);

  const { rows: projects } = await c.query("select id, name from projects");
  check("there is a project to test the live contract against", projects.length > 0,
    `${projects.length} project(s)`);

  for (const p of projects) {
    const { rows } = await c.query("select * from coverage_gate($1, $2)", [p.id, true]);
    const live = rows[0] as CoverageRow;
    const keys = ["allowed", "reason", "missing_files", "docs_total", "critical_total"];
    const missing = keys.filter((k) => !(k in live));
    check(`live coverage_gate returns the shape classify() expects`, missing.length === 0,
      missing.length ? `missing: ${missing.join(", ")}` : Object.keys(live).length + " columns");

    const v = classify(live);
    check(`live project "${p.name.slice(0, 20)}" classifies`, Boolean(v.state),
      `reason=${live.reason} allowed=${live.allowed} -> ${v.state}`);

    /*
      BOX 1, ON REAL DATA. Ask the penalty question's requirement — a contract —
      of this project, with the labels 0031 actually seeded.
    */
    const { rows: labelRows } = await c.query(
      "select doc_type, label_en, label_th from doc_type_labels where doc_type = any($1)",
      [["contract"]]);
    const withContract = classify(live, {
      requiredDocTypes: ["contract"],
      labels: labelRows as DocTypeLabel[],
    });
    const absentHere = (live.absent_doc_types ?? []).includes("contract");
    check(`live "${p.name.slice(0, 16)}": a penalty question ${absentHere ? "REFUSES" : "proceeds"}`,
      absentHere ? withContract.state === "absent" : withContract.state !== "absent",
      withContract.state === "absent" ? withContract.sentence.slice(-72) : withContract.state);
  }
  await c.query("rollback");
  await c.end();
}

if (failed) { console.log("\nProblems:"); for (const p of problems) console.log(`  · ${p}`); }
summary({ name: "gate-checks", passed, failed });
