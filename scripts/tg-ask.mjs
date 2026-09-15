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
const kb = opts.map(o => {
  const label = o.slice(0, 40);
  if (Buffer.byteLength(`q:${qid}:${label}`) > 64) { console.error(`option too long for callback: ${o}`); process.exit(2); }
  return [{ text: label, callback_data: `q:${qid}:${label}` }];
});
const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ chat_id: ANAK, parse_mode: "Markdown", text: `⚖ *${q}*`, reply_markup: { inline_keyboard: kb } }) });
const j = await r.json();
if (!j.ok) { console.error(j.description); process.exit(5); }
console.log(`asked · qid ${qid} — answer will land on the record as csw:${qid}`);
