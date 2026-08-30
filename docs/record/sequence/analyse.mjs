/* sequence mode · stations 2-3, computed. Tarjan SCC + condensation + ToC order. */
import { readFileSync } from "node:fs";
const g = JSON.parse(readFileSync(new URL("./gaps-2026-08-30.json", import.meta.url), "utf8"));
const ids = g.nodes.map(n => n.id), N = new Map(g.nodes.map(n => [n.id, n]));
for (const e of g.edges) for (const k of [e.from, e.to]) if (!N.has(k)) throw new Error(`edge names unknown node: ${k}`);
const out = new Map(ids.map(i => [i, []]));
for (const e of g.edges) out.get(e.from).push(e.to);          // from WAITS ON to

/* Tarjan */
let idx = 0; const I = new Map(), L = new Map(), on = new Set(), st = [], sccs = [];
const strong = v => {
  I.set(v, idx); L.set(v, idx); idx++; st.push(v); on.add(v);
  for (const w of out.get(v)) {
    if (!I.has(w)) { strong(w); L.set(v, Math.min(L.get(v), L.get(w))); }
    else if (on.has(w)) L.set(v, Math.min(L.get(v), I.get(w)));
  }
  if (L.get(v) === I.get(v)) { const c = []; let w; do { w = st.pop(); on.delete(w); c.push(w); } while (w !== v); sccs.push(c); }
};
for (const v of ids) if (!I.has(v)) strong(v);

const comp = new Map(); sccs.forEach((c, i) => c.forEach(v => comp.set(v, i)));
const knots = sccs.map((c, i) => ({ i, members: c })).filter(k => k.members.length > 1);

/* condensation + topological order (dependencies first) */
const cOut = new Map(sccs.map((_, i) => [i, new Set()])), indeg = new Map(sccs.map((_, i) => [i, 0]));
for (const e of g.edges) { const a = comp.get(e.from), b = comp.get(e.to); if (a !== b && !cOut.get(a).has(b)) { cOut.get(a).add(b); } }
for (const [a, s] of cOut) for (const b of s) indeg.set(a, indeg.get(a) + 1);  // a waits on b
const order = [], ready = [...indeg].filter(([, d]) => d === 0).map(([i]) => i);
const rem = new Map(indeg);
while (ready.length) {
  ready.sort((x, y) => sccs[x].length - sccs[y].length);
  const i = ready.shift(); order.push(i);
  for (const [a, s] of cOut) if (s.has(i)) { rem.set(a, rem.get(a) - 1); if (rem.get(a) === 0) ready.push(a); }
}
const est = c => c.reduce((s, id) => s + (N.get(id).est ?? 0), 0);
console.log(`nodes ${ids.length} · edges ${g.edges.length} · components ${sccs.length} · KNOTS ${knots.length}`);
console.log(`\nKNOTS (each needs a bootstrap cut, not a ranking):`);
knots.forEach(k => console.log(`  · ${k.members.map(m => N.get(m).label).join("  ⟷  ")}`));
console.log(`\nORDER — dependencies first; a bracket is a knot resolved as one unit:`);
order.forEach((i, n) => {
  const c = sccs[i], lab = c.length > 1 ? `[KNOT: ${c.map(m => N.get(m).label).join(" + ")}]` : N.get(c[0]).label;
  console.log(`  ${String(n + 1).padStart(2)}. ${lab}  ·  ${est(c).toFixed(2)}d  ·  ${c.length > 1 ? "knot" : N.get(c[0]).kind}`);
});
