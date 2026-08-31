/* Renders the graph FROM the edge list. Layered DAG: column = depth (waits-on
   depth), so anything left of a node is what it waits on. Knots drawn as one box. */
import { readFileSync, writeFileSync } from "node:fs";
const g = JSON.parse(readFileSync(new URL("./gaps-2026-08-30.json", import.meta.url), "utf8"));
const N = new Map(g.nodes.map(n => [n.id, n]));
const touched = new Set(g.edges.flatMap(e => [e.from, e.to]));
const isolated = g.nodes.filter(n => !touched.has(n.id));
const out = new Map([...touched].map(i => [i, []]));
for (const e of g.edges) out.get(e.from).push(e.to);
/* knot: refactor-line <-> refactor-pilot -> merge into one node */
const KNOT = ["refactor-line", "refactor-pilot"], KID = "KNOT";
const rep = id => KNOT.includes(id) ? KID : id;
const nodes = [...new Set([...touched].map(rep))];
const adj = new Map(nodes.map(n => [n, new Set()]));
for (const e of g.edges) { const a = rep(e.from), b = rep(e.to); if (a !== b) adj.get(a).add(b); }
const depth = new Map(); const D = v => {
  if (depth.has(v)) return depth.get(v);
  depth.set(v, 0);
  const d = [...adj.get(v)].reduce((m, w) => Math.max(m, D(w) + 1), 0);
  depth.set(v, d); return d;
};
nodes.forEach(D);
const cols = new Map();
for (const n of nodes) { const d = depth.get(n); (cols.get(d) ?? cols.set(d, []).get(d)).push(n); }
const maxD = Math.max(...depth.values());
const CW = 210, RH = 54, PAD = 24;
const pos = new Map();
[...cols.entries()].sort((a,b)=>a[0]-b[0]).forEach(([d, list]) => {
  list.forEach((n, i) => pos.set(n, { x: PAD + d * CW, y: PAD + 62 + i * RH }));
});
const H = PAD + 66 + Math.max(...[...cols.values()].map(l => l.length)) * RH + 30;
const W = PAD * 2 + (maxD + 1) * CW;
const label = n => n === KID ? "KNOT · refactor line ⟷ guards.mjs" : N.get(n).label;
const kind = n => n === KID ? "knot" : N.get(n).kind;
const fill = k => ({ruling:"var(--warn-soft)",calendar:"var(--zap-soft)",main:"var(--acc-soft)",knot:"var(--zap-soft)"}[k] ?? "var(--surface)");
const stroke = k => ({ruling:"var(--warn)",calendar:"var(--zap)",main:"var(--acc)",knot:"var(--zap)",derived:"var(--agent)",judged:"var(--acc)",design:"var(--drop)"}[k] ?? "var(--line)");
let s = `<svg viewBox="0 0 ${W} ${H}" role="img" style="min-width:${Math.min(W,900)}px;display:block;max-width:100%;height:auto" aria-label="Layered dependency graph of the gap population. Columns are dependency depth: anything to the left of a node is what that node waits on. One knot, drawn as a single red box: the refactor line and the guards.mjs pilot each wait on the other.">
<defs><marker id="ga" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--drop)"/></marker></defs>
<text x="${PAD}" y="20" font-size="11.5" font-weight="700" fill="var(--ink)">READ LEFT TO RIGHT. An arrow means "enables": the box it leaves must be done before the box it points at.</text>
<text x="${PAD}" y="36" font-size="10.5" fill="var(--muted)">Column = how many things must happen first. Column 1 is blocked by nothing.</text>`;
const WAVE = ["1 · blocked by nothing","2 · after wave 1","3 · after wave 2","4 · after wave 3","5 · last"];
[...cols.entries()].sort((a,b)=>a[0]-b[0]).forEach(([d]) => {
  s += `\n<text x="${PAD + d*CW}" y="${PAD+52}" font-size="10" font-weight="700" fill="var(--muted)">WAVE ${WAVE[d] ?? d+1}</text>`;
});
for (const [a, set] of adj) for (const b of set) {
  /* a waits on b, so b ENABLES a: draw b.rightEdge -> a.leftEdge, pointing right */
  const p = pos.get(a), q = pos.get(b);
  const x1 = q.x + 190, y1 = q.y + 16, x2 = p.x, y2 = p.y + 16;
  s += `\n<path d="M ${x1} ${y1} C ${x1+45} ${y1}, ${x2-45} ${y2}, ${x2} ${y2}" stroke="var(--drop)" fill="none" opacity="0.6" marker-end="url(#ga)"/>`;
}
for (const n of nodes) {
  const p = pos.get(n), k = kind(n), t = label(n);
  s += `\n<rect x="${p.x}" y="${p.y}" width="190" height="32" rx="7" fill="${fill(k)}" stroke="${stroke(k)}" stroke-width="${k==='knot'?2:1.3}"/>`;
  const w = t.length > 30 ? t.slice(0, 29) + "…" : t;
  s += `\n<text x="${p.x+8}" y="${p.y+20}" font-size="10" fill="var(--ink)">${w.replace(/&/g,"&amp;").replace(/</g,"&lt;")}</text>`;
}
s += `\n</svg>`;
writeFileSync(new URL("./graph.svg", import.meta.url), s);
console.log(`rendered ${nodes.length} boxes · ${g.edges.length} edges · ${maxD+1} columns`);
console.log(`isolated (no dependency either way): ${isolated.length} — ${isolated.map(n=>n.id).join(", ")}`);
