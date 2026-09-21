#!/usr/bin/env node
/*
  case — a decided instance: what was asked, what was chosen, what happened.

  Anak, 2026-09-21 05:20: "do you have a way to build a case, so later we can
  refer to the cases and know which to route to based on the task at hand? ...
  the case and the law way."

  CASE LAW, NOT RULES, and the reason is specific: a rule requires the
  CATEGORY to be real. Hours earlier the main agent asserted that "mechanical
  tasks" take a cheap model — and the category turned out to span 22k tokens
  of transcription and 175k tokens of judgement. The rule was wrong because
  the class was invented. A case needs no class: it says "this task, on this
  model, matched ground truth exactly" and nothing more, leaving the
  generalisation provisional, which is the honest state.

  WHY ONLY THE OUTCOME IS BUILT HERE. The dispatch (what was asked) and the
  cost (what it took) are already rows. The missing third is whether the
  choice was RIGHT, and without it a router would be sorting on cost alone —
  which recommends the cheap model for everything and is how a cheap model
  ends up on an adversarial verification.

  THE HARD LIMIT, stated rather than engineered around: most outcomes are
  UNKNOWABLE. The haiku/opus ablation had ground truth because counting
  prefixes has a right answer; "was builder the right agent for the TOC task"
  does not. So precedent can only accumulate where outcomes are OBSERVABLE,
  and `--ground-truth` is required for a scored case. A case without it is
  recorded as `unscored` and must never be used to route, because a vibe
  stored as data is still a vibe.

    node scripts/case.mjs record <id> --task "..." --model <m> --agent <a> \
        --outcome matched|diverged|failed --ground-truth "<how it was checked>" \
        [--cost-tokens N] [--note "..."]
    node scripts/case.mjs record <id> --task "..." --model <m> --agent <a> --unscored --why "<no ground truth because...>"
    node scripts/case.mjs list [--scored]
    node scripts/case.mjs like "<a task description>"      # nearest prior, by shared words
*/
import { execFileSync } from "node:child_process";

const OUTCOMES = ["matched", "diverged", "failed"];
const [cmd, ...rest] = process.argv.slice(2);
const flag = (n, d = null) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : d; };
const has = (n) => rest.includes(`--${n}`);
const read = () => JSON.parse(execFileSync("node", ["scripts/record.mjs", "read", "--json"],
  { encoding: "utf8", maxBuffer: 64e6 })).rows ?? [];
const cases = () => read().filter((r) => String(r.ref ?? "").startsWith("case:"))
  .map((r) => ({ seq: r.seq, at: r.at, body: String(r.body ?? "") }));

if (cmd === "list") {
  const all = cases().filter((c) => !has("scored") || /outcome=/.test(c.body));
  console.log(`${all.length} case(s)${has("scored") ? " with an observed outcome" : ""}`);
  for (const c of all) console.log(`  ${c.seq}  ${c.body.slice(0, 110)}`);
  process.exit(0);
}

if (cmd === "like") {
  /*
    NEAREST PRIOR BY SHARED WORDS — deliberately dumb. "Is this more like the
    prefix count or the transcript sweep" is a similarity judgement with a
    REFERENT, which is where a model genuinely helps; scoring a task against
    abstract criteria is the invented-category failure again. Word overlap is
    the honest placeholder until there are enough cases for better to matter,
    and it says so rather than implying it is doing something clever.
  */
  const q = new Set(String(rest[0] ?? "").toLowerCase().split(/\W+/).filter((w) => w.length > 3));
  const scored = cases().filter((c) => /outcome=/.test(c.body));
  if (!scored.length) { console.log("no scored cases yet — routing on precedent would be routing on nothing."); process.exit(0); }
  const ranked = scored.map((c) => {
    const w = new Set(c.body.toLowerCase().split(/\W+/).filter((x) => x.length > 3));
    return { c, overlap: [...q].filter((x) => w.has(x)).length };
  }).sort((a, b) => b.overlap - a.overlap);
  console.log(`nearest prior(s) of ${scored.length} scored case(s) — by WORD OVERLAP, not by meaning:\n`);
  for (const { c, overlap } of ranked.slice(0, 3)) console.log(`  [${overlap} shared] ${c.seq}  ${c.body.slice(0, 120)}`);
  console.log(`\nA case BINDS only if nothing distinguishes it. Say what differs before following one.`);
  process.exit(0);
}

if (cmd !== "record" || !rest[0] || !flag("task")) {
  console.error('usage: case record <id> --task "..." --model <m> --agent <a> (--outcome matched|diverged|failed --ground-truth "..." | --unscored --why "...")');
  console.error("       case list [--scored] · case like \"<task>\"");
  process.exit(2);
}
const id = rest[0];
const unscored = has("unscored");
if (!unscored && !OUTCOMES.includes(flag("outcome"))) {
  console.error(`--outcome must be one of ${OUTCOMES.join("|")}, or pass --unscored --why "<no ground truth because...>"`);
  process.exit(2);
}
if (!unscored && !flag("ground-truth")) {
  console.error("--ground-truth is REQUIRED for a scored case: name how the outcome was CHECKED.");
  console.error("An outcome asserted without a check is the thing this exists against.");
  process.exit(2);
}
const body = unscored
  ? `CASE ${id} UNSCORED · task: ${flag("task")} · model=${flag("model", "?")} · agent=${flag("agent", "?")} · no ground truth: ${flag("why", "not stated")} · MUST NOT be used to route`
  : `CASE ${id} · task: ${flag("task")} · model=${flag("model", "?")} · agent=${flag("agent", "?")} · outcome=${flag("outcome")} · checked by: ${flag("ground-truth")}${flag("cost-tokens") ? ` · tokens=${flag("cost-tokens")}` : ""}${flag("note") ? ` · ${flag("note")}` : ""}`;

console.log(execFileSync("node", ["scripts/record.mjs", "append", "--kind", "signal", "--channel", "app",
  "--actor", "case", "--trust", "system", "--ref", `case:${id}`, "--body", body], { encoding: "utf8" })
  .trim().split("\n")[0]);
