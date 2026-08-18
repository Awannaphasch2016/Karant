// Pre-renders syntax colouring into the <pre class="code"> blocks of a
// *.src.html, as static <span> markup.
//
// -----------------------------------------------------------------------------
// WHY STATIC AND NOT A SCRIPT
// -----------------------------------------------------------------------------
//
// `build-flow-doc.mjs` refuses a source that already contains `<script`, because
// it inlines the mermaid bundle plus a boot block and a second script would mean
// double-inlining. That guard is right, so the colouring is produced here and
// committed into the source instead of being computed in the reader's browser.
//
// It also means the built document needs no JavaScript at all to look correct,
// which matters for a file opened from `file://` and for printing.
//
// -----------------------------------------------------------------------------
// IDEMPOTENT, BECAUSE A SOURCE FILE GETS EDITED AGAIN
// -----------------------------------------------------------------------------
//
// Every run strips the spans it previously wrote before re-tokenising, so you
// can edit a code block by hand and re-run this without nesting spans inside
// spans. Only `class` values this file owns are stripped.
//
// -----------------------------------------------------------------------------
// THE ROUND TRIP IS THE POINT
// -----------------------------------------------------------------------------
//
// A regex tokeniser that silently drops or reorders a character produces code
// that reads correctly and does not run. So after colouring each block, the
// spans are stripped back off and the result compared with what went in. If a
// single character differs the file is NOT written and the block is named.
// A colouriser that cannot prove it preserved the text is worse than none.
//
// Usage: node tools/highlight-code-blocks.mjs prompt/karant-workflow-sdk.src.html

import fs from "node:fs";

const SRC = process.argv[2];
if (!SRC) {
  console.error("usage: node tools/highlight-code-blocks.mjs <file.src.html>");
  process.exit(2);
}

const OWNED = new Set(["c", "ch", "s", "n", "k", "l"]);

/* Longest construct first. Comments and strings are consumed before anything
   else, so a keyword inside a comment and an apostrophe inside a string cannot
   open a token of their own. */
const RE = new RegExp(
  [
    "(/\\*[\\s\\S]*?\\*/|//[^\\n]*)",
    "(\"(?:[^\"\\\\]|\\\\.)*\"|'(?:[^'\\\\]|\\\\.)*'|`(?:[^`\\\\]|\\\\.)*`)",
    "(\\b\\d[\\d_.]*\\b)",
    "(\\b(?:import|export|from|const|let|var|await|async|function|return|if|else" +
      "|for|while|new|typeof|class|extends|implements|type|interface|of|in|try" +
      "|catch|throw|default)\\b)",
    "(\\b(?:true|false|null|undefined)\\b)",
  ].join("|"),
  "g",
);

const decode = (s) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");

const encode = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Remove only the spans this file writes, leaving any other markup alone. */
function stripOwned(html) {
  return html
    .replace(/<span class="(\w+)">/g, (m, c) => (OWNED.has(c) ? "" : m))
    .replace(/<\/span>/g, (m, i, str) => m); // closers handled below
}

/* Closing tags cannot be matched to their opener by regex, so a block that
   mixes owned and foreign spans is refused rather than guessed at. */
function hasForeignSpan(html) {
  return [...html.matchAll(/<span class="([^"]+)">/g)].some((m) => !OWNED.has(m[1]));
}

function colour(plain) {
  let out = "";
  let last = 0;
  let m;
  RE.lastIndex = 0;
  while ((m = RE.exec(plain)) !== null) {
    out += encode(plain.slice(last, m.index));
    const t = m[0];
    let cls;
    /* A banner comment is the navigation inside a long block, so it takes the
       accent rather than the comment colour. */
    if (m[1]) cls = /^\/\*\s*={3,}/.test(t) ? "ch" : "c";
    else if (m[2]) cls = "s";
    else if (m[3]) cls = "n";
    else if (m[4]) cls = "k";
    else cls = "l";
    out += `<span class="${cls}">${encode(t)}</span>`;
    last = m.index + t.length;
  }
  return out + encode(plain.slice(last));
}

const src = fs.readFileSync(SRC, "utf8");
const BLOCK = /<pre class="code">([\s\S]*?)<\/pre>/g;

let n = 0;
let failed = 0;
const next = src.replace(BLOCK, (whole, inner) => {
  n++;
  if (hasForeignSpan(inner)) {
    console.error(`  block ${n}: contains a span this tool does not own — left alone`);
    return whole;
  }
  const plain = decode(stripOwned(inner).replace(/<\/span>/g, ""));
  const painted = colour(plain);

  /* THE ROUND TRIP. Strip what we just wrote and compare. */
  const back = decode(painted.replace(/<span class="\w+">/g, "").replace(/<\/span>/g, ""));
  if (back !== plain) {
    failed++;
    const at = [...plain].findIndex((ch, i) => ch !== back[i]);
    console.error(
      `  block ${n}: ROUND TRIP FAILED at char ${at}\n` +
        `    in : ${JSON.stringify(plain.slice(Math.max(0, at - 40), at + 40))}\n` +
        `    out: ${JSON.stringify(back.slice(Math.max(0, at - 40), at + 40))}`,
    );
    return whole;
  }
  return `<pre class="code">${painted}</pre>`;
});

if (failed) {
  console.error(`\n${failed} of ${n} blocks failed the round trip. NOTHING WRITTEN.`);
  process.exit(1);
}

fs.writeFileSync(SRC, next, "utf8");
console.log(`${SRC}: ${n} code blocks coloured, all ${n} round-tripped`);
