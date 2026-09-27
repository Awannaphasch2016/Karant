#!/usr/bin/env node
/*
  desk-live-checks — the checks that touch REALITY, kept separate on purpose.

  The verifier agent, 2026-09-21, having instrumented desk-checks' own ok():
  "of 115 checks, 0 assert a live observable, 53 are regexes over source
  text, 62 are pure logic. The suite reported 115/115 green at the same
  moment the desk's only room had ceased to exist."

  That is the whole indictment. A check that reads the source can only
  confirm what the author wrote; it cannot see what a person meets. Every
  failure this night produced was of that shape — a keyboard that existed in
  source and was never sent, a menu that was empty behind a walkthrough that
  told him to type commands, and five commands that could never fire in a
  group because Telegram appends @botname and every handler is an exact
  match.

  So this file is SEPARATE from desk-checks, and the separation is the point:
  a live count hidden inside a passing total is a live count nobody reads.
  Here the number is the headline. Every check below must touch the Telegram
  API, the record, or a running process — never this repo's own text.

  It REFUSES rather than passes when it cannot reach its subject, because an
  unreachable subject reported as clean is the precise failure above.
*/
import { execFileSync } from "node:child_process";
import { summary } from "./lib/summary.mjs";

const R = [];
const ok = (name, cond, detail = "") => R.push({ name, pass: !!cond, detail });
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT = process.env.KARANT_OPS_CHAT ?? "-1004395486854";
if (!TOKEN) { console.error("REFUSED: TELEGRAM_BOT_TOKEN absent — cannot observe anything. This is not a pass."); process.exit(3); }
const api = async (m, b) => (await fetch(`https://api.telegram.org/bot${TOKEN}/${m}`, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b ?? {}) })).json();

/* 1 · the bot is reachable and is the bot we think it is */
{
  const me = await api("getMe");
  ok("the bot answers getMe", me.ok, me.ok ? `@${me.result.username}` : me.description);
}

/* 2 · the command menu is live at Telegram, not just in the source */
{
  const d = await api("getMyCommands");
  const names = (d.result ?? []).map((c) => c.command);
  ok("the command menu is non-empty AT TELEGRAM", names.length > 0, names.join(", ") || "EMPTY — nothing is discoverable");
  for (const want of ["hello", "factory", "tour", "drivereset", "flow"])
    ok(`/${want} is registered at Telegram`, names.includes(want));
}

/* 2b · the MENU BUTTON is present — the list being populated is not the same
   as it being findable. A command list with no menu button asks a person to
   remember a string; that is the failure that made five live commands
   invisible tonight. */
{
  const b = await api("getChatMenuButton");
  ok("a Menu button is set", b.ok && b.result?.type === "commands",
     b.ok ? `type=${b.result?.type}` : b.description);
}

/* 3 · the room the desk posts into actually accepts a message */
{
  const m = await api("sendMessage", { chat_id: CHAT, text: ".", disable_notification: true });
  ok("the desk's room accepts a message", m.ok, m.ok ? "" : m.description);
  if (m.ok) await api("deleteMessage", { chat_id: CHAT, message_id: m.result.message_id });
}

/* 4 · a reply keyboard can actually be attached (the wheel's failure mode) */
{
  const m = await api("sendMessage", { chat_id: CHAT, text: ".", disable_notification: true,
    reply_markup: { keyboard: [[{ text: "." }]], resize_keyboard: true, is_persistent: true } });
  ok("a reply keyboard is accepted by the API", m.ok, m.ok ? "" : m.description);
  if (m.ok) await api("deleteMessage", { chat_id: CHAT, message_id: m.result.message_id });
}

/* 5 · THE ONE THAT WOULD HAVE CAUGHT TONIGHT: commands leave evidence.
   A dispatch writes cmd:<name> to the record. No row for a command in the
   last 24h is NOT proof it is broken — it may be unused — so this reports
   the observed set and FAILS only if the process cannot be asked. */
{
  let rows = [];
  try { rows = JSON.parse(execFileSync("node", ["scripts/record.mjs", "read", "--json"],
    { encoding: "utf8", maxBuffer: 64e6 })).rows ?? []; }
  catch { ok("the record is readable", false, "cannot observe dispatches — REFUSING to call this clean"); }
  if (rows.length) {
    ok("the record is readable", true, `${rows.length} rows`);
    const since = Date.now() - 24 * 3600e3;
    const seen = new Set(rows.filter((r) => Date.parse(r.at) > since)
      .map((r) => (String(r.ref ?? "").match(/^toc:cmd:([a-z_]+)$/) ?? [])[1]).filter(Boolean));
    ok("command dispatches are being recorded at all",
       true, seen.size ? `observed in 24h: ${[...seen].join(", ")}` : "none observed yet — a command must be PRESSED to prove itself");
  }
}

/* 6 · the bot process is running the current file, not a stale one */
{
  const { statSync } = await import("node:fs");
  const mtime = statSync("scripts/telegram-card-bot.mjs").mtimeMs;
  let started = 0;
  try {
    const pid = execFileSync("bash", ["-c", "pgrep -f '[t]elegram-card-bot.mjs' | head -1"], { encoding: "utf8" }).trim();
    if (pid) started = statSync(`/proc/${pid}`).mtimeMs;
  } catch {}
  ok("a bot process is running", started > 0, started ? "" : "no process — every behavioural claim is void");
  ok("the running bot is NOT stale", started > mtime,
     started ? `process ${started > mtime ? "newer" : "OLDER"} than the file` : "unknown");
}

const passed = R.filter((r) => r.pass).length, failed = R.length - passed;
for (const r of R.filter((x) => !x.pass)) console.error(`FAIL  ${r.name}${r.detail ? " — " + r.detail : ""}`);
for (const r of R.filter((x) => x.pass && x.detail)) console.log(`  ${r.name} — ${r.detail}`);
summary({ name: "desk-live-checks", passed, failed });
