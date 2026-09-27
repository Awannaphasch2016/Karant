#!/usr/bin/env node
/*
  verdict — a checker's finding goes to the RECORD, and the desk surfaces it.
  The implementer is not in the path.

  Anak, 2026-09-21 03:50: "if the verifier already warned you about it, why
  is it still implemented? And if it warned you, it can also warn ME."

  He is right and it is the producer-lift failure moved up a layer. I
  separated the BODY that checks — and then re-merged its finding into my own
  judgement about what to tell him. A check whose only output channel is the
  thing being checked is a suggestion, not a check.

  So a verdict is written here, by the checker, and read by the desk. No
  agent decides what survives the trip.

  WHY NOT JEV, YET: the routing rule is deterministic — FALSE on anything a
  person touches reaches them; UNVERIFIABLE on a load-bearing claim reaches
  them; CONFIRMED does not. That is a table. What IS semantic is "is this
  claim user-facing and load-bearing", a Choice over reach_now/hold/drop, and
  that is the refinement once this path exists. Reaching for a model to solve
  a routing problem that has no route is the wrong order.

    node scripts/verdict.mjs <CONFIRMED|FALSE|UNVERIFIABLE> "<claim>" \
        [--evidence "<what was observed>"] [--by <checker>] [--facing user|internal]
    node scripts/verdict.mjs open        # what is unresolved and reaches a person
*/
import { execFileSync } from "node:child_process";
import { drivingLine } from "./lib/driving.mjs";

const LEVELS = ["CONFIRMED", "FALSE", "UNVERIFIABLE"];
const [cmd, ...rest] = process.argv.slice(2);
const flag = (n, d = null) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : d; };

if (cmd === "open") {
  const rows = JSON.parse(execFileSync("node", ["scripts/record.mjs", "read", "--json"],
    { encoding: "utf8", maxBuffer: 64e6 })).rows ?? [];
  const v = rows.filter((r) => String(r.ref ?? "").startsWith("verdict:"));
  const latest = new Map();
  for (const r of v) latest.set(String(r.body).split(" · claim: ")[1] ?? r.seq, r);
  const loud = [...latest.values()].filter((r) => /^VERDICT (FALSE|UNVERIFIABLE)/.test(String(r.body)));
  console.log(`${loud.length} verdict(s) a person should see (of ${v.length} recorded)`);
  for (const r of loud) console.log(`  ${r.seq}  ${String(r.body).slice(0, 120)}`);
  process.exit(0);
}

if (!LEVELS.includes(cmd) || !rest[0]) {
  console.error(`usage: verdict <${LEVELS.join("|")}> "<claim>" [--evidence ...] [--by ...] [--facing user|internal]`);
  process.exit(2);
}
const claim = rest[0];
const facing = flag("facing", "user");
const body = [
  `VERDICT ${cmd}${facing === "user" ? " (user-facing)" : ""}`,
  `claim: ${claim}`,
  flag("evidence") ? `observed: ${flag("evidence")}` : `observed: NOT STATED — a verdict without evidence is an opinion`,
  `by: ${flag("by", "unnamed-checker")}`,
].join(" · ");

const out = execFileSync("node", ["scripts/record.mjs", "append", "--kind", "signal", "--channel", "app",
  "--actor", flag("by", "checker"), "--trust", "system", "--ref", `verdict:${cmd.toLowerCase()}`, "--body", body],
  { encoding: "utf8" });
console.log(out.trim().split("\n")[0]);

/*
  RECORDING A VERDICT IS REACHING HIM. Anak, 2026-09-21 03:55: "mechanize it
  using hooks on that intelligent unit, so the hook reaches ME, not you,
  through Telegram."

  Waiting for the desk's next render would leave the finding sitting until a
  poll came round — and worse, would leave a path where the implementing
  agent is still the one who decides whether it is worth mentioning. So the
  push happens HERE, in the same call that writes the row: a checker cannot
  record a user-facing FALSE or UNVERIFIABLE without it arriving on his
  phone. There is no step in between for anyone to skip.

  CONFIRMED does not push. A channel that fires on good news becomes one
  nobody reads, and then the bad news does not arrive either.
*/
if (facing === "user" && cmd !== "CONFIRMED") {
  const TOKEN = process.env.TELEGRAM_BOT_TOKEN, CHAT = process.env.KARANT_OPS_CHAT ?? "-1004395486854";
  if (!TOKEN) console.error("⚠ verdict recorded but NOT DELIVERED — TELEGRAM_BOT_TOKEN absent. Recorded is not reached.");
  else {
    /*
      PLAIN TEXT, NO parse_mode. A verdict's evidence quotes identifiers —
      tool_use, BOT.includes, snake_case names — and Telegram's Markdown
      treats _ and * as entities, so a delivery failed at byte 486 on an
      underscore. A channel that drops a warning because of punctuation in
      the warning is not a channel. Formatting is worth nothing here;
      arrival is worth everything.
    */
    const icon = cmd === "FALSE" ? "🚨" : "❔";
    const text = [`${icon} ${cmd} — from a checker, not from the agent it is about`, ``,
      `claim: ${claim}`, flag("evidence") ? `observed: ${flag("evidence")}` : `observed: NOT STATED`,
      ``, `by ${flag("by", "unnamed-checker")} · this reached you directly; nothing summarised it`, ``, drivingLine()].join("\n");
    const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: CHAT, text }) }).then((x) => x.json()).catch(() => null);
    console.log(r?.ok ? "delivered to Telegram" : `⚠ NOT DELIVERED: ${r?.description ?? "network"} — recorded is not reached`);
  }
}
