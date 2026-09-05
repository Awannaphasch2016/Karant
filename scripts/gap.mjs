#!/usr/bin/env node
// gap — the cheapest capture path there is.
//
// A gap is something missing that should exist (CONTEXT.md: Gap). It is
// `judged` when product sense registered the absence — only a human finds
// those — or `derived` when it fell out of structural analysis, which an
// agent can do. BOTH go in ONE list, because the split says who can find
// more of that kind, not where the item lives.
//
// The whole point is that noticing costs one line. This file therefore has
// no dependencies, no config, no database and no network: Node built-ins
// and one append to docs/record/gaps.jsonl, which is APPEND-ONLY. Nothing
// here edits or removes a line; a gap that turns out to be closed is closed
// by a later record, never by deleting the noticing.
//
//   node scripts/gap.mjs judged "the arrow encodes nothing"
//   node scripts/gap.mjs derived "sandbox-notice.ts has no importers" --source src/lib/factory/sandbox-notice.ts
//   node scripts/gap.mjs "quickest form of all — kind defaults to judged"
//   node scripts/gap.mjs list
//   node scripts/gap.mjs list --kind derived
//
// Consumed by /gap, by `sequence`'s census station, and by
// scripts/hooks/gap-checkpoint.mjs — which reads this file to report when the
// census has DRIFTED far enough to be worth a hand-run of `/work-graph
// sequence` (a judged gap since the last run, or N of any kind). It re-runs
// nothing: the bootstrap cut is that a person runs the cadence. The "last
// sequence run" fact is meant to live in docs/record/sequence-runs.md, beside
// lens-runs.md and shelve-runs.md; that ledger does not exist yet and nothing
// here creates it.

import { appendFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = resolve(REPO, "docs/record/gaps.jsonl");
const KINDS = ["judged", "derived"];

function id(at) {
  const day = at.slice(0, 10).replace(/-/g, "");
  return `g-${day}-${randomBytes(3).toString("hex")}`;
}

function readAll() {
  if (!existsSync(FILE)) return [];
  return readFileSync(FILE, "utf8")
    .split("\n")
    .map((l, i) => [l.trim(), i + 1])
    .filter(([l]) => l.length > 0)
    .map(([l, n]) => {
      try {
        return JSON.parse(l);
      } catch {
        // A malformed line is reported, never skipped silently — a census
        // that quietly drops a row is the failure this file exists against.
        return { id: `?line-${n}`, at: "", kind: "?", text: `UNPARSEABLE: ${l}` };
      }
    });
}

function flag(argv, name) {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? undefined : argv[i + 1];
}

// Everything before the first --flag, joined. A shell that ate the quotes
// (`npm run gap -- judged the arrow encodes nothing`) would otherwise
// capture the word "the" and look like it worked.
function text(argv) {
  const end = argv.findIndex((a) => a.startsWith("--"));
  return (end === -1 ? argv : argv.slice(0, end)).join(" ");
}

function list(argv) {
  const kind = flag(argv, "kind");
  if (kind !== undefined && !KINDS.includes(kind)) {
    console.error(`gap: --kind must be one of ${KINDS.join(", ")}`);
    process.exit(1);
  }
  const all = readAll();
  const rows = kind ? all.filter((g) => g.kind === kind) : all;
  for (const g of rows) {
    const src = g.source ? `  [${g.source}]` : "";
    console.log(`${g.at}  ${String(g.kind).padEnd(7)}  ${g.id}  ${g.text}${src}`);
  }
  const j = all.filter((g) => g.kind === "judged").length;
  const d = all.filter((g) => g.kind === "derived").length;
  console.log(
    `\n${rows.length} shown · ${all.length} captured (${j} judged · ${d} derived)`,
  );
}

// Three refusals, each exact — no heuristic, so a genuine sentence starting
// with a command-ish word ("add a check for …") still captures. Every one of
// them was earned on 2026-08-31, when `gap.mjs add --kind judged "<sentence>"`
// stored the literal word "add" TWICE and printed success over it. The file is
// append-only, so both lines are permanent; refusing is the only repair that
// works before the fact.
const CAPTURE_FLAGS = ["source"];

function refuseUnknownFlags(argv) {
  for (const a of argv) {
    if (!a.startsWith("--")) continue;
    const name = a.slice(2);
    if (CAPTURE_FLAGS.includes(name)) continue;
    if (name === "kind") {
      console.error(
        "gap: --kind belongs to `list`, not to a capture. The kind is the FIRST\n" +
          '     word: node scripts/gap.mjs judged "…"  ·  derived "…"',
      );
    } else {
      console.error(`gap: unknown flag --${name}. Capture takes --source only.`);
    }
    console.error("     Nothing was written.");
    process.exit(1);
  }
}

function capture(kind, text, source) {
  if (!text || !text.trim()) {
    console.error('gap: nothing to capture. node scripts/gap.mjs judged "…"');
    process.exit(1);
  }
  // A gap is a sentence. One or two words is what a swallowed subcommand looks
  // like, never what a noticed absence looks like.
  if (text.trim().split(/\s+/).length < 4) {
    console.error(
      `gap: refusing to capture ${JSON.stringify(text.trim())} — a gap is a sentence,\n` +
        "     and a word or two is what a mistyped subcommand looks like.\n" +
        "     If you meant it, say it in full. Nothing was written.",
    );
    process.exit(1);
  }
  const at = new Date().toISOString();
  const row = { id: id(at), at, kind, text: text.trim() };
  if (source) row.source = source;
  mkdirSync(dirname(FILE), { recursive: true });
  appendFileSync(FILE, `${JSON.stringify(row)}\n`, "utf8");
  console.log(JSON.stringify(row));
}

const argv = process.argv.slice(2);

if (argv.length === 0 || argv[0] === "--help" || argv[0] === "-h") {
  console.log(
    [
      'node scripts/gap.mjs judged "<text>" [--source <ref>]',
      'node scripts/gap.mjs derived "<text>" [--source <ref>]',
      'node scripts/gap.mjs "<text>"                  # kind defaults to judged',
      "node scripts/gap.mjs list [--kind judged|derived]",
    ].join("\n"),
  );
  process.exit(argv.length === 0 ? 1 : 0);
} else if (argv[0] === "list") {
  list(argv);
} else if (KINDS.includes(argv[0])) {
  refuseUnknownFlags(argv.slice(1));
  capture(argv[0], text(argv.slice(1)), flag(argv, "source"));
} else {
  refuseUnknownFlags(argv);
  // A human speaking is judged. Defaulting the other way would let an
  // agent's structural finding pass as product sense, which is the one
  // confusion the split exists to prevent.
  capture("judged", text(argv), flag(argv, "source"));
}
