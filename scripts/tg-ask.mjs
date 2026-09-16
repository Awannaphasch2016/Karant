#!/usr/bin/env node
// tg-ask — the seat pushes a CSW question to the principal's Telegram.
//   node scripts/tg-ask.mjs "Question text" "Option A" "Option B" ...
// Options become inline buttons; a tap lands on the record (ref csw:<qid>)
// and the card edits into its receipt. The seat reads the answer back from
// the record — the SAME loop as every other verdict, no side channel.
// Option labels ride in callback_data (Telegram cap: 64 bytes) — keep them short.
const TOKEN = process.env.TELEGRAM_BOT_TOKEN, ANAK = process.env.TELEGRAM_ANAK_CHAT_ID;
if (!TOKEN || !ANAK) { console.error("REFUSED: need TELEGRAM_BOT_TOKEN + TELEGRAM_ANAK_CHAT_ID"); process.exit(3); }
const [q, ...opts] = process.argv.slice(2);
if (!q || opts.length < 2) { console.error('tg-ask "question" "opt1" "opt2" [...]'); process.exit(2); }
const qid = Math.random().toString(36).slice(2, 8);
// FULL TEXT LIVES IN THE BODY (4096-char room), buttons are NUMBERS — nothing
// truncates, and the 64-byte callback wall stops shaping the prose.
// (Anak's catch 2026-09-16: option labels were slicing at 40.)
const body = `⚖ *${q}*\n\n` + opts.map((o,i)=>`*${i+1}.* ${o}`).join("\n\n");
const row = opts.map((o,i)=>({ text: String(i+1), callback_data: `q:${qid}:${i+1}· ${o.slice(0,30)}` }));
const kb = [row, [{ text: "✍️ other (type it)", callback_data: `q:${qid}:✍️` }]];
const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ chat_id: ANAK, parse_mode: "Markdown", text: body, reply_markup: { inline_keyboard: kb } }) });
const j = await r.json();
if (!j.ok) { console.error(j.description); process.exit(5); }
// remember the card so closure can EDIT it (poka-yoke: an answered card's
// buttons cease to exist). Append-only sidecar — no contention with bot state.
const { appendFileSync } = await import("node:fs");
appendFileSync("/tmp/claude-1000/-workspaces-karant/tg-asks.jsonl",
  JSON.stringify({ qid, message_id: j.result.message_id, chat: ANAK, q, at: new Date().toISOString() }) + "\n");
console.log(`asked · qid ${qid} · msg ${j.result.message_id} — answer lands as csw:${qid}`);

// ambient scope (seat rule: comments bind to the current scope by default)
try {
  const sc = process.env.TG_SCOPE ?? `card:${qid}`;
  if (sc) (await import("node:fs")).writeFileSync("/tmp/claude-1000/-workspaces-karant/tg-scope", JSON.stringify({ scope: sc, at: new Date().toISOString() }));
} catch {}
