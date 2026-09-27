#!/usr/bin/env node
/*
  main-thread-guard — fires on PreToolUse for Edit|Write.

  Anak, 2026-09-21 04:05: "anything that can be lifted off the main thread,
  lift it off. Create an agent or a CLI of any kind. That is your job."

  He has said this four times and the main thread kept building anyway. So it
  stops being a promise. This counts what the MAIN session edits in a turn and
  tells HIM — not the agent — when the main thread is doing the work again.

  IT DOES NOT BLOCK. A checkpoint that can break the work gets removed, and
  then it checks nothing (the lane.mjs lesson). It reports, to him, over the
  channel that does not pass through the agent being reported on.

  It is DELIBERATELY BLIND to a subagent's edits: `CLAUDE_AGENT` is set inside
  one, and work done there is the lift working, not the failure.

  The threshold is a judgement, not a law: a couple of edits is a dispatch
  writing an agent file; a dozen is the main thread implementing.
*/
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { drivingLine } from "../lib/driving.mjs";

let input = ""; try { input = readFileSync(0, "utf8"); } catch {}
let p = {}; try { p = JSON.parse(input); } catch {}

// Inside a subagent this is the lift working. Say nothing.
if (process.env.CLAUDE_AGENT || process.env.CLAUDE_SUBAGENT) process.exit(0);

const path = p?.tool_input?.file_path ?? "";
// Writing an agent, a hook or a CLI IS the lift. Never count it against itself.
if (/\.claude\/agents\/|scripts\/hooks\/|\.claude\/skills\//.test(path)) process.exit(0);
// Records and docs are not implementation.
if (/^docs\/|\.md$|\.jsonl$/.test(path.replace(/^.*\/karant\//, ""))) process.exit(0);

const DIR = "/tmp/claude-1000/-workspaces-karant";
const F = `${DIR}/main-thread-edits.json`;
if (!existsSync(DIR)) { try { mkdirSync(DIR, { recursive: true }); } catch {} }

let st = { turn: p?.session_id ?? "?", n: 0, told: false, files: [] };
try { st = JSON.parse(readFileSync(F, "utf8")); } catch {}
if (st.turn !== (p?.session_id ?? "?")) st = { turn: p?.session_id ?? "?", n: 0, told: false, files: [] };
st.n++; if (path && !st.files.includes(path)) st.files.push(path);
try { writeFileSync(F, JSON.stringify(st)); } catch {}

const THRESHOLD = Number(process.env.KARANT_MAIN_THREAD_EDITS ?? 8);
if (st.n < THRESHOLD || st.told) process.exit(0);
st.told = true; try { writeFileSync(F, JSON.stringify(st)); } catch {}

const TOKEN = process.env.TELEGRAM_BOT_TOKEN, CHAT = process.env.KARANT_OPS_CHAT ?? "-1004395486854";
if (!TOKEN) process.exit(0);
const text = ["⬆️ the main thread is doing the work again", "",
  `${st.n} edits to implementation files in this session, none of them in a subagent.`,
  "", "files:", ...st.files.slice(0, 6).map((f) => `  ${f.replace(/^.*\/karant\//, "")}`),
  "", "ruling seq 788: anything that can be lifted off the main thread must be.",
  "This reached you from a hook, not from the agent it is about.", "", drivingLine()].join("\n");
try {
  await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: CHAT, text, disable_notification: true }) });
} catch {}
process.exit(0);
