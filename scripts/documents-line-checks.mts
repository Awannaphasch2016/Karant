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
  ALL_LINES, ISO_PHASES, LINE_DELIVERABLE, deliverableFor, producesDocuments, requiredDocumentsFor,
} from "../src/lib/factory/line-deliverable.ts";
import {
  checkDocumentSet, phaseKey, phasePresent,
} from "../src/lib/factory/documents-check.ts";
import {
  EXECUTE_SYSTEM, EXECUTE_DOCUMENTS_SYSTEM, EXECUTE_ISO_DOCUMENTS_SYSTEM, WORKFLOW_TYPES,
} from "../src/lib/factory/v2-model.ts";
import { planNotes, orderByPhase } from "../src/lib/factory/chain-plan.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

console.log("\nthe deliverable map — which line hands over what\n");

/* Counted against the MODEL, not against a number typed here. This read
   `=== 10` and would have gone on reading it: the count is a fact about
   v2-model.ts, and a copy of it in a test is one more list to drift. */
check("every line in the model is named here; none falls through a default",
  Object.keys(LINE_DELIVERABLE).length === WORKFLOW_TYPES.length
  && ALL_LINES.length === WORKFLOW_TYPES.length
  && WORKFLOW_TYPES.every((w) => (ALL_LINES as readonly string[]).includes(w.id)),
  `${WORKFLOW_TYPES.length} line(s)`);
check("documentation hands over DOCUMENTS", deliverableFor("documentation") === "documents");
check("iso_documents hands over DOCUMENTS", deliverableFor("iso_documents") === "documents");
check("feature_development still hands over a repository",
  deliverableFor("feature_development") === "repository");
check("every OTHER line keeps today's repository behaviour, unchanged",
  ALL_LINES.filter((l) => l !== "documentation" && l !== "iso_documents")
    .every((l) => deliverableFor(l) === "repository"),
  "conservative on purpose — only the two documents lines hand over documents");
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

console.log("\ntwo documents lines — documentation and iso_documents, separated 2026-09-14\n");

/*
  `documentation` produces whatever the request asks for. `iso_documents`
  produces the nine ISO delivery documents and nothing else. Both halves are
  pinned here, because the defect this separation removes was one line quietly
  doing both jobs.
*/
check("documentation's prompt lets the REQUEST decide the set",
  EXECUTE_DOCUMENTS_SYSTEM.includes("THE DOCUMENT SET IS THE REQUEST"));
check("documentation's prompt carries no ISO assumption",
  !/ISO|tenth/.test(EXECUTE_DOCUMENTS_SYSTEM),
  "it said 'Do not add a tenth', a nine-document assumption on a line that owes no fixed set");
check("iso_documents' prompt FIXES the set at the nine phases",
  EXECUTE_ISO_DOCUMENTS_SYSTEM.includes("THE DOCUMENT SET IS FIXED")
  && ISO_PHASES.every((ph) => EXECUTE_ISO_DOCUMENTS_SYSTEM.includes(ph)),
  "every phase name, from the same list the checker reads");
check("iso_documents' prompt does NOT let the request change which nine are owed",
  !EXECUTE_ISO_DOCUMENTS_SYSTEM.includes("THE DOCUMENT SET IS THE REQUEST"));
check("both documents prompts share the loop contract BYTE FOR BYTE",
  EXECUTE_DOCUMENTS_SYSTEM.slice(EXECUTE_DOCUMENTS_SYSTEM.indexOf("THIS STATION RUNS MORE THAN ONCE"))
  === EXECUTE_ISO_DOCUMENTS_SYSTEM.slice(EXECUTE_ISO_DOCUMENTS_SYSTEM.indexOf("THIS STATION RUNS MORE THAN ONCE")),
  "derived, not restated — the rework ceiling depends on this half");
check("both documents prompts forbid returning source code",
  EXECUTE_ISO_DOCUMENTS_SYSTEM.includes("Do NOT return source code"));

check("iso_documents OWES all nine, whatever the request says",
  requiredDocumentsFor("iso_documents").length === 9);
check("documentation owes NO fixed set — the request decides",
  requiredDocumentsFor("documentation").length === 0,
  "a documentation line does not owe nine documents merely for being documentation");
check("no other line owes documents", ALL_LINES
  .filter((l) => l !== "iso_documents").every((l) => requiredDocumentsFor(l).length === 0));
check("an unknown line owes nothing", requiredDocumentsFor("not_a_line").length === 0 && requiredDocumentsFor(null).length === 0);

const isoLine = WORKFLOW_TYPES.find((w) => w.id === "iso_documents");
const docLine = WORKFLOW_TYPES.find((w) => w.id === "documentation");
check("iso_documents walks documentation's stations and stops, as chosen",
  JSON.stringify(isoLine?.uses) === JSON.stringify(docLine?.uses)
  && JSON.stringify(isoLine?.decisions) === JSON.stringify(docLine?.decisions));

console.log("\niso_documents may sit anywhere in a chain\n");

check("BEFORE requirement discovery — no note",
  planNotes(["iso_documents", "requirement_discovery", "feature_development"]).length === 0);
check("AFTER feature development — no note",
  planNotes(["requirement_discovery", "feature_development", "iso_documents"]).length === 0);
check("AFTER code review — no note",
  planNotes(["feature_development", "code_review", "iso_documents"]).length === 0);
check("a genuine step backwards ACROSS it is still reported",
  planNotes(["feature_development", "iso_documents", "requirement_discovery"])
    .some((n) => n.kind === "goes-backwards" && n.from === "feature_development" && n.to === "requirement_discovery"),
  "floating means the ladder ignores the line, not that it stops reading the lines around it");
check("fix-the-order leaves it exactly where the person put it",
  orderByPhase(["code_review", "iso_documents", "requirement_discovery"]).join() ===
    "requirement_discovery,iso_documents,code_review");
check("CANARY documentation still has a place on the ladder, and going back from it IS noted",
  planNotes(["documentation", "requirement_discovery"]).some((n) => n.kind === "goes-backwards"),
  "only iso_documents floats");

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
const caught = checkDocumentSet(VITE_SCAFFOLD, requiredDocumentsFor("iso_documents"));
check("CANARY a Vite scaffold on iso_documents is CAUGHT",
  caught.some((f) => f.id === "docset-not-documents") && caught.some((f) => f.id.startsWith("docset-missing")),
  `${caught.length} findings — the scaffold AND the nine absent documents`);

/*
  THE SAME SCAFFOLD ON `documentation`, which owes no fixed set.

  The code-file check sat below `if (requested.length === 0) return []`, so it
  only ran when a set was owed. `documentation` owed one only when its brief
  named ISO phases; with those moved away it owes none, and the check written
  for trail 1's documentation-line scaffold would have stopped running on the
  documentation line. It runs first now. Revert that move and this goes red.
*/
const onDocumentation = checkDocumentSet(VITE_SCAFFOLD, requiredDocumentsFor("documentation"));
check("CANARY the same scaffold on DOCUMENTATION is still caught, with no set owed",
  onDocumentation.length === 1 && onDocumentation[0].id === "docset-not-documents",
  `${onDocumentation.length} finding(s) — the trail-1 guard, on the line it was written for`);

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
