/**
 * A `k-` CLASS A COMPONENT USES MUST BE A CLASS THE STYLESHEET DECLARES.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS RULE EXISTS
 * -----------------------------------------------------------------------------
 *
 * `k-input` was written by eight call sites across three files — the chain
 * request box on `/chains/new`, the clarification answers beside it, the
 * rework-laps field in admin, the send-back reason on the chain page — and
 * `globals.css` never declared it. Every one of them rendered as an UNSTYLED
 * browser default: no token border, no card background, no focus border, and a
 * placeholder in a grey chosen against a white page.
 *
 * Nothing could have caught it. A class name is a string, so `tsc` has nothing
 * to say; Tailwind does not own the `k-` prefix so it emits no warning; the
 * build is green and the page renders. It is only wrong for whoever opens it,
 * and only obviously wrong in the dark theme. Found 2026-09-14 by comparing the
 * two lists by hand, which is what this rule now does on every run.
 *
 * -----------------------------------------------------------------------------
 * WHAT IT CAN AND CANNOT SAY
 * -----------------------------------------------------------------------------
 *
 * It compares the `k-*` tokens named in `src/**` against the `.k-*` selectors
 * `globals.css` declares. Comments are stripped first, so a class NAMED in
 * prose — this file names several — is documentation and not a usage.
 *
 * It proves one thing: the class has a rule somewhere. It CANNOT say the rule
 * is right, that it is reachable, or that the element looks correct. An empty
 * finding list here is not "the styling works".
 *
 * The reverse direction is reported as a NOTE, never a failure: a declared
 * class nobody uses is dead weight, but deleting it is a judgement about
 * whether something is about to use it, and a rule that fails on dead CSS would
 * be arguing for deletions nobody asked for.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, ALL_FILES } from "../lib/files.mjs";
import { stripComments, kindOf, CODE_EXT } from "../lib/source.mjs";
import { report, isExempt } from "../lib/report.mjs";

const SHEET = "src/app/globals.css";

export function checkStyleClasses() {
  let css;
  try {
    css = readFileSync(join(ROOT, SHEET), "utf8");
  } catch {
    report("k-class-is-defined", "SKIP", `${SHEET} could not be read — nothing to compare against.`);
    return;
  }

  const declared = new Set([...css.matchAll(/\.(k-[A-Za-z0-9_-]+)/g)].map((m) => m[1]));
  if (declared.size === 0) {
    report("k-class-is-defined", "SKIP", `${SHEET} declares no k- classes — the scan found nothing to compare.`);
    return;
  }

  const hits = [];
  const used = new Set();

  for (const f of ALL_FILES) {
    if (!f.startsWith("src/")) continue;
    if (!CODE_EXT.has(f.slice(f.lastIndexOf(".")))) continue;

    let raw;
    try { raw = readFileSync(join(ROOT, f), "utf8"); } catch { continue; }
    const rawLines = raw.split("\n");
    const lines = stripComments(raw, kindOf(f)).split("\n");

    for (let i = 0; i < lines.length; i++) {
      for (const m of lines[i].matchAll(/\bk-[A-Za-z0-9_-]+/g)) {
        used.add(m[0]);
        if (declared.has(m[0])) continue;
        if (isExempt(rawLines, i, "k-class-is-defined")) continue;
        hits.push(`${f}:${i + 1}  ${m[0]}`);
      }
    }
  }

  /* Said, not failed — see the header. */
  const unused = [...declared].filter((c) => !used.has(c));
  const note = unused.length ? ` ${unused.length} declared class(es) nobody uses: ${unused.join(", ")}.` : "";

  report("k-class-is-defined", hits.length ? "FAIL" : "PASS",
    hits.length
      ? `${hits.length} use(s) of a k- class ${SHEET} does not declare. The element renders as a ` +
        `browser default: no token border, no themed background, no focus border. Nothing else can see this.`
      : `All ${used.size} k- class(es) used under src/ are declared in ${SHEET}.${note}`,
    hits);
}


/**
 * NO NATIVE `confirm()` / `alert()` / `prompt()` IN THE PRODUCT.
 *
 * Five controls asked through the browser's own dialog until 2026-09-14: stop
 * a chain, restart a pipeline, start a paid walk, stop an agent, revoke an MCP
 * connection. Three of those cannot be undone and one spends money, and the
 * browser drew all five as the same grey box with OK and Cancel on it — so
 * there was nothing in the dialog for a person to check their intent against.
 *
 * `src/components/ConfirmDialog.tsx` replaced them. This rule is what keeps
 * "all of them" true: a sixth added later would look correct in review, pass
 * every other check, and silently reintroduce the unthemed dialog.
 *
 * And it catches the cost that is easiest to forget — `confirm()` TAKES A
 * STRING, so its text never reaches `src/messages/`. A Thai reader gets an
 * English question, and `no-thai-in-ui` has nothing to say about a sentence
 * that was never in a dictionary to be translated.
 */
export function checkNativeDialogs() {
  const hits = [];
  for (const f of ALL_FILES) {
    if (!f.startsWith("src/")) continue;
    if (!CODE_EXT.has(f.slice(f.lastIndexOf(".")))) continue;

    let raw;
    try { raw = readFileSync(join(ROOT, f), "utf8"); } catch { continue; }
    const rawLines = raw.split("\n");
    const lines = stripComments(raw, kindOf(f)).split("\n");

    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/\bwindow\.(confirm|alert|prompt)\s*\(/);
      if (!m) continue;
      if (isExempt(rawLines, i, "no-native-dialog")) continue;
      hits.push(`${f}:${i + 1}  window.${m[1]}()`);
    }
  }

  report("no-native-dialog", hits.length ? "FAIL" : "PASS",
    hits.length
      ? `${hits.length} call(s) to the browser's own dialog. It cannot be themed, cannot be ` +
        `translated, and says OK for every act from "spend $2" to "abandon this chain". ` +
        `Use src/components/ConfirmDialog.tsx.`
      : "No window.confirm/alert/prompt under src/ — confirmation goes through ConfirmDialog.",
    hits);
}

/**
 * A `<table>` MUST SIT INSIDE SOMETHING THAT SCROLLS.
 *
 * A `w-full` table whose columns need more room than the viewport does not
 * shrink — it overflows. With nothing to catch it the PAGE BODY scrolls
 * sideways, which moves every other element on the screen; and the one case
 * that was worse, `admin/members`, wrapped its table in `overflow-hidden`, so
 * the columns past the fold were clipped and unreachable with nothing on screen
 * saying they existed.
 *
 * Seven tables were in that state on 2026-09-14 while six others already had
 * the wrapper — which is the argument for a rule rather than seven fixes: the
 * correct idiom was already in the codebase and being followed about half the
 * time, and nothing compared the two halves.
 *
 * WHAT IT CAN AND CANNOT SAY. It looks for a scroll class on an ancestor line
 * within the same file, above the `<table>`. It cannot prove that ancestor
 * actually wraps this table rather than a sibling, and it cannot prove the
 * table renders correctly at any width. It proves one thing: somebody thought
 * about the horizontal axis on this table. An empty finding list here is not
 * "the tables are responsive".
 */
const SCROLLS = /\boverflow-x-auto\b|\boverflow-auto\b|\bk-scroll-x\b|overflowX/;

export function checkTableOverflow() {
  const hits = [];
  for (const f of ALL_FILES) {
    if (!f.startsWith("src/")) continue;
    if (!f.endsWith(".tsx")) continue;

    let raw;
    try { raw = readFileSync(join(ROOT, f), "utf8"); } catch { continue; }
    const rawLines = raw.split("\n");
    const lines = stripComments(raw, kindOf(f)).split("\n");

    for (let i = 0; i < lines.length; i++) {
      if (!/<table\b/.test(lines[i])) continue;
      /* Twelve lines back: the wrapper is usually the line above, and a card
         plus a heading between them is the widest real gap seen here. */
      const window = lines.slice(Math.max(0, i - 12), i + 1).join("\n");
      if (SCROLLS.test(window)) continue;
      if (isExempt(rawLines, i, "table-scrolls-itself")) continue;
      hits.push(`${f}:${i + 1}`);
    }
  }

  report("table-scrolls-itself", hits.length ? "FAIL" : "PASS",
    hits.length
      ? `${hits.length} table(s) with no scroll container above them. On a narrow screen the ` +
        `page body scrolls sideways instead, which moves every other element. Wrap it in ` +
        `<div className="k-scroll-x">.`
      : "Every <table> under src/ sits inside something that scrolls horizontally.",
    hits);
}
