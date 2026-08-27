/**
 * The Software Factory's pure logic — key safety, inputs, substitution, checks.
 *
 * ---------------------------------------------------------------------------
 * WHY THESE FOUR MODULES AND NOT THE ENGINE
 * ---------------------------------------------------------------------------
 *
 * `engine.ts` opens with `import "server-only"` and calls a vendor. It cannot
 * be exercised from a script and should not be — a suite that spends money to
 * prove a string was substituted is a suite nobody runs.
 *
 * What IS here is everything a wrong answer would be expensive for: the object
 * key a filename becomes, the checks that decide whether an artifact is
 * released, and the substitution that turns a brief into a claim. All pure, so
 * they can be asked directly.
 *
 * Run: npm run gate-engine-checks
 */
import { workflowOutputKey, isSafeArtifactName, isSafeArtifactPath, isSafeFolderName, toSafeStem } from "../src/lib/factory/key.ts";
import { parseInputs } from "../src/lib/factory/inputs.ts";
import { runAssertions, requiredStringsFrom, allPassed } from "../src/lib/factory/assert.ts";
import { substitute, mediaTypeFor, isFactoryArchive, ARCHIVE_MEDIA_TYPE } from "../src/lib/factory/formats.ts";
import { bannerForRun, AI_DRAFT_BANNER, AI_DRAFT_BANNER_BUILT } from "../src/lib/ai/draft-banner.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};
const throws = (fn: () => unknown) => { try { fn(); return false; } catch { return true; } };

const ORG = "11111111-1111-1111-1111-111111111111";
const RUN = "22222222-2222-2222-2222-222222222222";

console.log("\nThe object key a filename becomes\n");

check("a plain name builds an org-scoped key",
  workflowOutputKey(ORG, RUN, "greeting.txt") === `workflow-output/${ORG}/${RUN}/greeting.txt`,
  workflowOutputKey(ORG, RUN, "greeting.txt"));

/* R2 has no row-level security. The prefix is the ONLY thing keeping one tenant
   out of another's namespace, so everything that could leave it is refused. */
for (const [label, name] of [
  ["traversal", "../../other-org/secret.txt"],
  ["a bare ..", "..txt"],
  ["a backslash", "a\\b.txt"],
  ["a leading dot", ".hidden.txt"],
  ["no extension", "greeting"],
  ["an empty name", ""], // guard-allow:no-empty-tail-separator — a fixture, not a splitter ladder
] as const) {
  check(`refuses ${label}`, throws(() => workflowOutputKey(ORG, RUN, name)), JSON.stringify(name));
}

/* REGRESSION, 2026-08-06. A real run was started with `greeting .html` — a
   space before the extension — and this accepted it, because a space is a legal
   filename character. The archive that lands in a git repo then holds a file
   nothing on a command line can name without quoting. */
check("refuses a space before the extension", throws(() => workflowOutputKey(ORG, RUN, "greeting .html")),
  '"greeting .html" — typed by a person, accepted until it was not');
check("...and any other whitespace", !isSafeArtifactName("a\tb.md") && !isSafeArtifactName("a b.md"));

/* -------------------------------------------------------------------------
   A DERIVED PATH MAY HAVE DIRECTORIES. A TYPED NAME MAY NOT.

   `refuses a forward slash` used to sit in the list above, and it was wrong in
   a way that stopped a real run: `validateBundle` accepts four segments deep
   because an application has a `css/` directory, while this refused every one
   of them. A live run died at "Refusing to build a workflow key from an unsafe
   filename: css/styles.css" — a path that was never unsafe. 2026-08-08.

   The rule is split, not weakened. The NAME rule still refuses a slash, which
   is what guards a filename a person typed; the PATH rule adds a narrow
   directory grammar and hands the last segment straight back to it.
   ------------------------------------------------------------------------- */
for (const good of ["css/styles.css", "index.html", "js/app/main.js", "src/app/components/ui/forms/Input.tsx"]) {
  check(`accepts the derived path ${good}`, isSafeArtifactPath(good)
    && workflowOutputKey(ORG, RUN, good) === `workflow-output/${ORG}/${RUN}/${good}`);
}
for (const [label, bad] of [
  ["traversal inside a path", "css/../../x.js"],
  ["a traversal tail", "css/styles.css/../../../x.html"],
  ["an absolute path", "/etc/passwd"],
  ["a hidden file in a directory", "dir/.hidden.js"],
  ["a directory with no file extension", "noext/file"],
  ["more than six segments", "a/b/c/d/e/f/g.js"],
  ["whitespace anywhere in it", "css/my file.css"],
] as const) {
  check(`refuses ${label}`, throws(() => workflowOutputKey(ORG, RUN, bad)), JSON.stringify(bad));
}
/* CANARY. If this ever passes, the two rules have been merged and a form that
   takes a filename will accept a directory. */
check("CANARY: the TYPED-name rule still refuses a slash",
  !isSafeArtifactName("css/styles.css"),
  "isSafeArtifactName guards what a person typed and must not learn about paths");

check("refuses a malformed org id", throws(() => workflowOutputKey("not-a-uuid", RUN, "a.txt")));
check("refuses a malformed run id", throws(() => workflowOutputKey(ORG, "nope", "a.txt")));

check("CANARY: the guard is not refusing everything",
  isSafeArtifactName("report-2026.md") && isSafeArtifactName("greeting.txt"),
  "if these were refused, every check above would pass for the wrong reason");

/* REGRESSION, 2026-08-06. Tightening the filename rule broke the REPACK path
   for the run that had the bad filename: `greeting .html` yielded the stem
   `greeting ` and the archive `greeting .zip`, which the new rule threw on --
   as a crash page, not a message. A derived name has to be SANITISED, because
   the input it derives from may predate the rule that now refuses it. */
check("a legacy filename yields a SAFE derived stem",
  toSafeStem("greeting .html") === "greeting", JSON.stringify(toSafeStem("greeting .html")));
check("...and the derived archive name passes the rule that broke it",
  isSafeArtifactName(toSafeStem("greeting .html") + ".zip"),
  toSafeStem("greeting .html") + ".zip");
check("a name made entirely of junk still yields something usable",
  toSafeStem("   .txt") === "output" && toSafeStem("") === "output",
  JSON.stringify(toSafeStem("   .txt")) + " / " + JSON.stringify(toSafeStem("")));
check("a Thai filename reduces to something safe, never to nothing",
  isSafeArtifactName(toSafeStem("\u0E04\u0E33.md") + ".zip"),
  toSafeStem("\u0E04\u0E33.md") + ".zip");
check("CANARY: a clean stem is left alone",
  toSafeStem("report-2026.md") === "report-2026",
  "if this mangled a good name, the checks above would pass for the wrong reason");

console.log("\nThe folder name a person typed\n");

/* VALIDATED, not sanitised — CLAUDE.md's split. Somebody is at a keyboard and
   can be told which character is wrong; repairing it silently would hand them
   a download named something they did not ask for. The same predicate runs in
   the form, in `startRun`, and as 0058's CHECK. */
for (const good of ["my-app", "csv_totals.v2", "a", "Repo-2026", "x".repeat(60)]) {
  check(`accepts ${JSON.stringify(good.slice(0, 20))}`, isSafeFolderName(good));
}
for (const [label, bad] of [
  ["a space", "my app"],
  ["a slash", "my/app"],
  ["traversal", "../etc"],
  ["a leading dot", ".hidden"],
  ["a leading dash", "-leading"],
  ["a doubled dot anywhere", "a..b"],
  ["61 characters", "x".repeat(61)],
  ["nothing at all", ""], // guard-allow:no-empty-tail-separator — a fixture, not a splitter ladder
  ["a Thai name", "คำ"],
] as const) {
  check(`refuses ${label}`, !isSafeFolderName(bad), JSON.stringify(bad.slice(0, 20)));
}
/* The archive is `<folder>.zip`, so a name this accepts must survive the rule
   that names the FILE. If the two ever disagree, a name the form accepted
   throws at pack time — with no field to attach the error to. */
check("CANARY: an accepted folder name yields an accepted archive name",
  ["my-app", "csv_totals.v2", "Repo-2026"].every((n) => isSafeArtifactName(`${n}.zip`)),
  "isSafeFolderName and isSafeArtifactName must agree about the stem");


console.log("\nThe brief a person typed\n");

const inputs = parseInputs("NAME=Ploy\n  SITE = Ban Phaeo  \nnot a pair\n=novalue\nBAD-KEY=x");
check("reads NAME=value pairs", inputs.NAME === "Ploy", JSON.stringify(inputs));
check("trims around the separator", inputs.SITE === "Ban Phaeo");
check("ignores a line that is not a pair", !("not a pair" in inputs));
check("ignores a line with no key", Object.keys(inputs).every((k) => k.length > 0));
check("ignores a key that is not an identifier", !("BAD-KEY" in inputs));

check("substitution fills a placeholder",
  substitute("Hello {NAME}", { NAME: "Ploy" }) === "Hello Ploy");
check("CANARY: an unknown placeholder is LEFT, not blanked",
  substitute("Hello {MISSING}", { NAME: "Ploy" }) === "Hello {MISSING}",
  "blanking it would hide a missing input; Validate refuses the survivor instead");

console.log("\nWhat Validate promises\n");

const required = requiredStringsFrom('output "Hello {NAME}" in .txt', { NAME: "Ploy" });
check("a quoted span becomes a required string", required.join("|") === "Hello Ploy", required.join("|"));
check("a quoted span with no value for its placeholder is DROPPED",
  requiredStringsFrom('output "Hello {NAME}"', {}).length === 0,
  "an unresolvable requirement cannot be checked, so it must not be claimed");

const good = runAssertions({ text: "Hello Ploy", required, filename: "greeting.txt" });
check("a correct artifact passes every check", allPassed(good),
  good.filter((a) => !a.ok).map((a) => a.key).join(",") || "all green");

const missing = runAssertions({ text: "Goodbye", required, filename: "greeting.txt" });
check("a missing required string fails, and names itself",
  missing.some((a) => a.key === "contains" && !a.ok),
  missing.find((a) => a.key === "contains" && !a.ok)?.actual ?? "no contains failure");

const leftover = runAssertions({ text: "Hello {NAME}", required: [], filename: "greeting.txt" });
check("an unsubstituted placeholder fails",
  leftover.some((a) => a.key === "noPlaceholder" && !a.ok),
  "the single most likely way this ships wrong, and invisible in a preview");

/* U+0E33 has a compatibility decomposition, so NFKC shifts every offset
   after it. The symptom is a highlight that drifts, which nobody reports. */
const nfkc = "คำ".normalize("NFKC"); // guard-allow:no-nfkc — produced ON PURPOSE, to prove the detector fires
check("NFKC-mangled Thai is caught by the saraAm check",
  runAssertions({ text: nfkc, required: [], filename: "a.txt" }).some((a) => a.key === "saraAm" && !a.ok),
  `NFKC produced ${nfkc.length} UTF-16 unit(s) from a 2-unit source`);

/* Measured 2026-08-06: NFKC output is ALREADY NFC-stable, so the nfc check is
   blind to this damage. Asserting that blindness keeps anyone from re-writing
   the comment that used to claim otherwise. */
check("...and the nfc check CANNOT see it, which is why saraAm exists",
  runAssertions({ text: nfkc, required: [], filename: "a.txt" }).every((a) => a.key !== "nfc" || a.ok),
  "NFC(NFKC(x)) === NFKC(x) for U+0E33");

check("CANARY: correct NFC Thai is NOT flagged",
  runAssertions({ text: "คำ", required: [], filename: "a.txt" })
    .every((a) => (a.key !== "nfc" && a.key !== "saraAm") || a.ok),
  "if this failed, the checks above would be passing on a predicate that rejects everything");

const emptyRun = runAssertions({ text: "   ", required: [], filename: "a.txt" });
check("an empty artifact fails", !allPassed(emptyRun),
  emptyRun.filter((a) => !a.ok).map((a) => a.key).join(","));

console.log("\nWhat Karant will admit to writing\n");

check(".txt, .md and .html are writable",
  Boolean(mediaTypeFor("a.txt") && mediaTypeFor("a.md") && mediaTypeFor("a.html")));
check(".docx is refused — no ZIP writer exists", mediaTypeFor("a.docx") === null);
check(".pdf is refused — pdfjs-dist is a reader", mediaTypeFor("a.pdf") === null);

/* REGRESSION, 2026-08-06. The run page offered "download the folder" whenever a
   stage-7 artifact existed, and a run that finished before the archive did has
   a stage-7 README.md — so the button promised a folder and delivered markdown.
   The question is about the TYPE, never about the stage. */
check("an archive is recognised by its media type", isFactoryArchive(ARCHIVE_MEDIA_TYPE));
check("a stage-7 README.md is NOT an archive", !isFactoryArchive("text/markdown; charset=utf-8"),
  "the exact row that produced the wrong download");
check("...and neither is an absent type", !isFactoryArchive(null) && !isFactoryArchive(undefined));

/* -------------------------------------------------------------- the banner */
/*
  WHICH BANNER AN ARCHIVE CARRIES, AND WHY IT IS NOT A CONSTANT.

  `engine.ts` gate 7 hard-coded `AI_DRAFT_BANNER` into both the README and the
  validation report — the sentence "It cannot execute code" — while gate 5 of
  the same factory runs `npm install` and `npm run build` through
  `local-build.ts`. V2's README was fixed for exactly this on 2026-08-09; the
  finding was recorded against one factory and applied to one factory.

  The selector is tested here rather than in the engine because the engine opens
  with `import "server-only"` and calls a vendor. `draft-banner.ts` imports
  nothing, which is the whole reason `bannerForRun` lives there.
*/
console.log("\nWhich banner a run's archive carries\n");

check("a run that did NOT build gets the sentence about not executing",
  bannerForRun(false) === AI_DRAFT_BANNER
  && bannerForRun(false).includes("It cannot execute code"));

check("THE ONE THAT WAS WRONG: a run that DID build does not deny it",
  !bannerForRun(true).includes("It cannot execute code"),
  "gate 5 runs npm install and npm run build in Karant's own process");

check("the built banner points at the log",
  bannerForRun(true).includes("build.log"),
  "so gate 7 must PACK build.log — a banner naming a file the archive omits fails its own check");

check("the built banner drops 'not run' and keeps the rest",
  !bannerForRun(true).includes("not run")
  && bannerForRun(true).includes("not tested")
  && bannerForRun(true).includes("not reviewed"),
  "a build WAS run, so that word is false; nothing else about the claim changed");

check("NEITHER banner claims an outcome",
  bannerForRun(true).includes("not evidence the software")
  && !/\bpassed\b|\bsucceeded\b|\bit works\b/i.test(bannerForRun(true)),
  "a run can build several times before packaging, and can be packaged at the rework ceiling with a FAILING build");

check("CANARY: the two are actually different strings",
  AI_DRAFT_BANNER !== AI_DRAFT_BANNER_BUILT,
  "or every check above is satisfied by one constant wearing two names");

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));

if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "gate-engine-checks", passed, failed });
