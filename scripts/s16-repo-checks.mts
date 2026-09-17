/**
 * The folder a Factory V2 run hands over.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS WORTH A SUITE
 * ---------------------------------------------------------------------------
 *
 * `composeRepo` decides what a person receives, and every failure mode here is
 * silent: a dropped README looks like a model that did not write one, a
 * collision resolved by overwriting looks like a file that never existed, and a
 * "How to run" section derived from nothing looks exactly like one derived from
 * the manifest. None of it throws. All of it is pure, so it can be asked
 * directly rather than inferred from an archive.
 *
 * Run: npm run repo-checks
 */
import { composeRepo, howToRun, summariseBuildLog } from "../src/lib/factory/v2-repo.ts";
import { stationNoteName, stationNotePrefix, stationOfNote } from "../src/lib/factory/v2-model.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const NOTES = [
  { path: "docs/03-interpret.md", content: "what was asked" },
  { path: "docs/08-execute.md", content: "what was built" },
];

const base = {
  stem: "feature_development",
  brief: "build a calculator with Next.js",
  line: "feature_development",
  runId: "7450ad44-9e56-4eba-a88b-a06886fc28c0",
};

/* The folder every path now sits under, for the default-named fixture. */
const R = "feature_development/";

const pathsOf = (r: { files: { path: string }[] }) => r.files.map((f) => f.path);
const contentOf = (r: { files: { path: string; content: string }[] }, p: string) =>
  r.files.find((f) => f.path === p)?.content ?? "";

console.log("\nThe deliverables are the root\n");

/*
  THE REGRESSION THIS SUITE EXISTS FOR. Everything used to be prefixed
  `output/`, so `npm install` at the root of the archive found no manifest.
*/
const plain = composeRepo({
  ...base,
  deliverables: [
    { path: "package.json", content: '{"scripts":{"dev":"next dev","build":"next build"}}' },
    { path: "app/page.tsx", content: "export default function Page() {}" },
  ],
  notes: NOTES,
});

/* ONE top-level folder, named by the person or by the line. A ZIP whose
   members sit at the top level scatters fourteen files into whatever directory
   somebody happened to be in, and undoing that is their first job.

   This is NOT the `output/` level that was removed. That one sat INSIDE the
   repository, between its root and its source, so `npm install` at the root
   found no manifest. Here `package.json` is directly at the repo root — the
   root is simply called something. */
check("everything is inside ONE top-level folder",
  pathsOf(plain).every((p) => p.startsWith(R)),
  pathsOf(plain).join(" · "));
check("package.json is at the REPO root, not one level deeper",
  pathsOf(plain).includes(R + "package.json")
    && !pathsOf(plain).some((p) => p.includes("/output/")),
  "a project directory is not an extra level inside one");
check("a nested source path keeps its tree",
  pathsOf(plain).includes(R + "app/page.tsx"));
check("docs/ still holds the station notes",
  pathsOf(plain).filter((p) => p.startsWith(R + "docs/")).length === 2);
check("README.md and .gitignore are always produced",
  pathsOf(plain).includes(R + "README.md") && pathsOf(plain).includes(R + ".gitignore"));
check("README comes first, docs/ last",
  pathsOf(plain)[0] === R + "README.md" && pathsOf(plain)[1] === R + ".gitignore"
    && pathsOf(plain).at(-1)!.startsWith(R + "docs/"),
  pathsOf(plain).join(" · "));

/* A NAME THE PERSON TYPED. Every Feature Development run downloaded as the
   same `feature_development.zip`, which is indistinguishable in a downloads
   folder — where these files actually live for whoever receives them. */
const named = composeRepo({
  ...base, stem: "my-calculator",
  deliverables: [{ path: "package.json", content: "{}" }], notes: NOTES,
});
check("the chosen name IS the folder",
  pathsOf(named).every((p) => p.startsWith("my-calculator/")),
  pathsOf(named).join(" · "));
check("...and the README is titled with it",
  contentOf(named, "my-calculator/README.md").startsWith("# my-calculator"));
check("CANARY: the inventory stays RELATIVE to the README",
  contentOf(named, "my-calculator/README.md").includes("- `package.json`")
    && !contentOf(named, "my-calculator/README.md").includes("- `my-calculator/package.json`"),
  "the README is already inside the folder; a prefixed path sends a reader one level too deep");
check("nothing is renamed when nothing collides", plain.renamed.length === 0);
check("the inventory lists README.md and .gitignore too",
  contentOf(plain, R + "README.md").includes("- `README.md`")
    && contentOf(plain, R + "README.md").includes("- `.gitignore`"),
  "they are composed after the list is built, so they were missing from it");

console.log("\nHow to run, READ OFF THE FILES\n");

check("a manifest with a dev script yields npm install then npm run dev",
  contentOf(plain, R + "README.md").includes("npm install")
    && contentOf(plain, R + "README.md").includes("npm run dev"));
check("...and every script is listed with its command",
  contentOf(plain, R + "README.md").includes("`npm run build` — `next build`"));

/* A project whose manifest has `start` and no `dev` must not be told to run
   `npm run dev`. Naming a script that is not there sends somebody to a
   terminal to watch a command fail. */
const startOnly = howToRun([{ path: "package.json", content: '{"scripts":{"start":"node server.js"}}' }]);
check("a manifest with start and no dev names START",
  startOnly.includes("npm run start") && !startOnly.some((l) => l === "npm run dev"),
  startOnly.filter((l) => l.startsWith("npm")).join(" · "));

const noScripts = howToRun([{ path: "package.json", content: '{"name":"x"}' }]);
check("a manifest with NO scripts says so rather than inventing one",
  noScripts.some((l) => l.includes("declares no scripts"))
    && !noScripts.some((l) => l.startsWith("npm run ")),
  "an invented script is the most confident kind of wrong");

const broken = howToRun([{ path: "package.json", content: "{ not json" }]);
check("a manifest that does not parse is reported, not guessed at",
  broken.some((l) => l.includes("not valid JSON")));

const staticSite = howToRun([{ path: "index.html", content: "<html></html>" }]);
check("no manifest but an index.html says to open it",
  staticSite.some((l) => l.includes("index.html") && l.includes("Open")),
  staticSite.join(" "));

const nothing = howToRun([{ path: "notes.txt", content: "x" }]);
check("neither one says the files do not state it",
  nothing.some((l) => l.includes("not stated by the files themselves")),
  "silence here would read as 'there is nothing to run'");

console.log("\nCollisions keep BOTH sides\n");

const clash = composeRepo({
  ...base,
  deliverables: [
    { path: "README.md", content: "# Calculator\n\nA keypad and a history panel." },
    { path: ".gitignore", content: "coverage/\nnode_modules/\n# a comment\n" },
    { path: "package.json", content: '{"scripts":{"dev":"next dev"}}' },
  ],
  notes: NOTES,
});

const readme = contentOf(clash, R + "README.md");
check("the model's README content is KEPT, under its own heading",
  readme.includes("A keypad and a history panel.") && readme.includes("Notes written by the run"),
  "dropping it would look like a model that never wrote one");
check("...and Karant's provenance is still in the same file",
  readme.includes("Run `7450ad44-9e56-4eba-a88b-a06886fc28c0`.")
    && readme.includes("What was NOT checked"));
check("the draft banner survives a model-authored README",
  readme.includes("AI draft"),
  "the one line that must not be editable away by a model writing its own README");

const ignore = contentOf(clash, R + ".gitignore");
check(".gitignore is MERGED, not replaced",
  ignore.includes("coverage/") && ignore.includes("node_modules/") && ignore.includes(".next/"),
  "Karant's entries plus the model's extras");
check("...with no duplicate line",
  ignore.split("\n").filter((l) => l === "node_modules/").length === 1,
  "node_modules/ is in both lists");
check("...and the model's comments are dropped",
  !ignore.includes("# a comment"),
  "a comment out of context reads as Karant's opinion about a directory it never saw");

/* An ordinary collision — one neither side composes. Nothing may vanish. */
const twin = composeRepo({
  ...base,
  deliverables: [{ path: "docs/03-interpret.md", content: "the MODEL wrote this" }],
  notes: [{ path: "docs/03-interpret.md", content: "the STATION wrote this" }],
});
check("two files wanting one path both survive",
  twin.files.length === 4 && pathsOf(twin).includes(R + "docs/03-interpret-2.md"),
  pathsOf(twin).join(" · "));
check("...and the rename is REPORTED in the README",
  twin.renamed.length === 1 && contentOf(twin, R + "README.md").includes("were moved rather than dropped"),
  "a silent rename is a file somebody cannot find");

console.log("\nCanaries\n");

check("CANARY: a repo with no deliverables still composes",
  composeRepo({ ...base, deliverables: [], notes: NOTES }).files.length === 4,
  "README + .gitignore + two notes");
check("CANARY: an empty brief does not produce an empty section",
  contentOf(composeRepo({ ...base, brief: "   ", deliverables: [], notes: [] }), R + "README.md")
    .includes("no brief was recorded"));
check("CANARY: the README makes no claim the product cannot support",
  !/\b(all tests? pass|production[- ]ready|fully tested|verified working|build succeeded)\b/i
    .test(contentOf(plain, R + "README.md")),
  "the same phrases scripts/guards.mjs refuses in src/");

console.log("\nWhat the folder says about itself once Karant can build\n");

/*
  ---------------------------------------------------------------------------
  THE CONTRADICTION THAT SHIPPED
  ---------------------------------------------------------------------------

  Run `14cf1399`, 2026-08-09: the archive's ROOT held `build.log` — `npm
  install`, `next build`, `Compiled successfully`, `[karant] build exited 0` —
  beside a README carrying "Nothing here was installed, built, started or
  exercised, by Karant or by anybody else" and a banner reading "It cannot
  execute code".

  The banner had not drifted. `ai-draft-banner-verbatim` compared CLAUDE.md
  against the constant and they matched, because the PRODUCT had changed and
  both were wrong together. That is the failure a verbatim check cannot see,
  and it is why this section asks about the archive rather than the string.
*/
const PASSED_LOG = [
  "[karant] 9 file(s) written to a temporary directory",
  "$ npm install --no-audit --no-fund --ignore-scripts",
  "added 106 packages",
  "$ npm run build",
  "Compiled successfully",
  "",
  "[karant] build exited 0",
].join("\n");
const FAILED_LOG = [
  "$ npm run build",
  "Module not found: Can't resolve '@/components/Calculator'",
  "",
  "[karant] build exited 1",
].join("\n");

const withBuild = (log: string) => composeRepo({
  ...base,
  deliverables: [
    { path: "package.json", content: '{"scripts":{"build":"next build"}}' },
    { path: "app/page.tsx", content: "export default function Page() {}" },
    { path: "build.log", content: log },
  ],
  notes: NOTES,
  build: summariseBuildLog(log),
});
const builtRepo = withBuild(PASSED_LOG);
const builtReadme = contentOf(builtRepo, R + "README.md");
const plainReadme = contentOf(plain, R + "README.md");

check("a run that BUILT does not claim Karant cannot execute code",
  !builtReadme.includes("It cannot execute code"),
  "`build.log` was in the same folder as that sentence");
check("...and it does not claim nothing was built",
  !builtReadme.includes("Nothing here was installed, built"));
check("...it says a build was run, and points at the log",
  builtReadme.includes("Karant ran a build for this")
    && builtReadme.includes("build.log"));
check("...and it still refuses to call that evidence of correctness",
  /not evidence the software is correct/.test(builtReadme)
    && /Nobody has used this/.test(builtReadme));
check("...and says plainly that no test suite was run",
  /No test suite\s+was written or run/.test(builtReadme.replace(/\n/g, " "))
    || /no test suite exists/.test(builtReadme));

check("CANARY: a run with NO build keeps the original banner, untouched",
  plainReadme.includes("It cannot execute code")
    && plainReadme.includes("Nothing here was installed, built"),
  "the change must not weaken the honest case, which is all of production");

const failedReadme = contentOf(withBuild(FAILED_LOG), R + "README.md");
check("a build that FAILED is reported as failed, with its exit code",
  failedReadme.includes("did NOT succeed") && failedReadme.includes("exit code 1"));
check("...and it is not described as though nothing ran",
  !failedReadme.includes("Nothing here was installed, built"),
  "something did run — it just did not work");
check("...nor as though it built",
  !/exited 0/.test(failedReadme));

console.log("\nReading the log rather than trusting a claim\n");

check("`build exited 0` reads as passed", summariseBuildLog(PASSED_LOG).state === "passed");
check("`build exited 1` reads as failed", summariseBuildLog(FAILED_LOG).state === "failed");
check("an install failure names the install phase",
  summariseBuildLog("[karant] install failed with exit 254; nothing further was run.").phase === "install");
check("no build script is `skipped`, NOT passed",
  summariseBuildLog("[karant] no build script declared, so nothing was built.").state === "skipped",
  "a job that ran nothing is the worst thing to report as green");
check("CANARY: an unreadable log claims nothing",
  summariseBuildLog("some output nobody recognises").state === "skipped",
  "the honest default is the one that claims least");

console.log("\nEvery generated .md says who wrote it\n");

const notesRepo = composeRepo({
  ...base,
  deliverables: [{ path: "index.html", content: "<h1>hi</h1>" }],
  notes: [
    { path: "docs/03-interpret.md", content: "what a model made of the request" },
    { path: "docs/06-decide.md", content: "what a PERSON decided", correctedAt: "2026-08-09" },
  ],
});
const modelNote = contentOf(notesRepo, R + "docs/03-interpret.md");
const humanNote = contentOf(notesRepo, R + "docs/06-decide.md");

check("a model-written station note carries the AI-draft banner",
  modelNote.includes("AI draft") && modelNote.includes("what a model made of the request"),
  "eight analyses used to leave the building as unlabelled prose");
check("CANARY: a note a PERSON wrote is NOT labelled an AI draft",
  !humanNote.includes("AI draft"),
  "misattributing a human decision to a model, at the moment they took responsibility");
check("...it says a person wrote it, and when",
  humanNote.includes("Written by a person") && humanNote.includes("2026-08-09"));
check("...and the person's own words survive intact",
  humanNote.includes("what a PERSON decided"));
check("the header is a blockquote, so it cannot read as the note's own text",
  modelNote.startsWith("> ") && humanNote.startsWith("> "));

/*
  THE SAME CONTRADICTION, ONE DIRECTORY DOWN.

  The first version always used AI_DRAFT_BANNER here, which put "It cannot
  execute code" into `docs/03-interpret.md` inside an archive whose root held a
  `build.log`. It is the more dangerous copy of the two, because nobody
  re-reads a file whose README they have already accepted.
*/
const builtNote = contentOf(builtRepo, R + "docs/03-interpret.md");
check("a station note in a BUILT archive does not deny that Karant can execute",
  !builtNote.includes("It cannot execute code"),
  "one archive, one true sentence about itself, in every file Karant wrote");
check("...it carries the built banner instead",
  builtNote.includes("Karant ran a build for this"));
check("CANARY: a station note in an UNBUILT archive still carries the original",
  contentOf(plain, R + "docs/03-interpret.md").includes("It cannot execute code"));

/*
  =============================================================================
  THE NOTE NAMING RULE, ROUND-TRIPPED — 2026-09-14
  =============================================================================

  `runs/note-url.ts` looked a station's note up with a LIKE pattern it built
  inline from the raw number. `stationNoteName` writes `station-02-interpret.md`
  — ZERO-PADDED. So the lookup matched nothing for stations 1 to 9 and matched
  correctly for 10 and 11: eight of eleven stations answered "no note is stored"
  about a note sitting in R2, while the two that worked made the code look right.

  Reported as "I click Download this note (.md) but nothing happened". It also
  broke the 403 re-sign that recovers a link older than fifteen minutes, which
  is the failure that would have been blamed on R2.

  A writer and a reader that disagree about a name is not something either can
  notice alone, so the check holds them against each other.
*/
for (let n = 1; n <= 11; n++) {
  const name = stationNoteName(n);
  check(`station ${n}: the note name starts with the prefix the lookup searches for`,
    name.startsWith(stationNotePrefix(n)),
    `${name} vs LIKE ${stationNotePrefix(n)}%`);
  check(`station ${n}: the name reads back as the same station`,
    stationOfNote(name) === n, name);
}
/* The padding is the whole bug, so it is asserted as itself rather than only
   implied by the round trip above. */
check("CANARY: the unpadded prefix does NOT match a single-digit station's note",
  !stationNoteName(2).startsWith("station-2-"),
  "the pattern note-url.ts built inline, reproduced here so it stays broken");
check("...and the padded one does",
  stationNoteName(2).startsWith("station-02-"));

if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "repo-checks", passed, failed });
