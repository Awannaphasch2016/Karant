#!/usr/bin/env node
// toc — the standing queue, DERIVED at read time, never stored.
//
// The design (Anak, 2026-09-15): two layers. The EVIDENCE layer is append-only
// and sequenced — gaps.jsonl, the tracker, the shared record — so time cannot
// edit what was known when. The QUEUE is this projection, recomputed on every
// read, so it has no state of its own to go stale (the attentionOf pattern:
// "derived, never stored"). One substance, filtered per claimant; grabbing an
// item is itself an APPEND to the record, so claims are as tamper-evident as
// everything else and two bodies cannot silently take the same item.
//
// The stopping rule it serves: "nobody has a reason to sit down unless mission
// accomplished or max pace — and both are always false." An agent stopping
// while `toc --for agent` is non-empty owes a reason; a TOC handed to a person
// is completed staff work — ready-to-rule items, never raw problems.
//
// ORDERING IS DECLARED, NOT DIVINED. lane.mjs refuses to auto-judge what is
// agent-runnable, and this inherits that honesty: the order below is
// (1) human-confirmed tracker classification, (2) judged gaps, (3) derived
// gaps, newest last so long-open items surface first. The TOP of this list
// APPROXIMATES the binding constraint; deciding it IS the constraint stays a
// judgement (Theory of Constraints is the lens, not an algorithm).
import { execFileSync } from "node:child_process";
import { gaps, openGaps, looksGated } from "./lane.mjs";

const argv = process.argv.slice(2);
const cmd = argv[0] && !argv[0].startsWith("--") ? argv[0] : "list";
const flag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const lane = flag("for", "all"); // agent | human | all

const sh = (c, a) => { try { return execFileSync(c, a, { encoding: "utf8", stdio: ["ignore","pipe","pipe"] }); } catch (e) { return null; } };

// ── census ────────────────────────────────────────────────────────────────
const sources = []; // honest per-source state: absent ≠ zero
const items = [];

// tracker — the only source with human-CONFIRMED lane classification
{
  const raw = sh("gh", ["issue","list","--repo","Nordize/karant","--state","open","--limit","100",
    "--json","number,title,labels","--jq",
    '.[] | {n:.number, t:.title, l:[.labels[].name]}']);
  if (raw === null) sources.push("tracker: UNREADABLE — its items are UNKNOWN, not zero");
  else {
    let n = 0;
    for (const line of raw.trim().split("\n")) {
      if (!line) continue;
      const { n: num, t, l } = JSON.parse(line);
      const isAgent = l.includes("ready-for-agent");
      const isHuman = l.includes("ready-for-human") || (l.includes("needs-info") && l.includes("anak-comment"));
      if (!isAgent && !isHuman) continue;
      items.push({ id:`#${num}`, lane: isAgent ? "agent" : "human", src:"tracker", rank:1, text:t, labels:l });
      n++;
    }
    sources.push(`tracker: ${n} classified item(s) read`);
  }
}

// gaps — via lane's own reading rules (closure + anchoring records excluded)
{
  try {
    const open = openGaps(gaps());
    for (const g of open) {
      const gated = g.kind === "judged" || looksGated(String(g.text ?? ""));
      items.push({ id:g.id, lane: gated ? "human" : "agent", src:"gaps",
        rank: g.kind === "judged" ? 2 : 3, text:String(g.text ?? "").slice(0,110), at:g.at });
    }
    sources.push(`gaps: ${open.length} open (lane's split is a FILTER, not a verdict)`);
  } catch (e) { sources.push(`gaps: UNREADABLE (${e.message}) — UNKNOWN, not zero`); }
}

// telegram asks on the record — a note/request from ANY seat is agent-lane
// work until a later row resolves it (ref resolve:<seq>). This is what makes
// "say it in Telegram" equal "it is in the queue": no noticing required.
{
  const out = process.env.OPS_LOG_DB_URL
    ? sh("node", ["scripts/record.mjs","read","--limit","5000","--json"]) : null;
  if (out === null) sources.push("record asks: UNREACHABLE — telegram asks UNKNOWN, not zero");
  else try {
    const rows = JSON.parse(out).rows ?? [];
    const resolved = new Set(rows.filter(r=>String(r.ref??"").startsWith("resolve:")).map(r=>r.ref.slice(8)));
    let n=0;
    for (const r of rows) {
      const isAsk = r.channel==="telegram" && r.kind==="binding" &&
        (String(r.ref??"")==="toc:note" || String(r.ref??"").includes(":request") || r.payload?.tg_answer==="free-text" || r.payload?.tg_answer==="note");
      if (!isAsk || resolved.has(String(r.seq))) continue;
      const text = r.payload?.choice ?? r.payload?.tg_answer ?? "(voice/text ask)";
      items.push({ id:`tg:${r.seq}`, lane:"agent", src:"record", rank:1,
        text:`[${r.actor}] ${String(text).slice(0,90)}`, at:r.at });
      n++;
    }
    sources.push(`record asks: ${n} open telegram ask(s)`);
  } catch { sources.push("record asks: unparseable — UNKNOWN"); }
}

// claims already on the record — a claimed item leaves the queue
const claimed = new Set();
{
  const out = process.env.OPS_LOG_DB_URL
    ? sh("node", ["scripts/record.mjs","read","--limit","5000","--json"]) : null;
  if (out === null) sources.push("record claims: UNREACHABLE (no OPS_LOG_DB_URL) — claims UNKNOWN, items may be taken");
  else {
    try {
      for (const r of JSON.parse(out).rows ?? []) {
        if (r.kind !== "binding") continue;
        // releases undo claims IN SEQ ORDER — rows arrive seq-ascending, so a
        // later release clears an earlier claim, and a re-claim after that stands
        if (r.payload?.toc_claim) claimed.add(r.payload.toc_claim);
        if (r.payload?.toc_release) claimed.delete(r.payload.toc_release);
      }
      sources.push(`record claims: ${claimed.size} standing`);
    } catch { sources.push("record claims: unparseable — UNKNOWN"); }
  }
}

// ── projection ────────────────────────────────────────────────────────────
if (cmd === "list") {
  const view = items
    .filter(i => !claimed.has(i.id))
    .filter(i => lane === "all" || i.lane === lane)
    .sort((a,b) => a.rank - b.rank || String(a.at ?? "").localeCompare(String(b.at ?? "")));
  if (argv.includes("--json")) {
    /* No process.exit() here: with a pipe it truncates the drain at 64KB
       (see record.mjs emit()). Write, then fall past the human output. */
    process.stdout.write(JSON.stringify({ lane, items: view, sources }, null, 2) + "\n");
  } else {
  console.log(`TOC — derived now, stored nowhere · lane: ${lane}`);
  console.log("─".repeat(72));
  for (const i of view.slice(0, Number(flag("limit", 40))))
    console.log(`  [${i.lane === "human" ? "H" : "A"}] ${i.id.padEnd(20)} ${i.text}`);
  if (view.length > Number(flag("limit", 40))) console.log(`  … and ${view.length - Number(flag("limit",40))} more (--limit)`);
  console.log("─".repeat(72));
  for (const s of sources) console.log(`  · ${s}`);
  console.log(`  ${view.length} item(s). An empty lane here is a CLAIM about the sources above,`);
  console.log(`  and two of them can be UNKNOWN — read the lines, not just the count.`);
  }
  process.exit(0);
}

if (cmd === "release") {
  const id = argv[1];
  if (!id) { console.error("toc release <item-id> --by <body>"); process.exit(2); }
  const by = flag("by", process.env.CLAUDE_CODE_SESSION_ID ?? "unknown");
  const out = sh("node", ["scripts/record.mjs","append","--kind","binding","--channel","system",
    "--actor", by, "--trust","authenticated:codespace","--recorded-body", by,
    "--ref", `toc:${id}`, "--payload", JSON.stringify({ toc_release: id, by })]);
  if (out === null) { console.error("release FAILED — record unreachable"); process.exit(4); }
  console.log(out.trim() + `\n${id} released by ${by} — back in the queue.`);
  process.exit(0);
}

if (cmd === "claim") {
  const id = argv[1];
  if (!id) { console.error("toc claim <item-id> --by <body>"); process.exit(2); }
  const by = flag("by", process.env.CLAUDE_CODE_SESSION_ID ?? "unknown");
  const out = sh("node", ["scripts/record.mjs","append","--kind","binding","--channel","system",
    "--actor", by, "--trust","authenticated:codespace","--recorded-body", by,
    "--ref", `toc:${id}`, "--payload", JSON.stringify({ toc_claim: id, by })]);
  if (out === null) { console.error("claim FAILED — record unreachable; the item is NOT claimed"); process.exit(4); }
  console.log(out.trim() + `\n${id} claimed by ${by} — on the record, sequenced, unforgeable-after-the-fact.`);
  process.exit(0);
}

console.error(`unknown: ${cmd}\n  toc [list] [--for agent|human|all] [--limit N] [--json]\n  toc claim <id> --by <body> · toc release <id> --by <body>`);
process.exit(2);
