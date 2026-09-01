#!/usr/bin/env node
// gap-report — renders docs/record/gaps.jsonl into docs/reports/gp-body.html.
//
// A READING of the census, not a ranking: gaps appear newest-first with their
// kind, date and source, exactly as captured. Ordering gaps is
// work-graph-sequence's job; this page exists because the sponsor reads
// published pages, and the ledger only ever lived in a terminal.
//
// Closure + lane rules IMPORTED from scripts/lane.mjs (its --selftest is the
// canary for both), so this page and `npm run lane` can never disagree.
// PARTIAL records progress and keeps the cited gap open.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gaps, openGaps, looksGated } from "./lane.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const rows = gaps();

const CLOSER = /^\s*(CLOSES|CLOSED|ANSWERS|SUPERSEDES|Supersedes|closes|answers)\b[^.]{0,40}?(g-\d{8}-[0-9a-f]{6})/;
const PARTIAL = /^\s*(PARTIAL|partial)\b[^.]{0,40}?(g-\d{8}-[0-9a-f]{6})/;

const closed = new Set(), partial = new Map();
for (const r of rows) {
  const c = (r.text ?? "").match(CLOSER);
  if (c) closed.add(c[2]);
  const p = (r.text ?? "").match(PARTIAL);
  if (p) partial.set(p[2], r.id);
}

const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const open = openGaps(rows);
const judged = open.filter(r => r.kind === "judged").length;
const gated = open.filter(r => looksGated(String(r.text ?? "")));
const agentLane = open.filter(r => !looksGated(String(r.text ?? "")));

const item = r => `
  <div class="item">
    <span class="k">${esc(r.id)}</span>
    <span class="mv ${r.kind === "judged" ? "human" : "agent"}">${esc(r.kind)}</span>
    <span class="mv ${looksGated(String(r.text ?? "")) ? "gated" : "lane"}">${looksGated(String(r.text ?? "")) ? "his word?" : "agent lane"}</span>
    <span class="d">${esc((r.at ?? "").slice(0, 10))}${partial.has(r.id) ? " · <b>partial progress recorded</b>" : ""}</span>
    <p>${esc(r.text)}</p>
    ${r.source ? `<span class="src">${esc(r.source)}</span>` : ""}
  </div>`;

const body = `<div class="page">
<header>
  <p class="eyebrow">Report <strong>GP</strong> · standing census view · regenerated ${esc(new Date().toISOString().slice(0, 16).replace("T", " "))} UTC</p>
  <h1>The gap ledger, readable</h1>
  <p class="lede">Every gap ever captured, exactly as captured — newest first, UNRANKED on purpose (ordering is work-graph-sequence's job). <em>A gap here is a noticing, not a ticket.</em></p>
  <div class="verdict">
    <p class="vh">The census</p>
    <p><strong>${rows.length} captured · ${open.length} open (${judged} judged · ${open.length - judged} derived) · ${closed.size} closed by a later record · ${partial.size} carrying partial progress.</strong></p>
    <p><strong>The lanes (same filter as <span class="mono">npm run lane</span>):</strong> ${gated.length} read as needing the sponsor's word · ${agentLane.length} agent-startable. The filter is a wording heuristic and lane.mjs's own header says it is often wrong in both directions — a chip below marks each gap's lane, never a verdict.</p>
    <p>Closure is only ever a later line opening with CLOSES/ANSWERS/SUPERSEDES naming the id — the file is append-only and a noticing is never deleted. Regenerate: <span class="mono">node scripts/gap-report.mjs</span> then the build.</p>
  </div>
</header>
<section class="entry"><div class="gut"><dl>
  <dt>Substrate</dt><dd><span class="mono">docs/record/gaps.jsonl</span></dd>
  <dt>Split rule</dt><dd>same anchored regex as <span class="mono">lane.mjs</span></dd>
  <dt>What this is not</dt><dd>a ranking, a plan, or a tracker</dd>
</dl></div><div class="body">
  <h2>Open — his-word first (${gated.length}), then the agent lane (${agentLane.length})</h2>
  <style>
    .item{border-bottom:1px solid var(--rule);padding:10px 0}
    .item .k{font-family:"IBM Plex Mono",monospace;font-weight:600;font-size:12.5px}
    .item .d{color:var(--muted);font-size:12.5px;margin-left:8px}
    .item p{margin:4px 0 2px;font-size:14px;line-height:1.5;max-width:76ch}
    .item .src{font-family:"IBM Plex Mono",monospace;font-size:11.5px;color:var(--muted)}
    .mv{font:800 10px "IBM Plex Mono",monospace;border-radius:3px;padding:2px 7px;margin-left:8px}
    .mv.human{background:var(--unknown-soft);color:var(--unknown)}
    .mv.agent{background:var(--sound-soft);color:var(--sound)}
    .mv.gated{background:var(--mark-soft);color:var(--mark)}
    .mv.lane{background:var(--gutter);color:var(--muted)}
  </style>
  ${gated.slice().reverse().map(item).join("\n")}
  <h2 style="margin-top:26px">The agent lane (${agentLane.length})</h2>
  ${agentLane.slice().reverse().map(item).join("\n")}
</div></section>
<section class="silence">
  <h3 class="eyebrow">The ${closed.size} closed</h3>
  <p>Each was closed by an evidence-carrying later record; the full trail stays in the ledger. Ids: <span class="mono" style="word-break:break-all">${[...closed].join(" · ")}</span></p>
</section>
<footer>
  <p><strong>⚠ AI draft · not reviewed.</strong> This page renders the ledger verbatim and adds no judgment; the open/closed split is mechanical and the lane tool's own header warns it is often wrong in both directions. The two known duplicate records (statusline drift, filed twice on 2026-09-01 when a disk-full commit retried) both appear, as append-only requires.</p>
</footer>
</div>
`;
writeFileSync(resolve(REPO, "docs/reports/gp-body.html"), body, "utf8");
console.log(`gp-body.html: ${rows.length} rows, ${open.length} open, ${closed.size} closed`);
