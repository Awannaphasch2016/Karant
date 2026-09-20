#!/usr/bin/env node
// telegram-card-bot — the card interface, live, long-polling.
//
// The mock (artifact 5e783fd1) is the spec: `toc` -> your desk as inline
// buttons with briefs; tap an item -> the verdict card; a verdict -> APPENDED
// TO THE SHARED RECORD (seq'd, unforgeable) and the message edited to its
// receipt. Long-poll on purpose: no webhook, no public URL, runs on this box
// today and any body tomorrow. Speaks ONLY to TELEGRAM_ANAK_CHAT_ID — any
// other chat gets silence (a room is a room; Karant answers its principal).
//
// Env (doppler ai-pilot/dev): TELEGRAM_BOT_TOKEN · TELEGRAM_ANAK_CHAT_ID ·
// OPS_LOG_DB_URL (via ops/dev for record appends — run under BOTH configs or
// pass OPS_LOG_DB_URL through).
import { readFileSync, writeFileSync } from "node:fs";
import { alarmDecisions } from "./lib/fleet-alarm.mjs";
import { parseQueue, tocOrder, queueDelta } from "./lib/queue.mjs";
import { STATIONS as FST, TYPES as FTY, stationCard, gateCard, runCard, LEGEND as FLEG } from "./lib/factory-cards.mjs";
import { renderRoom, TOURED as ROOM_TOURED, health, digPage, parseUnits, prioritiesRoom } from "./lib/rooms.mjs";
import { readFileSync as _rf } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const ANAK = String(process.env.TELEGRAM_ANAK_CHAT_ID ?? "");
if (!TOKEN || !ANAK) { console.error("REFUSED: need TELEGRAM_BOT_TOKEN and TELEGRAM_ANAK_CHAT_ID"); process.exit(3); }
const API = `https://api.telegram.org/bot${TOKEN}`;
const BOOK = "https://claude.ai/code/artifact/db2364d0-33c0-4524-80db-68903586c5bf";

/*
  REPLY THREAD, set per incoming ops-room message and cleared after.

  Every handler below calls tg("sendMessage", { chat_id, ... }) with no notion
  of topics, because for a year there was one destination. Once a room can be
  SPOKEN INTO, an answer that ignores the thread lands in General — the reader
  asks in `semantics` and is answered somewhere they are not looking, which is
  the Split-surface failure the rooms exist to avoid.

  Threading it through every call site would touch dozens of sends and is the
  kind of wide edit that breaks a working bot. This injects it once, at the
  single place every send already passes through, and ONLY when the caller
  did not set a thread itself and the destination is the ops room.
*/
let replyThread = null;
const THREADED = new Set(["sendMessage", "sendPhoto", "sendDocument", "sendChatAction"]);

const tg = async (method, body) => {
  if (replyThread && THREADED.has(method) && body && body.message_thread_id == null
      && state.opsRoom && String(body.chat_id) === String(state.opsRoom.chat)) {
    body = { ...body, message_thread_id: replyThread };
  }
  const r = await fetch(`${API}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!j.ok) console.error(`${method}: ${j.description}`);
  return j.result;
};
const sh = (c, a) => { try { return execFileSync(c, a, { cwd: REPO, encoding: "utf8", stdio: ["ignore","pipe","pipe"], timeout: 120000 }); } catch (e) { return null; } };

const desk = () => {
  const raw = sh("node", ["scripts/toc.mjs","--for","human","--json"]);
  if (!raw) return null;
  const d = JSON.parse(raw);
  // seat-resolved items leave EVERY projection here, at the source —
  // deal, browse and counts can then never disagree (rule 16 / projection law)
  d.items = d.items.filter((i) => !state.done?.[i.id]);
  return d;
};
const recordAnswer = (item, choice, actor = "anak") => {
  // THE BODY IS WHAT WAS SAID, NOT WHO SAID IT. Anak, 2026-09-20, after
  // "Run it" landed as seq 628 with body `anak-phone`: the words went into
  // the PAYLOAD and every reader prints the BODY, so the ops-log room and
  // the reply both looked empty and the reply could only say "noted".
  // Provenance moves into the payload where it belongs; the sentence takes
  // the body. Actor and channel already carry who and where.
  const body = String(choice ?? "").trim().slice(0, 3500) || `(empty) ${item}`;
  const out = sh("node", ["scripts/record.mjs","append","--kind","binding","--channel","telegram",
    "--actor", actor, "--trust","authenticated:telegram","--recorded-body", body,
    "--ref",`toc:${item}`,"--payload",JSON.stringify({ tg_answer: item, choice, via: actor + "-phone" })]);
  return out ? out.trim().split("\n")[0] : null; // "appended: <seq>|<ts> …"
};

const deskPayload = () => {
  const d = desk();
  if (!d) return null;
  const SHOW = 12;
  const rows = d.items.slice(0, SHOW).map(i => [{ text: `${i.id} · ${i.text.slice(0, 40)}`, callback_data: `open:${i.id}` }]);
  rows.push([{ text: `⚖ deal one at a time (${d.items.length})`, callback_data: "toc" }]);
  const unknown = d.sources.filter(s => /UNKNOWN|UNREACHABLE/.test(s)).length;
  return { text: `📋 *All — showing ${Math.min(12,d.items.length)} of ${d.items.length}* (the desk deals these one at a time; this is the browse fallback) · ${stamp()}\n_${unknown ? unknown+" source UNKNOWN — real count may be higher" : "no source UNKNOWN"}_`,
           kb: { inline_keyboard: rows } };
};
// CSW typing: the ask is DERIVED from the item's state — a question form,
// never a container title (desk-v2, Anak's ruling g-20260915-844c50).
const askOf = (i) => {
  const L = i.labels ?? [];
  if (i.id.startsWith("tg:")) return { q: `🗣 Your own note awaits handling — still wanted?`, verbs: ["done","park"] };
  if (L.includes("needs-info") || L.includes("anak-comment")) return { q: `❓ An answer is owed on ${i.id} — settle it?`, verbs: ["approve","park"] };
  if (L.includes("ready-for-human")) return { q: `🫱 Only your hands can do ${i.id} — commit to it now?`, verbs: ["approve","park"] };
  if (i.src === "gaps") return { q: `🕳 Is this still a real gap?`, verbs: ["approve","park"] };
  return { q: `⚖ Ruling requested on ${i.id}:`, verbs: ["approve","park"] };
};
// QUESTION-MINING (Anak's pick, csw seq 117/118): for tracker items the card
// quotes the ACTUAL open question from the issue thread — the last
// question-mark sentence of the most recent comment — never a template alone.
// One gh call per deal, cached for the process lifetime; mining failure is
// said, not papered over.
const qMineCache = new Map();
const mineQuestion = (id) => {
  if (qMineCache.has(id)) return qMineCache.get(id);
  let out = null;
  if (id.startsWith("#")) {
    const raw = sh("gh", ["issue","view",id.slice(1),"--repo","Nordize/karant","--json","comments","--jq",
      '[.comments[].body] | reverse | .[0:3] | join("\n---\n")']);
    if (raw) {
      const qs = raw.replace(/\r/g,"").split(/\n/).filter(l => l.includes("?") && !l.startsWith(">") && l.trim().length > 15);
      if (qs.length) out = qs[qs.length - 1].trim().slice(0, 280);
    }
  }
  qMineCache.set(id, out);
  return out;
};

// WORKING CELLS over the deck (Anak 09-17: "group a scope of work with a
// shared priority"): Desk deals SCOPES first, priorities-ordered; a tapped
// scope deals its own cards. Issues stay the atoms underneath. The
// classifier is keyword-honest: unmatched lands in core, nothing dropped.
const SCOPES = [
  { key: "robert",  label: "🔴 Robert — accounting", test: (i) => /robert|accounting/i.test(i.text) },
  { key: "factory", label: "🟠 Factory — EOM contract", test: (i) => /factory|DSL|station|chain|solver|virtual walk|v2\b/i.test(i.text) },
  { key: "wwp",     label: "🟠 WWP — ISO phase 2", test: (i) => /wwp|wewebplus|iso\b|pita|\bjo\b/i.test(i.text) },
  { key: "yuanta",  label: "🟡 Yuanta — SFT/bugs", test: (i) => /yuanta|kob|p'bank|hft|\bdr\b|dell/i.test(i.text) },
  { key: "seats",   label: "👥 Seats & users", test: (i) => /seat|telegram|\bline\b|onnut|cohort|tutorial|andres|chula/i.test(i.text) },
  { key: "core",    label: "🔧 Karant core & ops", test: () => true },
];
const scopeOf = (i) => SCOPES.find((sc) => sc.test(i)).key;
const sendScopes = async (chat) => {
  const d = desk();
  if (!d || !d.items.length) return tg("sendMessage", { chat_id: chat, text: d ? "desk clear — nothing needs you." : "desk UNREACHABLE — UNKNOWN, not empty." });
  const counts = {};
  for (const i of d.items) counts[scopeOf(i)] = (counts[scopeOf(i)] ?? 0) + 1;
  const kb = SCOPES.filter((sc) => counts[sc.key]).map((sc) => [{ text: `${sc.label} (${counts[sc.key]})`, callback_data: `scope:${sc.key}` }]);
  await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown",
    text: `📋 *Pick a lane* — ${d.items.length} open, grouped by scope (priorities order).\n_Tap one; the deck deals only that lane's cards._`,
    reply_markup: { inline_keyboard: kb } });
};

const dealCSW = async (chat, idx = 0, scope = null) => {
  state.deckIdx = idx; saveState();
  const d = desk();
  scope ??= state.scopeLane ?? null;
  if (d && scope) { d.items = d.items.filter((i) => scopeOf(i) === scope); }
  if (!d || !d.items.length) return tg("sendMessage", { chat_id: chat, text: d ? "desk clear — nothing needs you." : "desk UNREACHABLE — UNKNOWN, not empty." });
  const i = d.items[idx % d.items.length];
  const a = askOf(i);
  const mined = mineQuestion(i.id);
  const gh = i.id.startsWith("#") ? `https://github.com/Nordize/karant/issues/${i.id.slice(1)}` : null;
  const kb = [[{ text: "✅ Approve", callback_data: `a:approve:${i.id}` }, { text: "🅿 Park", callback_data: `a:park:${i.id}` }],
              [{ text: "ℹ️ More", callback_data: `more:0:${i.id}` }, { text: "💬 Discuss", callback_data: `d:${i.id}` }],
              [{ text: `⏭ next (${(idx%d.items.length)+1}/${d.items.length})`, callback_data: `deal:${idx+1}` }, { text: "📋 all", callback_data: "all" }, ...(gh ? [{ text: "↗", url: gh }] : [])]];
  await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown",
    text: `*${a.q}*\n${esc0(i.text)}${mined ? `\n\n❓ _the open question:_\n"${esc0(mined)}"` : (i.id.startsWith("#") ? `\n\n_(no question found in the thread — ℹ️ More for context)_` : "")}`,
    reply_markup: { inline_keyboard: kb } });
  return i.id;
};
// Escape for LEGACY Markdown (what our cards declare) — ONLY the four
// characters that renderer consumes. The old MarkdownV2 escape set leaked
// backslashes to the reader ("\#114 MOCK\-FIRST") because writer and
// renderer disagreed on the grammar (Anak 09-17: "when syntax won't render
// as intended, it's not doing the job").
const esc0 = (t) => String(t).replace(/([_*\[\x60])/g, "\\$1").slice(0, 200);

// DESK: always a FRESH message at the bottom — the pin pattern was vetoed by
// the driver 2026-09-15 ("everything just stays at the bottom, more pleasant").
// The previous desk message is deleted so the chat never stacks stale desks.
const sendDesk = async (chat) => {
  const p = deskPayload();
  if (!p) return tg("sendMessage", { chat_id: chat, text: "desk UNREACHABLE — UNKNOWN, not empty." });
  if (state.deskMsg) { await tg("deleteMessage", { chat_id: chat, message_id: state.deskMsg }); }
  if (state.deskPinned) { await tg("unpinAllChatMessages", { chat_id: chat }); state.deskPinned = false; }
  const m = await tg("sendMessage", { chat_id: chat, text: p.text.replace("📌 ",""), parse_mode: "Markdown", reply_markup: p.kb });
  if (m) { state.deskMsg = m.message_id; saveState(); }
};
const sendStatus = async (chat) => {
  const rec = sh("node", ["scripts/record.mjs","read","--limit","5000","--json"]);
  let last = "record unreachable";
  try { const rows = JSON.parse(rec).rows; last = rows.slice(-3).map(r=>`#${r.seq} ${r.channel}/${r.kind} ${r.actor}${r.ref?" →"+r.ref:""}`).join("\n"); } catch {}
  await tg("sendMessage", { chat_id: chat, text: `*Latest on the record:*\n\`${last}\``, parse_mode: "Markdown", reply_markup: BOTTOM });
};
const sendItem = async (chat, id) => {
  const d = desk(); const it = d?.items.find(x => x.id === id);
  if (!it) return tg("sendMessage", { chat_id: chat, text: `${id} is no longer on the desk (claimed or closed).` });
  const gh = id.startsWith("#") ? `https://github.com/Nordize/karant/issues/${id.slice(1)}` : null;
  const kb = [[{ text: "✅ Approve", callback_data: `a:approve:${id}` }, { text: "🅿 Park", callback_data: `a:park:${id}` }],
              [{ text: "ℹ️ More", callback_data: `more:0:${id}` }, { text: "💬 Discuss", callback_data: `d:${id}` }, ...(gh ? [{ text: "↗", url: gh }] : [])]];
  await tg("sendMessage", { chat_id: chat, text: `*${id}*\n${it.text}`, parse_mode: "Markdown", reply_markup: { inline_keyboard: kb } });
};

// THIN SURFACE for enrolled non-principal seats: /start, notes (text+voice),
// and THEIR desk — which is honestly EMPTY until their work lands. No shared
// toc, no Book, no status: those are the principal's internals, and a tenancy
// wall is worth more than a feature. P'Top speaks Thai; the surface does too.
// ── seat egress: WIRE TAP always (a copy of every outbound reaches the
// principal), BREAKPOINT when set (outbound HOLDS for approve/drop). The
// debugger vocabulary, on a conversation channel — Anak 2026-09-16.
// held messages PERSIST (state file -> survives restarts; audit row on the
// record) — "store his stuff in my stuff": a hold is an event, never memory.
const sendToSeat = async (chat, seatName, text, extra = {}) => {
  if (state.bp?.[seatName]) {
    state.held ??= {}; const id = String(Date.now());
    state.held[id] = { chat, seatName, text, extra }; saveState();
    recordAnswer(`bp:hold:${seatName}`, text.slice(0, 200), "system");
    await tg("sendMessage", { chat_id: ANAK, parse_mode: "Markdown",
      text: `⏸ *breakpoint [${seatName}]* — held:\n“${text.slice(0,300)}”`,
      reply_markup: { inline_keyboard: [[{ text: "▶ send", callback_data: `bp:s:${id}` }, { text: "🗑 drop", callback_data: `bp:d:${id}` }]] } });
    return;
  }
  await tg("sendMessage", { chat_id: chat, text, ...extra });
  await tg("sendMessage", { chat_id: ANAK, text: `👁 [${seatName}] ← ${text.slice(0,160)}` });
};

const THIN_EXAMPLES = {
  factsheet: "จัดทำ DR factsheet (2 หน้า สไตล์ Yuanta) — เช่น DELL19",
  drdata:    "ดึงข้อมูล DR ที่สนใจ (ราคา/โปรไฟล์บริษัท) จาก SET",
  idea:      "ฝากไอเดีย/โจทย์งาน DR ให้ทีมทำต่อ",
};
const capabilityCard = (who) => ({
  text: `นี่คือสิ่งที่ Karant ช่วย${who}ได้ตอนนี้ครับ — กดตัวอย่างเพื่อลอง แล้วผมจะบันทึกเป็นงานจริงให้ ส่งถึง Anak ทันที:`,
  kb: { inline_keyboard: [
    [{ text: "📄 ขอทำ DR factsheet (DELL19)", callback_data: "ex:factsheet" }],
    [{ text: "📊 ขอข้อมูล DR", callback_data: "ex:drdata" }],
    [{ text: "✍️ ฝากไอเดียงาน", callback_data: "ex:idea" }],
  ] },
});
/*
  🏁 PIT WALL — NO LONGER A STANDING CARD. Anak, 2026-09-21 02:58, pointing
  at it: "what is that feature that's showed in the General room, that sits
  at the bottom?" Having to ask what a surface is IS the verdict on it.

  It was ambient situational awareness — everything at once, pinned, edited
  forever — which is precisely the design the desk collapsed away from
  tonight. It is kept because it holds two things nothing else shows (the
  declared loops and their cog-sets, and the record's rate), and it is now
  reached by 🔍 dig like every other page. Pulled, never pushed.
*/

// EVIDENCE ONLY: every line from a live check or the record; absent says
// UNKNOWN. One message, edited on a timer — the Monitor loop's face.
const pitPayload = () => {
  const now = Date.now();
  let rec = { last: "?", total: "?", hour: "?" };
  try {
    const raw = sh("node", ["scripts/record.mjs","read","--json"]);
    const rows = JSON.parse(raw).rows;
    rec.total = rows.length; rec.last = rows[rows.length-1]?.seq ?? "?";
    rec.hour = rows.filter(r => now - Date.parse(r.at) < 3600e3).length;
    // per-body pulse: last beat age for each dispatcher body on the record
    const seen = {};
    for (const r of rows) if (r.kind === "beat" && String(r.actor||"").startsWith("dispatcher@")) {
      const b = r.actor.slice(11);
      if (b.endsWith("-test") || b.startsWith("rest-")) continue; // probe fixtures are not bodies
      seen[b] = r.at;
    }
    rec.bodies = Object.entries(seen).map(([b,at]) => `${b} ${Math.round((now-Date.parse(at))/60000)}m`).join(" · ") || "none yet";
  } catch { rec = { last: "UNREACHABLE", total: "?", hour: "?" }; }
  let lanes = "UNKNOWN";
  try { const d = JSON.parse(sh("node", ["scripts/toc.mjs","--for","all","--json"]) ?? "null");
        if (d) lanes = `${d.items.filter(i=>i.lane==="agent").length}A / ${d.items.filter(i=>i.lane==="human").length}H`; } catch {}
  let dev = "DOWN"; try { if ((sh("bash",["-c","ss -ltn | grep -c ':3000 '"])??"0").trim() !== "0") dev = "up"; } catch {}
  const seats = Object.values(state.seats ?? {}).map(v=>v.seat).join(",") || "none";
  const upMin = Math.floor((now - BOT_T0) / 60000);
  // WAITING ON YOU: open cards = sidecar minus closed; sidecar unreadable -> UNKNOWN (rule 11)
  // ONE definition across surfaces (attention.ts principle): waiting-on-you =
  // open cards + desk depth. A lost sidecar prints UNKNOWN, never "none";
  // "none" requires EVERY source to answer empty.
  let cards = "UNKNOWN (card ledger unreadable — /tmp may have recycled)";
  try {
    const lines = readFileSync("/tmp/claude-1000/-workspaces-karant/tg-asks.jsonl","utf8").trim().split("\n").map(l=>JSON.parse(l));
    const open = lines.filter(a => !state.closed?.[a.qid]);
    cards = open.length ? open.map((a,i)=>`${i+1}. ${a.q.slice(0,40)}… [${a.qid}]`).join("\n") : null;
  } catch {}
  const deskN = (lanes.match(/(\d+)H/) || [])[1];
  const waiting = [cards, deskN && deskN !== "0" ? `📋 desk: ${deskN} items (tap Desk)` : null]
    .filter(Boolean).join("\n") || (cards === null && deskN === "0" ? "— none —" : "UNKNOWN");
  return `🏁 *Pit wall* · ${stamp()}
\`\`\`
BODY        BEAT   STATE
${(rec.bodies||"").split(" · ").map(b=>{const[n,a]=b.split(" ");return `${(n||"?").slice(0,11).padEnd(11)} ${(a||"?").padStart(4)}   ${parseInt(a)<25?"🟢":"🔴"}`}).join("\n")}
──────────────────────
LANE          DEPTH
agent/human   ${lanes}
seats         anak,${seats}
session       UNKNOWN
──────────────────────
record  seq ${rec.last} · ${rec.hour}/hr
bot up  ${upMin}m · dev ${dev}
──────────────────────
LOOP         COGSET
dispatcher   ${loopDecl("dispatcher")}
tick         ${loopDecl("tick")}
acquire      ${loopDecl("acquire")}
\`\`\`
🎯 driving: ${state.focus ?? "— (no focus)"}
🟡 *WAITING ON YOU*
${waiting}`;
};
// loop-identification surface (CONTEXT.md 2026-09-16): a declared cog-set
// shows its mesh-check state; an undeclared loop prints UNKNOWN, on purpose.
const loopDecl = (name) => {
  try {
    const t = readFileSync(resolve(REPO, `docs/loops/${name}.md`), "utf8");
    const passes = (t.match(/\| PASS/g) || []).length;
    return passes ? `✓ (${passes} mesh-check PASS)` : "✓ declared, unchecked";
  } catch { return "UNKNOWN — undeclared"; }
};
const BOT_T0 = Date.now();
const sendPit = async (chat) => {
  return;   // retired as a standing card; reachable by dig
  const text = pitPayload();
  if (state.pitMsg) { const r = await tg("editMessageText", { chat_id: chat, message_id: state.pitMsg, parse_mode: "Markdown", text }); if (r) return; }
  const m = await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown", text });
  if (m) { state.pitMsg = m.message_id; saveState(); }
};
setInterval(() => { if (state.pitMsg) sendPit(ANAK).catch(()=>{}); }, 150000);
// INV-5's ALARM MOTOR (g-a963dd: the residual existed, nothing watched it).
// Edge-triggered: one 🔴 when a body's beat gap crosses 40min, one 🟢 when
// it recovers — never a repeat while the state holds.
setInterval(async () => {
  /*
    THE ALARM IS BOUND TO A DECLARATION, not to what it has observed.

    It used to build its subject set from beats: any actor that had EVER beaten
    became a permanent alarm subject. That is an UNBOUND check — it outlives
    what it watched and reports on something no longer there, which reads as a
    fault and is a ghost. Anak, 2026-09-20, looking at a fleet room holding two
    reds: daytona (retired four days earlier, nothing to do) and aws-fargate
    (an EXP-003 task that self-terminated ON PURPOSE and was never a standing
    loop). Two of two alarms should not have existed, which is how a room of
    real signals trains its reader to skip it.

    Subjects now come from docs/agents/bodies.json. Retiring a body REMOVES its
    check rather than silencing it — the stronger repair, because a silenced
    check is still a check that can come back.

    AN UNDECLARED BODY IS REPORTED, NEVER IGNORED. Binding must not become
    blindness: a body that beats and is in no declaration is a finding of its
    own — either a new venue nobody wrote down, or something beating that
    should not be.
  */
  try {
    const decl = JSON.parse(rf(resolve(REPO, "docs/agents/bodies.json"), "utf8"));
    const byId = Object.fromEntries(decl.bodies.map((b) => [b.id, b]));
    const raw = sh("node", ["scripts/record.mjs","read","--json"]);
    const rows = JSON.parse(raw).rows, now = Date.now(), seen = {};
    for (const r of rows) if (r.kind === "beat" && String(r.actor||"").startsWith("dispatcher@")) {
      const b = r.actor.slice(11);
      if (b.endsWith("-test") || b.startsWith("rest-")) continue;
      seen[b] = Date.parse(r.at);
    }
    state.alerted ??= {}; state.undeclared ??= {};
    const fleetDst = state.opsRoom ? { chat_id: state.opsRoom.chat, message_thread_id: state.opsRoom.topics.fleet } : { chat_id: ANAK };
    for (const d of alarmDecisions(decl, seen, now, state.alerted, state.undeclared)) {
      if (d.kind === "red")   { state.alerted[d.id] = true;  saveState(); await tg("sendMessage", { ...fleetDst, text: `🔴 body ${d.id}: ${d.detail} — declared standing, so this is a fault.` }); }
      if (d.kind === "green") { delete state.alerted[d.id];  saveState(); await tg("sendMessage", { ...fleetDst, text: `🟢 body ${d.id}: beating again.` }); }
      if (d.kind === "undeclared") { state.undeclared[d.id] = true; saveState(); await tg("sendMessage", { ...fleetDst, text: `⚪ body ${d.id} is beating and is in no declaration — add it to docs/agents/bodies.json with a state, or find out what it is.` }); }
    }
  } catch (e) { console.error(`fleet alarm: ${e.message}`); }
}, 300000);

/*
  THE QUEUE ROOM — one PINNED card, re-rendered, never a feed.

  Anak, 2026-09-20: "this deserves a room on my desk, so I know at all times
  what I queued up — the potential that still needs to be realized."

  A feed of queue updates would be the thing the fleet room already taught us
  to ignore. This is the other shape: ONE message, edited in place, so the room
  always shows the current state and never a history of it. That is the
  projection law — the surface is derived from the record, and when a fact
  lands the surface re-derives rather than accumulating.

  It carries an AS-OF, because a render made by a mortal bot can be stale and
  must say so rather than look current. A queue card that silently lags is
  worse than none: it would be trusted.
*/
let queueSig = null;

/*
  THE QUEUE CARD — the constraint visible, and every action READINESS-GATED.

  Anak, 2026-09-20: the first version was "a bit hard to read, no visual cue",
  and — the sharper half — "things queued up are asking to be run", so the card
  should let him run one. With the caveat that carries the design: an item is
  queued PARTLY BECAUSE its information is incomplete. So a run button cannot
  be offered and then fail; it must not be offered at all when the item is not
  ready, and the card must say what is missing instead.

  That is launch.mjs's three refusals surfaced as UI rather than as errors
  after the fact.

  COUPLING, stated honestly. The render is driven by a CHANGE CHECK every 30s,
  not by a subscription: a signature over the open queue, re-rendered only when
  it moves. That is a tighter poll, NOT [[Phase coupling]] — the emission does
  not drive the render, a faster clock does. True event-coupling needs the
  sequenced-log reader the 09-12 infra recon specifies, and that recon also
  names why a naive tail is unsafe today (bigserial is not landing order; a
  reader can permanently skip a row). So this is deliberately the weaker
  mechanism, and says so rather than claiming the stronger one.
*/
const queueCard = (open) => {
  const asOf = new Date().toISOString().slice(0, 16).replace("T", " ");
  const lines = [`📋 QUEUE — ${open.length} open · ${asOf}Z`];
  if (!open.length) return { text: lines.join("\n") + "\n\nnothing queued.", kb: null };

  // LIVE edges only — a needs-edge whose target is resolved is not a block.
  const blocked = new Set(open.filter((i) => i.blockedBy?.length).map((i) => i.id));
  const rows = [];
  for (const i of open) {
    const ageH = ((Date.now() - Date.parse(i.at)) / 3600e3).toFixed(1);
    const ready = i.ready ?? (i.blockedBy?.length ?? 0) === 0;
    /* The constraint gets the only red mark on the card. Everything else
       recedes, because if three things are emphasised nothing is. */
    const head = i.weight > 0 ? `🔴 ${i.id}` : ready ? `▸ ${i.id}` : `⛔ ${i.id}`;
    lines.push("");
    lines.push(`${head}   ${ageH}h${i.weight > 0 ? `   ← ${i.weight} waiting on this` : ""}`);
    lines.push(`   ${i.what.slice(0, 130)}`);
    if (!ready) lines.push(`   blocked by: ${i.blockedBy.join(", ")}`);
    // A phantom is NOT a block, but it is a mistake in the asking and the
    // reader must see it rather than a silently clean row.
    if (i.phantomNeeds?.length) lines.push(`   ⚠ waits on ${i.phantomNeeds.join(", ")} — never queued; not blocking`);
    rows.push([ready
      ? { text: `▶ run ${i.id}`.slice(0, 40), callback_data: `q:run:${i.id}`.slice(0, 60) }
      : { text: `⛔ ${i.id} — needs ${i.blockedBy[0]}`.slice(0, 40), callback_data: `q:why:${i.id}`.slice(0, 60) }]);
  }
  lines.push("");
  lines.push(`🔴 = the constraint · ▸ = ready to run · ⛔ = blocked`);
  return { text: lines.join("\n"), kb: { inline_keyboard: rows } };
};

// ── TOURS ─────────────────────────────────────────────────────────────────
// A NEW SURFACE MUST TEACH ITSELF, ONCE, AND THEN GET OUT OF THE WAY. Anak,
// 2026-09-20: "when a new interface is introduced, at least I want to know
// how to use it ... like when you go into a new website they show the
// features; after that, if you dismiss it, it's gone."
//
// So: keyed by feature, shown ONCE unprompted, dismissed by the person
// saying so — and dismissal DELETES the message rather than greying it, so
// the room returns to exactly the state it had before the tour existed.
// Re-summonable with /tour, because "gone" must not mean "unrecoverable".
// The dismissal is recorded, so which surfaces a person has been taught is
// a fact on the record and not a guess held in /tmp.
const TOURS = {
  "queue-v2": {
    title: "📋 the queue room",
    body: [
      "*what it is* — everything you have queued, ordered by how much work is",
      "blocked behind it (theory of constraints), not by when you added it.",
      "",
      "*reading a row*",
      "`▸` the constraint — the one item unblocking the most",
      "`⛔` blocked — it names what it is waiting for",
      "` ` ready — nothing in its way",
      "",
      "*the buttons* — a `▶ run` button appears ONLY on a ready item, and",
      "readiness is re-checked when you press, not when it was drawn.",
      "",
      "*what a press does today* — it prints what running that item WOULD",
      "involve and records the press. **It does not start anything.** Nothing",
      "on this desk dispatches a unit yet; when that changes, this tour",
      "changes with it.",
      "",
      "*adding* — just type. Free text is recorded and quoted back to you",
      "with its seq, and the receipt says it was recorded and nothing more.",
    ].join("\n"),
  },
  "priorities": {
    title: "🎯 the work room — one thing at a time, two lanes",
    body: [
      "This room answers one question: *what do I do now.* It never lists —",
      "a list is a menu, and a menu is a decision before you can start.",
      "",
      "*the two lanes* — same room, one button apart.",
      "`🎯 line` committed work toward a deliverable. Ordered by what unblocks",
      "the most, so the item shown is the constraint: nothing else shortens",
      "the line as much.",
      "`🎲 bets` experiments that could unlock capability. Not on the critical",
      "path, ordered by potential, meant for when you have spare compute or a",
      "spare hour but not spare attention.",
      "",
      "They are different schedulers, not priority levels. A bet is not",
      "'less important' — it was never racing the constraint for the same",
      "resource.",
      "",
      "*driving, without leaving*",
      "`▶ do` dispatches. It does NOT mark anything finished — you are asking",
      "for the work, not asserting it happened. Nothing on this desk dispatches",
      "a unit yet, and the reply says exactly that.",
      "",
      "*how something becomes done* — a worker finishes, comes back here, and",
      "CLAIMS it, with its evidence. The ✅ sits on THAT message. You confirm the",
      "claim, not the queue — so a confirm can never resolve something that",
      "scrolled out of view, which is how factory-first-run was closed at 20:59",
      "with zero factory runs on the record.",
      "`⏭ skip` sets it aside for this pass; the next appears in this same card",
      "`▶ working on it` records intent and nothing else — nothing here dispatches yet",
      "`🎯/🎲` swaps lane",
      "",
      "The card is the whole loop. The next thing appears where the last one",
      "was, and you only leave when you choose to.",
    ].join("\n"),
  },
  "factory-v1": {
    title: "🏭 driving a factory line from here",
    body: [
      "Tap *Menu* → *factory* to list the eleven lines; add a name to walk one.",
      "",
      "*what a walk does* — stations land one per line, downward, in flow.",
      "At every station where a decision is owed the walk *stops* and asks you",
      "ONE question — the question that station's decision type names:",
      "",
      "`interpret` → what is in scope?      (Scope)",
      "`evaluate`  → how serious is this?   (Assessment)",
      "`decide`    → which way?             (Direction)",
      "`plan`      → how, and when?         (Approach)",
      "`verify`    → is this right?         (Accuracy)",
      "`confirm`   → may this go?           (Approval)",
      "",
      "*the ribbon* — one line, where the run is:",
      "▶ here · ⏸ stopped on you · ◆ gate ahead · ● done · ○ ahead · · skipped",
      "",
      "*it is a DRY WALK.* No station does work. Nothing is built, nothing is",
      "billed. The STOPS are real — they land exactly where the model says a",
      "person is owed an answer — and the WORK is not. Your answers ARE",
      "recorded, so the walk is evidence about the gates and about nothing else.",
    ].join("\n"),
  },
  "modes-v1": {
    title: "🚗 two modes, and they are not the same thing",
    body: [
      "They answer different questions, so you can use either alone.",
      "",
      "*flow* — WHERE new things arrive.",
      "The queue card stays pinned as the whole picture. When something",
      "actually moves, a line arrives *below* saying what moved — a blocker",
      "cleared, a new constraint, an item resolved. You never scroll up to",
      "find the one line that changed. Nothing moved, nothing is said.",
      "`/flow off` stops the narration; the card still updates.",
      "",
      "*drive* — HOW MANY things are in front of you.",
      "`/drive` deals the top item alone, zoomed, with two buttons:",
      "`✅ done` resolves it on the record · `⏭ skip` sets it aside.",
      "The next one arrives below. `/drivereset` deals the whole queue again.",
      "",
      "*done actually resolves.* Unlike ▶ run, which still dispatches nothing,",
      "`✅ done` writes a RESOLVED row and the item leaves the queue.",
    ].join("\n"),
  },
};
const rest0 = (x) => (x.split(/\s+/)[1] ?? "").trim();
const sendTour = async (chat, key, thread = null) => {
  const t = TOURS[key]; if (!t) return false;
  await tg("sendMessage", { chat_id: chat, message_thread_id: thread ?? undefined,
    parse_mode: "Markdown", text: `${t.title}\n\n${t.body}`,
    reply_markup: { inline_keyboard: [[{ text: "✅ got it", callback_data: `tour:ok:${key}` }]] } });
  return true;
};

/*
  THE READER'S CLOCK, NOT THE MACHINE'S. Anak, 2026-09-21 00:03 local,
  reading a card stamped 16:59Z: "do you remember my time zone? shouldn't it
  be recorded in a configuration layer for the personal seat so you know it?"
  A fact an agent holds in its head is forgotten at every context boundary
  and unavailable to every other body. It lives on the record (ref
  identity:<seat>) and every surface reads it from there.
  UTC is still printed beside it — two bodies in two zones must be able to
  agree on when something happened.
*/
const seatTz = () => {
  try {
    const rows = JSON.parse(sh("node", ["scripts/record.mjs","read","--json"])).rows ?? [];
    for (let k = rows.length - 1; k >= 0; k--) {
      const r = rows[k];
      if (String(r.ref ?? "") !== "identity:anak") continue;
      const m = JSON.stringify(r).match(/"tz"\s*:\s*"([^"]+)"/) || String(r.body ?? "").match(/tz=([A-Za-z_\/]+)/);
      if (m) return m[1];
    }
  } catch {}
  return null;                      // UNKNOWN, never a guessed zone
};
let TZ = null;
const stamp = (d = new Date()) => {
  TZ ??= seatTz();
  const utc = d.toISOString().slice(11, 16) + "Z";
  if (!TZ) return `${utc} (reader tz UNKNOWN — not set on the record)`;
  const loc = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit",
    weekday: "short", day: "2-digit", month: "short" }).format(d);
  return `${loc} · ${utc}`;
};

/*
  EVERY ROOM, ONE SHAPE, ON A CHANGE SIGNATURE. Anak, 2026-09-21: "have a
  mode to each of the rooms ... I can just look at the mode and see the
  option." And FLOW: a card edited in place stays ABOVE you, so reading the
  current state means scrolling UP. These POST on change instead — new state
  arrives at the bottom, so the room only ever reads downward. The cost is
  history in the room; that is the trade he asked for.
*/
/* The lines, read ONCE from the model file — the same source the web card reads. */
const FACTORY_LINES = (() => {
  try {
    const src = _rf("src/lib/factory/v2-model.ts", "utf8");
    const seg = src.slice(src.indexOf("WORKFLOW_TYPES"));
    const re = /id: *"([a-z_]+)",\s*uses: *\[([0-9, ]+)\],\s*decisions: *\[([\s\S]*?)\]/g;
    const out = []; let m;
    while ((m = re.exec(seg))) out.push({ id: m[1],
      uses: m[2].split(",").map(x => +x.trim()).filter(Boolean),
      decisions: [...m[3].matchAll(/id: *"([^"]+)", *at: *"([^"]+)"/g)].map(d => ({ id: d[1], at: d[2] })) });
    return out;
  } catch { return []; }
})();

/* Advance until the next gate, then stop. A gate that can be scrolled past
   is not a gate, so the walk parks here and waits for a press. */
const stepWalk = async (chat) => {
  const w = state.walk; if (!w) return;
  const line = FACTORY_LINES.find(l => l.id === w.line); if (!line) return;
  while (w.idx < line.uses.length) {
    const st = FST[line.uses[w.idx] - 1];
    // ALL decisions at this station, not the first — two lines owe two.
    const owed = line.decisions.filter(d => d.at === st && !w.answered[d.id]);
    const total = line.decisions.filter(d => d.at === st).length;
    if (owed.length) {
      const g = owed[0];
      const c = gateCard(line, st, g.id, w.runId, total > 1 ? `${total - owed.length + 1} of ${total} here` : null);
      saveState();
      await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown", text: c.text, reply_markup: c.kb });
      return;                                  // STOP. Nothing advances on its own.
    }
    w.idx++; saveState();
    await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown", text: stationCard(line, st, w.idx).text });
  }
  const answered = new Set(Object.keys(w.answered));
  await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown",
    text: `🏁 *walk complete* — ${line.id}\n${answered.size} of ${line.decisions.length} decisions answered.\n\n_No repository was produced. A dry walk proves the STOPS land in the right places; it proves nothing about the work._` });
  delete state.walk; saveState();
};

/*
  HELLO — the walkthrough, driven the same way everything else here is.

  Anak, 2026-09-21 03:00: "create a hello world tutorial, walk me through
  how to use this new thing, all the user journey you expect."

  It is NOT a wall of text, because the whole night's argument was that a
  wall is a decision before you can start. One step per message, one button,
  and the last step DELETES the lot — the same dismissal contract as a tour.
  Two steps ask him to actually press something before advancing, because a
  walkthrough you only read teaches recognition, not use.
*/
const HELLO = [
  { t: "👋 *1 · where you are*",
    b: ["This is the only room. There used to be seven; the other six were deleted",
        "and General is hidden, so there is nothing to choose between.",
        "",
        "The card above is *the work card*. It always names ONE thing — never a list —",
        "because a list is a decision you have to make before you can start."].join("\n") },
  { t: "🎛 *2 · the wheel*",
    b: ["Look at the bottom of your screen, where the keyboard normally is.",
        "",
        "`▶ do`  `⏭ skip`  `🎲 lane`  `🔍 dig`  `📋 desk`",
        "",
        "*📋 desk* brings the work back. An alert is allowed to be the last thing",
        "you see — that is what an alert is for — but the card should never be",
        "more than one press away from whatever interrupted it.",
        "",
        "That is the wheel. It never moves and it never scrolls away, so driving",
        "never means hunting for a button. Tap the text field and you can still type.",
        "",
        "*Press `🔍 dig` now, then come back and hit next.*"].join("\n") },
  { t: "🔍 *3 · digging*",
    b: ["`dig` is how you get everything that is not the current item:",
        "",
        "`🏁 fleet` what units are running, what failed, what is orphaned",
        "`🧾 receipts` what has been spent",
        "`📜 ops log` what actually happened, heartbeats excluded",
        "`📋 everything open` the full queue",
        "`🏁 pit wall` bodies, loops, cog-sets, record rate",
        "",
        "Each was a separate room this morning. They are pages now — *pulled*, not",
        "pushed at you. Nothing here notifies."].join("\n") },
  { t: "🎯 *4 · the two lanes*",
    b: ["`🎲 lane` swaps what you are driving.",
        "",
        "*line* — committed work toward a deliverable, ordered by what unblocks the",
        "most. The item shown is the constraint: nothing else shortens the line as much.",
        "",
        "*bets* — experiments that could unlock capability. Ordered by potential, run",
        "on slack: spare compute, a spare hour. Not less important — a different",
        "scheduler. A bet was never racing the constraint for the same resource.",
        "",
        "*Press `🎲 lane` to look at bets, then `🎲 lane` again to come back.*"].join("\n") },
  { t: "✅ *5 · actually moving work*",
    b: ["`✅ done` resolves the item **for real** — it writes a RESOLVED row to the",
        "record and the item leaves the queue. You will see a seq number.",
        "",
        "`⏭ skip` sets it aside for this pass only; the next item takes its place.",
        "*Menu* → *drivereset* brings the skipped ones back.",
        "",
        "`▶ working on it` records intent and *nothing else*. Nothing on this desk",
        "dispatches a unit yet, and the button says so rather than letting you assume."].join("\n") },
  { t: "🔴 *6 · the health line*",
    b: ["At the bottom of the card, one line:",
        "",
        "`🟢 nothing needs you elsewhere`",
        "`❔ working, except: … — not clear, UNKNOWN`",
        "`🔴 1 orphaned unit · 2 failed units`",
        "",
        "That line is what earns you the right *not* to look at anything else. It",
        "distinguishes CLEAR from UNKNOWN on purpose — a signal that cannot say",
        "\"I could not check\" is exactly what makes someone stop watching a broken thing."].join("\n") },
  { t: "🏭 *7 · walking a factory line*",
    b: ["`/factory` lists the eleven lines. `/factory accounting_finance` walks one.",
        "",
        "Stations land one per message. At every station where a decision is owed the",
        "walk *stops* and asks you the question that station's type names — `which way?`,",
        "not \"Direction\" — and will not advance until you press an answer.",
        "",
        "It is a DRY WALK: no station does work, nothing is built, nothing is billed.",
        "The stops are real; the work is not. Every card says so."].join("\n") },
  { t: "✍️ *8 · just typing*",
    b: ["Type anything and it is recorded to the append-only record. The reply quotes",
        "your words back with their seq and tells you plainly:",
        "",
        "_recorded only — nothing was queued and no unit was dispatched._",
        "",
        "That sentence exists because a receipt saying just \"noted\" made you do the",
        "thinking about what had happened. A receipt names what it did AND what it did not."].join("\n") },
  { t: "🏁 *that is all of it*",
    b: ["One room. One card. One wheel. Everything else is one press of `🔍 dig`.",
        "",
        "Tap *Menu* beside the text box to replay this or go deeper — everything",
      "you can ask for is listed there. Nothing needs to be remembered or typed.",
        "",
        "Press finish and this walkthrough deletes itself."].join("\n") },
];

const sendHello = async (chat, i = 0) => {
  const step = HELLO[i]; if (!step) return;
  const last = i === HELLO.length - 1;
  const m = await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown",
    text: `${step.t}\n\n${step.b}`,
    reply_markup: { inline_keyboard: [[
      { text: last ? "✅ finish — clear this" : `next ▸  (${i + 2} of ${HELLO.length})`,
        callback_data: `hlo:${i + 1}` }]] } });
  if (m?.message_id) { (state.helloMsgs ??= []).push(m.message_id); saveState(); }
};

/*
  THE WHEEL. Anak, 2026-09-21 02:42, having asked for this repeatedly: "the
  drive mode that I want is the one sitting in place of the keyboard ... I
  know where to drive it. I know where the wheel is."

  Inline buttons live ON a card, which means they scroll away and you hunt
  for them. A reply keyboard sits where the keyboard is, always, in the same
  place — so driving does not require finding anything. Everything else
  becomes 🔍, one press, information on demand.
*/
const WHEEL = {
  keyboard: [
    [{ text: "▶ do" }, { text: "⏭ skip" }],
    [{ text: "🎲 lane" }, { text: "🔍 dig" }],
    [{ text: "📋 desk" }],
  ],
  resize_keyboard: true, is_persistent: true, selective: false,
};
/*
  What, on the record, would show this item was actually done? Derived per
  item id from rows that only exist BECAUSE work happened — a run, a unit, a
  resolve by another body. It reports one of three states and never guesses:
  ABSENT is a finding, UNKNOWN is a refusal, and neither is "fine".
*/
const evidenceFor = (id) => {
  let rows = [];
  try { rows = JSON.parse(sh("node", ["scripts/record.mjs", "read", "--json"])).rows ?? []; }
  catch { return "❔ evidence UNKNOWN — the record could not be read from here."; }
  const since = Date.now() - 30 * 24 * 3600e3;
  const recent = rows.filter((r) => Date.parse(r.at) > since);
  const hit = (re) => recent.filter((r) => re.test(String(r.ref ?? "") + " " + String(r.body ?? "")));
  if (id === "factory-first-run") {
    const runs = hit(/^factory:(?!dry)|station.*completed|workflow_row/);
    return runs.length ? `✅ evidence: ${runs.length} factory row(s), newest seq ${runs[runs.length - 1].seq}`
      : "🔴 NO EVIDENCE: zero factory runs on the record. A dry walk is not a run. Resolving this marks done something that has not happened.";
  }
  const units = hit(new RegExp(`unit-run:.*${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  if (units.length) return `✅ evidence: unit ${units[units.length - 1].seq} ran for this`;
  const mentions = hit(new RegExp(id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).filter((r) => !/^QUEUED/.test(String(r.body ?? "")));
  return mentions.length
    ? `⚠ partial: ${mentions.length} row(s) mention it, none of them a run. Check that the work actually happened.`
    : "🔴 NO EVIDENCE on the record that this was done — only the row that queued it.";
};
const roomSig = {};
let digCtx = null;   // what the 🔍 pages read, refreshed on every render

let lastQueueState = null;   // previous reading, for the flow delta
const renderRooms = async (force = false) => {
  const R = state.opsRoom; if (!R?.topics) return;
  let rows = [];
  try { rows = JSON.parse(sh("node", ["scripts/record.mjs", "read", "--json"])).rows ?? []; } catch { return; }
  const now = Date.now();

  const lastBeat = {};
  for (const r of rows) {
    const m = String(r.ref ?? "").match(/^dispatcher:(.+)$/);
    if (m) lastBeat[m[1]] = r.at;
  }
  let declared = [];
  try { const d = JSON.parse(_rf("docs/agents/bodies.json", "utf8")); declared = Array.isArray(d) ? d : d.bodies ?? []; } catch {}

  const q = tocOrder(parseQueue(rows));
  const spend = rows.filter((r) => String(r.ref ?? "").startsWith("spend:"))
    .map((r) => ({ what: String(r.ref).slice(6), usd: Number((String(r.body ?? "").match(/\$?([0-9.]+)/) ?? [])[1] ?? 0) }));

  /*
    ONE ROOM RENDERS. The others are pages of it now, reachable by 🔍 and
    never resident — six surfaces each renewing their claim on attention is
    what made the desk noisy, and no one of them was wrong.
  */
  const units = parseUnits(rows);
  const priced = spend.some((r) => Number.isFinite(r.usd) && r.usd > 0);
  const verdicts = rows.filter((r) => String(r.ref ?? "").startsWith("verdict:")).map((r) => String(r.body));
  const hx = health(units, declared, lastBeat, now, priced, verdicts);
  digCtx = { units, rows, queue: q, declared, lastBeat, now, spend };
  const built = {
    priorities: prioritiesRoom(q, state.roomSkip ?? {}, state.lane ?? "line", hx),
  };

  /*
    POSTURE: A ROOM IS A FEED OR A REFERENCE, AND MOST ARE REFERENCES.
    Anak, 2026-09-21, on the ops log: "instead of keep queuing it, one is
    enough — just keep recreating it. Then it's not gonna ding every fucking
    minute. I wanted to look at it when I wanted to get information, rather
    than having it ding me like a maniac."

    A FEED earns an interruption: something happened that you would want to
    be told. A REFERENCE is consulted — it must be current when you arrive
    and must never arrive at you. Conflating them is what turns a room into
    wallpaper, and wallpaper is unread whether or not it is accurate.

    So a reference room keeps ONE message, edited in place, posted silently.
    The exception is the only thing that justifies a ding: when a reference
    goes from NOTHING OWED to SOMETHING OWED, it says so once, audibly. Not
    on every render after — the transition is the news, the state is not.
  */
  for (const [key, data] of Object.entries(built)) {
    /*
      THERE IS ONE ROOM AND IT IS GENERAL, RENAMED. Anak, 2026-09-21 03:10:
      "if there is just one General that cannot be hidden, might as well
      rename it to priority ... we just need one room."

      Every Telegram forum has a General topic and nobody can delete it — so
      keeping a separate `priorities` topic beside it was always one room too
      many, and hiding General was me working around a constraint instead of
      using it. General is now NAMED priorities, unhidden, and the spare
      topic is deleted. The card posts with NO thread id, which is General.

      He started this with one room. I built seven, quieted five, deleted
      six, and arrived back where he began.
    */
    const thread = undefined;
    const { text, kb } = renderRoom(key, data, ROOM_TOURED);
    const sig = text.replace(/\b\d+m ago\b/g, "").replace(/running \d+m/g, "")
                    .replace(/\b\d+\.\d+h ago\b/g, "").replace(/\b\d{2}:\d{2}\b/g, "");
    if (!force && roomSig[key] === sig) continue;
    /*
      THE OWED FLAG LIVES ON DISK, NOT IN MEMORY. It was a module const, so
      every restart forgot it and every room re-announced itself — receipts
      dinged at 00:49 and again at 00:53 for the same unchanged fact. A
      transition guard that resets on restart guards nothing on a night of
      restarts.
    */
    state.roomOwed ??= {};
    const owedBefore = state.roomOwed[key] ?? false, owedNow = data.options.length > 0;
    roomSig[key] = sig; state.roomOwed[key] = owedNow; saveState();

    const body = { chat_id: R.chat, parse_mode: "Markdown", text: `${text}\n\n_${stamp()}_` };
    /*
      THE CARD IS THE NOTIFICATION. Anak, 2026-09-21: "X now needs you. And I
      look below it, there's nothing. And I look above it, and I'm unsure if
      the state of that thing is reflective of what the last message meant."

      A ping that is a SEPARATE message is a pointer with no target: to learn
      one fact you must reconcile two artifacts, and the older one may have
      moved. So there is no ping. When a room starts needing you, the card
      itself is re-posted — audibly, once — and the stale anchor is deleted.
      One message, always current, with the buttons on it. Every other render
      edits in place and makes no sound.
    */
    const becameOwed = owedNow && !owedBefore;
    const mid = state.roomMsg?.[key];
    if (mid && !becameOwed) {
      const r = await tg("editMessageText", { ...body, message_id: mid }).catch(() => null);
      if (r) continue;
    }
    if (mid && becameOwed) await tg("deleteMessage", { chat_id: R.chat, message_id: mid }).catch(() => {});
    const m = await tg("sendMessage", { ...body, disable_notification: !becameOwed,
                                        reply_markup: WHEEL }).catch(() => null);
    if (m?.message_id) { (state.roomMsg ??= {})[key] = m.message_id; saveState(); }
  }
};

const renderQueue = async (force = false) => {
  /*
    THE QUEUE CARD IS GONE; ITS FLOW LINES ARE NOT. Anak wants one room, so a
    second standing card listing everything is exactly the sidebar he asked
    to be rid of — `🔍 dig → everything open` already shows that list on
    demand. What survives is the FLOW: a line when something actually moved,
    posted into priorities beside the card it changed. Transitions are news;
    a standing list is furniture.
  */
  if (!state.opsRoom?.topics?.priorities) return;
  try {
    const raw = sh("node", ["scripts/record.mjs", "read", "--json"]);
    const open = tocOrder(parseQueue(JSON.parse(raw).rows));
    /* Signature over what a reader would SEE. Age changes every second and is
       deliberately excluded, or the card would rewrite itself forever. */
    const sig = JSON.stringify(open.map((i) => [i.id, i.weight, (i.blockedBy ?? []).join(","), i.what]));
    if (!force && sig === queueSig) return;
    /*
      FLOW rides on the same change detection as the card. The card is
      canonical and is edited in place; the flow lines say what MOVED and are
      POSTED, so the reader goes downward and never re-reads the whole card
      to find the one line that changed. Suppressed on the first render after
      a restart: everything would look new, and a feed that cries wolf once
      is a feed you stop reading.
    */
    const prevQ = lastQueueState;
    lastQueueState = open;
    if (prevQ && state.flow !== false) {
      for (const line of queueDelta(prevQ, open))
        await tg("sendMessage", { chat_id: state.opsRoom.chat, message_thread_id: state.opsRoom.topics.priorities,
          parse_mode: "Markdown", text: line }).catch(() => {});
    }
    queueSig = sig;
    return;   // the card itself is retired; only the flow lines above remain
    if (state.queueMsg) {
      const r = await tg("editMessageText", { ...dst, message_id: state.queueMsg, text, reply_markup: kb ?? undefined });
      if (r) return;
      state.queueMsg = null;
    }
    const m = await tg("sendMessage", { ...dst, text, reply_markup: kb ?? undefined, disable_web_page_preview: true });
    if (m?.message_id) {
      state.queueMsg = m.message_id; saveState();
      await tg("pinChatMessage", { chat_id: state.opsRoom.chat, message_id: m.message_id, disable_notification: true });
    }
  } catch (e) { console.error(`queue render: ${e.message}`); }
};
setInterval(() => { renderQueue().catch(() => {}); }, 30000);
setInterval(() => { renderRooms().catch(() => {}); }, 60000);
/*
  THE DESK BEATS. A dead bot was indistinguishable from a quiet one — the
  fleet watched aws-lambda and codespace and never watched the thing Anak
  actually touches. Now it writes dispatcher:desk every 5 minutes, which
  makes it a declared body like any other, and its silence becomes a red
  line on the card rather than a mystery.
*/
setInterval(() => {
  try { sh("node", ["scripts/record.mjs", "append", "--kind", "signal", "--channel", "telegram",
    "--actor", "dispatcher@desk", "--trust", "system", "--ref", "dispatcher:desk",
    "--body", "beat desk · the telegram card bot is alive"]); } catch {}
}, 300000);
setTimeout(() => { renderRooms(true).catch(() => {}); }, 11000);
setTimeout(() => { renderQueue(true).catch(() => {}); }, 8000);
// Unprompted, ONCE per feature: a surface nobody was taught is a surface
// nobody uses. Never re-shown after dismissal; /tour brings it back.
setTimeout(async () => {
  try {
    const chat = state.opsRoom?.chat, th = state.opsRoom?.topics?.queue;
    if (!chat || !th) return;
    for (const k of Object.keys(TOURS)) if (!state.tours?.[k]) await sendTour(chat, k, th);
  } catch {}
}, 14000);

const handleThin = async (chat, seat, raw) => {
  /*
    A COMMAND IN A GROUP CARRIES @botname, AND EVERY COMMAND WAS DEAD.
    Anak, 2026-09-21 03:19, typing /hello@Karant_is_your_bot twice and
    getting nothing. Telegram appends @<botusername> to a slash command sent
    in a group; every handler here is an exact match on `t`, so not one of
    the five registered commands has ever fired in the ops room.

    Third instance tonight of the same class — a control that exists in the
    source and not in the person's hands — and the 115-check suite was green
    through all of it, because it asserts `BOT.includes('t === "/hello"')`:
    the SYMBOL, not the behaviour. The verifier refused to certify this
    exact claim and was right to.
  */
  const t = raw.trim().toLowerCase().replace(/^(\/[a-z_]+)@[a-z0-9_]+/i, "$1");
  const who = seat === "top" ? "พี่ทอป" : seat;
  if (t === "/start") {
    await sendToSeat(chat, seat, `สวัสดีครับ${who === "พี่ทอป" ? " " + who : ""} 🙏 ผม Karant ครับ\n\nที่นี่ไม่เหมือน claude.ai — พี่ไม่ต้องพิมพ์ยาว บอกสั้นๆ หรือกดปุ่ม แล้วผมทำงานเบื้องหลังให้ พร้อมใบรับทุกครั้งครับ`);
    const c = capabilityCard(who);
    await sendToSeat(chat, seat, c.text, { reply_markup: c.kb });
  } else if (t === "desk" || t === "/toc" || t === "toc") {
    const c = capabilityCard(who);
    await sendToSeat(chat, seat, `📋 โต๊ะของ${who} ยังว่างครับ (ว่างจริง ไม่ใช่ระบบล่ม) — เริ่มจากตัวอย่างนี้ได้เลย:`, { reply_markup: c.kb });
  } else {
    const sim = String(chat) === ANAK; const r = recordAnswer(sim ? `sim:${seat}` : `seat:${seat}`, raw.slice(0, 500), sim ? "anak" : seat);
    await sendToSeat(chat, seat, r ? `✅ บันทึกแล้วครับ (${r.replace("appended: ","record ").split("|")[0]}) — ถึงมือ Anak แน่นอน` : "ระบบบันทึกขัดข้องชั่วคราว — ลองอีกครั้งนะครับ");
    // relay to the principal so nothing waits silently
    await tg("sendMessage", { chat_id: ANAK, parse_mode: "Markdown", text: `📨 *${who}*: ${raw.slice(0,300)}` });
  }
};

const handleText = async (chat, raw) => {
  const t = raw.trim().toLowerCase();
  if (state.inquiry?.awaiting && !raw.startsWith("/") && !/^(📋|📖|🔔|✍️|🏁|🐞)/.test(raw)) {
    const id = Math.random().toString(36).slice(2, 8);
    state.inquiry = { open: true, id, brief: raw.slice(0, 600) }; saveState();
    const r = recordAnswer(`inquiry:open:${id}`, raw.slice(0, 600), "anak");
    try { writeFileSync("/tmp/claude-1000/-workspaces-karant/tg-scope", JSON.stringify({ scope: `inquiry:${id}`, at: new Date().toISOString() })); } catch {}
    await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown",
      text: `🔎 inquiry *${id}* open — “${raw.slice(0,120)}”
${r ? r.replace("appended: ","seq ").split("|")[0] : "⚠ not recorded"} · the seat digs against this brief and unrolls HERE. Follow-ups land on it automatically. Close with *got it*.` });
    return;
  }
  if (t === "/factory" || t.startsWith("/factory ")) {
    /*
      THE DRY WALK. A factory run as it feels from a phone: stations land in
      flow, and at every gate the walk STOPS and asks the one question that
      station's decision type names. Nothing is built and nothing is billed —
      the STOPS are real, the WORK is not, and every card says so rather than
      leaving the reader to infer it.
    */
    const lines = FACTORY_LINES;
    const want = rest0(t);
    if (!want) {
      await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown",
        text: `🏭 *pick a line* — \`/factory <id>\`\n\n` + lines.map(l=>`\`${l.id}\`  ${l.uses.length}/11 · ${l.decisions.length} gates`).join("\n") + `\n\n_${FLEG}_` });
      return;
    }
    const line = lines.find(l => l.id === want || l.id.startsWith(want));
    if (!line) { await tg("sendMessage", { chat_id: chat, text: `no line "${want}". /factory lists them.` }); return; }
    const runId = "dw" + Date.now().toString(36).slice(-5);
    state.walk = { runId, line: line.id, idx: 0, answered: {} }; saveState();
    recordAnswer(`factory:dry:${runId}`, `DRY WALK started on ${line.id} — no work, no spend`, "anak");
    await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown", text: runCard(line, FST[line.uses[0]-1], new Set()).text });
    await stepWalk(chat);
    return;
  }
  if (t === "/drive" || t === "drive") {
    /*
      DRIVE is not FLOW. Drive is how MANY things are in front of you — one,
      zoomed, closed before the next arrives. Flow is WHERE new things
      arrive — at the bottom. Orthogonal, and conflating them was mine.
    */
    const open = tocOrder(parseQueue(JSON.parse(sh("node",["scripts/record.mjs","read","--json"])).rows));
    const next = open.find((i) => !state.driveSkipped?.[i.id]);
    if (!next) { await tg("sendMessage", { chat_id: chat, text: "🏁 queue driven to the end — nothing left unskipped. /drivereset to go round again." }); return; }
    await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown",
      text: `🚗 *${next.id}*  ${next.weight} behind${next.ready ? " · ready" : ` · blocked by ${next.blockedBy.join(", ")}`}\n${next.what}`,
      reply_markup: { inline_keyboard: [[
        { text: "✅ done", callback_data: `drv:done:${next.id}`.slice(0,60) },
        { text: "⏭ skip", callback_data: `drv:skip:${next.id}`.slice(0,60) }]] } });
    return;
  }
  if (t === "/drivereset") { state.driveSkipped = {}; saveState(); await tg("sendMessage", { chat_id: chat, text: "↩ drive reset — the whole queue is dealt again." }); return; }
  if (t === "/flow off") { state.flow = false; saveState(); await tg("sendMessage", { chat_id: chat, text: "flow off — the card still updates; it just stops narrating." }); return; }
  if (t === "/flow on")  { state.flow = true;  saveState(); await tg("sendMessage", { chat_id: chat, text: "flow on — changes will arrive below as they happen." }); return; }
  /*
    THE WHEEL'S PRESSES ARRIVE AS PLAIN TEXT, not callbacks — that is how a
    reply keyboard works — so they are handled FIRST, before any other text
    rule can claim them. Each acts on the item the card currently names, so
    the wheel and the card can never disagree about what "done" meant.
  */
  if (t === "▶ do" || t === "⏭ skip" || t === "🎲 lane" || t === "🔍 dig" || t === "📋 desk") {
    const rows = JSON.parse(sh("node", ["scripts/record.mjs", "read", "--json"])).rows ?? [];
    const q = tocOrder(parseQueue(rows));
    const lane = state.lane ?? "line";
    const pool = q.filter((i) => (lane === "bet" ? i.klass === "bet" : i.klass !== "bet") && !state.roomSkip?.[i.id]);
    const top = pool[0];
    if (t === "🎲 lane") {
      state.lane = lane === "bet" ? "line" : "bet"; state.roomSkip = {}; saveState();
      await tg("sendMessage", { chat_id: chat, text: `now driving ${state.lane === "bet" ? "🎲 bets" : "🎯 line work"}`, reply_markup: WHEEL });
      await renderRooms(true); return;
    }
    /*
      📋 desk — BRING THE WORK BACK. Anak, 2026-09-21 04:25: "the thing I was
      pointing out is the fact that the last thing I see is a notification of
      the mistake, not the work I'm doing now. Add one more, call it desk,
      where if I click it, it shows the latest work — the highest priority
      thing I should work on."

      Alerts are allowed to be the last thing; that is what an alert is for.
      What was missing is a way BACK. One press re-posts the card at the
      bottom, so the work is never more than a tap away from whatever
      interrupted it.
    */
    if (t === "📋 desk") { await renderRooms(true); return; }
    if (t === "🔍 dig") {
      await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown", text: "🔍 *dig*",
        reply_markup: { inline_keyboard: [
          [{ text: "🏁 fleet", callback_data: "room:priorities:dig:fleet" },
           { text: "🧾 receipts", callback_data: "room:priorities:dig:receipts" }],
          [{ text: "📜 ops log", callback_data: "room:priorities:dig:ops" },
           { text: "📋 everything open", callback_data: "room:priorities:dig:all" }],
          [{ text: "🏁 pit wall", callback_data: "room:priorities:dig:pit" }]] } });
      return;
    }
    if (!top) { await tg("sendMessage", { chat_id: chat, text: "nothing in this lane.", reply_markup: WHEEL }); return; }
    if (t === "▶ do") {
      /*
        DO, NOT DONE. Anak, 2026-09-21 04:40: "instead of say done, it should
        be DO. And when it's done, you come to me and say you're done. Then I
        verify, and that done attaches to the last message where you claim
        what you did."

        `done` pointed the wrong way — it asked a person to assert completion
        of work he had not done, which is how factory-first-run got closed at
        20:59 with zero factory runs on the record. The direction reverses:
        he DISPATCHES, the worker CLAIMS, and the confirm is attached to the
        claim itself. A confirm bound to a specific message cannot resolve
        something that scrolled away, because the claim and the button are
        the same object.

        Today nothing on this desk dispatches a unit, and `do` says exactly
        that instead of implying more.
      */
      // `do` now MOVES THE ITEM. Recording an intention while leaving the
      // state untouched is what made the card come back identical.
      const r = recordAnswer(`queue:${top.id}`, `DOING ${top.id} · by=anak`, "anak");
      await tg("sendMessage", { chat_id: chat, reply_markup: WHEEL,
        text: [`▶ ${top.id}`, ``, top.what.slice(0, 160), ``,
          r ? `recorded · ${String(r).replace("appended: ", "seq ").split("|")[0]}` : "⚠ not recorded",
          ``,
          `▶ IN FLIGHT — the card will show it started, by you, with a clock.`,
          `Nothing on this desk dispatches a unit yet, so no worker has picked it up:`,
          `that is the difference between started and being worked on, and the card says which.`,
          `When something finishes it will come back here and CLAIM it is done, with its evidence,`,
          `and the ✅ will be on that message. You confirm the claim, not the queue.`].join("\n") });
      await renderRooms(true);
      return;
    }
    {
      delete state.pendingDone;
      (state.roomSkip ??= {})[top.id] = true; saveState();
      await tg("sendMessage", { chat_id: chat, text: `⏭ ${top.id} skipped for this pass`, reply_markup: WHEEL });
    }
    await renderRooms(true);
    return;
  }
  /*
    ONE RECORD ROW PER DISPATCH — the verifier's recommendation, and the only
    thing that converts "do the commands work?" from UNVERIFIABLE into a live
    check. A source regex proves the code CAN receive a command; a row proves
    one was RECEIVED AND ACTED ON, from outside this process.
  */
  if (/^\/[a-z_]+/.test(t)) recordAnswer(`cmd:${t.split(/\s+/)[0].slice(1)}`, `dispatched ${t.slice(0, 80)}`, "anak");
  if (t === "/hello" || t === "hello" || t === "/start") {
    state.helloMsgs = []; saveState();
    await sendHello(chat, 0);
    return;
  }
  if (t === "/tour" || t === "/help" || t === "tour") {
    const key = rest0(t) || "queue-v2";
    if (!(await sendTour(chat, key))) await tg("sendMessage", { chat_id: chat, text: `no tour for "${key}". Known: ${Object.keys(TOURS).join(", ")}` });
    return;
  }
  if (state.focus) {
    if (t === "/exit" || t.startsWith("💬 in ")) { const was = state.focus; delete state.focus; saveState();
      await tg("sendMessage", { chat_id: chat, text: `↩ left ${was} — back to the main flow.`, reply_markup: BOTTOM }); return; }
    if (t === "ℹ️ more" || t === "more") { await sendItem(chat, state.focus); return; }  // context without leaving
    if (t.startsWith("✅ done") || t.startsWith("⏭ skip")) {
      // DRIVE MODE: close (or skip) this card, deal the next, stay zoomed.
      const was = state.focus, done = t.startsWith("✅");
      if (done) { recordAnswer(`resolve:${was}`, "done from the seat (drive mode)", "anak"); (state.done ??= {})[was] = true; }
      delete state.focus; saveState();
      await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown", text: done ? `✅ *${was} done* — next up:` : `⏭ *${was} skipped* — next up:` });
      const nid = await dealCSW(chat, (state.deckIdx ?? 0) + 1);
      if (nid) {
        state.focus = nid; saveState();
        await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown", text: `🎯 in *${nid}* — speak freely, it tags here.`,
          reply_markup: { keyboard: [[{text:`💬 in ${nid} — /exit to leave`}],[{text:"✅ done → next"},{text:"⏭ skip → next"}],[{text:"ℹ️ more"},{text:"/exit"}]], resize_keyboard: true, is_persistent: true } });
      } else await tg("sendMessage", { chat_id: chat, text: "🏁 deck empty — lane clear.", reply_markup: BOTTOM });
      return;
    }
    const r = recordAnswer(`focus:${state.focus}`, raw.slice(0, 800), "anak");
    await tg("sendMessage", { chat_id: chat, text: r ? `📝 on ${state.focus} · ${r.replace("appended: ","seq ").split("|")[0]} — the seat picks it up` : "⚠ not recorded — say it again" });
    return;
  }
  if (state.writeIn) {
    const w = state.writeIn; delete state.writeIn; saveState();
    const r = recordAnswer(`csw:${w.qid}`, raw.slice(0, 400), "anak");
    await tg("editMessageText", { chat_id: chat, message_id: w.message_id, parse_mode: "Markdown",
      text: `${w.text}\n\n✍️ *${raw.slice(0,200)}*\n${r ? "`" + r.replace("appended: ","seq ").split("|")[0] + "`" : "⚠ not recorded"}` });
    return;
  }
  if (t === "🐞") {
    await tg("sendMessage", { chat_id: chat, text: "🐞 depth mode — the hidden kit. ↩ to surface.", reply_markup: DEBUG_BAR() });
    return;
  }
  if (t === "↩ normal") {
    delete state.viewAs; saveState();
    await tg("sendMessage", { chat_id: chat, text: "↩ surfaced.", reply_markup: BOTTOM });
    return;
  }
  if (t.startsWith("🧪 as ")) { raw = t.slice(2).trim(); }
  if (t.startsWith("⏸ bp ")) {
    const seatName = t.split(/\s+/)[2].replace(":","");
    state.bp ??= {}; state.bp[seatName] = !state.bp[seatName]; saveState();
    await tg("sendMessage", { chat_id: chat, text: `⏸ breakpoint [${seatName}]: ${state.bp[seatName] ? "ON — outbound holds for ▶" : "off — tap only"}`, reply_markup: DEBUG_BAR() });
    return;
  }
  const t2 = raw.trim().toLowerCase();
  if (t2 === "as top" || (t2.startsWith("as ") && t2.length < 12)) {
    const target = t2.split(/\s+/)[1];
    state.viewAs = target; saveState();
    await tg("sendMessage", { chat_id: chat, text: `🧪 SEAT-VIEW: ${target} — you now see exactly what ${target} sees; your actions are recorded as YOURS (sim-tagged), never as theirs. "exit" to return.`,
      reply_markup: { keyboard: [[{text:`🧪 viewing as ${target.toUpperCase()} — tap to exit`}],[{text:"desk"},{text:"/start"}]], resize_keyboard: true, is_persistent: true } });
    return;
  }
  if (t === "exit" || t.startsWith("🧪 viewing as")) {
    delete state.viewAs; saveState();
    await tg("sendMessage", { chat_id: chat, text: "↩ back to your own seat.", reply_markup: BOTTOM });
    return;
  }
  if (state.viewAs) {
    // route through the thin surface AS IF the target seat, but honestly:
    // renders their view; records stay anak's, tagged sim
    await handleThin(chat, state.viewAs, raw);
    return;
  }
  if (t.startsWith("bp ")) {
    const [, seatName, mode] = t.split(/\s+/);
    state.bp ??= {}; state.bp[seatName] = mode !== "off"; saveState();
    await tg("sendMessage", { chat_id: chat, text: `⏸ breakpoint [${seatName}]: ${state.bp[seatName] ? "ON — outbound holds for your ▶" : "off — wire tap only"}` });
    return;
  }
  if (t.startsWith("enroll ")) {
    const [, id, seatName] = raw.trim().split(/\s+/);
    if (id && seatName) {
      state.seats ??= {}; state.seats[id] = { seat: seatName.toLowerCase(), by: "anak", at: new Date().toISOString() };
      delete state.unknown?.[id]; saveState();
      recordAnswer(`enroll:${seatName}`, `telegram chat ${id} bound to seat ${seatName} by anak`);
      await tg("sendMessage", { chat_id: chat, text: `✅ chat ${id} seated as ${seatName} — thin surface (notes+voice+empty desk), walls up.` });
      await tg("sendMessage", { chat_id: id, text: `สวัสดีครับ 🙏 Anak เปิดที่นั่งให้แล้วครับ — พิมพ์ /start เพื่อเริ่มได้เลย` });
      return;
    }
  }
  if (t === "/start") { await tg("sendMessage", { chat_id: chat, text: "Karant at your pocket. The bar below is always there.", reply_markup: BOTTOM }); await sendDesk(chat); }
  else if (t === "toc" || t === "/toc" || t === "📋 desk" || t === "desk") { delete state.scopeLane; saveState(); await sendScopes(chat); }
  else if (t === "all" || t === "📋 all") await sendDesk(chat);
  else if (t === "book" || t === "/book" || t === "📖 book") {
    // STUDY MODE (glass cockpit): the Book is a mode, not a place. An
    // inquiry opens with the driver's brief and closes on his "got it".
    if (state.inquiry?.open) {
      await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown",
        text: `🔎 inquiry *${state.inquiry.id}* still open: “${state.inquiry.brief.slice(0,80)}…”
Say *got it* to close, or keep asking — everything lands on it.
_(old static Book: ${BOOK} )_` });
    } else {
      state.inquiry = { awaiting: true }; saveState();
      await tg("sendMessage", { chat_id: chat, text: "📖 study mode — what are you trying to understand? Speak or type the brief; the dig runs against it and you close it with “got it”." });
    }
  }
  else if ((t === "got it" || t === "/gotit") && state.inquiry?.open) {
    const iq = state.inquiry; delete state.inquiry; saveState();
    const r = recordAnswer(`inquiry:close:${iq.id}`, "driver closure: got it", "anak");
    await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown",
      text: `✅ inquiry *${iq.id}* closed — your understanding is the oracle, and it ruled. ${r ? r.replace("appended: ","seq ").split("|")[0] : ""}`, reply_markup: BOTTOM });
  }
  else if (t === "/status" || t === "🔔 status" || t === "status") await sendStatus(chat);
  else if (t === "🏁" || t === "pit" || t === "/pit") await sendPit(chat);
  else if (t === "/note" || t === "✍️ note" || t === "note") { pendingDiscuss = "note"; await tg("sendMessage", { chat_id: chat, text: "✍️ listening — your next message goes to the record.", reply_markup: BOTTOM }); }
  else if (/^#\d+$/.test(raw.trim())) await sendItem(chat, raw.trim());
  else if (/^ui[\s:]/i.test(raw.trim())) {
    // the INTERFACE cell: a standing, always-open lane — spot a UI defect
    // mid-anything, say "ui …", it lands without leaving what you were doing.
    const r = recordAnswer("cell:interface", raw.trim().replace(/^ui[\s:]+/i,"").slice(0, 3500), "anak");
    await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown", text: r ? `🧪 *interface cell* · ${r.replace("appended: ","seq ").split("|")[0]} — filed, your focus unchanged` : "⚠ not recorded" });
  }
  else {
    // fallback order: explicit discuss-tag > fresh ambient scope > dead-letter.
    // Commands above always win — a bar tap must never read as a comment.
    let tag = pendingDiscuss; pendingDiscuss = null;
    if (!tag) {
      try {
        const sc = JSON.parse(readFileSync("/tmp/claude-1000/-workspaces-karant/tg-scope","utf8"));
        if (Date.now() - Date.parse(sc.at) < 7200e3) tag = `focus:${sc.scope}`;
      } catch {}
    }
    const r = recordAnswer(tag ?? "free-text", raw.slice(0, 3500), "anak");
    // A RECEIPT NAMES WHAT IT DID AND WHAT IT DID NOT DO. Anak, 2026-09-20:
    // "I run it. You just say noted. I don't know what was noted. And if
    // nothing is run, I should know that, so I don't have to think about it."
    // A reply whose examination cost is high decays into a rubber stamp —
    // so the receipt quotes the sentence back and DECLARES the non-action.
    // Three outcomes exist; only one is reachable from free text today, and
    // saying so is the point.
    const echo = raw.trim().replace(/\s+/g, " ").slice(0, 70);
    const where = tag?.startsWith("focus:") ? `📝 filed on *${tag.slice(6)}*` : "📝 recorded";
    await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown",
      text: r ? `${where} · ${r.replace("appended: ","seq ").split("|")[0]}\n> ${echo}${raw.trim().length > 70 ? "…" : ""}\n\n_recorded only — nothing was queued and no unit was dispatched. To act on something, use the buttons below or tap *Menu*._`
              : "⚠ *record unreachable* — nothing was stored. Say it again in the seat." });
  }
};

/*
  THE BOT MUST NOT DIE OF A NETWORK HICCUP, AND ITS DEATH MUST NOT BE SILENT.
  2026-09-21 03:55: Anak pressed done, skip and lane and got nothing. The
  process had crashed on an unhandled rejection — ETIMEDOUT/ENETUNREACH
  reaching Telegram over IPv6 — and NOTHING said so. Not to him, not to me:
  I went on reporting the desk as working while it had been dead for
  minutes.

  A long-poll loop that dies on one failed connect is not a service. Two
  things change: an unhandled rejection is logged and SURVIVED rather than
  fatal, and the last-seen time is written to the record on every poll so a
  dead desk is visible from OUTSIDE this process — which is the only place
  it can honestly be seen from.
*/
process.on("unhandledRejection", (e) => {
  console.error(`[survived] unhandledRejection: ${e?.code ?? ""} ${e?.message ?? e}`);
});
process.on("uncaughtException", (e) => {
  console.error(`[survived] uncaughtException: ${e?.code ?? ""} ${e?.message ?? e}`);
});

let offset = 0;
let pendingDiscuss = null;
// D · pinned desk: ONE message, edited in place, pinned once. State survives
// restarts via a file; a lost file just means one fresh pin.
import { readFileSync as rf, writeFileSync as wf, existsSync as ex } from "node:fs";
const STATE = "/tmp/claude-1000/-workspaces-karant/tgbot-state.json";
let state = ex(STATE) ? JSON.parse(rf(STATE, "utf8")) : {}; if (state.deskMsg && state.deskPinned === undefined) state.deskPinned = true;

const saveState = () => { try { wf(STATE, JSON.stringify(state)); } catch {} };
// SEATS ARE FACTS, NOT CACHE (Anak 2026-09-16, after a /tmp wipe scared him):
// reconstruct enrollments from the append-only record on every boot, so a
// vanished /tmp never loses a real user. The record is truth; state is derived.
state.seats ??= {};
try {
  const raw = execFileSync("node", [resolve(REPO,"scripts/record.mjs"),"read","--json"],
    { cwd: REPO, encoding:"utf8", stdio:["ignore","pipe","ignore"], timeout:60000 });
  let seated = 0, released = 0;
  for (const r of JSON.parse(raw).rows ?? []) {
    const ref = String(r.ref ?? ""), pl = r.payload ?? {};
    // enrollment: ref seat:<name> with an {enroll: "...chat <id>..."} payload
    const m = /chat (\d+) bound to seat (\w+)/.exec(pl.enroll ?? "");
    if (m) { state.seats[m[1]] = { seat: m[2], by: "record:"+r.seq, at: r.at }; seated++; }
    // one-tap enrollments recorded as enroll:<slug>
    const m2 = /telegram chat (\d+) seated as (\w+)/.exec(pl.choice ?? pl.enroll ?? "");
    if (m2) { state.seats[m2[1]] = { seat: m2[2], by: "record:"+r.seq, at: r.at }; seated++; }
  }
  if (seated) console.log(`seats reconstructed from record: ${seated} enrollment row(s)`);
  // CLOSURES ARE FACTS TOO: a resolve:<ref> or csw:<qid> answer row means that
  // card is answered — rebuild state.closed so a /tmp recycle can't resurrect a
  // stale card (poka-yoke durability, same pattern as seats).
  try {
    state.closed ??= {};
    for (const r of JSON.parse(execFileSync("node",[resolve(REPO,"scripts/record.mjs"),"read","--json"],{cwd:REPO,encoding:"utf8",stdio:["ignore","pipe","ignore"],timeout:60000}).toString()).rows ?? []) {
      const ref = String(r.ref ?? "");
      let qid = null;
      if (ref.startsWith("csw:") && !ref.includes(":launch")) qid = ref.slice(4);
      if (ref.startsWith("toc:csw:")) qid = ref.slice(8);
      if (qid && !state.closed[qid]) state.closed[qid] = `answered on record seq ${r.seq}`;
      // the bot's own writer prefixes refs with "toc:" — accept BOTH shapes,
      // or every restart resurrects resolved cards (the #168-comes-back bug)
      const rv = ref.startsWith("toc:resolve:") ? ref.slice(12) : ref.startsWith("resolve:") ? ref.slice(8) : null;
      if (rv) (state.done ??= {})[rv] = true;
      // open inquiries survive recycles the same way (projection law):
      // an inquiry:open without a later inquiry:close reopens on boot.
      // the backstage binding survives recycles too (projection law)
      /* ANY ops-room:* ref, not just ops-room:bound. /ops-setup writes
         `ops-room:bound`; scripts/tg-room.mjs writes `ops-room:<newRoomKey>`
         when it adds a room. Matching the exact string meant every room
         created by the CLI was recorded and then ignored — `semantics` and
         `queue` both existed on the record and in Telegram while the bot's
         state held four topics, so the queue card silently never rendered.
         Two writers, one reader, and the reader was matching the writer it
         already knew about. */
      if (ref.startsWith("ops-room:") || ref.startsWith("toc:ops-room:")) {
        /* TWO WRITERS, ONE READER. /ops-setup writes the binding into
           payload.choice; scripts/tg-room.mjs writes it into the BODY. Read
           both, or a room created by the CLI is invisible to the bot — which
           is exactly what happened on 2026-09-20: `semantics` and `queue` were
           created, recorded, and the bot never saw them, so the queue card
           silently never rendered. Body first, because it is the newer and
           more readable form. */
        const m = String(r.body ?? "").match(/group (-?\d+) topics (\{.*\})/)
              ?? String(r.payload?.choice ?? "").match(/group (-?\d+) topics (\{.*\})/);
        if (m) { try { state.opsRoom = { chat: m[1], topics: JSON.parse(m[2]) }; } catch {} }
      }
      const io = ref.match(/^(?:toc:)?inquiry:open:(\w+)$/); if (io) (state._inq ??= {})[io[1]] = String(r.payload?.choice ?? r.payload?.tg_answer ?? "").slice(0, 600) || "(brief on record)";
      const ic = ref.match(/^(?:toc:)?inquiry:close:(\w+)$/); if (ic && state._inq) delete state._inq[ic[1]];
    }
  } catch {}
  const openInq = Object.entries(state._inq ?? {});
  if (openInq.length && !state.inquiry?.open) {
    const [iid, brief] = openInq[openInq.length - 1];
    state.inquiry = { open: true, id: iid, brief };
    console.log(`inquiry reopened from record: ${iid}`);
  }
  delete state._inq;
} catch (e) { console.error("seat reconstruction skipped:", e.message); }
saveState();

// F · the command menu (the CLI index, transposed)
await tg("setMyCommands", { commands: [
  { command: "toc",    description: "your desk as cards" },
  { command: "book",   description: "the Briefing Book" },
  { command: "status", description: "latest record rows + trials" },
  { command: "note",   description: "next message goes to the record" },
  { command: "ops_setup", description: "bind THIS group as the backstage ops room" },
]});
// C · persistent bottom bar
const BOTTOM = { keyboard: [[{text:"📋 Desk"},{text:"📖 Book"}],[{text:"🔔 Status"},{text:"✍️ Note"},{text:"🏁"},{text:"🐞"}]], resize_keyboard: true, is_persistent: true };
// 🐞 depth mode: the debug kit, hidden until tapped, principal-only. One tap
// in, one tap out — "not to fucking click on that" for anyone else, and no
// typing for Anak. Rows derive from whoever is enrolled.
const DEBUG_BAR = () => {
  const rows = [];
  for (const [,v] of Object.entries(state.seats ?? {}))
    rows.push([{text:`🧪 as ${v.seat}`},{text: state.bp?.[v.seat] ? `⏸ bp ${v.seat}: ON` : `⏸ bp ${v.seat}: off`}]);
  rows.push([{text:"↩ normal"}]);
  return { keyboard: rows, resize_keyboard: true, is_persistent: true };
};

/*
  THE MENU IS THE COMMAND LIST, AND IT IS DERIVED. Anak, 2026-09-21 03:03,
  typing `/priori` and getting nothing: "there is no command because we
  deleted it and you never registered it. If you didn't do it, how do you
  even ask me to do it? Where's the check? You claim you made a test."

  Both halves were right. I cleared the menu with setMyCommands([]) and then
  wrote a walkthrough telling him to type commands — either a command is
  discoverable or it does not exist. And the check I had written verified a
  HANDLER existed, never that a person could ISSUE it, which is a check that
  reports a thing as done while the thing is unusable.

  So COMMANDS below is the one source of truth: registered with Telegram so
  typing `/` lists them, and asserted by desk-checks to be handled AND to
  cover everything the walkthrough teaches. There is no way to add a command
  a person cannot find, or to teach one that is not registered.
*/
const COMMANDS = [
  { command: "hello",      description: "walk me through this desk, step by step" },
  { command: "factory",    description: "list the factory lines, or walk one" },
  { command: "tour",       description: "deeper walkthrough of one surface" },
  { command: "drivereset", description: "bring back everything I skipped" },
  { command: "flow",       description: "flow on | flow off — narrate changes, or don't" },
];
await tg("setMyCommands", { commands: COMMANDS }).catch(() => {});
/*
  THE MENU BUTTON, NOT TYPING. Anak, 2026-09-21 03:40: "I like menu more
  than command. Just use menu, remove command."

  setMyCommands POPULATES the list; setChatMenuButton is what puts a
  tappable Menu beside the text field so the list can be FOUND rather than
  recalled. Telling someone to type `/hello` asks them to remember a string;
  a Menu button asks them to look. Every piece of copy here now says tap
  Menu, and the commands remain only as what the Menu contains.
*/
await tg("setChatMenuButton", { menu_button: { type: "commands" } }).catch(() => {});
/*
  THE WHEEL IS ATTACHED ON BOOT, ONCE, DELIBERATELY.

  editMessageText CANNOT carry a reply keyboard — only a fresh sendMessage
  can. The card edits in place after its first post, so the wheel would
  attach only on an anchor reset and, once cleared or missed, would never
  come back. A control that exists in the source and not on the phone is the
  same as no control, and it is worse than no control because the source
  reads as if it shipped.

  So the bot establishes the keyboard itself when it starts, silently. The
  keyboard then persists for the chat regardless of how the card is updated.
*/
(async () => {
  try {
    const R = state.opsRoom; if (!R?.chat) return;
    await tg("sendMessage", { chat_id: R.chat, text: "🎛 the wheel is here — drive from the buttons below.",
                              disable_notification: true, reply_markup: WHEEL });
    console.log("wheel attached");
  } catch (e) { console.error("wheel NOT attached:", e?.message ?? e); }
})();   // NO SLASH MENU (Anak 2026-09-21): a menu of commands that duplicate the wheel is two ways to do one thing, and one of them is stale.
console.log(`card bot up — @Karant_is_your_bot ↔ chat ${ANAK}. Long-polling.`);
while (true) {
  let updates;
  try { updates = await tg("getUpdates", { offset, timeout: 50, allowed_updates: ["message","callback_query"] }) ?? []; }
  catch (e) { console.error("poll:", e.message); await new Promise(r=>setTimeout(r,5000)); continue; }
  for (const u of updates) {
    offset = u.update_id + 1;
    const chat = String(u.message?.chat?.id ?? u.callback_query?.message?.chat?.id ?? "");
    // ── BACKSTAGE (frontstage/backstage, Goffman — auditable not hidden):
    // /ops-setup in a Topics-enabled group Anak created makes it the ops
    // room. Only ANAK may bind it; topics created via the Bot API.
    if (/^\/ops[-_]setup(@|\s|$)/.test(u.message?.text?.trim() ?? "")) {
      if (String(u.message.from?.id) !== ANAK) continue;
      const g = u.message.chat;
      if (!g.is_forum) { await tg("sendMessage", { chat_id: g.id, text: "This group needs Topics enabled (group settings → Topics), then /ops-setup again." }); continue; }
      const topics = {};
      /* Two fields, not three. The third was an empty string on every row,
         bound to an `emoji` nobody read — and a list of string tuples ending in
         "" is exactly the shape `no-empty-tail-separator` hunts for, so a
         splitter guard that protects Thai text was failing the build over dead
         data in a Telegram bot. */
      for (const [key, name] of [["fleet","🏁 fleet"],["receipts","🧾 receipts"],["opslog","📜 ops log"]]) {
        const t = await tg("createForumTopic", { chat_id: g.id, name });
        if (t?.message_thread_id) topics[key] = t.message_thread_id;
      }
      if (!topics.opslog) { await tg("sendMessage", { chat_id: g.id, text: "Topic creation refused — make the bot an ADMIN with 'manage topics', then /ops-setup again." }); continue; }
      state.opsRoom = { chat: String(g.id), topics }; saveState();
      recordAnswer("ops-room:bound", `group ${g.id} topics ${JSON.stringify(topics)}`, "anak");
      await tg("sendMessage", { chat_id: g.id, message_thread_id: topics.opslog, text: "📜 backstage open — fleet alarms, receipts and the ops trail land here. The 1:1 stays conversation." });
      continue;
    }
    // A GROUP IS A ROOM, NOT A PERSON (the channel-is-a-room rule): rooms
    // never enter the stranger funnel. Only /ops-setup (handled above) and
    // ops-room traffic mean anything here; everything else is ignored.
    const ctype = u.message?.chat?.type ?? u.callback_query?.message?.chat?.type ?? "";

    /*
      A GROUP IS NOT EVIDENCE OF A CROWD. This skipped every group-typed chat
      outright, using `chat.type` as a stand-in for "strangers can read this".
      Anak, 2026-09-20: the ops room is a supergroup with TWO members — him and
      the bot — so it is private in fact, and the Room it realizes is his DESK,
      not a public square. Telegram's type is a PROJECTION of the venue's
      shape; the witness is who is in it.

      The test is now AUTHORIZATION, not venue shape: the BOUND ops room (whose
      id comes from the record, never a constant) with ANAK as sender is
      principal input and is read. Every other group stays ignored, which is
      what the original rule actually protected — the stranger funnel, which
      rooms must never enter.

      Symptom this fixes: a voice note in the ops room did nothing at all. The
      room was WRITE-ONLY by construction, so a decision card posted there
      could be read and never answered — Split-surface, built by me an hour
      after minting the term.
    */
    const inOpsRoom = !!state.opsRoom && String(chat) === String(state.opsRoom.chat);
    const fromAnak = String(u.message?.from?.id ?? u.callback_query?.from?.id ?? "") === ANAK;
    const roomThread = u.message?.message_thread_id ?? u.callback_query?.message?.message_thread_id ?? null;
    const roomKey = inOpsRoom && state.opsRoom.topics
      ? (Object.entries(state.opsRoom.topics).find(([, id]) => String(id) === String(roomThread))?.[0] ?? "general")
      : null;
    if ((ctype === "group" || ctype === "supergroup") && !(inOpsRoom && fromAnak)) continue;

    /*
      QUEUE CARD BUTTONS. Readiness is re-checked HERE, at press time, never
      trusted from the card — the card may be minutes old and an item's needs
      can have changed since it rendered. A button that was offered and is no
      longer valid must refuse, not run.
    */
    const qcb = u.callback_query?.data ?? "";
    if (qcb.startsWith("q:")) {
      const [, verb, qid] = qcb.split(":");
      await tg("answerCallbackQuery", { callback_query_id: u.callback_query.id });
      const dst = { chat_id: chat, message_thread_id: u.callback_query?.message?.message_thread_id };
      let item = null;
      try {
        const rows = JSON.parse(sh("node", ["scripts/record.mjs", "read", "--json"])).rows;
        item = tocOrder(parseQueue(rows)).find((i) => i.id === qid) ?? null;
      } catch {}
      if (!item) { await tg("sendMessage", { ...dst, text: `${qid} is not open any more — it was resolved or never existed. The card will catch up.` }); renderQueue(true).catch(()=>{}); continue; }
      if (verb === "why" || item.needs.length) {
        await tg("sendMessage", { ...dst, text:
          `⛔ ${qid} cannot run yet.\n\nblocked by: ${item.needs.join(", ") || "(nothing — the card is stale)"}\n\n${item.what}\n\nResolve the blocker first: queue resolve <id> --how "..."` });
        continue;
      }
      /* Ready. Say what WOULD happen and where — a run button that silently
         starts work off-screen is the clutter this room exists to remove. */
      await tg("sendMessage", { ...dst, text:
        `▶ ${qid} is ready.\n\n${item.what}\n\nRunning it means queuing an off-box unit: node scripts/launch.mjs --unit ${qid} --out <path> --task-file <file>, then commit and push. I have not started it — naming the output and the task is a judgement, and this button does not make it for you.` });
      continue;
    }
    /* In the ops room the principal is still the principal: same handlers,
       same surface. What changes is WHERE the reply lands — in the topic the
       message came from, or the room becomes a place you can be answered
       somewhere you are not looking. */
    const seat = (chat === ANAK || (inOpsRoom && fromAnak)) ? "anak" : (state.seats?.[chat]?.seat ?? null);
    const inThread = roomThread ? { message_thread_id: roomThread } : {};
    replyThread = inOpsRoom ? roomThread : null;
    if (!seat) {
      // unknown sender: capture ONCE, notify the principal, stay silent to them.
      // Enrollment is Anak's explicit act ("enroll <chatid> <seat>"), never automatic.
      state.unknown ??= {}; state.reg ??= {};
      const who = u.message?.from ?? u.callback_query?.from ?? {};
      if (!state.unknown[chat]) {
        state.unknown[chat] = { name: [who.first_name, who.last_name].filter(Boolean).join(" "), user: who.username ?? null, at: new Date().toISOString() };
        saveState();
      }
      const reg = state.reg[chat];
      const cb = u.callback_query?.data ?? "";
      if (cb) await tg("answerCallbackQuery", { callback_query_id: u.callback_query.id });
      if (cb === "reg:start") {
        state.reg[chat] = { stage: 1, answers: {} }; saveState();
        await tg("sendMessage", { chat_id: chat, text: "1/2 · คุณคือใครครับ? (ชื่อ + รู้จัก Anak / องค์กรไหน)\nWho are you? (name + how you're connected)" });
      } else if (reg?.stage === 1 && u.message?.text) {
        reg.answers.who = u.message.text.slice(0, 300); reg.stage = 2; saveState();
        await tg("sendMessage", { chat_id: chat, text: "2/2 · อยากให้ Karant ช่วยเรื่องอะไรครับ?\nWhat do you want Karant's help with?" });
      } else if (reg?.stage === 2 && u.message?.text) {
        reg.answers.want = u.message.text.slice(0, 400); reg.stage = 3; saveState();
        recordAnswer("register", `${state.unknown[chat].name}: ${reg.answers.who} | wants: ${reg.answers.want}`, "system");
        await tg("sendMessage", { chat_id: chat, text: "✅ ส่งคำขอแล้วครับ — Anak จะเปิดที่นั่งให้เร็วๆ นี้\nRequest sent — Anak will open your seat shortly." });
        const slug = (state.unknown[chat].name || "guest").split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12) || "guest";
        await tg("sendMessage", { chat_id: ANAK, parse_mode: "Markdown",
          text: `📝 *seat request* — ${state.unknown[chat].name || "?"}${state.unknown[chat].user ? " @" + state.unknown[chat].user : ""}\n*who:* ${reg.answers.who}\n*wants:* ${reg.answers.want}`,
          reply_markup: { inline_keyboard: [[{ text: `✅ seat as "${slug}"`, callback_data: `enr:${chat}:${slug}` }, { text: "🗑 decline", callback_data: `enr:${chat}:-` }]] } });
      } else if (!reg || reg.stage >= 3) {
        if (!reg) await tg("sendMessage", { chat_id: chat,
          text: "สวัสดีครับ ผม Karant — ผู้ช่วย AI ของ Anak ครับ 🙏\nHi, I'm Karant, Anak's AI. Register to get a seat:",
          reply_markup: { inline_keyboard: [[{ text: "📝 ลงทะเบียน / Register", callback_data: "enr:ask" }]] } });
          // `reg:start` was emitted here with no handler anywhere — a button
          // that did nothing when pressed, found by desk-checks on its first
          // honest run. Routed to the enrolment handler that already exists.
        // stage>=3: request pending — stay quiet, no nagging
      }
      continue;
    }
    tg("sendChatAction", { chat_id: chat, action: "typing" }); // instant cue, fire-and-forget
    if (u.message?.voice) {
      // Telegram gives a bot AUDIO, never text — transcription is assembled,
      // not provided. Rent: Groq whisper-large-v3-turbo (key: assistant-agent).
      const v = u.message.voice;
      const ack = await tg("sendMessage", { chat_id: chat, ...inThread, text: `🎙 ${v.duration}s — transcribing…` });
      try {
        const f = await tg("getFile", { file_id: v.file_id });
        const audio = await (await fetch(`https://api.telegram.org/file/bot${TOKEN}/${f.file_path}`)).arrayBuffer();
        const form = new FormData();
        form.append("file", new Blob([audio], { type: "audio/ogg" }), "voice.ogg");
        form.append("model", "whisper-large-v3-turbo");
        const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions",
          { method: "POST", headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` }, body: form });
        const j = await r.json();
        const heard = (j.text ?? "").trim();
        if (!heard) throw new Error(j.error?.message ?? "empty transcript");
        const shown = heard.slice(0, 3500);
        await tg("editMessageText", { chat_id: chat, message_id: ack.message_id,
          text: `🎙 heard: “${shown}”${heard.length > 3500 ? `\n…(+${heard.length-3500} chars — recorded in full)` : ""}` });
        if (seat === "anak") await handleText(chat, heard);
        else await handleThin(chat, seat, heard);
      } catch (e) {
        await tg("editMessageText", { chat_id: chat, message_id: ack.message_id, text: `🎙 transcription FAILED (${String(e.message).slice(0,80)}) — text it instead; the voice was not silently dropped.` });
      }
    }
    if (u.message?.text) {
      if (seat === "anak") await handleText(chat, u.message.text);
      else await handleThin(chat, seat, u.message.text);
    }
    if (u.callback_query && seat !== "anak") {
      await tg("answerCallbackQuery", { callback_query_id: u.callback_query.id });
      const d = u.callback_query.data ?? "";
      if (d.startsWith("ex:")) {  // an example request from a thin seat
        const label = THIN_EXAMPLES[d.slice(3)];
        if (label) {
          const sim2 = String(chat) === ANAK; const r = recordAnswer(sim2 ? `sim:${seat}:request` : `seat:${seat}:request`, label, sim2 ? "anak" : seat);
          await sendToSeat(chat, seat, r ? `✅ ขอแล้วครับ: “${label}”\n(${r.replace("appended: ","record ").split("|")[0]}) — ถึงมือ Anak แล้ว จะส่งผลกลับมาที่นี่` : "ระบบขัดข้องชั่วคราว ลองใหม่นะครับ");
          await tg("sendMessage", { chat_id: ANAK, parse_mode: "Markdown", text: `📨 *${seat}* pressed example: ${label}` });
        }
      }
      continue;
    }
    if (u.callback_query) {
      const q = u.callback_query, data = q.data ?? "";
      // DUPLICATE TAPS ARE UNREPRESENTABLE (Anak 09-17: "the intention of
      // duplicating should not even be allowed"): same chat+button within
      // 5s executes ONCE — the repeat gets a toast, never a second effect.
      // Root cause of doubles: taps queue in the long-poll, so both arrive
      // before either processes; late spinner invites the re-tap.
      globalThis.__taps ??= new Map();
      const tapKey = `${chat}:${data}`, nowT = Date.now();
      const lastT = globalThis.__taps.get(tapKey) ?? 0;
      globalThis.__taps.set(tapKey, nowT);
      if (nowT - lastT < 5000) {
        await tg("answerCallbackQuery", { callback_query_id: q.id, text: "already on it — one tap is enough 🙂" });
        continue;
      }
      await tg("answerCallbackQuery", { callback_query_id: q.id });
      if (data.startsWith("q:") && data.endsWith(":✍️")) {
        // WRITE-IN (card-type gap #1, the WorkingCell moment): next text
        // message IS the answer; card closes on it.
        const qid = data.split(":")[1];
        state.writeIn = { qid, message_id: q.message.message_id, text: q.message.text }; saveState();
        await tg("sendMessage", { chat_id: chat, text: `✍️ type your answer for this card — your next message closes it.` });
        continue;
      }
      if (data.startsWith("q:")) {
        // STALE-CARD GUARD (Anak 2026-09-16): a decision resolved out-of-band
        // marks its qid closed; a tap on the stale card CLOSES it visibly and
        // records NOTHING — a false verdict never lands from an expired card.
        const qidPeek = data.split(":")[1];
        if (state.closed?.[qidPeek]) {
          await tg("editMessageText", { chat_id: chat, message_id: q.message.message_id, parse_mode: "Markdown",
            text: `${q.message.text}\n\n🔒 *already resolved out-of-band:* ${state.closed[qidPeek]}\n_(your tap recorded nothing)_` });
          continue;
        }
        // ADDITIVE batch-select (Anak 2026-09-16: "eat the whole bandwidth"):
        // each tap appends a ✅ and the card STAYS OPEN; 🚀 closes the batch.
        const qid = data.split(":")[1];
        const label = data.slice(3 + qid.length);
        if (label === "🚀") {
          recordAnswer(`csw:${qid}:launch`, "batch closed", "anak");
          await tg("editMessageText", { chat_id: chat, message_id: q.message.message_id, parse_mode: "Markdown",
            text: `${q.message.text}\n\n🚀 *batch launched* — the seat is on it.` });
          continue;
        }
        const r = recordAnswer(`csw:${qid}`, label, "anak");
        const kb = q.message.reply_markup?.inline_keyboard ?? [];
        if (!kb.some(row => row.some(b => b.callback_data === `q:${qid}:🚀`)))
          kb.push([{ text: "🚀 that's the load — launch", callback_data: `q:${qid}:🚀` }]);
        await tg("editMessageText", { chat_id: chat, message_id: q.message.message_id, parse_mode: "Markdown",
          text: `${q.message.text}\n✅ ${label} ${r ? "· `" + r.replace("appended: ","seq ").split("|")[0] + "`" : "⚠ not recorded"}`,
          reply_markup: { inline_keyboard: kb } });
        continue;
      }
      if (data.startsWith("fac:")) {
        const [, runId, decId, ai] = data.split(":");
        const w = state.walk;
        if (!w || w.runId !== runId) { await tg("sendMessage", { chat_id: chat, text: "that walk is over — /factory to start another." }); continue; }
        const lineNow = FACTORY_LINES.find(l => l.id === w.line);
        const station = lineNow?.decisions.find(d => d.id === decId)?.at ?? "";
        const answer = (FTY[station]?.answers ?? [])[+ai] ?? "?";
        w.answered[decId] = answer; saveState();
        recordAnswer(`factory:${runId}:${decId}`, `${FTY[station]?.type ?? station}: ${answer}`, "anak");
        await tg("editMessageText", { chat_id: chat, message_id: q.message.message_id, parse_mode: "Markdown",
          text: `${q.message.text}\n\n✅ *${answer}* — recorded. Walking on.` });
        await stepWalk(chat);
        continue;
      }
      if (data.startsWith("drv:")) {
        const [, act, ...idp] = data.split(":"); const id = idp.join(":");
        const dst = { chat_id: chat, message_thread_id: q.message?.message_thread_id };
        if (act === "done") {
          const out = sh("node", ["scripts/queue.mjs", "resolve", id, "--how", "closed from drive mode"]);
          await tg("editMessageText", { chat_id: chat, message_id: q.message.message_id, parse_mode: "Markdown",
            text: `${q.message.text}\n\n✅ *resolved*${out ? " · " + String(out).trim().split("\n")[0].replace("appended: ","seq ").split("|")[0] : " · ⚠ not recorded"}` });
        } else {
          (state.driveSkipped ??= {})[id] = true; saveState();
          await tg("editMessageText", { chat_id: chat, message_id: q.message.message_id, text: `${q.message.text}\n\n⏭ skipped — /drivereset brings it back.` });
        }
        await tg("sendMessage", { ...dst, text: "next:" });
        continue;
      }
      if (data.startsWith("room:")) {
        const [, key, ...restp] = data.split(":"); const opt = restp.join(":");
        const dst = { chat_id: chat, message_thread_id: q.message?.message_thread_id };
        if (opt === "dig" || opt.startsWith("dig:")) {
          const which = opt.startsWith("dig:") ? opt.slice(4) : null;
          const dst = { chat_id: chat, message_thread_id: q.message?.message_thread_id };
          await tg("answerCallbackQuery", { callback_query_id: q.id }).catch(()=>{});
          if (!which) {
            await tg("sendMessage", { ...dst, parse_mode: "Markdown",
              text: "🔍 *dig* — what do you want to look at?",
              reply_markup: { inline_keyboard: [
                [{ text: "🏁 fleet", callback_data: "room:priorities:dig:fleet" },
                 { text: "🧾 receipts", callback_data: "room:priorities:dig:receipts" }],
                [{ text: "📜 ops log", callback_data: "room:priorities:dig:ops" },
                 { text: "📋 everything open", callback_data: "room:priorities:dig:all" }]] } });
          } else {
            const lines = which === "pit" ? [pitPayload()]
              : digCtx ? digPage(which, digCtx) : ["nothing read yet — wait for the next render"];
            await tg("sendMessage", { ...dst, parse_mode: "Markdown", text: lines.join("\n") });
          }
          continue;
        }
        if (opt.startsWith("lane:")) {
          state.lane = opt.slice(5); state.roomSkip = {}; saveState();
          await tg("answerCallbackQuery", { callback_query_id: q.id, text: `now driving ${state.lane === "bet" ? "bets" : "line work"}` }).catch(()=>{});
          await renderRooms(true); continue;
        }
        if (opt === "unskip") { state.roomSkip = {}; saveState(); await renderRooms(true); continue; }
        if (opt.startsWith("confirm:")) {
          const id = opt.slice(8);
          const out = sh("node", ["scripts/queue.mjs", "resolve", id, "--how", "claim confirmed by Anak from the card"]);
          await tg("answerCallbackQuery", { callback_query_id: q.id, text: out ? `${id} resolved` : "not recorded" }).catch(()=>{});
          await renderRooms(true); continue;
        }
        if (opt.startsWith("reject:")) {
          const id = opt.slice(7);
          recordAnswer(`queue:${id}`, `claim:rejected ${id} — Anak says not done`, "anak");
          await tg("answerCallbackQuery", { callback_query_id: q.id, text: `${id} sent back` }).catch(()=>{});
          await renderRooms(true); continue;
        }
        if (opt.startsWith("stop:")) {
          const id = opt.slice(5);
          recordAnswer(`queue:${id}`, `claim:rejected ${id} — stopped, back to queued`, "anak");
          await tg("answerCallbackQuery", { callback_query_id: q.id, text: `${id} stopped` }).catch(()=>{});
          await renderRooms(true); continue;
        }
        if (opt.startsWith("done:")) {
          const id = opt.slice(5);
          const out = sh("node", ["scripts/queue.mjs", "resolve", id, "--how", `closed from the ${key} room`]);
          await tg("answerCallbackQuery", { callback_query_id: q.id, text: out ? `${id} resolved` : "not recorded" }).catch(()=>{});
          delete state.roomSkip?.[id]; saveState();
          await renderRooms(true); continue;
        }
        if (opt.startsWith("skip:")) {
          const id = opt.slice(5);
          (state.roomSkip ??= {})[id] = true; saveState();
          await tg("answerCallbackQuery", { callback_query_id: q.id, text: `${id} skipped for now` }).catch(()=>{});
          await renderRooms(true); continue;
        }
        if (opt === "full") { await renderQueue(true); await tg("sendMessage", { ...dst, text: "📋 queue card refreshed above." }); }
        else if (opt === "constraint") {
          const top = tocOrder(parseQueue(JSON.parse(sh("node",["scripts/record.mjs","read","--json"])).rows))[0];
          await tg("sendMessage", { ...dst, parse_mode: "Markdown", text: top ? `🔴 *${top.id}*\n${top.what}\n\n_recorded only — pressing this dispatches nothing yet._` : "queue empty." });
        } else {
          const r = recordAnswer(`room:${key}:${opt}`, `room action ${key}/${opt}`, "anak");
          await tg("sendMessage", { ...dst, parse_mode: "Markdown",
            text: `📝 recorded · ${r ? r.replace("appended: ","seq ").split("|")[0] : "⚠ not recorded"}\n_${key} · ${opt} — recorded only, nothing dispatched._` });
        }
        continue;
      }
      if (data.startsWith("clm:")) {
        /*
          THE CONFIRM IS THE CLAIM'S OWN BUTTON. Bound to the message that
          made the claim, so it can never resolve a different item — which is
          the whole reason `done` moved off the wheel.
        */
        const [, act, ...idp] = data.split(":"); const id = idp.join(":");
        await tg("answerCallbackQuery", { callback_query_id: q.id }).catch(() => {});
        if (act === "ok") {
          const out = sh("node", ["scripts/queue.mjs", "resolve", id, "--how", "claimed done by a worker, confirmed by Anak against the claim"]);
          await tg("editMessageText", { chat_id: chat, message_id: q.message.message_id,
            text: `${q.message.text}\n\n✅ you agreed — ${id} resolved${out ? " · " + String(out).trim().split("\n")[0].replace("appended: ", "seq ") : ""}` });
        } else {
          recordAnswer(`claim:rejected:${id}`, `Anak rejected the claim that ${id} was done`, "anak");
          await tg("editMessageText", { chat_id: chat, message_id: q.message.message_id,
            text: `${q.message.text}\n\n✗ you said NOT done — ${id} stays open and the rejection is on the record.` });
        }
        await renderRooms(true);
        continue;
      }
      if (data.startsWith("hlo:")) {
        const i = +data.slice(4);
        await tg("answerCallbackQuery", { callback_query_id: q.id }).catch(()=>{});
        if (i >= HELLO.length) {
          // The walkthrough clears ITSELF, every message of it — the same
          // dismissal contract a tour has. A tutorial that lingers is clutter
          // that once explained something.
          for (const id of state.helloMsgs ?? [])
            await tg("deleteMessage", { chat_id: chat, message_id: id }).catch(() => {});
          state.helloMsgs = []; saveState();
          recordAnswer("hello:finished", "walkthrough completed and cleared", "anak");
          await tg("sendMessage", { chat_id: chat, text: "🏁 you are driving. /hello replays it.", reply_markup: WHEEL });
        } else await sendHello(chat, i);
        continue;
      }
      if (data.startsWith("tour:ok:")) {
        const key = data.slice(8);
        (state.tours ??= {})[key] = { dismissed: new Date().toISOString() }; saveState();
        recordAnswer(`tour:dismissed:${key}`, `tour ${key} dismissed — surface understood`, "anak");
        await tg("deleteMessage", { chat_id: chat, message_id: q.message.message_id }).catch(() => {});
        continue;
      }
      if (data.startsWith("enr:")) {
        const [, id, slug] = data.split(":");
        if (slug === "-") { delete state.reg?.[id]; saveState(); await tg("sendMessage", { chat_id: ANAK, text: `🗑 declined ${id}` }); }
        else {
          state.seats ??= {}; state.seats[id] = { seat: slug, by: "anak-tap", at: new Date().toISOString() };
          delete state.unknown?.[id]; delete state.reg?.[id]; saveState();
          recordAnswer(`enroll:${slug}`, `telegram chat ${id} seated as ${slug} by one-tap`, "anak");
          await tg("sendMessage", { chat_id: ANAK, text: `✅ ${slug} seated (chat ${id})` });
          await tg("sendMessage", { chat_id: id, text: `🎉 ที่นั่งเปิดแล้วครับ! กด /start เพื่อเริ่ม\nYour seat is open — press /start to begin.` });
        }
        continue;
      }
      if (data.startsWith("bp:")) {
        const [, act, id] = data.split(":");
        const m = state.held?.[id];
        if (!m) { await tg("sendMessage", { chat_id: chat, text: "(already handled)" }); }
        else if (act === "s") { delete state.held[id]; saveState(); await tg("sendMessage", { chat_id: m.chat, text: m.text, ...m.extra }); await tg("sendMessage", { chat_id: ANAK, text: `▶ sent to ${m.seatName}` }); }
        else { delete state.held[id]; saveState(); await tg("sendMessage", { chat_id: ANAK, text: `🗑 dropped (${m.seatName})` }); }
      }
      else if (data === "toc") { delete state.scopeLane; saveState(); await sendScopes(chat); }
      else if (data.startsWith("scope:")) { state.scopeLane = data.slice(6); saveState(); await dealCSW(chat, 0, data.slice(6)); }
      else if (data === "deck:pause") { await tg("sendMessage", { chat_id: chat, text: "⏸ deck paused — 📋 Desk resumes." }); }
      else if (data === "all") await sendDesk(chat);
      else if (data.startsWith("deal:")) await dealCSW(chat, Number(data.slice(5)) || 0);
      else if (data.startsWith("more:")) {
        // the ONION AS AN ITERATOR (Anak, 2026-09-15): each press peels one
        // layer deeper — enrichment with no obligation to speak; Discuss is
        // the branch you take when a layer gives you something to say.
        const rest = data.slice(5);
        const depth = /^\d+:/.test(rest) ? Number(rest.split(":")[0]) : 0;
        const id = /^\d+:/.test(rest) ? rest.slice(rest.indexOf(":")+1) : rest;
        let text = "", hasNext = true;
        if (depth === 0) {
          let brief = "(no tracker body)";
          if (id.startsWith("#")) {
            const body = sh("gh", ["issue","view",id.slice(1),"--repo","Nordize/karant","--json","body","--jq",".body"]);
            // rule 19: digest, never the wall — headings + first plain paragraph;
            // code spans, file paths and long lines stay behind the ↗ link.
            if (body) {
              const lines = body.replace(/\r/g,"").split("\n").filter(l=>l.trim() && !l.startsWith(">"));
              const heads = lines.filter(l=>l.startsWith("#")).map(l=>"• "+l.replace(/^#+\s*/,"")).slice(0,4);
              const para = lines.find(l=>!l.startsWith("#") && !l.startsWith("-") && !l.includes("`") && l.length>40) ?? "";
              brief = [para.slice(0,220), heads.length?"\n*inside:*":"", ...heads].filter(Boolean).join("\n") + "\n_↗ for the full text_";
            } else brief = "(tracker unreachable)";
          }
          text = `*${id} — layer 1 · the brief*\n${brief}`;
        } else if (depth === 1) {
          const tr = sh("node",["scripts/facts.mjs","trace",id]);
          text = `*${id} — layer 2 · what it stands on*\n\`\`\`\n${(tr??"(trace unavailable)").slice(0,900)}\n\`\`\``;
        } else if (depth === 2) {
          const rec = sh("node",["scripts/record.mjs","read","--limit","5000","--json"]);
          let hits = "(record unreachable)";
          try { const rows = JSON.parse(rec).rows.filter(r => (r.ref??"").includes(id) || JSON.stringify(r.payload??{}).includes(id));
                hits = rows.length ? rows.slice(-6).map(r=>`#${r.seq} ${r.at.slice(0,16)} ${r.channel}/${r.kind} ${r.actor}`).join("\n") : "(no record rows touch it — absent, not zero)"; } catch {}
          text = `*${id} — layer 3 · its history on the record*\n\`${hits}\``;
        } else { text = `*${id}* — bottom of the onion: brief, justifications, record history shown. Deeper means the raw files at the seat.`; hasNext = false; }
        const kb = [];
        if (hasNext) kb.push([{ text: "ℹ️ More", callback_data: `more:${depth+1}:${id}` }, { text: "💬 Discuss", callback_data: `d:${id}` }]);
        else kb.push([{ text: "💬 Discuss", callback_data: `d:${id}` }]);
        await tg("sendMessage", { chat_id: chat, text, parse_mode: "Markdown", reply_markup: { inline_keyboard: kb } });
      }
      else if (data.startsWith("d:")) {
        const id = data.slice(2);
        state.focus = id; saveState();  // SIDE SEQUENCE: a locked thread on this item
        await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown",
          text: `💬 *focused on ${id}* — every message now tags to it on the record (a side sequence). ℹ️ More for context; type \`/exit\` to return to the main flow.`,
          reply_markup: { keyboard: [[{text:`💬 in ${id} — /exit to leave`}],[{text:"✅ done → next"},{text:"⏭ skip → next"}],[{text:"ℹ️ more"},{text:"/exit"}]], resize_keyboard: true, is_persistent: true } });
      }
      else if (data.startsWith("open:")) await sendItem(chat, data.slice(5));
      else if (data.startsWith("a:")) {
        const [, choice, id] = data.split(":");
        const r = recordAnswer(id, choice);
        // compact the tapped card in place…
        await tg("editMessageText", { chat_id: chat, message_id: q.message.message_id,
          text: r ? `✅ ${id} — ${choice} · ${r.replace("appended: ","seq ").split("|")[0]}` : `⚠ ${id} ${choice}: record UNREACHABLE — not recorded.` });
        // …then the conversation FOLLOWS THE ACT: receipt at the bottom, next offered, pin refreshed
        if (r) {
          const d = desk();
          const next = d?.items.find(x => x.id !== id);
          const kb = next ? { inline_keyboard: [[{ text: `Next: ${next.id} · ${next.text.slice(0,32)}`, callback_data: `open:${next.id}` }, { text: "📋 desk", callback_data: "toc" }]] } : undefined;
          await tg("sendMessage", { chat_id: chat, parse_mode: "Markdown",
            text: `✅ *${id} — ${choice}.* \`${r.replace("appended: ","record seq ")}\`\n_the pin is refreshing; you are already where the next thing is_`,
            ...(kb ? { reply_markup: kb } : {}) });
          await sendDesk(chat); // edits the pinned message in place
        }
        // his close deals the next card (deck-of-cards; his verbs, his tempo)
        await dealCSW(chat, (state.deckIdx ?? 0) + 1);
      }
    }
  }
}
