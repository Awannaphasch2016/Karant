#!/usr/bin/env node
// POKE ledger — durable, append-only log of cross-seat pokes.
//
// Why an EVENT log and not a mutable table: a poke's state
// (sent -> delivered -> acknowledged) is DERIVED by folding events, never
// overwritten. That is the watcher meta-object (state = fold(events)) applied
// to the poke rail itself — the ledger dogfoods the primitive it records.
//
// Native cross-session messaging is transient; this makes pokes queryable and
// durable (the recon's top-value hand-build). Shared path so every seat on the
// machine appends to one log. Append is O_APPEND-atomic for single lines.
//
// usage:
//   poke.mjs log --from <seat> --to <seat> --person <name> --intent <i> --text <t>
//   poke.mjs state <poke_id> <sent|delivered|acknowledged> [--note <n>]
//   poke.mjs list [--person <p>] [--state <s>] [--to <seat>]
//   poke.mjs show [--person <p>]                 # full JSON incl. history
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const LEDGER = path.resolve(process.env.KARANT_POKE_LEDGER || 'docs/record/poke-ledger.jsonl');
const STATES = ['sent', 'delivered', 'acknowledged']; // ordered by progress
const now = () => new Date().toISOString();
const newId = () => 'pk-' + crypto.randomBytes(4).toString('hex');

const readEvents = () =>
  fs.existsSync(LEDGER)
    ? fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
    : [];
const append = (ev) => fs.appendFileSync(LEDGER, JSON.stringify(ev) + '\n');

// fold the event stream into current poke records
function fold() {
  const pokes = {};
  for (const e of readEvents()) {
    if (e.type === 'poke') pokes[e.poke_id] = { ...e, type: undefined, state: null, history: [] };
    else if (e.type === 'state' && pokes[e.poke_id]) {
      pokes[e.poke_id].state = e.state;
      pokes[e.poke_id].history.push({ state: e.state, ts: e.ts, note: e.note });
    }
  }
  return Object.values(pokes);
}

const [, , cmd, ...rest] = process.argv;
const flag = (n, d = null) => {
  const i = rest.indexOf('--' + n);
  return i >= 0 ? rest[i + 1] : d;
};

if (cmd === 'log') {
  const poke_id = newId();
  append({ type: 'poke', poke_id, ts: now(), from: flag('from'), to: flag('to'), person: flag('person'), intent: flag('intent'), text: flag('text') });
  append({ type: 'state', poke_id, ts: now(), state: 'sent' });
  console.log(poke_id);
} else if (cmd === 'state') {
  const [poke_id, state] = rest;
  if (!STATES.includes(state)) { console.error('bad state; use one of: ' + STATES.join(' | ')); process.exit(1); }
  if (!readEvents().some((e) => e.poke_id === poke_id)) { console.error('unknown poke_id: ' + poke_id); process.exit(1); }
  append({ type: 'state', poke_id, ts: now(), state, note: flag('note') });
  console.log(poke_id + ' -> ' + state);
} else if (cmd === 'list' || cmd === 'show') {
  const fp = flag('person'), fs_ = flag('state'), ft = flag('to');
  const rows = fold().filter((r) => (!fp || r.person === fp) && (!fs_ || r.state === fs_) && (!ft || r.to === ft));
  if (cmd === 'show') { console.log(JSON.stringify(rows, null, 2)); }
  else {
    for (const r of rows) console.log(`${r.poke_id}  ${(r.state || '?').padEnd(12)} ${r.from || '?'} -> ${r.to || '?'} (${r.person || '?'})  ${r.intent || ''}  ${(r.text || '').slice(0, 48)}`);
    console.log(`\n${rows.length} poke(s)`);
  }
} else {
  console.log("usage: poke.mjs log --from S --to S --person P --intent I --text T | state <poke_id> <sent|delivered|acknowledged> [--note N] | list [--person P] [--state S] [--to S] | show");
  process.exit(cmd ? 1 : 0);
}
