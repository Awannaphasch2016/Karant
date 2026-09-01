import { Conn } from './buzz.mjs';
const OWNER_SK='76ae03ba6b590de291f665f8140c627eeab540d8651636166041f3df3c062499';
const CH = process.argv[2];
const c = new Conn(OWNER_SK,'owner'); await c.connect(); await c.auth();
const P=(l,r)=>console.log(`\n--- ${l}\nOK=${r.ok}  MESSAGE=${JSON.stringify(r.msg)}`);
const payload = JSON.stringify({karant:{line:"v2",stations:["Walk","Requirements","Execute","Validate"],decision_points:["0.1","4.3"],raci:{A:"anak"}}});
const foreignTags = [['h',CH],['karant_station','4'],['karant_decision_point','4.3'],['karant_run','7450ad44'],['t','karant']];
const r1 = await c.publish({kind:1, content:payload, tags:foreignTags});
P('E1 kind 1 TEXT_NOTE carrying an arbitrary foreign JSON payload + 4 foreign tag names', r1);
const r2 = await c.publish({kind:30023, content:payload, tags:[['d','karant-line-1'],...foreignTags]});
P('E2 kind 30023 LONG_FORM, same payload and foreign tags', r2);
const s = await c.req({ids:[r1.id]},3000);
console.log('\n--- E3 READ BACK the kind:1');
console.log('events =', s.events.length);
if(s.events[0]){
  console.log('content identical? ', s.events[0].content===payload);
  console.log('tags returned verbatim:', JSON.stringify(s.events[0].tags));
}
c.close();
