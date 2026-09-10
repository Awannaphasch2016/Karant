#!/usr/bin/env node
// vocab-check — binds the seam's label spelling to the adopted standard.
//
// The seam must restate label strings or it cannot execute, which makes it the
// likeliest thing in the skill to drift from `docs/agents/issue-labels.md`.
// It drifted once (the create_issue template emitted three owner-state labels
// where the standard allows one) and the drift reached the tracker before a
// human happened to notice by eye. This is the detector that was missing.
//
// Direction 1, HARD: every label the seam spells exists in the standard's
//   inventory. A seam inventing a label is a defect.
// Direction 2, INFO: labels the standard defines that the seam never spells.
//   Often legitimate (retired entries, topic labels applied by hand), so it
//   reports rather than fails.
//
// Exit 0 clean, 1 on any direction-1 violation. Run: npm run vocab-check

import { readFileSync } from "node:fs";

const STANDARD = "docs/agents/issue-labels.md";
const SEAM = [
  ".claude/skills/work-graph/read-ops.md",
  ".claude/skills/work-graph/write-ops.md",
];

// `<owner>-comment`, `[name]-approve` and `anak-comment` are the same shape.
const normalise = (s) =>
  s
    .replace(/^(?:<owner>|\[name\]|\[owner\]|<name>|anak|nordize)-/, "<person>-")
    .replace(/^blocked-by:.*$/, "blocked-by:N");

// Two spellings carry labels in the seam, and only one is backticked:
// the vocabulary TABLE uses `backticks`, the command TEMPLATES use
// --label "…". The original drift was in a template, so a checker reading
// only backticks would have missed the very bug it exists to catch.
const labelTokens = (text) => [
  ...[...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]),
  ...[...text.matchAll(/--label\s+"([^"]+)"/g)].map((m) => m[1]),
];

// The standard's inventory is section 2's table; every row's first cell holds
// one or more backticked label names.
const standardText = readFileSync(STANDARD, "utf8");
const inventory = standardText.slice(
  standardText.indexOf("## 2. The inventory"),
  standardText.indexOf("## 3."),
);
const known = new Set(
  labelTokens(inventory)
    .filter((s) => /^[\w<>[\]:.-]+$/.test(s))
    .map(normalise),
);

if (known.size === 0) {
  console.error(`vocab-check: found no inventory in ${STANDARD} — has §2 moved?`);
  process.exit(1);
}

const invented = [];
const spelled = new Set();
for (const file of SEAM) {
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      for (const raw of labelTokens(line)) {
        if (!/^[\w<>[\]:.-]+$/.test(raw)) continue;
        // A bare `-comment` in prose is a fragment naming a suffix, not a
        // label spelling — a real person-label carries a prefix.
        if (!/^[\w<>[\]]+-(comment|approve)$|^needs-|^ready-for-|^wontfix$|^blocked-by:|^(bug|enhancement|question|proposal|dev-workflow)$/.test(raw))
          continue;
        const n = normalise(raw);
        spelled.add(n);
        if (!known.has(n)) invented.push({ file, line: i + 1, raw, n });
      }
    });
}

const unspelled = [...known].filter((k) => !spelled.has(k));

if (invented.length === 0) {
  console.log(
    `vocab-check: clean — the seam spells ${spelled.size} label(s), all defined in ${STANDARD} §2`,
  );
  if (unspelled.length)
    console.log(`  defined but never spelled by the seam: ${unspelled.join(" · ")}`);
  process.exit(0);
}

console.error(
  `vocab-check: ${invented.length} label(s) spelled by the seam and absent from ${STANDARD} §2\n`,
);
for (const v of invented) {
  console.error(`  ${v.file}:${v.line}  \`${v.raw}\`  (normalises to ${v.n})`);
}
console.error(
  `\nEither the standard gained a label the seam never learned, or the seam invented one.`,
);
process.exit(1);
