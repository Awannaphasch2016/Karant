#!/usr/bin/env node
// Seat identity — bind a seat to a human, detect changes, keep strikes.
//
// WHAT THIS IS: a TAMPER-EVIDENT ledger, not an access control. Every seat runs
// as the same OS user with full write access, so a driver CAN edit files and
// claim another identity. This makes such a change VISIBLE and ATTRIBUTABLE, and
// backs it with strikes — enforcement is social and revocable (a licence), not
// mechanical. Real prevention is per-identity credentials (#111/#45).
//
// The chain: every record carries the hash of the previous one, so history
// cannot be rewritten without the break showing. Verify with `audit`.
//
// usage:
//   seat-identity.mjs bind <session-id> <driver> <org>   [--by <who>]
//   seat-identity.mjs claim <session-id> <driver>        # a seat's self-declaration
//   seat-identity.mjs verify                             # bindings vs claims -> violations
//   seat-identity.mjs strike <driver> "<reason>"         # 3rd strike = dissolution
//   seat-identity.mjs status [driver]
//   seat-identity.mjs audit                              # chain integrity
import fs from 'node:fs';
import crypto from 'node:crypto';

const LEDGER = process.env.KARANT_SEAT_LEDGER || 'docs/record/seat-identity.jsonl';
const STRIKE_LIMIT = 3;
const now = () => new Date().toISOString();
const read = () => fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
const hashOf = (rec) => crypto.createHash('sha256').update(JSON.stringify({ ...rec, hash: undefined })).digest('hex').slice(0, 16);

function append(rec) {
  const all = read();
  const prev = all.length ? all[all.length - 1].hash : 'genesis';
  const full = { ...rec, ts: now(), prev };
  full.hash = hashOf(full);
  fs.appendFileSync(LEDGER, JSON.stringify(full) + '\n');
  return full;
}

// current state, folded from the chain (the watch primitive)
function state() {
  const bindings = {}, strikes = {}, dissolved = new Set(), claims = {};
  for (const r of read()) {
    if (r.type === 'bind') bindings[r.session] = { driver: r.driver, org: r.org, by: r.by, ts: r.ts };
    if (r.type === 'claim') (claims[r.session] ??= []).push({ driver: r.driver, ts: r.ts });
    if (r.type === 'strike') (strikes[r.driver] ??= []).push({ reason: r.reason, ts: r.ts });
    if (r.type === 'dissolve') dissolved.add(r.driver);
  }
  return { bindings, strikes, dissolved, claims };
}

const [, , cmd, ...rest] = process.argv;
const flag = (n, d = null) => { const i = rest.indexOf('--' + n); return i >= 0 ? rest[i + 1] : d; };

if (cmd === 'bind') {
  const [session, driver, org] = rest;
  if (!session || !driver) { console.error('usage: bind <session-id> <driver> <org> [--by who]'); process.exit(1); }
  const r = append({ type: 'bind', session, driver, org: org || 'unknown', by: flag('by', 'Anak') });
  console.log(`bound ${session} -> ${driver} (${r.org}) · ${r.hash}`);

} else if (cmd === 'claim') {
  const [session, driver] = rest;
  const s = state();
  const r = append({ type: 'claim', session, driver });
  const b = s.bindings[session];
  if (b && b.driver !== driver) {
    console.log(`⚠ VIOLATION: seat ${session} is bound to ${b.driver} but claimed ${driver}`);
    process.exit(2);
  }
  console.log(`claim recorded ${session} -> ${driver} · ${r.hash}`);

} else if (cmd === 'verify') {
  const s = state();
  let bad = 0;
  for (const [session, cl] of Object.entries(s.claims)) {
    const b = s.bindings[session];
    const latest = cl[cl.length - 1];
    if (!b) { console.log(`UNBOUND  ${session} claims "${latest.driver}" — no binding on record`); bad++; continue; }
    const mismatched = cl.filter((c) => c.driver !== b.driver);
    if (mismatched.length) {
      console.log(`VIOLATION ${session} bound=${b.driver} but claimed: ${[...new Set(mismatched.map((m) => m.driver))].join(', ')}`);
      bad++;
    }
  }
  for (const [session, b] of Object.entries(s.bindings)) if (!s.claims[session]) console.log(`quiet    ${session} bound=${b.driver}, no claim seen yet`);
  console.log(bad ? `\n${bad} issue(s) — a violation is a NOTIFICATION, not a block; nothing here prevents the act.` : '\nno violations on record.');
  process.exit(bad ? 2 : 0);

} else if (cmd === 'strike') {
  const [driver, ...reason] = rest;
  if (!driver || !reason.length) { console.error('usage: strike <driver> "<reason>"'); process.exit(1); }
  const s = state();
  const count = (s.strikes[driver]?.length || 0) + 1;
  append({ type: 'strike', driver, reason: reason.join(' '), count });
  console.log(`strike ${count}/${STRIKE_LIMIT} against ${driver}: ${reason.join(' ')}`);
  if (count >= STRIKE_LIMIT) {
    append({ type: 'dissolve', driver, reason: `reached ${STRIKE_LIMIT} strikes` });
    console.log(`\n⛔ ${driver} REACHED ${STRIKE_LIMIT} STRIKES — agenthood dissolved.`);
    console.log('Recorded only. Actually removing the seat is a human act: revoke the');
    console.log('credential, remove them from the org, and say so out loud.');
  }

} else if (cmd === 'status') {
  const s = state();
  const who = rest[0];
  const drivers = who ? [who] : [...new Set([...Object.values(s.bindings).map((b) => b.driver), ...Object.keys(s.strikes)])];
  for (const d of drivers) {
    const seats = Object.entries(s.bindings).filter(([, b]) => b.driver === d).map(([sid]) => sid.slice(0, 8));
    const n = s.strikes[d]?.length || 0;
    const mark = s.dissolved.has(d) ? '⛔ DISSOLVED' : n ? `⚠ ${n}/${STRIKE_LIMIT} strikes` : 'clear';
    console.log(`${d.padEnd(14)} ${mark.padEnd(18)} seats: ${seats.join(', ') || '—'}`);
    for (const st of s.strikes[d] || []) console.log(`  · ${st.ts.slice(0, 10)} ${st.reason}`);
  }

} else if (cmd === 'audit') {
  const all = read();
  let prev = 'genesis', broken = 0;
  for (const [i, r] of all.entries()) {
    if (r.prev !== prev) { console.log(`BREAK at record ${i} (${r.type}): prev=${r.prev} expected=${prev}`); broken++; }
    if (hashOf(r) !== r.hash) { console.log(`TAMPERED record ${i} (${r.type}): hash mismatch`); broken++; }
    prev = r.hash;
  }
  console.log(broken ? `\n${broken} chain problem(s) — history was edited.` : `chain intact · ${all.length} record(s).`);
  process.exit(broken ? 2 : 0);

} else {
  console.log('usage: seat-identity.mjs bind|claim|verify|strike|status|audit  (see header)');
  process.exit(cmd ? 1 : 0);
}
