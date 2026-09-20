#!/usr/bin/env node
/*
  launch — the actualized mechanism, mechanized.

  Anak, 2026-09-20: describing a forcing function is still prose. The law
  "a unit must not share a mortality span with the thing that launched it" sat
  in INVARIANTS.md for three days and I violated it twice in three hours — not
  by forgetting it, but by NON-RECOGNITION: launching a subagent presents as
  "go read this", never as "designing a checker", so nothing connected the act
  to the law.

  A louder rule cannot fix non-recognition. So this intercepts the HABIT
  instead: the thing reached for when work needs doing performs the checks and
  picks the body, and the rule rides along without anyone recognising an
  instance of it.

    node scripts/launch.mjs --unit <name> --out <repo/path> --task-file <f>
    node scripts/launch.mjs --unit <name> --out <repo/path> --task "..."
    node scripts/launch.mjs --here --unit <name> --task "..."   # explicit local

  IT REFUSES rather than defaults. A unit with no declared output has not said
  what it owes; a unit that wants to run on this box has to SAY so. Both are the
  same discipline: the cheap path is the correct one, and the incorrect one
  costs a flag and a sentence.
*/
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const has = (n) => argv.includes(`--${n}`);

const unit = flag("unit");
const out = flag("out");
const task = flag("task-file") ? readFileSync(resolve(REPO, flag("task-file")), "utf8") : flag("task");

if (!unit || !task) {
  console.error(`launch: --unit and (--task or --task-file) are required.

  A unit with no name cannot be found, reused, measured or graduated — 190
  subagent launches were recorded before the first one had a name, and exactly
  one description was ever repeated.`);
  process.exit(2);
}

/*
  THE CHECK, at the moment of the act. Not a reminder — a refusal.

  Two questions the launch itself asks, because a person asking them is a habit
  and a habit decays:
    1. what does this owe?        (--out; a unit that owes nothing is a chat)
    2. where does it run, and     (off-box unless --here is EXPLICIT)
       what happens if this
       session dies?
*/
if (!has("here")) {
  if (!out) {
    console.error(`launch: --out is required for an off-box unit.

  A unit that does not declare what it will write cannot be checked for having
  written it, and the off-box runner fails a job whose output never appears.
  If this genuinely produces nothing durable, it is a conversation, not a unit
  — run it with --here and say why.`);
    process.exit(3);
  }
  const dir = resolve(REPO, "docs/record/recon-queue");
  mkdirSync(dir, { recursive: true });
  const file = resolve(dir, `${unit}.md`);
  writeFileSync(file, `---\nunit: ${unit}\nout: ${out}\n---\n${task.trim()}\n`, "utf8");
  console.log(`queued OFF-BOX: docs/record/recon-queue/${unit}.md`);
  console.log(`  body     : github-actions (survives this session's death)`);
  console.log(`  owes     : ${out}`);
  console.log(`  fires on : a push touching docs/record/recon-queue/`);
  console.log(`\ncommit and push that file to launch it.`);
  process.exit(0);
}

/*
  --here is allowed and is NOT silent. A local run shares a fate with this
  session, so it announces the trade rather than hiding it, and records a row
  so the off-box orphan checker can see it die.
*/
const why = flag("why");
if (!why) {
  console.error(`launch: --here requires --why.

  A local unit shares a mortality span with this session. That is sometimes
  right — a trivial lookup, a thing finished inside one turn — and it is never
  the default. Say why in one line; it goes on the record beside the run.`);
  process.exit(4);
}
console.error(`⚠ LOCAL unit "${unit}" — shares a fate with this session.  why: ${why}`);
try {
  execFileSync("node", [resolve(REPO, "scripts/agents.mjs"), "record",
    "--id", unit, "--task", String(out ?? "(no declared output)"), "--why", why],
    { stdio: "inherit" });
} catch { console.error("launch: could not record the run — it is UNWATCHED."); }
console.log(`\n--- task ---\n${task.trim()}`);
