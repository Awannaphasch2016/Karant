#!/usr/bin/env node
/*
  tg-room — create and post to a ROOM in the ops group.

  A [[Room]] is a bounded set of decisions sharing a MODE, with a sign short
  enough to route by and an occupancy count visible from outside. Anak,
  2026-09-20: semantic rulings should arrive as their own stream so a mint
  decision does not interleave with a client deadline — "so I can make
  decisions or consume information with it, just semantics, separate from the
  main conversation thread."

  THE BINDING LIVES ON THE RECORD, NOT HERE. `/ops-setup` wrote
  "group <id> topics {json}" and this reads the LATEST such row, so a room
  added by one body is visible to every other. Nothing about the group is
  hard-coded; a script that held the id would be a second source of truth.

    tg-room list
    tg-room create <key> <emoji+name>
    tg-room post <key> <<< "text"        # markdown-ish, Telegram MarkdownV2-safe subset
*/
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
if (!TOKEN) { console.error("REFUSED: TELEGRAM_BOT_TOKEN not set"); process.exit(3); }

const tg = async (method, body) => {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const d = await r.json();
  if (!d.ok) throw new Error(`${method}: ${d.description ?? "unknown"}`);
  return d.result;
};

/* The record is the substrate; this is a projection of it. */
function binding() {
  const out = execFileSync("node", ["scripts/record.mjs", "read", "--limit", "600", "--json"],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  let rows = JSON.parse(out);
  rows = Array.isArray(rows) ? rows : rows.rows ?? [];
  let found = null;
  for (const r of rows) {
    const m = JSON.stringify(r).match(/group (-?\d+) topics (\{[^}]*\})/);
    if (m) found = { chat: m[1], topics: JSON.parse(m[2].replace(/\\"/g, '"')), seq: r.seq };
  }
  if (!found) { console.error("REFUSED: no ops-room binding on the record — run /ops_setup in the group first"); process.exit(4); }
  return found;
}

const [cmd, key, ...rest] = process.argv.slice(2);
const b = binding();

if (cmd === "list") {
  console.log(`group ${b.chat}  (bound at seq ${b.seq})`);
  for (const [k, id] of Object.entries(b.topics)) console.log(`  ${k.padEnd(12)} thread ${id}`);
  process.exit(0);
}

if (cmd === "create") {
  if (b.topics[key]) { console.log(`${key} already exists — thread ${b.topics[key]}`); process.exit(0); }
  const t = await tg("createForumTopic", { chat_id: b.chat, name: rest.join(" ") || key });
  const topics = { ...b.topics, [key]: t.message_thread_id };
  execFileSync("node", ["scripts/record.mjs", "append", "--kind", "binding", "--channel", "telegram",
    "--actor", "karant", "--trust", "system", "--ref", `ops-room:${key}`,
    "--body", `group ${b.chat} topics ${JSON.stringify(topics)}`], { stdio: "inherit" });
  console.log(`created ${key} -> thread ${t.message_thread_id}`);
  process.exit(0);
}

if (cmd === "post") {
  const id = b.topics[key];
  if (!id) { console.error(`REFUSED: no room named "${key}". Rooms: ${Object.keys(b.topics).join(", ")}`); process.exit(5); }
  const text = rest.length ? rest.join(" ") : readFileSync(0, "utf8");
  /* Telegram caps a message at 4096 chars. Split on blank lines so a card is
     never cut mid-sentence — a truncated decision card is a silent cap, which
     is the failure rule 8 of the seat rules exists against. */
  const chunks = [];
  let cur = "";
  for (const para of text.split("\n\n")) {
    if ((cur + "\n\n" + para).length > 3800) { chunks.push(cur); cur = para; }
    else cur = cur ? `${cur}\n\n${para}` : para;
  }
  if (cur) chunks.push(cur);
  for (const c of chunks) await tg("sendMessage", { chat_id: b.chat, message_thread_id: id, text: c, parse_mode: "Markdown", disable_web_page_preview: true });
  console.log(`posted ${chunks.length} message(s) to ${key}`);
  process.exit(0);
}

console.error("usage: tg-room list | create <key> <name> | post <key>");
process.exit(2);
