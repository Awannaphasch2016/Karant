/**
 * Station 0's paid half, exercised without paying for it.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS CAN AND CANNOT PROVE
 * ---------------------------------------------------------------------------
 *
 * It proves the REFUSAL, not the extraction. Whether a model finds the four
 * obligations in §4.2's table is a question about the model and can only be
 * answered by paying for a call; whether an invented obligation survives is a
 * question about this code, and that is the one that decides whether the
 * closing report can be believed.
 *
 * So every case here hands `validateObligations` output a model might plausibly
 * produce — including the exact failure `v2-requirements.ts` names, "the system
 * must be secure" from a request that says nothing of the kind — and asserts
 * what comes back.
 *
 * ---------------------------------------------------------------------------
 * THE DRIFT GUARD IS THE POINT OF THE LAST SECTION
 * ---------------------------------------------------------------------------
 *
 * `chain-obligations.ts` duplicates `v2-requirements.ts`'s normaliser rather
 * than importing it, because a pure module that reaches for another one is a
 * module no check script can load. Duplication that nothing watches becomes
 * two different rules with one name, so the two are run over the same corpus
 * here and any disagreement fails.
 *
 * Run: npm run chain-obligation-checks
 */
import { summary } from "./lib/summary.mjs";
import {
  validateObligations, validateQuestions, coverObligations, closingReport,
  completedLines, chainProposalSystem, MAX_OBLIGATIONS, MAX_QUESTIONS,
  type ProposedObligation,
} from "../src/lib/factory/chain-obligations.ts";
import { validateBriefRequirements } from "../src/lib/factory/v2-requirements.ts";
import { WORKFLOW_TYPES } from "../src/lib/factory/v2-model.ts";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const KNOWN = WORKFLOW_TYPES.map((w) => w.id);

/** §4's worked request, character for character. Every quote below is cut from it. */
const REQUEST =
  "Build me an accountant application that can record the history of the credit " +
  "card transaction, points and everything that Business need to use. You can have " +
  "this ABC app for the reference. After everything finish, please generate me a " +
  "good document as well. and please give an idea on how to sell and marketing " +
  "this application.";

/** §4.2's table, as a model that read the request correctly would return it. */
const FOUR: ProposedObligation[] = [
  { title: "the application", quote: "record the history of the credit card transaction, points",
    lines: ["requirement_discovery", "feature_development"] },
  { title: "the reference", quote: "You can have this ABC app for the reference",
    lines: ["requirement_discovery"] },
  { title: "the document", quote: "please generate me a good document as well",
    lines: ["documentation"] },
  { title: "the go-to-market", quote: "give an idea on how to sell and marketing",
    lines: ["sales_deal_closing"] },
];

console.log("\nstation 0 — what the request obliges, and what nobody asked\n");

/* ------------------------------------------------------------- obligations */
console.log("  an obligation is quoted from the request, or it is not an obligation\n");

const four = validateObligations(FOUR, REQUEST, KNOWN);
check("CANARY: all four of §4.2's obligations survive",
  four.obligations.length === 4 && four.dropped.length === 0,
  four.dropped.length
    ? `dropped: ${four.dropped.map((d) => d.why).join(", ")}`
    : "or every refusal below is satisfied by a validator that rejects everything");

check("the refs number the SURVIVORS",
  four.obligations.map((o) => o.ref).join(" ") === "OBL-01 OBL-02 OBL-03 OBL-04",
  four.obligations.map((o) => o.ref).join(" "));

const invented = validateObligations(
  [{ title: "security", quote: "the system must be secure", lines: ["feature_development"] }],
  REQUEST, KNOWN);
check("THE ONE THAT MATTERS: an invented obligation is refused",
  invented.obligations.length === 0 && invented.dropped[0]?.why === "not in the request",
  "v2-requirements.ts names this exact sentence as the failure the rule exists for");

check("a refusal is REPORTED, never silent",
  invented.dropped.length === 1 && invented.dropped[0].quote.length > 0,
  "the count is what tells somebody the model is inventing rather than reading");

check("a quote reflowed across lines still matches",
  validateObligations(
    [{ title: "the document", quote: "please generate me\n   a good document as well" }],
    REQUEST, KNOWN).obligations.length === 1,
  "a model reflows what it copies; whitespace is collapsed and nothing else is");

check("a quote with different case still matches",
  validateObligations(
    [{ title: "the reference", quote: "YOU CAN HAVE THIS ABC APP" }], REQUEST, KNOWN)
    .obligations.length === 1);

check("punctuation is NOT ignored",
  validateObligations(
    [{ title: "x", quote: "record, the history of the credit card" }], REQUEST, KNOWN)
    .obligations.length === 0,
  "dropping it would let a quote match text it does not appear in, and 'verbatim' would stop being true");

check("the same quote twice is dropped once",
  validateObligations([FOUR[0], FOUR[0]], REQUEST, KNOWN).obligations.length === 1);

check("an empty title is refused as hard as an empty quote",
  validateObligations(
    [{ title: "", quote: "please generate me a good document as well" }], REQUEST, KNOWN)
    .obligations.length === 0,
  "an obligation with no statement of what it obliges is not reviewable");

check(`more than ${MAX_OBLIGATIONS} are cut, and the cut is reported`,
  (() => {
    const many = Array.from({ length: MAX_OBLIGATIONS + 3 }, (_, i) => ({
      title: `o${i}`, quote: REQUEST.slice(i, 40 + i),
    }));
    const r = validateObligations(many, REQUEST, KNOWN);
    return r.obligations.length === MAX_OBLIGATIONS && r.dropped.length === 3;
  })(),
  "a truncation nobody mentions reads as 'that is all of them'");

check("a line the product does not have is dropped, the obligation is NOT",
  (() => {
    const r = validateObligations(
      [{ title: "the document", quote: "please generate me a good document as well",
         lines: ["documentation", "made_up_line"] }], REQUEST, KNOWN);
    return r.obligations.length === 1 && r.obligations[0].lines.join() === "documentation";
  })(),
  "what the model got wrong is which machine addresses it, not whether it was asked for");

/* -------------------------------------------------------- Thai, the corpus */
console.log("\n  Thai — the language every document in the corpus is written in\n");

/* guard-allow:no-thai-in-ui — a corpus fixture, not a label. */
const THAI = "สร้างระบบบัญชีที่บันทึกประวัติการทำธุรกรรมบัตรเครดิต และช่วยขายด้วย";
check("a Thai quote cut from a Thai request survives",
  validateObligations(
    /* guard-allow:no-thai-in-ui */
    [{ title: "the ledger", quote: "บันทึกประวัติการทำธุรกรรมบัตรเครดิต" }], THAI, KNOWN)
    .obligations.length === 1,
  "NFC once, never NFKC — U+0E33's decomposition would shift the match and read as invention");

check("a Thai quote NOT in the request is still refused",
  validateObligations(
    /* guard-allow:no-thai-in-ui */
    [{ title: "made up", quote: "ระบบต้องปลอดภัย" }], THAI, KNOWN).obligations.length === 0,
  "the rule does not weaken in the language the corpus is actually in");

/*
  THE TWO CHECKS BELOW EXIST BECAUSE THE ONE ABOVE COULD NOT FAIL.

  Swapping NFC for NFKC in `comparable` was canaried and this suite stayed
  green — both sides normalise identically, so a quote and a request in the SAME
  form match either way. The label said "NFC once, never NFKC" and tested
  nothing of the kind, which is the exact failure CLAUDE.md keeps naming.

  What NFKC actually changes is measured: "ทำ" is ท + U+0E33, its compatibility
  decomposition is ท + U+0E4D + U+0E32, and NFC does not recompose that. So a
  quote typed in the decomposed form is refused under NFC and ACCEPTED under
  NFKC — NFKC loosens the verbatim claim rather than breaking it.
*/
/*
  BOTH FORMS ARE WRITTEN OUT AS CODE POINTS, and not produced by calling
  `.normalize("NFKD")`. Two reasons, and the first is the guard:

    · `npm run guards` FAILS on NFKD/NFKC anywhere in the repo, and it was right
      to fail on this file. Adding an allow-marker to a guard that exists to stop
      exactly this character class would weaken it for one test's convenience.
    · A fixture built by calling the normaliser tests the runtime's Unicode
      tables as much as this code. Written out, the difference is visible to a
      reader: U+0E33 in one, U+0E4D U+0E32 in the other, and nothing else moves.
*/
/* guard-allow:no-thai-in-ui — corpus fixtures, not labels. */
const SARA_AM =
  "ระบบทำบัญชี" +
  "อัตโนมัติ";
/* The same words with U+0E33 written as its compatibility decomposition. */
const SARA_AM_DECOMPOSED =
  "ระบบทําบัญชี" +
  "อัตโนมัติ";

check("CANARY PRECONDITION: the two Unicode forms really do differ",
  SARA_AM !== SARA_AM_DECOMPOSED && SARA_AM_DECOMPOSED.normalize("NFC") !== SARA_AM,
  "and NFC does not recompose one into the other — measured, which is why the rule bites at all");

check("a quote in a DIFFERENT compatibility form is refused",
  validateObligations([{ title: "t", quote: SARA_AM_DECOMPOSED }], SARA_AM, KNOWN)
    .obligations.length === 0,
  "this is what NFKC would let through, and it is not verbatim — a false drop is visible in `dropped`, a false accept is not");

/*
  AND THIS ONE HAD THE SAME DEFECT UNTIL IT WAS CANARIED.

  Asserting the stored quote against a Thai fixture with no case and no runs of
  whitespace proves nothing: `comparable` returns that string unchanged, so
  storing the normalised form would have passed. The fixture has to be one where
  the two visibly differ, which means mixed case — hence an English quote here
  rather than a Thai one.
*/
const MIXED = "You Can Have  This ABC App";
check("CANARY PRECONDITION: the normalised form of this quote differs from it",
  MIXED.toLowerCase().replace(/\s+/g, " ") !== MIXED,
  "or the check below would pass even if the normalised form were stored");

check("what is STORED is the original characters, never the normalised form",
  validateObligations([{ title: "t", quote: MIXED }], REQUEST, KNOWN)
    .obligations[0].quote === MIXED,
  "the quote is rendered beside the request and matched against the file it came from");

/* --------------------------------------------------------------- questions */
console.log("\n  a question asserts nothing, so it is flagged rather than refused\n");

const qs = validateQuestions([
  { question: "What is the ABC app, and where can we get it?", about: "this ABC app for the reference" },
  { question: "Thai tax rules or IFRS?", about: "" },
  { question: "What does the points system do?", about: "points" },
], REQUEST);

check("all three questions are KEPT", qs.questions.length === 3 && qs.dropped.length === 0,
  "§4.4 — one ask before the chain is cheaper than discovering it at line two");

check("an anchored question carries its anchor",
  qs.questions[0].unanchored === false && qs.questions[0].about.length > 0);

check("THE ONE THAT WOULD HAVE BEEN LOST: an unanchored question survives",
  qs.questions[1].unanchored === true,
  "'Thai tax rules or IFRS?' is about what the request does NOT say — the best kind, and a verbatim rule would delete it");

check("an anchor that is not in the request is BLANKED, not shown",
  validateQuestions([{ question: "q", about: "a phrase nobody typed" }], REQUEST)
    .questions[0].about === "",
  "it would otherwise render in quotation marks beside anchors that are real");

check("...and flagged, so the interface can tell them apart",
  validateQuestions([{ question: "q", about: "a phrase nobody typed" }], REQUEST)
    .questions[0].unanchored === true);

check("an empty question is dropped", validateQuestions([{ question: "  " }], REQUEST)
  .questions.length === 0);

check("the same question twice is asked once",
  validateQuestions([{ question: "Which tax regime?" }, { question: "which  TAX regime?" }], REQUEST)
    .questions.length === 1);

check(`more than ${MAX_QUESTIONS} are cut`,
  validateQuestions(
    Array.from({ length: MAX_QUESTIONS + 2 }, (_, i) => ({ question: `q${i}` })), REQUEST)
    .questions.length === MAX_QUESTIONS,
  "a list of twelve is a form nobody fills in");

/* ---------------------------------------------------------------- coverage */
console.log("\n  what the plan misses, knowable before anything is spent\n");

const PLAN = ["requirement_discovery", "feature_development", "documentation", "sales_deal_closing"];

check("§4's plan leaves none of §4's obligations unaddressed",
  coverObligations(four.obligations, PLAN).unaddressed.length === 0,
  "the worked example is coherent, or every finding below is a validator that flags everything");

const short = coverObligations(four.obligations, ["requirement_discovery", "feature_development"]);
check("THE FINDING STATION 0 EXISTS FOR: a dropped line leaves obligations unaddressed",
  short.unaddressed.length === 2 && short.unaddressed.some((u) => u.title === "the document"),
  `${short.unaddressed.map((u) => u.title).join(" · ")} — nobody plans to produce them`);

check("an obligation naming a line NOT in the plan counts as unaddressed",
  coverObligations(
    validateObligations(
      [{ title: "the document", quote: "please generate me a good document as well",
         lines: ["documentation"] }], REQUEST, KNOWN).obligations,
    ["feature_development"]).unaddressed.length === 1,
  "naming a line is not planning it");

check("a line no obligation points at is reported SEPARATELY",
  (() => {
    const c = coverObligations(four.obligations, [...PLAN, "code_review"]);
    return c.unclaimed.join() === "code_review" && c.unaddressed.length === 0;
  })(),
  "usually the model failing to link rather than the line being wrong — a glance, not a refusal");

/* ---------------------------------------------------------- closing report */
console.log("\n  the closing report, and the word it refuses to say\n");

const report = closingReport(four.obligations, PLAN, []);
check("nothing run yet: every addressed obligation is not_started",
  report.filter((r) => r.state === "not_started").length === 4);

const half = closingReport(four.obligations, PLAN,
  ["requirement_discovery", "feature_development", "documentation"]);
check("a partly-run obligation is in_progress, not finished",
  half.find((r) => r.title === "the application")?.state === "lines_completed" &&
  half.find((r) => r.title === "the go-to-market")?.state === "not_started",
  "the application's two lines both finished; the go-to-market's has not started");

const all = closingReport(four.obligations, PLAN, PLAN);
check("everything run: the strongest state is lines_completed",
  all.every((r) => r.state === "lines_completed"),
  "NOT 'delivered' — that is a reading of the output no function can do");

check("THE VOCABULARY: no state anywhere claims delivery",
  !JSON.stringify(all).includes("delivered"),
  "CLAUDE.md's runner rule one level up — name the machine, never the outcome");

check("an obligation with a partly-run line list is in_progress",
  closingReport(four.obligations, PLAN, ["requirement_discovery"])
    .find((r) => r.title === "the application")?.state === "in_progress",
  "one of its two lines finished");

check("an unaddressed obligation stays unaddressed after everything runs",
  closingReport(
    validateObligations([{ title: "the document",
      quote: "please generate me a good document as well", lines: [] }], REQUEST, KNOWN).obligations,
    PLAN, PLAN)[0].state === "unaddressed",
  "the whole chain finishing does not make an unplanned obligation met");

/* --------------------------------------------- which lines actually finished */
console.log("\n  what has finished, read from the chain's own bookkeeping\n");

check("a chain that has not moved has finished nothing",
  completedLines(PLAN, 0).length === 0);

check("position N means the first N lines finished",
  completedLines(PLAN, 2).join() === "requirement_discovery,feature_development",
  "position is the index of the line being WORKED, so everything before it is done");

check("a finished chain has every line behind it",
  completedLines(PLAN, PLAN.length).length === PLAN.length,
  "`done` is position === plan.length");

check("a position past the end does not overrun",
  completedLines(PLAN, 99).length === PLAN.length,
  "a report must not throw on a row it did not expect");

check("a negative position is clamped, not treated as from-the-end",
  completedLines(PLAN, -3).length === 0,
  "Array.slice(0, -3) would silently drop the LAST three — the flattering direction");

check("a non-numeric position does not produce NaN behaviour",
  completedLines(PLAN, Number.NaN).length === 0,
  "jsonb and PostgREST both hand numbers back through JSON, and null is a real possibility");

check("THE COLUMN THIS DELIBERATELY DOES NOT READ",
  (() => {
    /* A chained run's `status` stays 'running' for its whole life — the walk
       writes only `current_function`. A report keyed on it would say nothing
       ever finished, on every chain, and look like a report working correctly
       on a chain that had not got far. */
    const chainedRunStatuses = ["running", "running", "running", "running"];
    const byStatus = PLAN.filter((_, i) => chainedRunStatuses[i] === "done");
    return byStatus.length === 0 && completedLines(PLAN, PLAN.length).length === 4;
  })(),
  "runs.status says 0 of 4 finished; position says 4 of 4, and position is right");

/* --------------------------------------------------------------- the brief */
console.log("\n  the brief and its validator are one unit — workflow-sdk.md §2\n");

const BRIEF = chainProposalSystem(WORKFLOW_TYPES.map((w) => ({ id: w.id, what: w.id })));

check("the brief names every line the validator accepts",
  KNOWN.every((id) => BRIEF.includes(id)),
  "a line the brief cannot name is a line the model can never propose");

check("the brief asks for exactly the three keys the route parses",
  ["obligations", "plan", "questions"].every((k) => BRIEF.includes(`"${k}"`)));

check("the brief states the verbatim rule for obligations AND for the plan",
  (BRIEF.match(/WORD FOR WORD/g) ?? []).length >= 2,
  "the plan's quote is the check §4.3 rests on, and a brief that only says it once is a brief that says it about one of them");

check("the brief permits an empty anchor, which the validator keeps",
  BRIEF.includes("leave `about` empty"),
  "a brief that demanded one would make the model invent quotes to satisfy it");

check("the brief tells the model an empty array is a real answer",
  BRIEF.includes("An empty array is a real"),
  "otherwise a request with no obligation produces four invented ones");

/* ---------------------------------------------------------- the drift guard */
console.log("\n  the duplicated normaliser has not drifted from v2-requirements.ts\n");

/* Both functions answer the same question — is this quote in this text? — and
   the corpus deliberately spans the cases where a looser or tighter normaliser
   would disagree. */
const CORPUS: { quote: string; expect: boolean; why: string }[] = [
  { quote: "please generate me a good document as well", expect: true,  why: "plain" },
  { quote: "PLEASE GENERATE ME A GOOD DOCUMENT",         expect: true,  why: "case" },
  { quote: "please  generate\n me a good document",      expect: true,  why: "whitespace" },
  { quote: "the system must be secure",                  expect: false, why: "invented" },
  { quote: "record, the history",                        expect: false, why: "punctuation" },
  { quote: "  ",                                         expect: false, why: "blank" },
];

let agree = 0;
for (const c of CORPUS) {
  const a = validateObligations([{ title: "t", quote: c.quote }], REQUEST, KNOWN)
    .obligations.length === 1;
  const b = validateBriefRequirements([{ title: "t", quote: c.quote, area: "" }], REQUEST)
    .requirements.length === 1;
  if (a === b && a === c.expect) agree++;
  else console.log(`        \x1b[31m${c.why}: chain=${a} v2=${b} expected=${c.expect}\x1b[0m`);
}
check("both verbatim rules agree on every case, and both are right",
  agree === CORPUS.length,
  `${agree}/${CORPUS.length} — they are duplicated on purpose, so nothing but this notices a change to one`);

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
console.log();
summary({ name: "chain-obligation-checks", passed, failed });
