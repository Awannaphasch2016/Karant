#!/usr/bin/env node
// facts — the justification graph, DERIVED at read time from in-row names.
//
// A belief names what it was formed from (Justification, CONTEXT.md): gaps
// carry CLOSES/Supersedes verbs and cite ids in text; eval-set cases carry
// `source:`; record rows carry ref/prev_seq. This tool projects those in-row
// names into a graph and answers two questions NOTHING could answer this
// morning, when a memory believed "#25 pending" a month after the tracker
// closed it:
//
//   facts trace <id>     what stands ON this fact (the suspect closure if it
//                        were superseded) and what it stands on
//   facts dirty          every belief citing a fact that a later row
//                        supersedes/closes — the standing suspect list
//
// The machine FLAGS; a mind re-derives. No edge store exists — delete this
// file and no state is lost, which is the proof it is a projection.
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const rd = (p) => existsSync(resolve(REPO,p)) ? readFileSync(resolve(REPO,p),"utf8") : null;
const jsonl = (p) => (rd(p) ?? "").split("\n").filter(Boolean).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });

// ── the fact universe: id -> {text, cites[], supersedes[], src} ───────────
const ID = /(g-\d{8}-[0-9a-f]{6}|pf-\d{2}|cn-\d{2}|#\d{1,4}\b)/g;
const SUP = /\b(CLOSES|CLOSED|ANSWERS|SUPERSEDES|Supersedes|closes|answers|supersedes|CORRECTION to)\b/;
const facts = new Map();
const put = (id, f) => facts.set(id, { cites:[], supersedes:[], ...facts.get(id), ...f });

for (const g of jsonl("docs/record/gaps.jsonl")) {
  const t = String(g.text ?? "");
  const named = [...t.matchAll(ID)].map(m=>m[0]).filter(x=>x!==g.id);
  const sup = SUP.test(t);
  put(g.id, { text:t.slice(0,100), src:"gaps", at:g.at,
    supersedes: sup ? named : [], cites: sup ? [] : named });
}
for (const c of jsonl("docs/record/conclusions.jsonl")) {
  put(c.id, { text:String(c.text??"").slice(0,120), src:"book", cites:(c.cites??[]), supersedes:(c.supersedes??[]), volatile:c.volatile });
}
for (const c of jsonl("docs/record/precondition-failures.jsonl")) {
  const named = [...String(c.source??"").matchAll(ID)].map(m=>m[0]);
  put(c.id, { text:String(c.claim??"").slice(0,100), src:"eval", cites:named, supersedes:[] });
}

// reverse edges
const standingOn = new Map();   // fact -> beliefs citing it
for (const [id,f] of facts) for (const c of f.cites) {
  if (!standingOn.has(c)) standingOn.set(c, []);
  standingOn.get(c).push(id);
}
const supersededBy = new Map(); // fact -> the later row that supersedes it
for (const [id,f] of facts) for (const s of f.supersedes) supersededBy.set(s, id);
// Volatile fact (CONTEXT.md): expired IS superseded, mechanically — a row
// whose volatile.until has passed is superseded by the clock itself.
for (const [id,f] of facts) {
  if (f.volatile?.until && Date.parse(f.volatile.until) < Date.now())
    supersededBy.set(id, `clock(${f.volatile.until}${f.volatile.check ? ` — re-derive: ${f.volatile.check}` : ""})`);
}

const cmd = process.argv[2];

if (cmd === "trace") {
  const id = process.argv[3];
  if (!id || !facts.has(id) && !standingOn.has(id) && !supersededBy.has(id)) {
    console.error(`facts trace <id> — ${id ?? "(none)"} appears in no row. Absent from the PROJECTION is a claim about the sources read (gaps, eval set), nothing wider.`); process.exit(2);
  }
  const f = facts.get(id);
  if (f) console.log(`${id} [${f.src}] ${f.text}\n  stands on : ${f.cites.join(", ") || "(nothing recorded — uninvalidatable, which is the #25 shape)"}`);
  // suspect closure: BFS over standingOn
  const seen = new Set([id]); const q=[id]; const closure=[];
  while (q.length) { for (const d of standingOn.get(q.shift()) ?? []) if (!seen.has(d)) { seen.add(d); q.push(d); closure.push(d); } }
  console.log(`  suspect closure if superseded (${closure.length}):`);
  for (const d of closure) console.log(`    ${d}  ${facts.get(d)?.text ?? ""}`);
  if (supersededBy.has(id)) console.log(`  ALREADY SUPERSEDED by ${supersededBy.get(id)}`);
  process.exit(0);
}

if (cmd === "dirty" || cmd === undefined) {
  let n=0;
  for (const [id,f] of facts) {
    // an EXPIRED volatile row is itself suspect, dependents or none — found by
    // its own canary failing to bite (2026-09-15): the first version flagged
    // only CITERS, so an expired fact nobody cited yet passed silently
    if (supersededBy.has(id) && String(supersededBy.get(id)).startsWith("clock(")) {
      n++; console.log(`SUSPECT ${id} [${f.src}] VOLATILE-EXPIRED — superseded by ${supersededBy.get(id)}\n        ${f.text}`);
    }
    const bad = f.cites.filter(c => supersededBy.has(c));
    if (bad.length) { n++; console.log(`SUSPECT ${id} [${f.src}] cites superseded ${bad.map(b=>`${b} (by ${supersededBy.get(b)})`).join(", ")}\n        ${f.text}`); }
  }
  console.log(`— ${n} suspect belief(s) across ${facts.size} facts (gaps + eval set; the record and prose docs are NOT yet in this projection — absent, not clean)`);
  process.exit(n ? 1 : 0);
}
console.error("facts [dirty] | facts trace <id>"); process.exit(2);
