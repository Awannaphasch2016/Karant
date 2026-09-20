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
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Spectral:wght@500;600&family=Source+Sans+3:wght@400;600&family=IBM+Plex+Mono&display=swap">
<style>
:root{--paper:#FAF9F5;--ink:#22251F;--accent:#3D6B52;--warn:#9A6A1F;--mut:#6B6E64;--line:#E4E2D9;--card:#F3F2EC;--btn:#3D6B52;--btn-ink:#FAF9F5}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--paper:#171A16;--ink:#D9DBD2;--accent:#7FB394;--warn:#D9A75C;--mut:#8A8D82;--line:#2A2E28;--card:#1E221D;--btn:#7FB394;--btn-ink:#171A16}}
:root[data-theme="dark"]{--paper:#171A16;--ink:#D9DBD2;--accent:#7FB394;--warn:#D9A75C;--mut:#8A8D82;--line:#2A2E28;--card:#1E221D;--btn:#7FB394;--btn-ink:#171A16}
body{background:var(--paper);color:var(--ink);font:16px/1.55 "Source Sans 3",system-ui,sans-serif;max-width:46rem;margin:0 auto;padding:2.2rem 1.25rem 5rem}
h1{font:600 2rem/1.15 Spectral,Georgia,serif;margin:0;text-wrap:balance}
h2{font:600 1.2rem/1.3 Spectral,Georgia,serif;margin:2.4rem 0 .2rem}
.kicker{color:var(--mut);font-size:.82rem;margin:0 0 .8rem;border-bottom:1px solid var(--line);padding-bottom:.5rem}
.principle{background:var(--card);border-radius:6px;padding:.7rem .9rem;font-size:.85rem;color:var(--mut);margin-top:.9rem}
.item{background:var(--card);border-radius:6px;padding:.7rem .9rem;margin:.55rem 0}
.item .t{font-weight:600}
.item .id{font:.75rem "IBM Plex Mono",monospace;color:var(--mut)}
.btns{display:flex;gap:.4rem;margin-top:.5rem;flex-wrap:wrap}
button{background:var(--btn);color:var(--btn-ink);border:0;border-radius:6px;font:600 .8rem "Source Sans 3",sans-serif;padding:.42rem .8rem;cursor:pointer}
button.ghost{background:transparent;color:var(--accent);border:1px solid var(--line)}
button.done{background:var(--card);color:var(--accent);border:1px solid var(--accent);cursor:default}
button:disabled{opacity:.45;cursor:not-allowed}
.cn{border-left:3px solid var(--accent);background:var(--card);padding:.9rem 1rem;margin:.8rem 0;border-radius:0 6px 6px 0}
.cn.suspect{border-left-color:var(--warn)}
.cn-text{margin:0 0 .4rem;font-weight:600}
details{margin:.3rem 0}summary{cursor:pointer;color:var(--accent);font-size:.86rem}
.layer2 summary{color:var(--mut)}
pre{background:var(--paper);border:1px solid var(--line);padding:.6rem;overflow-x:auto;font:.74rem/1.5 "IBM Plex Mono",monospace;border-radius:4px}
code{font:.85em "IBM Plex Mono",monospace}
.chip{display:inline-block;font:600 .68rem/1 "IBM Plex Mono",monospace;padding:.25em .5em;border-radius:3px;background:var(--warn);color:var(--paper)}
table{border-collapse:collapse;width:100%;font-size:.85rem}
td,th{border-bottom:1px solid var(--line);padding:.4rem .5rem;text-align:left;vertical-align:top}
th{color:var(--mut);font-weight:600}
.wrap{overflow-x:auto}.mut{color:var(--mut)}
footer{margin-top:3rem;border-top:1px solid var(--line);padding-top:1rem;font-size:.78rem;color:var(--mut)}
#dbnote{font-size:.78rem;color:var(--mut)}
</style>
<h1>Briefing Book</h1>
<p class="principle"><b>How this page is ordered:</b> §1 needs your hand — every item is answerable here, and answers are recorded. §2 is what is now believed and what each belief stands on — read, don't answer. §3 is reference, folded — provenance for when you want to check us. Top means "acts on you first", not "most important".</p>

<h2>1 · Needs you</h2>
<p class="kicker">Your desk, top ${Math.min(6, toc?.items?.length ?? 0)} of ${toc?.items?.length ?? "?"} — press a verdict and it is stored (I sweep answers onto the record). "Open" shows the full item. Silence keeps an item here; nothing defaults.</p>
${toc ? toc.items.slice(0,6).map(i=>{
  const gh = i.id.startsWith("#") ? `https://github.com/Nordize/karant/issues/${i.id.slice(1)}` : null;
  return `<div class="item" data-id="${esc(i.id)}">
    <div class="t"><span class="id">${esc(i.id)}</span> ${esc(i.text)}</div>
    <div class="btns">
      <button data-choice="approve">Approve</button>
      <button data-choice="park" class="ghost">Park</button>
      <button data-choice="discuss" class="ghost">Discuss with me</button>
      ${gh ? `<a href="${gh}"><button class="ghost" type="button">Open ↗</button></a>` : ""}
    </div></div>`;
}).join("") + `<p id="dbnote">Buttons store to this page's shared record… checking.</p>`
 : `<p class="mut">The desk was UNREACHABLE at render time — UNKNOWN, not empty. The cards in chat still work.</p>`}

<h2>2 · What is believed</h2>
<p class="kicker">Conclusions, newest state of our shared understanding. Each names the facts it stands on — open the layers only if you doubt one. A SUSPECT chip means a supporting fact was superseded and the sentence awaits re-derivation.</p>
${cnBlocks}

<h2>3 · Reference, folded</h2>
<p class="kicker">Provenance depth. Nothing here asks anything of you; it exists so §2's claims can be audited.</p>
<details><summary>Suspect beliefs across all ledgers (${suspects.length}) — what facts-dirty flags</summary><div class="wrap"><pre>${esc(suspects.slice(0,13).join("\n") || "none")}</pre></div></details>
<details><summary>Capability trials (${trials.length} latest) — what we tried renting, and the verdicts</summary><div class="wrap"><table><tr><th>capability</th><th>stage</th><th>result</th></tr>
${trials.map(t=>`<tr><td>${esc(t.capability??"")}</td><td>${esc(t.stage??"")}</td><td>${esc(String(t.result??"").slice(0,160))}</td></tr>`).join("")}</table></div></details>
<details><summary>Instrument runs (${canary.length}) — the canary ledger behind "does engine E load file F"</summary><div class="wrap"><table><tr><th>engine</th><th>file</th><th>verdict</th><th>valid</th></tr>
${canary.map(r=>`<tr><td>${esc(r.engine)}</td><td><code>${esc(r.file)}</code></td><td>${esc(r.verdict)}</td><td>${r.valid}</td></tr>`).join("")}</table></div></details>

<footer>⚠ AI draft · not run · not tested · not reviewed<br>Karant reads documents and proposes approaches. It cannot execute code.<br>
Rendered from the ledgers; prose lives only in the conclusion sentences. A section that could not read its source says UNKNOWN — absent is never zero.</footer>
<script>
(async () => {
  const note = document.getElementById("dbnote");
  const db = await claude.use("db");
  if (!db) { if (note) note.textContent = "Buttons are inert in this view (no shared-record grant) — answer in chat instead."; document.querySelectorAll(".item button[data-choice]").forEach(b=>b.disabled=true); return; }
  if (note) note.textContent = "Buttons live — a press is stored and swept onto the record.";
  const mark = (el, choice) => { el.querySelectorAll("button[data-choice]").forEach(b=>{ b.disabled = true; if (b.dataset.choice===choice){ b.classList.add("done"); b.textContent = "✓ " + b.textContent; } }); };
  try {
    const snap = await db.collection("answers").get();
    for (const d of snap.docs) { const el = document.querySelector('.item[data-id="'+d.data().item+'"]'); if (el) mark(el, d.data().choice); }
  } catch {}
  document.querySelectorAll(".item").forEach(el => {
    el.querySelectorAll("button[data-choice]").forEach(btn => btn.addEventListener("click", async () => {
      const item = el.dataset.id, choice = btn.dataset.choice;
      try {
        await db.doc("answers/" + item.replace(/[^A-Za-z0-9_#-]/g,"_")).set({ item, choice, at: new Date().toISOString() });
        mark(el, choice);
      } catch (e) { if (note) note.textContent = "Store refused (" + (e.code||e.message) + ") — answer in chat."; }
    }));
  });
})();
</script>
`;
writeFileSync(out, html);
console.log(`${out} · ${html.length} bytes · ${conclusions.length} conclusions · ${suspects.length} suspects · desk ${toc?.items?.length ?? "?"}`);
