#!/usr/bin/env node
/*
  claim-done — a worker says it finished, and hands the person the confirm.

  Anak, 2026-09-21 04:40: "instead of done it should be DO. And when it's
  done, you come to me and say you're done. Then I verify, and that done can
  be attached to the last message where you claim what you did."

  The direction of the old `✅ done` was backwards: it asked a person to
  assert completion of work he had not done, against an item that had usually
  scrolled out of view. factory-first-run was closed that way at 20:59 with
  zero factory runs on the record.

  So completion is now a CLAIM with a confirm attached to it. The button and
  the claim are the same message, which makes resolving the wrong thing
  structurally impossible rather than merely unlikely — no state, no
  "current item", nothing to drift.

  A claim carries its EVIDENCE or says it has none. "I finished" without
  evidence is exactly the sentence the whole night was spent distrusting.

    node scripts/claim-done.mjs <queue-id> --did "<what was done>" \
        [--evidence "<command output, seq, url>"] [--by <worker>]
*/
import { execFileSync } from "node:child_process";

const [id, ...rest] = process.argv.slice(2);
const flag = (n, d = null) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : d; };
if (!id || !flag("did")) {
  console.error('usage: claim-done <queue-id> --did "<what>" [--evidence "<...>"] [--by <worker>]');
  process.exit(2);
}
const by = flag("by", "a worker");
const ev = flag("evidence");

execFileSync("node", ["scripts/record.mjs", "append", "--kind", "signal", "--channel", "app",
  "--actor", by, "--trust", "system", "--ref", `claim:${id}`,
  "--body", `CLAIM ${id} done by ${by} · did: ${flag("did")} · evidence: ${ev ?? "NONE STATED"}`],
  { encoding: "utf8" });

const TOKEN = process.env.TELEGRAM_BOT_TOKEN, CHAT = process.env.KARANT_OPS_CHAT ?? "-1004395486854";
if (!TOKEN) { console.error("⚠ claim recorded but NOT DELIVERED — TELEGRAM_BOT_TOKEN absent. He cannot confirm what never reached him."); process.exit(3); }
const text = [`🧾 ${by} claims ${id} is done`, ``, flag("did"), ``,
  ev ? `evidence: ${ev}` : `evidence: NONE STATED — this claim rests on the worker's word alone`,
  ``, `You decide. The buttons below belong to THIS claim and nothing else.`].join("\n");
const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, { method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ chat_id: CHAT, text, reply_markup: { inline_keyboard: [[
    { text: "✅ agreed — resolve it", callback_data: `clm:ok:${id}`.slice(0, 60) },
    { text: "✗ not done", callback_data: `clm:no:${id}`.slice(0, 60) }]] } }) }).then((x) => x.json());
console.log(r?.ok ? `claim delivered — awaiting Anak's confirm on message ${r.result.message_id}` : `⚠ NOT DELIVERED: ${r?.description}`);
