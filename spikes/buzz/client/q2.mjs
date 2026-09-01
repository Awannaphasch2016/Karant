import { Conn } from './buzz.mjs';
import { randomUUID } from 'crypto';
const OWNER_SK='76ae03ba6b590de291f665f8140c627eeab540d8651636166041f3df3c062499';
const CH = process.argv[2];
const c = new Conn(OWNER_SK,'owner'); await c.connect(); await c.auth();
const P = (label, r) => console.log(`\n--- ${label}\nOK=${r.ok}  MESSAGE=${JSON.stringify(r.msg)}`);

// A. Karant semantics INSIDE the accepted schema, plus unknown keys everywhere.
const wfA = randomUUID();
const yamlA = `name: "Karant line — S1 Requirements"
description: "Eleven-station line, expressed as a Buzz workflow"
karant_line_version: 2
karant_decision_points: ["1.1", "1.2", "4.3"]
trigger:
  on: message_posted
  filter: "trigger_text == \\"start line\\""
steps:
  - id: station_00_walk
    name: "Station 0 — Walk the chain"
    karant_station: 0
    karant_decision_point: "0.1"
    karant_raci: { responsible: "agent", accountable: "anak" }
    action: send_message
    text: "Station 0 — walk complete"
  - id: station_04_validate
    name: "Station 4 — Validate"
    karant_station: 4
    action: request_approval
    from: "@anak"
    message: "Decision point 4.3 — open the gate?"
    timeout: "24h"
`;
P('A1 WORKFLOW_DEF (30620) carrying Karant station/decision vocabulary as EXTRA keys',
  await c.publish({kind:30620, content:yamlA, tags:[['d',wfA],['h',CH]]}));

// A2 read it back
const s = await c.req({kinds:[30620], authors:[c.pk], '#d':[wfA]}, 3000);
console.log('\n--- A2 READ BACK 30620');
console.log('events returned =', s.events.length, 'CLOSED=', JSON.stringify(s.closed));
if (s.events[0]) {
  console.log('content identical to what was published? ', s.events[0].content === yamlA);
  console.log('tags:', JSON.stringify(s.events[0].tags));
  console.log('--- content verbatim as stored ---');
  console.log(s.events[0].content);
}

// B. A FOREIGN action verb.
const wfB = randomUUID();
const yamlB = `name: "Karant line — foreign verb"
trigger:
  on: message_posted
steps:
  - id: station_09_build
    action: karant_station
    station: 9
    obligation: "TOR clause 4.2.1"
`;
P('B WORKFLOW_DEF with an action verb Buzz does not define (action: karant_station)',
  await c.publish({kind:30620, content:yamlB, tags:[['d',wfB],['h',CH]]}));

// B2. A foreign TRIGGER.
const wfB2 = randomUUID();
P('B2 WORKFLOW_DEF with a trigger Buzz does not define (on: karant_ask_raised)',
  await c.publish({kind:30620, content:`name: "x"
trigger:
  on: karant_ask_raised
steps:
  - id: s1
    action: send_message
    text: "hi"
`, tags:[['d',wfB2],['h',CH]]}));

// B3. Content that is not a workflow at all — arbitrary foreign document.
const wfB3 = randomUUID();
P('B3 WORKFLOW_DEF whose content is an arbitrary foreign JSON document (no Buzz schema at all)',
  await c.publish({kind:30620, content:JSON.stringify({karant_line:{stations:11,decision_points:29}}), tags:[['d',wfB3],['h',CH]]}));

// C. A kind Buzz does not know.
P('C kind 47999 — a kind that is in no Buzz range',
  await c.publish({kind:47999, content:'{"karant":"anything"}', tags:[['h',CH]]}));
P('C2 kind 46099 — inside the 46xxx workflow band but undefined',
  await c.publish({kind:46099, content:'', tags:[['h',CH]]}));

// D. Workflow LIFECYCLE kinds, published by a client rather than the relay.
P('D1 kind 46010 KIND_WORKFLOW_APPROVAL_REQUESTED published by a client',
  await c.publish({kind:46010, content:'Decision point 4.3 — open the gate?', tags:[['h',CH],['p',c.pk]]}));
P('D2 kind 46011 KIND_WORKFLOW_APPROVAL_GRANTED published by a client',
  await c.publish({kind:46011, content:'', tags:[['h',CH]]}));
P('D3 kind 46001 KIND_WORKFLOW_TRIGGERED published by a client',
  await c.publish({kind:46001, content:'', tags:[['h',CH]]}));
P('D4 kind 46002 KIND_WORKFLOW_STEP_STARTED published by a client',
  await c.publish({kind:46002, content:'', tags:[['h',CH]]}));
c.close();
