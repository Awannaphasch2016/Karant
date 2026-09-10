#!/usr/bin/env node
// The event log's ONLY writer — rung 1 of the event-architecture ladder
// (gap fb3aed, climbed 2026-09-08 on Anak's "I think it's time").
//
// WHAT THIS IS: every Karant touchpoint (telegram poll, LINE webhook, drive
// sweep, email search, seat relay, app, cloud routine) is an ADAPTER whose
// only terminal act is appending ONE normalized event here. Transport is the
// adapter's business; the RECORD is this file's. Consumers read the log,
// never the channels. State = fold(events) — the Watch entry's own words.
//
// WHAT THIS IS NOT: not a bus (rung 2 — earned only by poll-latency pain),
// not multi-tenant (rung 3 — arrives with the identity climb), not actors
// (rung 4 — nothing hurts that way). docs/record/subscriptions.jsonl remains
// the watch REGISTRY (what to watch); what HAPPENED lands here.
//
// usage:
//   event.mjs append <channel> <actor> <kind> '<payload-json>' [--trust <grade>]
//   event.mjs list [--channel X] [--kind Y] [--n N]
//
// Required: channel ∈ CHANNELS, actor (who originated — person/system name;
// bindings live in the payload), kind ∈ KINDS, payload = JSON object.
// trust defaults to "declared" — label rented bindings honestly
// (authenticated:telegram ≠ verified work email; finest-truthful-grain).

import fs from 'node:fs';

const LOG = process.env.KARANT_EVENT_LOG || 'docs/record/events.jsonl';

const CHANNELS = ['telegram', 'line', 'gdrive', 'email', 'seat', 'app', 'cloud-routine', 'system'];
const KINDS = [
  'message',        // inbound content from a person
  'file',           // inbound file
  'reply',          // outbound answer on a channel (Karant's own voice, or gated-as-Anak — payload says which)
  'invite-sent',    // outreach left the building (gated)
  'channel-live',   // first contact proved a channel end-to-end for a person
  'binding',        // an identity binding was minted/stored (chat_id, etc.)
  'casualty',       // a channel/mechanism failed for someone (org policy, expiry…)
  'signal',         // observed fact worth folding (calendar invite, status change)
  'beat',           // liveness pulse
];
const TRUST = /^(declared|authenticated:[a-z-]+|system)$/;

const now = () => new Date().toISOString();

function refuse(msg) {
  console.error(`event.mjs refuses: ${msg}`);
  process.exit(1);
}

const [, , cmd, ...rest] = process.argv;

if (cmd === 'append') {
  const flags = {};
  const pos = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--trust') flags.trust = rest[++i];
    else pos.push(rest[i]);
  }
  const [channel, actor, kind, payloadRaw] = pos;
  if (!CHANNELS.includes(channel)) refuse(`channel "${channel}" not in [${CHANNELS.join(' ')}]`);
  if (!actor || !actor.trim()) refuse('actor is required — who originated this?');
  if (!KINDS.includes(kind)) refuse(`kind "${kind}" not in [${KINDS.join(' ')}]`);
  let payload;
  try { payload = JSON.parse(payloadRaw ?? ''); } catch { refuse('payload must be valid JSON'); }
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) refuse('payload must be a JSON object');
  const trust = flags.trust ?? 'declared';
  if (!TRUST.test(trust)) refuse(`trust "${trust}" must be declared | authenticated:<mechanism> | system`);
  const ev = { at: now(), channel, actor, kind, payload, trust };
  fs.appendFileSync(LOG, JSON.stringify(ev) + '\n');
  console.log(JSON.stringify(ev));
} else if (cmd === 'list') {
  const flags = {};
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--channel') flags.channel = rest[++i];
    if (rest[i] === '--kind') flags.kind = rest[++i];
    if (rest[i] === '--n') flags.n = Number(rest[++i]);
  }
  const rows = fs.existsSync(LOG)
    ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
    : [];
  const out = rows
    .filter((r) => r.kind !== undefined) // skip the charter line
    .filter((r) => (flags.channel ? r.channel === flags.channel : true))
    .filter((r) => (flags.kind ? r.kind === flags.kind : true));
  for (const r of out.slice(-(flags.n || 50))) console.log(JSON.stringify(r));
  console.error(`${out.length} events`);
} else {
  refuse(`unknown command "${cmd ?? ''}" — use append | list`);
}
