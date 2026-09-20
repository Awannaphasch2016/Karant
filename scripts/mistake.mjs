#!/usr/bin/env node
/*
  mistake — write a recognised failure to the RECORD, not to a file.

  Anak, 2026-09-21 03:35: "do you even have a record of a thing you've made a
  mistake on? When you recognize it, notice it somewhere, so the bias toward
  a wrong answer is locked cross-session rather than you remembering it.
  I'm lifting everything off the sessions. That can be mechanized."

  What existed: lessons.md, 561 lines, in git, on one box, written when the
  agent happened to remember. That is habitual grade — the one the audit
  ranks as debt. And ZERO mistake rows on the record out of 750.

  The record is the right store for exactly the reasons that made it right
  for everything else: remote, append-only, multi-machine, queryable, and it
  survives a session, a compaction and a dead codespace. A markdown file
  survives none of those without someone pushing it.

  A mistake carries a CLASS, not just a story. The class is what generalises
  across sessions — "I asserted from a symbol rather than an observable" is
  reusable; "the wheel was not sent" is an anecdote. The class is what a
  future session can be checked against.

    node scripts/mistake.mjs <class> "<what happened>" [--rule <name>] [--fix <mechanism>]
    node scripts/mistake.mjs list [--class <c>]

  It does NOT decide whether something was a mistake. A человек or an audit
  decides; this only makes the decision durable.
*/
import { execFileSync } from "node:child_process";
import { drivingLine } from "./lib/driving.mjs";

const CLASSES = {
  "symbol-not-observable": "asserted over a symbol in the source rather than the thing a person meets",
  "shipped-unshipped":     "a control existed in the code and never reached the user",
  "self-graded":           "built and verified in one body, with no separate checker",
  "looked-where-expected": "searched where it was expected, found nothing, reported absent",
  "absent-as-zero":        "reported an unreadable or missing source as clean/zero",
  "span-overclaim":        "claimed a span wider than what was measured",
  "local-not-shared":      "wrote shared state to a file on one box",
  "edited-while-running":  "mutated a thing while it was being used or measured",
  "unnamed-term":          "shipped a coined word to a surface without defining it",
  "bypassed-own-gate":     "built a gate and then routed around it",
  "stale-prose":           "a documented number or fact drifted from the constraint behind it",
  // COINED 2026-09-21 04:12. Anak: "how is that not callable? It's by design
  // callable. Am I confused on something?" He was not. builder/miner/verifier
  // were fine; I called one in the same turn I wrote it, before the registry
  // refreshed, and recorded a FALSE verdict about my own working code. After a
  // night of being caught, the apparatus began MANUFACTURING failures — and a
  // mistake corpus polluted with false entries is worse than no corpus, because
  // the statistics he wants to mechanize from would be drawn from fiction.
  "false-self-indictment": "declared working behaviour broken — a timing gap or a transient read as a permanent failure",
  /*
    THE EIGHT THE MINER COINED, added 2026-09-21 after `mistake asserted-unchecked`
    was refused for a class that 11 verified incidents already used. A vocabulary
    that lives only in one agent's report is a vocabulary the tool cannot speak.
  */
  "asserted-unchecked":     "stated something as fact when the check for it was available and not run",
  "prose-not-queue":        "a commitment made in conversation that never became a queue row",
  "stale-projection":       "a surface kept showing a fact its source had already changed",
  "untaught-surface":       "shipped a control or room with no walkthrough — the user had to discover it",
  "handed-work-back":       "converted the agent's own blocker into a task for the person",
  "inferred-not-asked":     "guessed the referent instead of searching or asking",
  "execution-word-unbacked": "used a word implying execution (ran, works, running) with no run behind it",
  "write-only-artifact":    "produced something only the agent can read — reported by path, or stored where nobody looks",
};

const [cmd, ...rest] = process.argv.slice(2);
const flag = (n, d = null) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : d; };

if (cmd === "classes") { for (const [k, v] of Object.entries(CLASSES)) console.log(`  ${k.padEnd(24)} ${v}`); process.exit(0); }

if (cmd === "list") {
  const rows = JSON.parse(execFileSync("node", ["scripts/record.mjs", "read", "--json"],
    { encoding: "utf8", maxBuffer: 64e6 })).rows ?? [];
  const want = flag("class");
  const hits = rows.filter((r) => String(r.ref ?? "").startsWith("mistake:"))
    .filter((r) => !want || String(r.ref).includes(want));
  console.log(`${hits.length} recorded mistake(s)${want ? ` of class ${want}` : ""}`);
  for (const r of hits) console.log(`  ${r.seq}  ${String(r.ref).slice(8).padEnd(24)} ${String(r.body).slice(0, 90)}`);
  process.exit(0);
}

const klass = cmd, what = rest.filter((a) => !a.startsWith("--") && rest[rest.indexOf(a) - 1]?.startsWith("--") !== true)[0];
if (!klass || !CLASSES[klass] || !what) {
  console.error("usage: mistake <class> \"<what happened>\" [--rule <name>] [--fix <mechanism>]");
  console.error("       mistake classes | list [--class <c>]");
  process.exit(2);
}
const body = [
  `MISTAKE ${klass} — ${CLASSES[klass]}`,
  `what: ${what}`,
  flag("rule") ? `rule already recorded: ${flag("rule")}` : `rule: UNRECORDED — this class had no written rule`,
  flag("fix") ? `mechanism that would prevent it: ${flag("fix")}` : `mechanism: NONE YET — habitual, which is debt`,
].join(" · ");

const out = execFileSync("node", ["scripts/record.mjs", "append", "--kind", "signal", "--channel", "app",
  "--actor", "agent", "--trust", "system", "--ref", `mistake:${klass}`, "--body", body], { encoding: "utf8" });
console.log(out.trim().split("\n")[0]);

/*
  A RECOGNISED MISTAKE REACHES HIM, NOT JUST THE RECORD. Anak, 2026-09-21
  03:54: "do you store these mistakes you made too?"

  Fourteen were stored — and he could only ever have learned that by asking
  me, which is exactly the filter that was removed for verdicts an hour
  earlier and left in place here. An agent that records its own failures to
  a store only it reads has built a confessional, not an accountability
  path. Plain text, no parse_mode: a mistake's text quotes identifiers, and
  a delivery that dies on an underscore is a delivery that did not happen —
  learned when a verdict failed at byte 486.
*/
const TOKEN = process.env.TELEGRAM_BOT_TOKEN, CHAT = process.env.KARANT_OPS_CHAT ?? "-1004395486854";
if (!TOKEN) console.error("⚠ mistake recorded but NOT DELIVERED — TELEGRAM_BOT_TOKEN absent. Recorded is not reached.");
else {
  const text = [`🔻 mistake · ${klass}`, ``, CLASSES[klass], ``, what, ``,
    flag("fix") ? `would be prevented by: ${flag("fix")}` : `no mechanism yet — habitual, which is debt`, ``, drivingLine()].join("\n");
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: CHAT, text, disable_notification: true }) }).then((x) => x.json()).catch(() => null);
  console.log(r?.ok ? "delivered to Telegram" : `⚠ NOT DELIVERED: ${r?.description ?? "network"}`);
}
