#!/usr/bin/env node
// Renders the seat leaderboard as a standalone HTML page (the shareable board).
// Data comes from leaderboard.mjs --json; this file only presents it.
// usage: node scripts/leaderboard-html.mjs [--since YYYY-MM-DD] [--out <path>]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const arg = (n, d = null) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const since = arg('since');
const out = arg('out', '/tmp/claude-1000/seat-leaderboard.html');

const D = JSON.parse(execFileSync('node', ['scripts/leaderboard.mjs', '--json', ...(since ? ['--since', since] : [])], { maxBuffer: 1 << 26 }).toString());
const { rows, orgs, daily, weeks } = D;
const bkk = new Date(Date.now() + 7 * 3600e3).toISOString().replace('T', ' ').slice(0, 16);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);
const dayLabel = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const weekLabel = (w) => {
  const a = new Date(w + 'T00:00:00Z'), b = new Date(a); b.setUTCDate(b.getUTCDate() + 6);
  const f = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `${f(a)} – ${f(b)}`;
};

const maxDriver = Math.max(...rows.map((r) => r.turns), 1);
const maxOrg = Math.max(...orgs.map((o) => o.turns), 1);
const tot = rows.reduce((a, r) => ({ t: a.t + r.turns, c: a.c + r.cost, o: a.o + r.tout }), { t: 0, c: 0, o: 0 });

// --- activity chart: one series (total turns per day), bars, hover tooltip.
// Single series -> no legend box (the title names it); no categorical palette to
// validate, so the CVD adjacency check does not apply here.
const maxDay = Math.max(...daily.map((d) => d.turns), 1);
const CW = 720, CH = 150, PAD_L = 34, PAD_B = 22, PAD_T = 8;
const plotW = CW - PAD_L - 8, plotH = CH - PAD_B - PAD_T;
const bw = Math.max(6, Math.min(38, plotW / Math.max(daily.length, 1) - 4));
const bars = daily.map((d, i) => {
  const x = PAD_L + (plotW / Math.max(daily.length, 1)) * i + (plotW / Math.max(daily.length, 1) - bw) / 2;
  const h = Math.max(2, (d.turns / maxDay) * plotH);
  return `<g class="b"><rect x="${x.toFixed(1)}" y="${(PAD_T + plotH - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3"></rect>` +
    `<title>${esc(dayLabel(d.date))} — ${d.turns} turns</title></g>` +
    `<text class="xl" x="${(x + bw / 2).toFixed(1)}" y="${CH - 6}">${esc(dayLabel(d.date))}</text>`;
}).join('');
const gridY = [0, 0.5, 1].map((f) => {
  const y = PAD_T + plotH - f * plotH;
  return `<line class="g" x1="${PAD_L}" y1="${y}" x2="${CW - 8}" y2="${y}"></line>` +
    `<text class="yl" x="${PAD_L - 7}" y="${y + 3.5}">${Math.round(f * maxDay)}</text>`;
}).join('');

const orgBoard = orgs.map((o, i) => `
      <tr${i === 0 ? ' class="lead"' : ''}>
        <td class="pos">${String(i + 1).padStart(2, '0')}</td>
        <td class="drv">${esc(o.org)}<span class="ses">${esc(o.drivers.map((d) => d.driver).join(', '))}</span></td>
        <td class="bar"><span style="width:${Math.max(2, (o.turns / maxOrg) * 100)}%"></span></td>
        <td class="num strong">${o.turns}</td>
        <td class="num dim">${o.seats}</td>
        <td class="num cost">$${o.cost.toFixed(2)}</td>
      </tr>`).join('');

const driverBoard = rows.map((r, i) => `
      <tr${i === 0 ? ' class="lead"' : ''}>
        <td class="pos">${String(i + 1).padStart(2, '0')}</td>
        <td class="drv">${esc(r.driver)}<span class="ses">${esc(r.org || 'unregistered')}</span></td>
        <td class="bar"><span style="width:${Math.max(2, (r.turns / maxDriver) * 100)}%"></span></td>
        <td class="num strong">${r.turns}</td>
        <td class="num">${fmt(r.tout)}</td>
        <td class="num cost">$${r.cost.toFixed(2)}</td>
      </tr>`).join('');

const weekCards = weeks.map((w) => `
      <div class="wk${w.current ? ' now' : ''}">
        <span class="wl">${w.current ? 'This week' : weekLabel(w.week)}</span>
        <b>${esc(w.winner || '—')}</b>
        <span class="wm">${w.winnerTurns} of ${w.turns} turns · ${w.seats} seats</span>
      </div>`).join('');

fs.writeFileSync(out, `<title>Pit Wall</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500&display=swap">
<style>
  :root{
    --ground:#F4F6F9; --panel:#FFFFFF; --line:#D8DEE8; --ink:#141A22; --dim:#5D6879;
    --lead:#B07705; --leadbg:#FDF3DC; --data:#12707F; --cost:#B2453C; --grid:#E4E9F1;
  }
  @media (prefers-color-scheme:dark){ :root:not([data-theme="light"]){
    --ground:#0C0F14; --panel:#141920; --line:#242C38; --ink:#E6EBF2; --dim:#8A94A6;
    --lead:#F5B944; --leadbg:#241C0B; --data:#5BC8D6; --cost:#E0655B; --grid:#1F2732; }}
  :root[data-theme="dark"]{
    --ground:#0C0F14; --panel:#141920; --line:#242C38; --ink:#E6EBF2; --dim:#8A94A6;
    --lead:#F5B944; --leadbg:#241C0B; --data:#5BC8D6; --cost:#E0655B; --grid:#1F2732; }
  *{box-sizing:border-box}
  body{margin:0;background:var(--ground);color:var(--ink);
    font-family:"IBM Plex Sans",system-ui,sans-serif;line-height:1.5;padding:clamp(20px,4vw,48px)}
  .wrap{max-width:940px;margin:0 auto}
  header{display:flex;flex-wrap:wrap;align-items:baseline;gap:12px;
    border-bottom:2px solid var(--ink);padding-bottom:10px;margin-bottom:22px}
  h1{font-family:"Barlow Condensed",system-ui,sans-serif;font-weight:700;
    font-size:clamp(30px,6vw,46px);letter-spacing:.02em;text-transform:uppercase;margin:0;text-wrap:balance}
  .scope{font-family:"IBM Plex Mono",monospace;font-size:12px;color:var(--dim);
    letter-spacing:.08em;text-transform:uppercase;margin-left:auto}
  h2{font-family:"Barlow Condensed",system-ui,sans-serif;text-transform:uppercase;
    letter-spacing:.06em;font-size:15px;color:var(--dim);margin:0 0 10px;font-weight:600}
  section{margin-bottom:24px}
  .strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px}
  .stat{background:var(--panel);border:1px solid var(--line);padding:12px 14px}
  .stat b{display:block;font-family:"IBM Plex Mono",monospace;font-size:26px;
    font-variant-numeric:tabular-nums;font-weight:600;line-height:1.2}
  .stat span{font-size:11px;color:var(--dim);letter-spacing:.09em;text-transform:uppercase}
  .board{background:var(--panel);border:1px solid var(--line);overflow-x:auto}
  table{width:100%;border-collapse:collapse;min-width:600px}
  th{font-family:"IBM Plex Mono",monospace;font-size:10.5px;letter-spacing:.1em;
    text-transform:uppercase;color:var(--dim);text-align:right;font-weight:500;
    padding:10px 12px;border-bottom:1px solid var(--line);white-space:nowrap}
  th:nth-child(1),th:nth-child(2),th:nth-child(3){text-align:left}
  td{padding:11px 12px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}
  tr:last-child td{border-bottom:none}
  .pos{font-family:"IBM Plex Mono",monospace;color:var(--dim);font-size:13px;width:44px}
  .drv{font-weight:500;white-space:nowrap}
  .ses{display:block;font-size:11px;color:var(--dim);font-weight:400;white-space:normal}
  .bar{width:30%;min-width:80px}
  .bar span{display:block;height:7px;border-radius:0 3px 3px 0;background:var(--data);opacity:.75}
  .lead .bar span{background:var(--lead);opacity:1}
  .lead{background:var(--leadbg)} .lead .pos,.lead .drv{color:var(--lead)}
  .num{font-family:"IBM Plex Mono",monospace;text-align:right;font-size:14px;white-space:nowrap}
  .strong{font-weight:600} .dim{color:var(--dim)} .cost{color:var(--cost)}
  .chart{background:var(--panel);border:1px solid var(--line);padding:12px 8px 4px}
  svg{display:block;width:100%;height:auto}
  .b rect{fill:var(--data);opacity:.8}
  .b:hover rect{opacity:1;fill:var(--lead)}
  .g{stroke:var(--grid);stroke-width:1}
  .xl,.yl{font-family:"IBM Plex Mono",monospace;font-size:9.5px;fill:var(--dim)}
  .xl{text-anchor:middle} .yl{text-anchor:end}
  .weeks{display:flex;flex-wrap:wrap;gap:10px}
  .wk{background:var(--panel);border:1px solid var(--line);padding:10px 14px;min-width:168px}
  .wk.now{border-color:var(--lead);background:var(--leadbg)}
  .wl{display:block;font-family:"IBM Plex Mono",monospace;font-size:10.5px;
    letter-spacing:.08em;text-transform:uppercase;color:var(--dim)}
  .wk b{display:block;font-size:17px;font-weight:600;margin:1px 0}
  .wk.now b{color:var(--lead)}
  .wm{font-family:"IBM Plex Mono",monospace;font-size:11px;color:var(--dim)}
  footer{margin-top:22px;font-size:12.5px;color:var(--dim);max-width:65ch}
  footer p{margin:.5em 0}
</style>
<div class="wrap">
  <header>
    <h1>Pit Wall</h1>
    <div class="scope">since ${esc(D.since || 'start')} &middot; ${esc(bkk)} BKK</div>
  </header>

  <section class="strip">
    <div class="stat"><b>${tot.t}</b><span>turns driven</span></div>
    <div class="stat"><b>${orgs.length}</b><span>organisations</span></div>
    <div class="stat"><b>${rows.length}</b><span>seats active</span></div>
    <div class="stat"><b>$${tot.c.toFixed(0)}</b><span>estimated spend</span></div>
  </section>

  <section>
    <h2>Weekly winners</h2>
    <div class="weeks">${weekCards}</div>
  </section>

  <section>
    <h2>Turns per day</h2>
    <div class="chart">
      <svg viewBox="0 0 ${CW} ${CH}" role="img" aria-label="Total turns per day across all seats">
        ${gridY}${bars}
      </svg>
    </div>
  </section>

  <section>
    <h2>By organisation</h2>
    <div class="board"><table>
      <thead><tr><th>#</th><th>organisation</th><th>activity</th><th>turns</th><th>seats</th><th>est. cost</th></tr></thead>
      <tbody>${orgBoard}
      </tbody>
    </table></div>
  </section>

  <section>
    <h2>By driver</h2>
    <div class="board"><table>
      <thead><tr><th>#</th><th>driver &amp; org</th><th>activity</th><th>turns</th><th>written</th><th>est. cost</th></tr></thead>
      <tbody>${driverBoard}
      </tbody>
    </table></div>
  </section>

  <footer>
    <p><strong>Cost is estimated</strong> from public per-token prices, not billed amounts — a scale, not an invoice.</p>
    <p><strong>Attribution is to the seat, not the person.</strong> Drivers are declared, never authenticated, and seats do get cross-driven — a row is "what happened at that seat".</p>
    <p>Turns count messages sent, and a turn is not an achievement — a hard question answered in three turns beats an easy one taken in thirty. Read this as attendance, not merit.</p>
    <p>Weeks run Monday to Sunday. Generated ${esc(bkk)} BKK from session transcripts on the harness machine.</p>
  </footer>
</div>
`);
console.log(out);
