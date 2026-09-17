#!/usr/bin/env node
// tg-close — POKA-YOKE closure: edits the card itself (keyboard removed,
// state shown), so tapping an answered CSW is impossible, not intercepted.
//   node scripts/tg-close.mjs <qid> "resolution text"
// Falls back to the bot's stale-guard (state.closed) when the card predates
// the asks sidecar and its message id is unknown.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
if (!TOKEN) { console.error("REFUSED: need TELEGRAM_BOT_TOKEN"); process.exit(3); }
const [qid, ...rest] = process.argv.slice(2);
const why = rest.join(" ");
if (!qid || !why) { console.error('tg-close <qid> "resolution"'); process.exit(2); }
const sidecar = "/tmp/claude-1000/-workspaces-karant/tg-asks.jsonl";
let card = null;
if (existsSync(sidecar)) for (const l of readFileSync(sidecar, "utf8").split("\n"))
  { try { const r = JSON.parse(l); if (r.qid === qid) card = r; } catch {} }
if (card) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/editMessageText`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: card.chat, message_id: card.message_id, parse_mode: "Markdown",
      text: `⚖ *${card.q}*\n\n🔒 *answered:* ${why}` }) });
  const j = await res.json();
  if (j.ok) { console.log(`card ${qid} edited closed — buttons gone (poka-yoke)`); process.exit(0); }
  console.error(`edit failed (${j.description}) — falling back to guard`);
}
const p = "/tmp/claude-1000/-workspaces-karant/tgbot-state.json";
const d = existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {};
(d.closed ??= {})[qid] = why;
writeFileSync(p, JSON.stringify(d));
console.log(`closed ${qid} via guard (no stored message id)`);
