/**
 * A LINE THAT HANDS OVER DOCUMENTS — #87 F9, PURE.
 *
 * Trail 1 (2026-08-28): the documentation line emitted a full Vite scaffold
 * including `WorkspaceHeader.tsx` on a line whose deliverable was prose. The
 * cause was not a model wandering — `V2_BUNDLE_SYSTEM` is a CONSTANT opening
 * "a workflow that produces a REPOSITORY", and Execute was never told its line.
 *
 * These checks pin both halves of the fix: the line now chooses its prompt, and
 * what comes back is measured against what the REQUEST named.
 *
 * CANARIES at the end reproduce the trail-1 behaviour and assert it is caught,
 * because a check that has never failed is not a check.
 *
 * Run: npm run documents-line-checks
 */
import {
  ALL_LINES, ISO_PHASES, LINE_DELIVERABLE, deliverableFor, producesDocuments,
} from "../src/lib/factory/line-deliverable.ts";
import {
  checkDocumentSet, requestedIsoPhases, phaseKey, phasePresent,
} from "../src/lib/factory/documents-check.ts";
import { EXECUTE_SYSTEM, EXECUTE_DOCUMENTS_SYSTEM } from "../src/lib/factory/v2-model.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

console.log("\nthe deliverable map — which line hands over what\n");

check("all ten lines are named; none falls through a default",
  Object.keys(LINE_DELIVERABLE).length === 10 && ALL_LINES.length === 10);
check("documentation hands over DOCUMENTS", deliverableFor("documentation") === "documents");
check("feature_development still hands over a repository",
  deliverableFor("feature_development") === "repository");
check("every OTHER line keeps today's repository behaviour, unchanged",
  ALL_LINES.filter((l) => l !== "documentation").every((l) => deliverableFor(l) === "repository"),
  "conservative on purpose — only the proven-broken line moved");
check("an UNKNOWN line is repository — the behaviour before this file existed",
  deliverableFor("not_a_line") === "repository" && deliverableFor(null) === "repository");

console.log("\nthe prompt a line actually gets\n");

check("the repository prompt still says REPOSITORY", EXECUTE_SYSTEM.includes("REPOSITORY"));
check("the documents prompt does NOT tell the model to produce a repository",
  !EXECUTE_DOCUMENTS_SYSTEM.includes("produces a REPOSITORY"),
  "the exact sentence that produced the trail-1 scaffold");
check("the documents prompt says DOCUMENTS", EXECUTE_DOCUMENTS_SYSTEM.includes("produces DOCUMENTS"));
check("the documents prompt forbids returning source code",
  EXECUTE_DOCUMENTS_SYSTEM.includes("Do NOT return source code"));
check("both prompts keep the SAME return shape — validateBundle parses one thing",
  EXECUTE_SYSTEM.includes('"entry": string') && EXECUTE_DOCUMENTS_SYSTEM.includes('"entry": string'));
check("both prompts keep the loop contract, so the rework ceiling still applies",
  EXECUTE_SYSTEM.includes("THIS STATION RUNS MORE THAN ONCE")
  && EXECUTE_DOCUMENTS_SYSTEM.includes("THIS STATION RUNS MORE THAN ONCE"));
check("both prompts keep the no-overclaim rule",
  /Never write that something/.test(EXECUTE_SYSTEM) && /Never write that something/.test(EXECUTE_DOCUMENTS_SYSTEM));

console.log("\nthe nine phases, and matching files to them\n");

check("there are nine phases", ISO_PHASES.length === 9);
check("phaseKey strips the ordinal and the generic words",
  JSON.stringify(phaseKey("7. Software Architectural and Detailed Design")) === JSON.stringify(["architectural", "design"]));
check("Planning and Closure do not collide once 'project' is stripped",
  JSON.stringify(phaseKey("1. Project Planning")) === JSON.stringify(["planning"])
  && JSON.stringify(phaseKey("5. Project Closure")) === JSON.stringify(["closure"]));
check("a plausible filename matches its phase",
  phasePresent("5. Project Closure", [{ path: "docs/05-project-closure.md" }]));
check("a DIFFERENT phase's file does not match",
  !phasePresent("5. Project Closure", [{ path: "docs/01-project-planning.md" }]));
check("matching survives a different naming convention",
  phasePresent("7. Software Architectural and Detailed Design",
    [{ path: "Software Architectural and Detailed Design.md" }]));

/*
  THE CASE THAT DISCRIMINATES `every` FROM `some`, and the reason it is here:
  the first version of this suite tested "Closure vs Planning", which share NO
  distinctive words — so a loose any-word matcher passed it and the canary that
  was supposed to catch loosening went green against the bug. A check that
  cannot fail is not a check. "Integration and Tests" has TWO distinctive words,
  and a file carrying only one must NOT count as the document.
*/
check("a PARTIAL word match is not a document — 'integration' alone is not 'integration and tests'",
  !phasePresent("8. Software Integration and Tests", [{ path: "docs/integration-guide.md" }]),
  "any-word matching would call this delivered");
check("the same phase DOES match when both words are present",
  phasePresent("8. Software Integration and Tests", [{ path: "docs/08-software-integration-and-tests.md" }]));

console.log("\nwhat the request named — read from the brief, never assumed\n");

const NINE_BRIEF =
  "Produce the nine ISO delivery documents, one per phase: 1. Project Planning, "
  + "2. Project Start, 3. Project Execution, 4. Project Assessment, 5. Project Closure, "
  + "6. Software Requirements Analysis, 7. Software Architectural and Detailed Design, "
  + "8. Software Integration and Tests, 9. Product Delivery.";

check("the prefill sentence yields all nine", requestedIsoPhases(NINE_BRIEF).length === 9);
check("a brief naming NONE of them owes nothing",
  requestedIsoPhases("Fix the login bug on staging.").length === 0,
  "a documentation line does not owe nine documents merely for being documentation");
check("a brief naming SOME owes only those",
  requestedIsoPhases("I want 2. Project Start and 5. Project Closure only.").length === 2);
check("an empty brief owes nothing", requestedIsoPhases("").length === 0 && requestedIsoPhases(null).length === 0);

console.log("\nchecking the handover\n");

const nineFiles = ISO_PHASES.map((p) => ({ path: `docs/${p.replace(/[^A-Za-z0-9]+/g, "-")}.md` }));

check("nine requested, nine delivered -> no findings",
  checkDocumentSet(nineFiles, [...ISO_PHASES]).length === 0,
  "an empty finding list is not a verdict — it is no defect FOUND");
check("nothing requested -> reports NOTHING, even with no files",
  checkDocumentSet([], []).length === 0,
  "absent and clean are different facts");
check("requested but nothing returned -> one actionable finding, not nine",
  (() => { const f = checkDocumentSet([], [...ISO_PHASES]); return f.length === 1 && f[0].id === "docset-empty"; })());

const shortBySeven = checkDocumentSet(nineFiles.slice(0, 8), [...ISO_PHASES]);
check("SHORT BY ONE is reported — the set that reads as complete",
  shortBySeven.length === 1 && shortBySeven[0].id.startsWith("docset-missing"),
  shortBySeven[0]?.message ?? "");
check("the missing finding is blocking", shortBySeven[0]?.severity === "blocking");

console.log("\nthe canaries\n");

/*
  CANARY 1 — trail 1's actual output. A documentation line that returns a Vite
  scaffold must be caught. If this ever goes green with an empty finding list,
  the check has stopped checking.
*/
const VITE_SCAFFOLD = [
  { path: "package.json" }, { path: "vite.config.ts" }, { path: "index.html" },
  { path: "src/main.tsx" }, { path: "src/components/WorkspaceHeader.tsx" },
];
const caught = checkDocumentSet(VITE_SCAFFOLD, [...ISO_PHASES]);
check("CANARY a Vite scaffold on a documents line is CAUGHT",
  caught.some((f) => f.id === "docset-not-documents") && caught.some((f) => f.id.startsWith("docset-missing")),
  `${caught.length} findings — the scaffold AND the nine absent documents`);

/*
  CANARY 2 — the pre-fix prompt. Before this change every line got
  EXECUTE_SYSTEM. Assert that prompt would have told a documentation line to
  build a repository, which is what it did.
*/
check("CANARY the pre-fix prompt tells a documents line to build a repository",
  EXECUTE_SYSTEM.includes("produces a REPOSITORY"),
  "reproduced: the sentence Execute received on the documentation line");

/*
  CANARY 3 — a loose matcher that matched on ANY word instead of all of them
  would call Closure present when only Planning was delivered.
*/
const looseWouldPass = ["1. Project Planning", "5. Project Closure"].every((ph) =>
  norm(ph).split(" ").some((w) => "docs/01-project-planning.md".includes(w)));
const strictCatches = !phasePresent("5. Project Closure", [{ path: "docs/01-project-planning.md" }]);
function norm(s: string) { return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
check("CANARY an any-word matcher would pass a missing document; ours does not",
  looseWouldPass && strictCatches);

if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "documents-line-checks", passed, failed });
