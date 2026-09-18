#!/usr/bin/env node
// book — renders the Briefing Book FROM THE LEDGERS. Prose lives only in
// docs/record/conclusions.jsonl (each row naming its justifications, so
// `facts dirty` flags the Book when a support is superseded); everything else
// on the page is a projection of toc/facts/trials/canary-runs. A hand-written
// Book would be #25 with typography. Output: one HTML file on stdout path arg.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] ?? "/tmp/briefing-book.html";
const jsonl = (p) => existsSync(resolve(REPO,p)) ? readFileSync(resolve(REPO,p),"utf8").split("\n").filter(Boolean).map(l=>{try{return JSON.parse(l)}catch{return null}}).filter(Boolean) : [];
const sh = (c,a)=>{try{return execFileSync(c,a,{cwd:REPO,encoding:"utf8",stdio:["ignore","pipe","ignore"],timeout:60000})}catch{return null}};
const esc = (s)=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");

const conclusions = jsonl("docs/record/conclusions.jsonl");
const trials = jsonl("docs/record/capability-trials.jsonl").slice(-8).reverse();
const canary = jsonl("docs/record/canary-runs.jsonl").slice(-6).reverse();
const evalset = jsonl("docs/record/precondition-failures.jsonl");
const dirtyRaw = sh("node",["scripts/facts.mjs","dirty"]) ?? "";
const suspects = dirtyRaw.split("\n").filter(l=>l.startsWith("SUSPECT"));
const tocRaw = sh("node",["scripts/toc.mjs","--for","human","--json"]);
const toc = tocRaw ? JSON.parse(tocRaw) : null;

// per-conclusion: resolve each cite to its text via facts' sources
const factText = new Map();
for (const g of jsonl("docs/record/gaps.jsonl")) factText.set(g.id, g.text);
for (const c of evalset) factText.set(c.id, c.claim);
const trace = (id) => sh("node",["scripts/facts.mjs","trace",id]) ?? "(trace unavailable)";

const cnBlocks = conclusions.map(c=>{
  const cites = (c.cites??[]).map(id=>{
    const t = factText.get(id);
    return `<details class="layer2"><summary><code>${esc(id)}</code> ${esc(String(t??"(tracker issue — see GitHub)").slice(0,90))}</summary><pre>${esc(trace(id).slice(0,1200))}</pre></details>`;
  }).join("");
  const isSuspect = suspects.some(s=>s.includes(c.id));
  return `<article class="cn${isSuspect?" suspect":""}">
    <p class="cn-text">${isSuspect?'<span class="chip warn">SUSPECT — a support was superseded</span> ':''}${esc(c.text)}</p>
    <details class="layer1"><summary>stands on ${c.cites.length} fact(s)</summary>${cites}</details>
  </article>`;
}).join("\n");

const html = `<meta charset="utf-8">
<title>Briefing Book</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Spectral:wght@500;600&family=Source+Sans+3:wght@400;600&family=IBM+Plex+Mono:wght@400&display=swap">
<style>
:root{--paper:#FAF9F5;--ink:#22251F;--accent:#3D6B52;--warn:#9A6A1F;--mut:#6B6E64;--line:#E4E2D9;--card:#F3F2EC}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--paper:#171A16;--ink:#D9DBD2;--accent:#7FB394;--warn:#D9A75C;--mut:#8A8D82;--line:#2A2E28;--card:#1E221D}}
:root[data-theme="dark"]{--paper:#171A16;--ink:#D9DBD2;--accent:#7FB394;--warn:#D9A75C;--mut:#8A8D82;--line:#2A2E28;--card:#1E221D}
body{background:var(--paper);color:var(--ink);font:16px/1.55 "Source Sans 3",system-ui,sans-serif;max-width:46rem;margin:0 auto;padding:2.5rem 1.25rem 5rem}
h1{font:600 2rem/1.15 Spectral,Georgia,serif;letter-spacing:-.01em;text-wrap:balance;margin:0}
h2{font:600 1.15rem/1.3 Spectral,Georgia,serif;margin:2.6rem 0 .8rem;border-bottom:1px solid var(--line);padding-bottom:.35rem}
.stamp{color:var(--mut);font:400 .78rem/1.4 "IBM Plex Mono",monospace;margin:.4rem 0 0}
.cn{border-left:3px solid var(--accent);background:var(--card);padding:.9rem 1rem;margin:.9rem 0;border-radius:0 6px 6px 0}
.cn.suspect{border-left-color:var(--warn)}
.cn-text{margin:0 0 .5rem;font-weight:600}
details{margin:.3rem 0}summary{cursor:pointer;color:var(--accent);font-size:.86rem}
.layer2 summary{color:var(--mut)}
pre{background:var(--paper);border:1px solid var(--line);padding:.6rem;overflow-x:auto;font:.74rem/1.5 "IBM Plex Mono",monospace;border-radius:4px}
code{font:.85em "IBM Plex Mono",monospace}
.chip{display:inline-block;font:600 .68rem/1 "IBM Plex Mono",monospace;padding:.25em .5em;border-radius:3px;background:var(--warn);color:var(--paper)}
table{border-collapse:collapse;width:100%;font-size:.85rem}
td,th{border-bottom:1px solid var(--line);padding:.4rem .5rem;text-align:left;vertical-align:top}
th{color:var(--mut);font-weight:600}
.wrap{overflow-x:auto}
.mut{color:var(--mut)}
footer{margin-top:3rem;border-top:1px solid var(--line);padding-top:1rem;font-size:.78rem;color:var(--mut)}
</style>
<h1>Briefing Book</h1>
<p class="stamp">rendered from the ledgers · ${new Date().toISOString().slice(0,16)}Z · prose lives only in conclusions.jsonl; everything else is a projection</p>

<h2>Conclusions</h2>
${cnBlocks}

<h2>Suspect beliefs (facts dirty)</h2>
<div class="wrap"><pre>${esc(suspects.slice(0,13).join("\n") || "none flagged")}</pre></div>

<h2>On your desk (toc, human lane)</h2>
${toc ? `<div class="wrap"><table><tr><th>id</th><th>item</th></tr>${toc.items.slice(0,12).map(i=>`<tr><td><code>${esc(i.id)}</code></td><td>${esc(i.text)}</td></tr>`).join("")}</table></div><p class="mut">${toc.items.length} total · sources: ${toc.sources.map(esc).join(" · ")}</p>` : `<p class="mut">toc UNREACHABLE at render time — this section is UNKNOWN, not empty.</p>`}

<h2>Capability trials (latest)</h2>
<div class="wrap"><table><tr><th>capability</th><th>stage</th><th>result</th></tr>
${trials.map(t=>`<tr><td>${esc(t.capability??"")}</td><td>${esc(t.stage??"")}</td><td>${esc(String(t.result??"").slice(0,160))}</td></tr>`).join("")}</table></div>

<h2>Instrument runs (canary)</h2>
<div class="wrap"><table><tr><th>engine</th><th>file</th><th>verdict</th><th>valid</th></tr>
${canary.map(r=>`<tr><td>${esc(r.engine)}</td><td><code>${esc(r.file)}</code></td><td>${esc(r.verdict)}</td><td>${r.valid}</td></tr>`).join("")}</table></div>

<footer>⚠ AI draft · not run · not tested · not reviewed<br>Karant reads documents and proposes approaches. It cannot execute code.<br>
Conclusions name their justifications; <code>facts dirty</code> flags this page when a support is superseded. A section that could not read its source says UNKNOWN — absent is never zero.</footer>
`;
writeFileSync(out, html);
console.log(`${out} · ${html.length} bytes · ${conclusions.length} conclusions · ${suspects.length} suspects`);
