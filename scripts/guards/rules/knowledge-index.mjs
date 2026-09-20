/**
 * The derived index in CLAUDE.md must match a fresh derivation.
 *
 * WHY: CLAUDE.md said "seventeen" decision points, then "29", while the code
 * carried 32 — for weeks, in the file every agent reads first. A hand-typed
 * index drifts silently and nothing notices. `scripts/knowledge-index.mjs`
 * derives the block from the artefacts themselves; this rule is what obliges
 * the committed copy to keep up. The guard is the deliverable — the index is
 * only what it is about.
 *
 * TWO RULES, because two kinds of source sit in that block.
 *
 *   knowledge-index         — the FILE-derived sections (docs/record/*.md,
 *                             .claude/agents/*.md, package.json). A fresh
 *                             derivation is byte-deterministic, so this is an
 *                             EXACT comparison and any drift is a FAIL.
 *
 *   knowledge-index-record  — the RECORD-derived section, whose counts move
 *                             every hour. Comparing those bytes would fail on
 *                             every commit for everyone, and a guard that
 *                             fails for doing nothing wrong is one people
 *                             learn to ignore — the failure rules/vocabulary.mjs
 *                             already paid for. So this compares the SHAPE
 *                             (the section exists and names ruling, mistake
 *                             and verdict) and the AGE of its `as of` stamp.
 *
 * NEITHER READS THE RECORD OVER THE NETWORK. A guard that needs credentials
 * SKIPs on most machines, and a SKIP nobody reads is how a check dies. The
 * stamp sits in the committed text, so its age is checkable offline.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";
import {
  BEGIN,
  END,
  STAMP_MAX_DAYS,
  RECORD_TITLE_PREFIX,
  fileSections,
  renderSection,
  splitSections,
} from "../../knowledge-index.mjs";

export function checkKnowledgeIndex() {
  let md;
  try {
    md = readFileSync(join(ROOT, "CLAUDE.md"), "utf8");
  } catch (e) {
    report("knowledge-index", "SKIP", `Could not read CLAUDE.md: ${e.message}`);
    return;
  }

  const i = md.indexOf(BEGIN);
  const j = md.indexOf(END);
  if (i === -1 || j === -1 || j < i) {
    report("knowledge-index", "FAIL",
      `CLAUDE.md carries no ${BEGIN} / ${END} markers, so the derived index is not there at all.\n` +
      "      Run `npm run knowledge-index`.");
    return;
  }

  const committed = splitSections(md.slice(i + BEGIN.length, j));
  const committedFiles = committed.filter((s) => !s.title.startsWith(RECORD_TITLE_PREFIX));

  /* --- the file-derived half: exact --- */
  let fresh;
  try {
    fresh = fileSections();
  } catch (e) {
    report("knowledge-index", "SKIP", `Could not derive a fresh index: ${e.message}`);
    return;
  }
  const freshRendered = fresh.map(renderSection);
  const committedRendered = committedFiles.map((s) => `#### ${s.title}\n\n${s.body}`);

  const drift = [];
  for (let k = 0; k < Math.max(fresh.length, committedFiles.length); k++) {
    const want = freshRendered[k];
    const have = committedRendered[k];
    if (want === have) continue;
    if (want === undefined) drift.push(`extra section in CLAUDE.md: "${committedFiles[k].title}"`);
    else if (have === undefined) drift.push(`missing section: "${fresh[k].title}"`);
    else if (fresh[k].title !== committedFiles[k].title)
      drift.push(`title drift: committed "${committedFiles[k].title}" · derived "${fresh[k].title}"`);
    else drift.push(`body drift under "${fresh[k].title}" — the committed text no longer matches the files`);
  }

  if (drift.length) {
    report("knowledge-index", "FAIL",
      "The index in CLAUDE.md no longer matches a fresh derivation. Run `npm run knowledge-index`.",
      drift);
  } else {
    report("knowledge-index", "PASS",
      `${fresh.length} file-derived section(s) match a fresh derivation byte for byte.\n` +
      "      This checks the committed text against the FILES. It says nothing about the record section.");
  }

  /* --- the record half: shape and stamp age only --- */
  const rec = committed.find((s) => s.title.startsWith(RECORD_TITLE_PREFIX));
  if (!rec) {
    report("knowledge-index-record", "FAIL",
      `No "${RECORD_TITLE_PREFIX}…" section in the block. The record is the half that says what this\n` +
      "      system has ruled, got wrong and verified; leaving it out is the omission this index exists against.");
    return;
  }
  if (/UNREADABLE/.test(rec.title)) {
    report("knowledge-index-record", "SKIP",
      "The committed record section says UNREADABLE — it was generated without the ops record.\n" +
      "      That is reported, never counted as zero. Refresh: `doppler run -p ops -c dev -- npm run knowledge-index`.");
    return;
  }
  const missingKinds = ["ruling", "mistake", "verdict"].filter((k) => !rec.body.includes(`**${k}**`));
  const stamp = (rec.title.match(/as of (\d{4}-\d{2}-\d{2})/) ?? [, null])[1];
  const ageDays = stamp ? Math.floor((Date.now() - Date.parse(stamp)) / 86_400_000) : null;

  if (missingKinds.length || stamp === null || ageDays > STAMP_MAX_DAYS) {
    report("knowledge-index-record", "FAIL",
      "The record section is stale or incomplete. Run `doppler run -p ops -c dev -- npm run knowledge-index`.",
      [
        missingKinds.length ? `names no counts for: ${missingKinds.join(", ")}` : "",
        stamp === null ? "carries no `as of <date>` stamp, so its age cannot be judged" : "",
        ageDays > STAMP_MAX_DAYS ? `stamped ${stamp}, ${ageDays} days old (limit ${STAMP_MAX_DAYS})` : "",
      ].filter(Boolean));
  } else {
    report("knowledge-index-record", "PASS",
      `Stamped ${stamp} (${ageDays} day(s) old, limit ${STAMP_MAX_DAYS}); ruling, mistake and verdict all present.\n` +
      "      The COUNTS are deliberately not compared — they move every hour. Only shape and age are.");
  }
}
