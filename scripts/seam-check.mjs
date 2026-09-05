#!/usr/bin/env node
// seam-check — the boundary ADR-0002 claims, as a command rather than a memory.
//
// ADR-0002 says substrate knowledge lives in exactly one file. Its original
// wording covered "CLI-invocation and label-string patterns". The label half
// was never true and cannot be: `frontier` has to recognise `needs-info` +
// `[name]-comment` to partition the graph, and reasoning about state requires
// naming states. The ADR was narrowed on 2026-08-13 to what a seam can
// actually own — how the substrate is REACHED and how it ENCODES storage —
// and this script checks exactly that, so a green run means what it says.
//
// Exit 0 clean, 1 on any leak. Run: npm run seam-check

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SEAM_DIR = ".claude/skills/work-graph";
const SEAM_FILES = new Set(["read-ops.md", "write-ops.md", "publish-ops.md"]);

const PATTERNS = [
  {
    name: "tracker CLI invocation",
    why: "only the seam may reach the substrate",
    re: /\bgh\s+(issue|label|api|repo|search|pr|project)\b/,
  },
  {
    name: "repo coordinates in a command",
    why: "the substrate's address is the seam's to know",
    re: /--repo\s+\S+\/\S+/,
  },
  {
    name: "edge storage encoding",
    why: "how an edge is stored is substrate knowledge",
    re: /blocked-by:\s*(?:<?N>?|\d+|\(\\d\+\))/,
  },
  {
    name: "read-only mode reaching the write seam",
    why: "write-inability is structural: frontier, render and lens never open write-ops",
    re: /write-ops/,
    only: ["frontier.md", "render.md", "lens.md"],
  },
  {
    name: "publish address",
    why: "where a view is published is the publishing seam's to know",
    re: /claude\.ai\/code\/artifact\/[0-9a-f-]{8,}/,
  },
  {
    name: "label spelling",
    why: "procedures name concepts; the seam's vocabulary table spells them",
    re: /`(?:needs-info|needs-triage|ready-for-agent|ready-for-human|wontfix|[\w<>[\]-]*-(?:comment|approve))`/,
  },
];

const files = readdirSync(SEAM_DIR)
  .filter((f) => f.endsWith(".md") && !SEAM_FILES.has(f))
  .sort();

const leaks = [];
for (const file of files) {
  const lines = readFileSync(join(SEAM_DIR, file), "utf8").split("\n");
  lines.forEach((line, i) => {
    for (const p of PATTERNS) {
      if (p.only && !p.only.includes(file)) continue;
      if (p.re.test(line)) {
        leaks.push({ file, line: i + 1, pattern: p.name, why: p.why, text: line.trim() });
      }
    }
  });
}

const scope = `${files.length} file(s) beside ${[...SEAM_FILES].join(" + ")}`;
if (leaks.length === 0) {
  console.log(`seam-check: clean — ${scope}, no substrate knowledge outside the seam`);
  console.log(`  checked: ${PATTERNS.map((p) => p.name).join(" · ")}`);
  console.log(`  seams: read-ops + write-ops (tracker) · publish-ops (publishing)`);
  process.exit(0);
}

console.error(`seam-check: ${leaks.length} leak(s) outside the seams\n`);
for (const l of leaks) {
  console.error(`  ${l.file}:${l.line}  [${l.pattern}] — ${l.why}`);
  console.error(`    ${l.text.slice(0, 110)}`);
}
console.error(
  `\nEither move it behind the seam, or amend ADR-0002 and say why the boundary moved.`,
);
process.exit(1);
