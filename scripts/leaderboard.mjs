#!/usr/bin/env node
// Seat leaderboard — turns, tokens and cost per driver, from session transcripts.
//
// Reads ~/.claude/projects/-workspaces-karant/*.jsonl by STREAMING (files reach
// 50MB+; never read one whole). Attribution is to the SEAT; the driver is
// DECLARED, not authenticated (seat-casting), so a seat Anak typed at still
// counts as that seat's.
//
// Emits (with --json): rows (per driver), daily (activity over time), and weeks
// (ISO Mon-Sun cycles, each with its winner) — the weekly renew + sequence.
//
// usage: node scripts/leaderboard.mjs [--since YYYY-MM-DD] [--json]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';

const DIR = path.join(os.homedir(), '.claude/projects/-workspaces-karant');

// session-id prefix -> [driver, organisation], from seat-casting.md
const SEATS = {
  '76f3761f': ['Nordize', 'Nordize'],
  '302aa793': ["P'Tar", 'Wewebplus'],
  '9953c281': ["P'Top", 'Yuanta'],
  'eadbef3e': ["P'Jo", 'Wewebplus'],
  'f1332f63': ["P'Kob", 'Yuanta'],
  'eda8687a': ['Bogdan', 'Different Gravy'],
  'eaefc8de': ['Anak', 'Galan / Karant'],
  'd797e007': ['Anak', 'Galan / Karant'],
};

// USD per million tokens, by model family. Cache-read is ~10% of input.
const PRICE = {
  opus: { in: 15, out: 75 }, sonnet: { in: 3, out: 15 },
  haiku: { in: 0.8, out: 4 }, fable: { in: 15, out: 75 },
  _default: { in: 3, out: 15 },
};
const priceFor = (m = '') => {
  const s = m.toLowerCase();
  for (const k of Object.keys(PRICE)) if (k !== '_default' && s.includes(k)) return PRICE[k];
  return PRICE._default;
};

// ISO week: Monday-start. Returns the Monday's YYYY-MM-DD.
const weekOf = (iso) => {
  const d = new Date(iso + 'T00:00:00Z');
  const dow = (d.getUTCDay() + 6) % 7; // Mon=0
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
};

const arg = (n, d = null) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
// default scope: the multi-seat era. Before this everything is Anak's own
// pre-multi-seat sessions and would swamp a shared board.
const since = arg('since', '2026-09-03');
const asJson = process.argv.includes('--json');

async function scan(file) {
  const row = { turns: 0, tin: 0, tout: 0, tcache: 0, cost: 0, days: {}, last: null };
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line) continue;
    let j; try { j = JSON.parse(line); } catch { continue; }
    const ts = j.timestamp || j.ts;
    if (since && ts && ts.slice(0, 10) < since) continue;
    const day = ts ? ts.slice(0, 10) : null;
    if (ts) row.last = ts;
    if (j.type === 'user') {
      row.turns++;
      if (day) (row.days[day] ??= { turns: 0, cost: 0 }).turns++;
    }
    const u = j.message?.usage;
    if (u) {
      const p = priceFor(j.message?.model || '');
      const inp = u.input_tokens || 0, out = u.output_tokens || 0;
      const cr = u.cache_read_input_tokens || 0, cw = u.cache_creation_input_tokens || 0;
      row.tin += inp + cw; row.tout += out; row.tcache += cr;
      const c = (inp * p.in + cw * p.in * 1.25 + cr * p.in * 0.1 + out * p.out) / 1e6;
      row.cost += c;
      if (day) (row.days[day] ??= { turns: 0, cost: 0 }).cost += c;
    }
  }
  return row;
}

const byDriver = {};
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.jsonl'))) {
  const [driver, org] = SEATS[f.slice(0, 8)] || [`seat:${f.slice(0, 8)}`, 'unregistered'];
  const r = await scan(path.join(DIR, f));
  if (!r.turns && !r.cost) continue;
  const d = (byDriver[driver] ??= { driver, org, turns: 0, tin: 0, tout: 0, tcache: 0, cost: 0, sessions: 0, days: {}, last: null });
  d.turns += r.turns; d.tin += r.tin; d.tout += r.tout; d.tcache += r.tcache; d.cost += r.cost; d.sessions++;
  for (const [day, v] of Object.entries(r.days)) {
    const t = (d.days[day] ??= { turns: 0, cost: 0 });
    t.turns += v.turns; t.cost += v.cost;
  }
  if (!d.last || (r.last && r.last > d.last)) d.last = r.last;
}

const rows = Object.values(byDriver).sort((a, b) => b.turns - a.turns);

// activity over time: total turns per day
const dailyMap = {};
for (const r of rows) for (const [day, v] of Object.entries(r.days)) (dailyMap[day] ??= 0), (dailyMap[day] += v.turns);
const daily = Object.entries(dailyMap).sort().map(([date, turns]) => ({ date, turns }));

// weekly cycles: each week's per-driver turns, its winner, its totals
const weekMap = {};
for (const r of rows) for (const [day, v] of Object.entries(r.days)) {
  const w = (weekMap[weekOf(day)] ??= { week: weekOf(day), turns: 0, cost: 0, byDriver: {} });
  w.turns += v.turns; w.cost += v.cost;
  w.byDriver[r.driver] = (w.byDriver[r.driver] || 0) + v.turns;
}
const thisWeek = weekOf(new Date().toISOString().slice(0, 10));
const weeks = Object.values(weekMap).sort((a, b) => b.week.localeCompare(a.week)).map((w) => {
  const ranked = Object.entries(w.byDriver).sort((a, b) => b[1] - a[1]);
  return { ...w, current: w.week === thisWeek, seats: ranked.length,
    winner: ranked[0]?.[0] ?? null, winnerTurns: ranked[0]?.[1] ?? 0,
    board: ranked.map(([driver, turns]) => ({ driver, turns })) };
});

// organisation ranking — same shape as the driver board, one level up
const orgs = Object.values(rows.reduce((a, r) => {
  const k = r.org || 'unregistered';
  const o = (a[k] ??= { org: k, turns: 0, cost: 0, tout: 0, seats: 0, drivers: [] });
  o.turns += r.turns; o.cost += r.cost; o.tout += r.tout; o.seats++;
  o.drivers.push({ driver: r.driver, turns: r.turns });
  return a;
}, {})).sort((a, b) => b.turns - a.turns)
  .map((o) => ({ ...o, drivers: o.drivers.sort((x, y) => y.turns - x.turns) }));

if (asJson) { console.log(JSON.stringify({ rows, orgs, daily, weeks, thisWeek, since }, null, 2)); process.exit(0); }

const fmt = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(0) + 'k' : String(n);
console.log(`\nSEAT LEADERBOARD${since ? ` — since ${since}` : ''}\n`);
console.log('driver'.padEnd(12) + 'org'.padEnd(17) + 'turns'.padStart(7) + 'tok out'.padStart(9) + 'cost'.padStart(10));
console.log('-'.repeat(55));
for (const r of rows) console.log(r.driver.padEnd(12) + (r.org || '').slice(0, 16).padEnd(17) + String(r.turns).padStart(7) + fmt(r.tout).padStart(9) + ('$' + r.cost.toFixed(2)).padStart(10));
console.log('-'.repeat(55));
console.log('\nBY ORGANISATION:');
for (const o of orgs) console.log('  ' + o.org.padEnd(18) + String(o.turns).padStart(6) + ' turns · ' + o.seats + ' seat(s) · $' + o.cost.toFixed(2));
console.log(`\nWEEKS (${weeks.length}):`);
for (const w of weeks.slice(0, 8)) console.log(`  ${w.week}${w.current ? ' (current)' : '        '}  winner: ${(w.winner || '-').padEnd(12)} ${String(w.turns).padStart(5)} turns · ${w.seats} seats`);
console.log('\ncost is ESTIMATED from public per-token prices, not billed amounts.');
console.log('attribution is to the SEAT; drivers are declared, not authenticated.\n');
