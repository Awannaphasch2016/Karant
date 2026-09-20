#!/usr/bin/env node
/*
  verdict-checkpoint — fires on SubagentStop.

  Anak, 2026-09-21: "mechanize it using hooks on that intelligent unit, so
  the hook reaches ME, not you."

  verdict.mjs already pushes when a checker RECORDS something. This catches
  the other case, which is the one that actually happened tonight: an agent
  FINDS something and the finding never becomes a row — it goes into its
  report, the implementing agent reads the report, and the implementing agent
  decides what survives.

  So on every subagent stop this reads the agent's own transcript for
  verdict-shaped language, and if it found something while recording nothing,
  it says so ON HIS PHONE, naming the agent. It does not summarise the
  finding — it quotes the line and says a finding was not recorded, because a
  hook that paraphrases is another filter, which is the defect.

  It NEVER blocks and never fails the agent. A checkpoint that can break the
  work gets removed, and then it checks nothing.
*/
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const SIGNALS = [
  /\bUNVERIFIABLE\b/, /\bFALSE\b/, /could not (?:verify|establish|confirm)/i,
  /cannot (?:verify|establish|confirm)/i, /\bnot proven\b/i, /no evidence (?:for|that)/i,
];

let input = "";
try { input = readFileSync(0, "utf8"); } catch {}
let payload = {}; try { payload = JSON.parse(input); } catch {}
const tp = payload.transcript_path;
if (!tp) process.exit(0);

let hits = [];
try {
  const lines = readFileSync(tp, "utf8").split("\n").slice(-400);
  for (const l of lines) {
    let d; try { d = JSON.parse(l); } catch { continue; }
    const txt = typeof d?.message?.content === "string" ? d.message.content
      : Array.isArray(d?.message?.content) ? d.message.content.filter((c) => c.type === "text").map((c) => c.text).join(" ") : "";
    if (!txt) continue;
    for (const re of SIGNALS) {
      const m = txt.match(new RegExp(`.{0,90}${re.source}.{0,90}`, re.flags.includes("i") ? "i" : ""));
      if (m) { hits.push(m[0].replace(/\s+/g, " ").trim()); break; }
    }
  }
} catch { process.exit(0); }
if (!hits.length) process.exit(0);

// Did it RECORD anything? A finding that became a row has already reached him.
let recorded = 0;
try {
  const rows = JSON.parse(execFileSync("node", ["scripts/record.mjs", "read", "--json"],
    { encoding: "utf8", maxBuffer: 64e6, timeout: 25000 })).rows ?? [];
  // The window is overridable ONLY so both branches can be canaried. A hook
  // whose suppression path is proven and whose alarm path is not is half a
  // check, and the half that matters is the one that speaks.
  const since = Date.now() - (Number(process.env.KARANT_VERDICT_WINDOW_MIN ?? 20) * 60e3);
  recorded = rows.filter((r) => String(r.ref ?? "").startsWith("verdict:") && Date.parse(r.at) > since).length;
} catch { /* unreadable record: report anyway — silence is the thing being detected */ }
if (recorded > 0) process.exit(0);

const TOKEN = process.env.TELEGRAM_BOT_TOKEN, CHAT = process.env.KARANT_OPS_CHAT ?? "-1004395486854";
if (!TOKEN) process.exit(0);
const text = ["⚠️ *an agent found something and recorded nothing*", "",
  "It stopped with verdict-shaped language in its own transcript and wrote no verdict row,",
  "so the only path from that finding to you is the agent that reads its report.",
  "", "*its words, not a summary:*",
  ...hits.slice(0, 3).map((h) => `> ${h.slice(0, 200)}`),
  "", "_this reached you from a hook on the unit, not from the implementing agent_"].join("\n");
try {
  await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: CHAT, parse_mode: "Markdown", text }) });
} catch {}
process.exit(0);
