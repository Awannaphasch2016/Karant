import { readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import pg from "pg";
import { classify, GATE_POLICY, type CoverageRow, type DocTypeLabel } from "../src/lib/answer/gate.ts";
import en from "../src/messages/en.json" with { type: "json" };
import th from "../src/messages/th.json" with { type: "json" };
import { summary } from "./lib/summary.mjs";

/**
 * The coverage gate's refusal contract.
 *
 * Two traps, and this suite exists to prove both:
 *
 *   - `ready` — two of the three refusing states report `ready = true`, so an
 *     answer path that branches on the boolean answers commercial questions
 *     about a project holding nothing (S5 box 3)
 *   - THREE PLACES, ONE POLICY — `0017`'s `allowed`, `GATE_POLICY` in
 *     `gate.ts`, and the interface copy describing them. Until 2026-09-15 they
 *     disagreed: 0017 answered a non-commercial question on a project holding no
 *     commercial document, `classify()` refused it as absent (issue #18), and
 *     `waitingHelp.p3` promised such questions were unaffected by documents
 *     still processing, which neither layer ever did. Every suite stayed green
 *     over that, because the live probe only ever passed `p_needs_commercial =
 *     true` — the one half where the layers agreed
 *
 * `classify()` is pure, so most of this needs no database. The SQL is read
 * STATICALLY from the latest migration that defines `coverage_gate`, so the
 * parity check runs on any machine; the live contract test at the end runs
 * where `DIRECT_URL` is set, and asks the real function both questions.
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

const KINDS = [
  { needsCommercial: true, key: "commercial", label: "commercial" },
  { needsCommercial: false, key: "nonCommercial", label: "non-commercial" },
] as const;

type Policy = Record<string, { commercial: string; nonCommercial: string }>;

console.log("\nKarant — coverage gate refusal contract\n");

// --- 1. the policy, cell by cell --------------------------------------------
/*
  Each fixture carries the `allowed` 0017 returns for that cell — section 9
  proves the SQL computes exactly that — so a row here is a row the database
  can actually produce. The previous version of this suite fed `no_documents`
  an `allowed = true` that `coverage_gate()` has never returned.
*/
for (const [reason, cell] of Object.entries(GATE_POLICY)) {
  for (const k of KINDS) {
    const want = cell[k.key];
    const v = classify(row({ reason, allowed: want === "proceed" }), { needsCommercial: k.needsCommercial });
    check(`'${reason}', ${k.label} question -> ${want}`, v.state === want, v.state);
  }
}

/*
  THE TWO RULED CELLS, stated literally rather than read from the table, so that
  changing the ruling means changing a line that says what the ruling was.
  Ruled 2026-09-15: 0017 is the intended behaviour.
*/
{
  const notesOnly = row({ reason: "no_commercial_documents_uploaded", allowed: true, docs_total: 1 });
  check("#18: a non-commercial question on a project holding no commercial document PROCEEDS",
    classify(notesOnly, { needsCommercial: false }).state === "proceed",
    classify(notesOnly, { needsCommercial: false }).state);

  const indexing = row({ reason: "commercial_documents_not_ready", allowed: false, missing_files: [THAI_FILE] });
  check("commercial documents still processing hold a NON-commercial question too",
    classify(indexing, { needsCommercial: false }).state === "pending",
    classify(indexing, { needsCommercial: false }).state);
}

// --- 2. the database may still say no, and then it is no --------------------
{
  const v = classify(row({ reason: "no_commercial_documents_uploaded", allowed: false }), { needsCommercial: false });
  check("a cell the policy would search REFUSES when the database's allowed is false",
    v.state !== "proceed" && v.reason === "gate_disagrees", `${v.state} (${v.reason})`);
  const ok = classify(row({ reason: "ok", allowed: false }), { needsCommercial: false });
  check("even on reason 'ok'", ok.state !== "proceed", ok.state);
}

// --- 3. present but not indexed --------------------------------------------
{
  const commercial = classify(row({ reason: "commercial_documents_not_ready", allowed: false, missing_files: [THAI_FILE] }),
    { needsCommercial: true });
  check("'commercial_documents_not_ready' refuses as pending, not absent", commercial.state === "pending", commercial.state);
  check("pending does not tell the user to go and find a file they already gave us",
    commercial.state === "pending" && /Nothing is missing/.test(commercial.sentence));

  const other = classify(row({ reason: "commercial_documents_not_ready", allowed: false, missing_files: [THAI_FILE] }),
    { needsCommercial: false });
  const s = other.state === "pending" ? other.sentence : "";
  check("held non-commercial question: still says nothing is missing, and names the file",
    /Nothing is missing/.test(s) && s.includes(THAI_FILE));
  check("held non-commercial question: does NOT claim those documents would answer it",
    !/would answer it/.test(s), s.slice(0, 80));
}

// --- 4. fail closed ---------------------------------------------------------
for (const k of KINDS) {
  const v = classify(row({ reason: "some_future_reason", allowed: true }), { needsCommercial: k.needsCommercial });
  check(`an unrecognised reason REFUSES a ${k.label} question rather than proceeding`, v.state !== "proceed", v.state);
}

// --- 5. the refusal names the file, verbatim --------------------------------
{
  const v = classify(row({ reason: "no_commercial_documents_uploaded", allowed: false, missing_files: [THAI_FILE] }),
    { needsCommercial: true });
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
  const v = classify(row({ reason: "no_commercial_documents_uploaded", allowed: false, missing_files: ["a.pdf", "b.pdf", "c.pdf"] }),
    { needsCommercial: true });
  const s = v.state === "absent" ? v.sentence : "";
  check("multiple missing files are listed readably", s.includes("a.pdf, b.pdf and c.pdf"),
    s.slice(-60));
}

/*
  --- 7. THE CANARIES: the two wrong branches, counted ------------------------

  Everything above shows the gate deciding correctly. None of it shows that the
  obvious shortcuts would have been WRONG — and both have shipped.
*/
{
  /*
    (a) `ready`. From 0002: `critical_total = 0 or critical_embedded =
    critical_total`, per reason. Count the reasons where `ready` is true and a
    commercial question must still be refused. Zero would mean the fixtures are
    wrong or the trap does not exist, and box 3 has been asserting something
    vacuous.
  */
  const READY: Record<string, boolean> = {
    ok: true, no_documents: true, no_commercial_documents_uploaded: true, commercial_documents_not_ready: false,
  };
  const readyWouldAnswer = Object.keys(GATE_POLICY).filter((r) =>
    READY[r] && GATE_POLICY[r as keyof typeof GATE_POLICY].commercial !== "proceed");
  check("CANARY: refusing states a branch on `ready` would have ANSWERED",
    readyWouldAnswer.length === 2, `${readyWouldAnswer.length}: ${readyWouldAnswer.join(", ")}`);

  /*
    (b) `reason === 'ok'`, which is what `classify()` did until 2026-09-15.
    Count the cells it would have refused that the policy answers. That count is
    issue #18.
  */
  const okOnlyWouldRefuse = Object.entries(GATE_POLICY).flatMap(([r, cell]) =>
    KINDS.filter((k) => r !== "ok" && cell[k.key] === "proceed").map((k) => `${r} (${k.label})`));
  check("CANARY: cells a branch on `reason === 'ok'` would have REFUSED",
    okOnlyWouldRefuse.length === 1, `${okOnlyWouldRefuse.length}: ${okOnlyWouldRefuse.join(", ")}`);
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

  const v = classify(okRow, { needsCommercial: true, requiredDocTypes: ["contract"], labels: LABELS });
  check("a required type that is absent OVERRIDES reason 'ok'", v.state === "absent", v.state);
  const s8 = v.state === "absent" ? v.sentence : "";
  check("the refusal names the missing type in Thai, verbatim", s8.includes("สัญญาจ้างทำของ"),
    s8.includes("สัญญาจ้างทำของ") ? "named" : "NOT NAMED");
  check("and in English too, so the sentence reads", s8.includes("Contract"));
  check("it says the silence is not the reason", /not that they are silent/.test(s8));

  // A type with no settled Thai name is named in English alone, not invented.
  const v2 = classify(okRow, { needsCommercial: true, requiredDocTypes: ["sow"], labels: LABELS });
  const s9 = v2.state === "absent" ? v2.sentence : "";
  check("a type with no Thai label is named in English alone",
    s9.includes("Statement of work") && !/\(\s*\)/.test(s9), s9.slice(-60));

  // A question needing something the project HAS is unaffected.
  const v3 = classify(okRow, { needsCommercial: true, requiredDocTypes: ["tor"], labels: LABELS });
  check("a question needing a type that is present proceeds", v3.state === "proceed", v3.state);

  /*
    THE CANARY. Without the required-type check the very same row proceeds —
    which is the bug: a penalty question would retrieve, find nothing, and
    report SILENCE about a project that never held the contract.
  */
  check("CANARY: the same row proceeds when no type is required",
    classify(okRow, { needsCommercial: false }).state === "proceed",
    "so the required-type branch is what makes the difference");
}

/*
  --- 9. THE SQL AGREES — read statically ------------------------------------

  The LAST migration to define `coverage_gate` is the definition a database that
  has run every migration executes. Its `allowed` is parsed per `when` branch
  and compared with `GATE_POLICY`, both kinds of question, both directions. An
  assignment this parser cannot read is a FAILURE, never a skip: "I could not
  tell" is exactly the state in which the two layers drifted before.
*/
const MIGRATIONS = new URL("../supabase/migrations/", import.meta.url);

/** A comment that quotes `allowed := true` is not a decision. */
const stripComments = (sql: string) => sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ");

function latestBody(fn: string): { file: string; body: string } | null {
  let found: { file: string; body: string } | null = null;
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    const sql = stripComments(readFileSync(new URL(file, MIGRATIONS), "utf8"));
    const head = new RegExp(String.raw`create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?${fn}\s*\(`, "gi");
    for (const m of sql.matchAll(head)) {
      const rest = sql.slice(m.index);
      const tag = /\$[A-Za-z_]*\$/.exec(rest);
      if (!tag) continue;
      const open = tag.index + tag[0].length;
      const close = rest.indexOf(tag[0], open);
      if (close > open) found = { file, body: rest.slice(open, close) };
    }
  }
  return found;
}

type Allowed = { commercial: boolean; nonCommercial: boolean };
const EXPR: Record<string, Allowed> = {
  "true": { commercial: true, nonCommercial: true },
  "false": { commercial: false, nonCommercial: false },
  "not p_needs_commercial": { commercial: false, nonCommercial: true },
  "p_needs_commercial": { commercial: true, nonCommercial: false },
};
const ASSIGN = /\ballowed\s*:=\s*([^;]+);/gi;

function caseSection(body: string): { start: number; end: number } | null {
  const start = body.search(/\bcase\s+c\.reason\b/i);
  const end = body.search(/\bend\s+case\b/i);
  return start < 0 || end < start ? null : { start, end };
}

function allowedByReason(body: string): { byReason: Map<string, Allowed>; unreadable: string[] } {
  const unreadable: string[] = [];
  const byReason = new Map<string, Allowed>();
  const at = caseSection(body);
  if (!at) return { byReason, unreadable: ["no `case c.reason … end case` in the body"] };

  /** undefined: no assignment. null: one this check cannot read (already reported). */
  const read = (text: string, where: string): Allowed | null | undefined => {
    const found = [...text.matchAll(ASSIGN)].map((m) => m[1].trim().replace(/\s+/g, " ").toLowerCase());
    if (!found.length) return undefined;
    if (found.length > 1) { unreadable.push(`${where}: ${found.length} assignments to allowed`); return null; }
    if (!EXPR[found[0]]) { unreadable.push(`${where}: allowed := ${found[0]}`); return null; }
    return EXPR[found[0]];
  };

  const initial = read(body.slice(0, at.start), "before the case");
  if (!initial) unreadable.push("no single readable assignment to allowed before the case");
  if (read(body.slice(at.end), "after end case") !== undefined) {
    unreadable.push("allowed is assigned after the case, so no branch can be read alone");
  }

  const section = body.slice(at.start, at.end);
  const heads = [...section.matchAll(/\bwhen\s+'([^']+)'\s+then\b/gi)];
  heads.forEach((h, i) => {
    const text = section.slice(h.index + h[0].length, i + 1 < heads.length ? heads[i + 1].index : section.length);
    const own = read(text, `when '${h[1]}'`);
    if (own === null || (own === undefined && !initial)) return;
    byReason.set(h[1], own ?? initial!);
  });
  return { byReason, unreadable };
}

function disagreements(policy: Policy, byReason: Map<string, Allowed>): string[] {
  const out: string[] = [];
  for (const [reason, cell] of Object.entries(policy)) {
    const sql = byReason.get(reason);
    if (!sql) { out.push(`${reason}: a row in GATE_POLICY, no readable branch in the SQL`); continue; }
    for (const k of KINDS) {
      if (sql[k.key] !== (cell[k.key] === "proceed")) {
        out.push(`${reason}, ${k.label}: SQL allowed=${sql[k.key]}, GATE_POLICY ${cell[k.key]}`);
      }
    }
  }
  for (const reason of byReason.keys()) {
    if (!Object.hasOwn(policy, reason)) out.push(`${reason}: a branch in the SQL, no row in GATE_POLICY`);
  }
  return out;
}

{
  const gate = latestBody("coverage_gate");
  check("the latest definition of coverage_gate is found", Boolean(gate), gate?.file ?? "NOT FOUND");

  if (gate) {
    const { byReason, unreadable } = allowedByReason(gate.body);
    check("its allowed is readable in every branch", unreadable.length === 0,
      unreadable.length ? unreadable.join(" · ") : `${byReason.size} branch(es)`);
    const drift = disagreements(GATE_POLICY, byReason);
    check(`${gate.file} and GATE_POLICY agree, both kinds of question`, drift.length === 0,
      drift.length ? drift.join(" · ") : `${Object.keys(GATE_POLICY).length} reasons × 2`);

    /*
      CANARY, BOTH DIRECTIONS. A parity check that cannot see a difference
      passes on anything. So: (a) strip every assignment inside the case from a
      copy of the SQL, and confirm something was stripped before believing the
      result; (b) put the #18 bug back into a copy of the TABLE.
    */
    const at = caseSection(gate.body)!;
    const section = gate.body.slice(at.start, at.end);
    const stripped = [...section.matchAll(ASSIGN)].length;
    const mutatedSql = gate.body.slice(0, at.start) + section.replace(ASSIGN, "") + gate.body.slice(at.end);
    const sqlCanary = disagreements(GATE_POLICY, allowedByReason(mutatedSql).byReason);
    check("CANARY: SQL with its branch assignments removed DISAGREES",
      stripped > 0 && sqlCanary.length > 0, `${stripped} assignment(s) removed -> ${sqlCanary.length} disagreement(s)`);

    const bug18: Policy = {
      ...GATE_POLICY,
      no_commercial_documents_uploaded: { commercial: "absent", nonCommercial: "absent" },
    };
    const tableCanary = disagreements(bug18, byReason);
    check("CANARY: GATE_POLICY with the #18 refusal restored DISAGREES",
      tableCanary.length === 1, tableCanary.join(" · ") || "no disagreement — the check is blind");
  }

  /*
    And the reasons themselves: every reason `check_coverage` can return has a
    row, so a fifth reason added to the SQL fails HERE, not only at runtime.
  */
  const cov = latestBody("check_coverage");
  const reasons = new Set([...(cov?.body ?? "").matchAll(/\b(?:then|else)\s+'([a-z_]+)'/g)].map((m) => m[1]));
  const unlisted = [...reasons].filter((r) => !Object.hasOwn(GATE_POLICY, r));
  const extra = Object.keys(GATE_POLICY).filter((r) => !reasons.has(r));
  check(`every reason ${cov?.file ?? "check_coverage"} returns has a GATE_POLICY row, and no more`,
    reasons.size > 0 && unlisted.length === 0 && extra.length === 0,
    `${reasons.size} reason(s)` + (unlisted.length ? ` · unlisted: ${unlisted.join(", ")}` : "") +
    (extra.length ? ` · not returned: ${extra.join(", ")}` : ""));
}

/*
  --- 10. THE COPY IS PINNED TO THE POLICY -----------------------------------

  A sentence describing what the gate does can become false without a word of
  it changing: the gate moves underneath it. `waitingHelp.p3` did exactly that.

  So each key below that states what the gate does is fingerprinted TOGETHER
  WITH `GATE_POLICY`. Change a cell and every pin fails; change a sentence and
  its pin fails. Either way someone has to re-read the English and the Thai
  against the table before pinning the new value the failure prints. There is no
  --repin flag, on purpose: a flag gets run instead of the reading.

  `workspace.q.*` (the project Overview) is not on this branch. An absent key is
  pinned AS ABSENT, so the merge that brings it fails here until its copy has
  been read against the policy — its 2026-09-15 wording described the #18
  refusal, and `noCommercial` must change.
*/
{
  const at = (src: unknown, key: string): unknown =>
    key.split(".").reduce<unknown>(
      (n, part) => (n && typeof n === "object" ? (n as Record<string, unknown>)[part] : undefined), src);
  const fingerprint = (policy: unknown, key: string, enValue: unknown, thValue: unknown) =>
    createHash("sha256").update(JSON.stringify([policy, key, enValue ?? null, thValue ?? null]))
      .digest("hex").slice(0, 12);

  /* Pinned 2026-09-15, en and th each read against the ruled table. */
  const POLICY_COPY: Record<string, string> = {
    "waitingHelp.title": "298b5cfcfa1d",
    "waitingHelp.p1": "ba8d76aae03b",
    "waitingHelp.p2": "f77299c9a8be",
    "waitingHelp.p3": "9f430c61a6a4",
    "waitingHelp.p4": "c63a1deae09d",
    "project.notReadyNote": "167434d71fec",
    "project.coverage.no_documents": "f7141babc8d9",
    "project.coverage.no_commercial_documents_uploaded": "6ac29d340e53",
    "project.coverage.commercial_documents_not_ready": "82f38abfe337",
    "project.coverage.ok": "b60794f7361a",
    "ask.waiting.noteOne": "0deea99fb09f",
    "ask.waiting.noteMany": "415c2bf6ec7e",
    "workspace.q.noDocs": "eec83b5a8753",
    "workspace.q.ok": "f5613255623c",
    "workspace.q.noCommercial": "71f6a669bb85",
    "workspace.q.notReady": "bc19e49735e9",
  };

  for (const [key, pin] of Object.entries(POLICY_COPY)) {
    const e = at(en, key), t = at(th, key);
    const now = fingerprint(GATE_POLICY, key, e, t);
    check(`copy pinned to GATE_POLICY: ${key}`, now === pin,
      now === pin
        ? (e === undefined && t === undefined ? "absent on this branch, pinned as absent" : "unchanged")
        : `pinned ${pin}, now ${now} — re-read en AND th against GATE_POLICY, then pin ${now}`);
  }

  /* CANARY: the pin sees a policy change, and it sees the sentence that shipped. */
  const flipped = { ...GATE_POLICY, commercial_documents_not_ready: { commercial: "pending", nonCommercial: "proceed" } };
  const blind = Object.keys(POLICY_COPY).filter((k) =>
    fingerprint(flipped, k, at(en, k), at(th, k)) === POLICY_COPY[k]);
  check("CANARY: flipping one policy cell breaks EVERY copy pin", blind.length === 0,
    blind.length ? `still matching: ${blind.join(", ")}` : `${Object.keys(POLICY_COPY).length} of ${Object.keys(POLICY_COPY).length} broken`);

  const shippedP3 =
    "Until they finish, commercial questions are refused rather than answered. That is deliberate: answering " +
    "from a corpus known to be incomplete is how a system reports the absence of a clause as the absence of an " +
    "obligation, which is the worst thing this product can do. Questions that do not depend on these documents " +
    "are unaffected.";
  check("CANARY: restoring the waitingHelp.p3 that shipped until 2026-09-15 breaks its pin",
    fingerprint(GATE_POLICY, "waitingHelp.p3", shippedP3, at(th, "waitingHelp.p3")) !== POLICY_COPY["waitingHelp.p3"]);
}

// --- 11. contract test against the live function, BOTH halves ----------------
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

  const exercised: string[] = [];
  for (const p of projects) {
    const name = p.name.slice(0, 20);
    let commercialRow: CoverageRow | null = null;

    for (const k of KINDS) {
      const { rows } = await c.query("select * from coverage_gate($1, $2)", [p.id, k.needsCommercial]);
      const live = rows[0] as CoverageRow;
      if (k.needsCommercial) {
        commercialRow = live;
        const keys = ["allowed", "reason", "missing_files", "docs_total", "critical_total"];
        const missing = keys.filter((key) => !(key in live));
        check(`live coverage_gate returns the shape classify() expects`, missing.length === 0,
          missing.length ? `missing: ${missing.join(", ")}` : Object.keys(live).length + " columns");
      }

      /*
        THE CHECK THAT WAS MISSING. `classify()` proceeds exactly when the real
        function says `allowed` — for this project, for this kind of question.
      */
      const v = classify(live, { needsCommercial: k.needsCommercial });
      check(`live "${name}", ${k.label}: gate.ts and coverage_gate agree`,
        (v.state === "proceed") === (live.allowed === true),
        `reason=${live.reason} allowed=${live.allowed} -> ${v.state}`);
      if (GATE_POLICY[live.reason as keyof typeof GATE_POLICY]?.commercial !==
          GATE_POLICY[live.reason as keyof typeof GATE_POLICY]?.nonCommercial && !k.needsCommercial) {
        exercised.push(name);
      }
    }

    /*
      BOX 1, ON REAL DATA. Ask the penalty question's requirement — a contract —
      of this project, with the labels 0031 actually seeded — classified against
      the row the gate returned for a COMMERCIAL question.
    */
    const live = commercialRow!;
    const { rows: labelRows } = await c.query(
      "select doc_type, label_en, label_th from doc_type_labels where doc_type = any($1)",
      [["contract"]]);
    const withContract = classify(live, {
      needsCommercial: true,
      requiredDocTypes: ["contract"],
      labels: labelRows as DocTypeLabel[],
    });
    const absentHere = (live.absent_doc_types ?? []).includes("contract");
    check(`live "${name.slice(0, 16)}": a penalty question ${absentHere ? "REFUSES" : "proceeds"}`,
      absentHere ? withContract.state === "absent" : withContract.state !== "absent",
      withContract.state === "absent" ? withContract.sentence.slice(-72) : withContract.state);
  }

  /*
    Not a failure when zero — it is data — but said out loud: the agreement
    checks above only exercise the disputed cell on a project whose reason puts
    the two kinds of question on different sides.
  */
  console.log(`\n  live projects exercising a reason where the two kinds of question differ: ` +
    (exercised.length ? exercised.join(", ") : "NONE — section 9 is the only proof of that cell"));

  await c.query("rollback");
  await c.end();
}

if (failed) { console.log("\nProblems:"); for (const p of problems) console.log(`  · ${p}`); }
summary({ name: "gate-checks", passed, failed });
