#!/usr/bin/env node
// tg-send — results-delivery: the seat posts INTO the principal's Telegram.
// Closes the loop "I finish something -> it reaches your thumb", instead of
// results living only on the record waiting to be noticed.
//   node scripts/tg-send.mjs "text"            -> Anak
//   node scripts/tg-send.mjs --seat top "text" -> an enrolled seat, and the
//      same text is mirrored to Anak (outward stays visible to the principal)
// Needs TELEGRAM_BOT_TOKEN (+ TELEGRAM_ANAK_CHAT_ID); seat ids from bot state.
import { readFileSync, existsSync } from "node:fs";
const TOKEN = process.env.TELEGRAM_BOT_TOKEN, ANAK = process.env.TELEGRAM_ANAK_CHAT_ID;
if (!TOKEN || !ANAK) { console.error("REFUSED: need TELEGRAM_BOT_TOKEN + TELEGRAM_ANAK_CHAT_ID (doppler ai-pilot/dev)"); process.exit(3); }
const argv = process.argv.slice(2);
const si = argv.indexOf("--seat");
const seat = si >= 0 ? argv[si+1] : null;
const text = (si<0 ? argv : argv.filter((a,i)=>i!==si&&i!==si+1)).join(" ").trim();
if (!text) { console.error("nothing to send"); process.exit(2); }
let chat = ANAK, thread = null;
// TG_ROOM=fleet|receipts|opslog -> the backstage topic (frontstage/backstage:
// ops trail to the room, conversation stays 1:1). Unknown room refuses.
if (process.env.TG_ROOM) {
  try {
    const st = JSON.parse(readFileSync("/tmp/claude-1000/-workspaces-karant/tgbot-state.json","utf8"));
    const t = st.opsRoom?.topics?.[process.env.TG_ROOM];
    if (!t) { console.error(`REFUSED: room "${process.env.TG_ROOM}" unknown (have: ${Object.keys(st.opsRoom?.topics ?? {}).join(",") || "none — /ops-setup first"})`); process.exit(4); }
    chat = st.opsRoom.chat; thread = t;
  } catch (e) { console.error("REFUSED: ops-room state unreadable — " + e.message); process.exit(4); }
}
if (seat) {
  const st = "/tmp/claude-1000/-workspaces-karant/tgbot-state.json";
  const seats = existsSync(st) ? (JSON.parse(readFileSync(st,"utf8")).seats ?? {}) : {};
  const hit = Object.entries(seats).find(([,v])=>v.seat===seat);
  if (!hit) { console.error(`REFUSED: seat "${seat}" not enrolled`); process.exit(4); }
  chat = hit[0];
}
const send = async (id, t) => { const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:id,text:t,...(thread&&id===chat?{message_thread_id:thread}:{})})}); const j = await r.json(); if(!j.ok){console.error(j.description);process.exit(5);} };
await send(chat, text);
if (seat && chat !== ANAK) await send(ANAK, `📤 sent to ${seat}: ${text.slice(0,200)}`);
console.log(`delivered -> ${seat ?? "anak"}`);

// ambient scope (seat rule: comments bind to the current scope by default)
try {
  const sc = process.env.TG_SCOPE;
  if (sc) (await import("node:fs")).writeFileSync("/tmp/claude-1000/-workspaces-karant/tg-scope", JSON.stringify({ scope: sc, at: new Date().toISOString() }));
} catch {}
