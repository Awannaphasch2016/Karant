#!/usr/bin/env node
/*
  knowledge-index — a DERIVED table of contents of what the agent-system knows
  about itself, written into CLAUDE.md between stable markers.

  ------------------------------------------------------------------------
  WHY NOT `toc`, AND WHY THE NAME IS DELIBERATELY DIFFERENT
  ------------------------------------------------------------------------
  `npm run toc` (scripts/toc.mjs) ALREADY EXISTS and is a different thing: the
  standing WORK QUEUE, derived at read time, filtered per claimant, with a
  `claim` verb that appends to the shared record. It answers "what should be
  done next".

  This answers "what is already known" — rulings, mistakes, verdicts, dated
  records, the agent roster, the check suites. Two different questions, and a
  name like `toc-index` would sit one hyphen away from the other command in
  every shell history and every prompt. So: `knowledge-index`. Nothing here
  claims an item, writes to the record, or orders anything.

  ------------------------------------------------------------------------
  WHY IT IS DERIVED AND GUARDED
  ------------------------------------------------------------------------
  Anak, 2026-09-21: "all this shit you said, I forgot to read it. Add it as a
  table of contents into CLAUDE.md so we'll read these."

  A hand-typed index drifts. CLAUDE.md said "seventeen" decision points, then
  "29", while the code had 32 — for weeks, silently, in the file every agent
  reads first. So this regenerates from the artefacts themselves, and
  `npm run guards` (rule `knowledge-index`) fails when the committed block no
  longer matches a fresh derivation. THE GUARD IS THE DELIVERABLE. The index
  is what the guard is about.

  ------------------------------------------------------------------------
  WHAT THE GUARD CAN AND CANNOT COMPARE
  ------------------------------------------------------------------------
  Three of the four sections derive from FILES IN THIS CHECKOUT, so a fresh
  derivation is byte-deterministic and the guard compares it exactly.

  The fourth derives from the shared RECORD, which grows every hour. A strict
  byte comparison there would fail on every commit for everyone, and a guard
  that fails for doing nothing wrong is a guard people learn to ignore — the
  failure mode `vocabulary.mjs` already records. So the record section is
  compared on its STRUCTURE (which ref kinds appear) and on the AGE of its
  `as of` stamp, never on the counts themselves, and the rule says so out loud
  where it prints. When the record cannot be reached it is SKIPped, never
  passed: absent and clean are different facts.

    npm run knowledge-index            # write the block into CLAUDE.md
    npm run knowledge-index -- --check # print the diff, write nothing (exit 1 if stale)
    npm run knowledge-index -- --print # emit the block to stdout

  The record section needs the ops record, so a full refresh is:
    doppler run -p ops -c dev -- npm run knowledge-index
*/
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const BEGIN = "<!-- TOC:BEGIN -->";
export const END = "<!-- TOC:END -->";
/** How old the record section's stamp may be before the guard calls it stale. */
export const STAMP_MAX_DAYS = 30;

const read = (p) => readFileSync(join(ROOT, p), "utf8");
const oneLine = (s) => s.replace(/\s+/g, " ").trim();

/**
 * The one-line purpose of a markdown file, TAKEN FROM THE FILE.
 *
 * Its first heading, then its first line of prose. Never invented: a file
 * with neither prints that it states no purpose, which is a finding about the
 * file rather than a gap in this index.
 */
function purposeOf(text) {
  const lines = text.split("\n");
  let heading = null;
  let lead = null;
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) continue;
    if (/^#{1,3}\s+/.test(l)) {
      if (!heading) heading = l.replace(/^#{1,3}\s+/, "").replace(/[*_`]/g, "");
      continue;
    }
    if (heading === null) continue;          // front matter or a rule before any heading
    /* Boilerplate carries no per-file information: a fence opener, and the
       AI-draft banner that CLAUDE.md requires verbatim in dozens of these. */
    if (/^(---|<!--|\||>|\*\*Status|!\[|```|⚠)/.test(l)) continue;
    lead = l.replace(/^[-*]\s+/, "");
    break;
  }
  if (!heading && !lead) return null;
  const sentence = lead ? (lead.match(/^.*?[.—:]\s|^.*/) ?? [lead])[0] : "";
  const text1 = oneLine([heading, sentence].filter(Boolean).join(" — "));
  return text1.length > 150 ? `${text1.slice(0, 147)}…` : text1;
}

/** The dated records and notes under docs/record/, alphabetical. */
function sectionRecords() {
  const dir = join(ROOT, "docs/record");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md")).sort() : [];
  const lines = files.map((f) => {
    const p = purposeOf(readFileSync(join(dir, f), "utf8"));
    return `- \`docs/record/${f}\` — ${p ?? "*(the file states no heading or lead sentence)*"}`;
  });
  return {
    id: "records",
    title: `The record — ${files.length} dated documents under \`docs/record/\``,
    body: [
      "Each purpose below is the file's own first heading and lead sentence, never a summary written here.",
      "",
      ...lines,
    ].join("\n"),
  };
}

/** The agent roster: name + description, straight out of the frontmatter. */
function sectionAgents() {
  const dir = join(ROOT, ".claude/agents");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md")).sort() : [];
  const lines = files.map((f) => {
    const src = readFileSync(join(dir, f), "utf8");
    const fm = (src.match(/^---\n([\s\S]*?)\n---/) ?? [, ""])[1];
    const name = (fm.match(/^name:\s*(.+)$/m) ?? [, f.replace(/\.md$/, "")])[1].trim();
    const desc = oneLine((fm.match(/^description:\s*(.+)$/m) ?? [, ""])[1]);
    const short = desc.length > 180 ? `${desc.slice(0, 177)}…` : desc;
    return `- **${name}** (\`.claude/agents/${f}\`) — ${short || "*(no description in the frontmatter)*"}`;
  });
  return {
    id: "agents",
    title: `The agents — ${files.length} under \`.claude/agents/\``,
    body: lines.join("\n") || "*(no agent definitions on disk)*",
  };
}

/** Every `*-checks` script package.json actually declares. */
function sectionSuites() {
  const pkg = JSON.parse(read("package.json"));
  const names = Object.keys(pkg.scripts).filter((n) => n.endsWith("-checks")).sort();
  const live = names.filter((n) => /^(mind-live|desk-live)/.test(n));
  return {
    id: "suites",
    title: `The suites — ${names.length} \`*-checks\` scripts in package.json`,
    body: [
      `Derived from package.json, so this list cannot claim a suite that does not exist — which \`runner-checks\` did for weeks.`,
      `${live.length} of them are LIVE suites that must reach a real subject and refuse rather than pass: ${live.map((n) => `\`${n}\``).join(", ") || "none"}.`,
      "",
      names.map((n) => `\`${n}\``).join(" · "),
    ].join("\n"),
  };
}

/**
 * What the shared record holds about the agent-system's own judgement.
 *
 * Reachability is a fact this section REPORTS. Unreachable prints UNREADABLE
 * with the reason — never zero, never omitted.
 */
function sectionRecord() {
  const KINDS = ["ruling", "mistake", "verdict"];
  let rows = null;
  let why = "";
  try {
    const out = execFileSync("node", [join(ROOT, "scripts/record.mjs"), "read", "--json"], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 120_000,
    });
    rows = JSON.parse(out).rows ?? [];
  } catch (e) {
    why = oneLine(String(e.stderr || e.message)).slice(0, 160);
  }
  if (!rows) {
    return {
      id: "record",
      volatile: true,
      title: "The shared record — UNREADABLE from here",
      body: [
        `Reading it failed: ${why}`,
        "",
        "This is reported, not counted as zero. Refresh with:",
        "`doppler run -p ops -c dev -- npm run knowledge-index`",
      ].join("\n"),
    };
  }
  const stamp = new Date().toISOString().slice(0, 10);
  const parts = KINDS.map((k) => {
    const mine = rows.filter((r) => (r.ref ?? "").startsWith(`${k}:`));
    mine.sort((a, b) => b.seq - a.seq);
    const newest = mine.slice(0, 3).map((r) => `  - \`${r.ref}\` · seq ${r.seq} · ${String(r.at).slice(0, 10)} · ${r.actor ?? "?"} — ${oneLine(String(r.body ?? "")).slice(0, 110)}`);
    return [`- **${k}** — ${mine.length} on the record` , ...newest].join("\n");
  });
  return {
    id: "record",
    volatile: true,
    title: `The shared record — rulings, mistakes, verdicts (as of ${stamp})`,
    body: [
      "Read with `doppler run -p ops -c dev -- node scripts/record.mjs read --json`.",
      "Counts move every hour; the guard compares which kinds appear and how old this stamp is, never the numbers.",
      "",
      ...parts,
    ].join("\n"),
  };
}

/**
 * The sections derived from FILES IN THIS CHECKOUT — deterministic, no clock,
 * no network. `npm run guards` compares these byte for byte.
 */
export function fileSections() {
  return [sectionRecords(), sectionAgents(), sectionSuites()];
}

/** The title prefix that marks the one VOLATILE section. */
export const RECORD_TITLE_PREFIX = "The shared record";

/** Every section, in the order the block prints them. */
export function sections() {
  return [sectionRecord(), ...fileSections()];
}

/** One section rendered. `#### ` is the split point the guard relies on. */
export const renderSection = (s) => `#### ${s.title}\n\n${s.body}`;

/** The whole block, markers excluded. */
export function renderBlock(list = sections()) {
  return [
    "",
    "## What is already known — DERIVED INDEX",
    "",
    "*Generated by `npm run knowledge-index`. Do not hand-edit: `npm run guards`",
    "(`knowledge-index`) fails when this block no longer matches a fresh derivation.*",
    "",
    ...list.map(renderSection),
    "",
  ].join("\n");
}

/** The committed block, or null when the markers are absent. */
export function committedBlock(claude = read("CLAUDE.md")) {
  const i = claude.indexOf(BEGIN);
  const j = claude.indexOf(END);
  if (i === -1 || j === -1 || j < i) return null;
  return claude.slice(i + BEGIN.length, j);
}

/** Split a rendered block into `{title, body}` by its `#### ` headings. */
export function splitSections(block) {
  const out = [];
  for (const chunk of block.split(/^#### /m).slice(1)) {
    const nl = chunk.indexOf("\n");
    out.push({ title: chunk.slice(0, nl).trim(), body: chunk.slice(nl + 1).trim() });
  }
  return out;
}

function write(block) {
  const claude = read("CLAUDE.md");
  const i = claude.indexOf(BEGIN);
  const j = claude.indexOf(END);
  let next;
  if (i === -1 || j === -1) {
    next = `${claude.replace(/\s*$/, "")}\n\n${BEGIN}${block}${END}\n`;
    console.log("Markers were absent — the block was appended to the end of CLAUDE.md.");
  } else {
    next = claude.slice(0, i + BEGIN.length) + block + claude.slice(j);
  }
  writeFileSync(join(ROOT, "CLAUDE.md"), next);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const block = renderBlock();
  if (argv.includes("--print")) {
    process.stdout.write(block);
  } else if (argv.includes("--check")) {
    /* Same two-part rule as the guard: the FILE sections compare exactly, the
       record section does not. Comparing the whole block here would report
       STALE on any machine without the ops record, which is most of them —
       and a check that cries wolf offline is one nobody runs. */
    const have = committedBlock();
    if (have === null) {
      console.error("STALE: CLAUDE.md carries no TOC:BEGIN/TOC:END markers. Run `npm run knowledge-index`.");
      process.exitCode = 1;
    } else {
      const committed = splitSections(have).filter((s) => !s.title.startsWith(RECORD_TITLE_PREFIX));
      const want = fileSections().map(renderSection);
      const got = committed.map((s) => `#### ${s.title}\n\n${s.body}`);
      if (want.length === got.length && want.every((w, k) => w === got[k])) {
        console.log(`The ${want.length} file-derived sections match a fresh derivation, byte for byte.`);
        console.log("The record section is NOT compared here — `npm run guards` checks its shape and stamp age.");
      } else {
        console.error("STALE: the file-derived index differs from a fresh derivation. Run `npm run knowledge-index`.");
        for (let k = 0; k < Math.max(want.length, got.length); k++)
          if (want[k] !== got[k])
            console.error(`  · section ${k + 1}: ${(got[k] ?? "(missing)").split("\n")[0]}  →  ${(want[k] ?? "(extra)").split("\n")[0]}`);
        process.exitCode = 1;
      }
    }
  } else {
    write(block);
    const list = sections();
    console.log(`Wrote ${list.length} sections into CLAUDE.md:`);
    for (const s of list) console.log(`  · ${s.title}`);
  }
}
