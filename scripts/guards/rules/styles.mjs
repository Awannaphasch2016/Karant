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
 * A `k-` CLASS MAY NOT SILENTLY CANCEL A SPACING UTILITY ON THE SAME ELEMENT.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS RULE EXISTS
 * -----------------------------------------------------------------------------
 *
 * `globals.css` opens with `@import "tailwindcss"`, which puts every utility in
 * a CASCADE LAYER. Every `k-` rule after it is UNLAYERED — and an unlayered rule
 * beats a layered one whatever the specificity. So an element carrying both a
 * `k-` class that declares padding and a `px-4` gets the `k-` class's padding,
 * and the `px-4` in the markup is a lie nobody sees.
 *
 * Found 2026-09-15 from a screenshot of the project Overview: `.k-tree`
 * declared `padding: 0`, the chain list under it said `px-4 pb-1`, and every
 * step's status ran into the card's right edge. The first scan found four more
 * of the same shape already in the tree — `.k-input` under `p-2` twice,
 * `.k-modal-note` under `mt-2`, and `.k-chip` under `px-2.5 py-1` on a toggle
 * button that was meant to be a larger hit target than a label. Each looked
 * right in review, typechecked, and rendered differently from what it said.
 *
 * -----------------------------------------------------------------------------
 * WHAT IT CAN AND CANNOT SAY
 * -----------------------------------------------------------------------------
 *
 * It reads which single-class `.k-*` selectors declare `padding*` or `margin*`,
 * then looks for a `className` string (plain or template literal) that names
 * one of those classes AND a Tailwind utility on the same axis — `p-`/`px-`/…
 * against padding, `m-`/`mt-`/… against margin. It does not model responsive
 * prefixes (`sm:px-4` is layered the same way and is not caught), compound
 * selectors, or any property other than spacing. An empty finding list is not
 * "the classes compose"; it is "none of the spacing collisions it knows the
 * shape of".
 *
 * The fix is to decide who owns the spacing: drop the declaration from the
 * `k-` rule and let utilities set it, or drop the utility and let the class own
 * it — or add a modifier class declared after the base one.
 */
/** Cut every `@layer name { … }` block, braces matched, so only unlayered rules remain. */
function stripLayers(css) {
  let out = "";
  let i = 0;
  for (;;) {
    const m = /@layer\s+[A-Za-z0-9_-]+[^;{]*\{/.exec(css.slice(i));
    if (!m) return out + css.slice(i);
    const start = i + m.index;
    out += css.slice(i, start);
    let depth = 0;
    let j = start + m[0].length - 1;
    for (; j < css.length; j++) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}" && --depth === 0) break;
    }
    i = j + 1;
  }
}

const PADDING_UTILITY = /(?<![\w:-])-?p[xytrbl]?-(?:\[[^\]]+\]|[\d.]+|px)(?![\w-])/g;
const MARGIN_UTILITY = /(?<![\w:-])-?m[xytrbl]?-(?:\[[^\]]+\]|[\d.]+|px|auto)(?![\w-])/g;

export function checkUtilitiesNotCancelled() {
  let css;
  try {
    css = readFileSync(join(ROOT, SHEET), "utf8");
  } catch {
    report("utility-not-cancelled", "SKIP", `${SHEET} could not be read — nothing to compare against.`);
    return;
  }

  /*
    UNLAYERED RULES ONLY, and that distinction is the rule itself. A declaration
    inside `@layer components` LOSES to a utility, which is how `.k-btn` can
    carry a default padding that `px-3` still overrides; an unlayered one wins
    whatever the specificity, which is the collision this guard exists to catch.
    @media and @container blocks are NOT layers and stay in scope.
  */
  const owns = new Map();
  const bare = stripLayers(css.replace(/\/\*[\s\S]*?\*\//g, ""));
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const props = [];
    if (/(?:^|;)\s*padding(?:-[a-z]+)?\s*:/.test(m[2])) props.push("padding");
    if (/(?:^|;)\s*margin(?:-[a-z]+)?\s*:/.test(m[2])) props.push("margin");
    if (props.length === 0) continue;
    for (const sel of m[1].split(",")) {
      const one = sel.trim().match(/^\.(k-[A-Za-z0-9_-]+)$/);
      if (!one) continue;
      owns.set(one[1], new Set([...(owns.get(one[1]) ?? []), ...props]));
    }
  }

  const hits = [];
  for (const f of ALL_FILES) {
    if (!f.startsWith("src/")) continue;
    if (!f.endsWith(".tsx")) continue;

    let raw;
    try { raw = readFileSync(join(ROOT, f), "utf8"); } catch { continue; }
    const rawLines = raw.split("\n");
    const lines = stripComments(raw, kindOf(f)).split("\n");

    for (let i = 0; i < lines.length; i++) {
      for (const m of lines[i].matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)) {
        const cls = m[1] ?? m[2] ?? "";
        const named = cls.match(/(?<![\w-])k-[A-Za-z0-9_-]+/g) ?? [];
        for (const k of named) {
          const props = owns.get(k);
          if (!props) continue;
          const cancelled = [
            ...(props.has("padding") ? cls.match(PADDING_UTILITY) ?? [] : []),
            ...(props.has("margin") ? cls.match(MARGIN_UTILITY) ?? [] : []),
          ];
          if (cancelled.length === 0) continue;
          if (isExempt(rawLines, i, "utility-not-cancelled")) continue;
          hits.push(`${f}:${i + 1}  .${k} sets ${[...props].join("/")} — ignored: ${cancelled.join(" ")}`);
        }
      }
    }
  }

  report("utility-not-cancelled", hits.length ? "FAIL" : "PASS",
    hits.length
      ? `${hits.length} element(s) where an unlayered k- rule silently discards a spacing utility the ` +
        `markup asks for. The element renders with the k- class's spacing, not the utility's.`
      : `No element pairs one of ${owns.size} spacing-owning k- class(es) with a spacing utility it would cancel.`,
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
