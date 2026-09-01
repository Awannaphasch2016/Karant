import { Conn } from './buzz.mjs';
const OWNER_SK='76ae03ba6b590de291f665f8140c627eeab540d8651636166041f3df3c062499';
const CH='011fb3b9-ee07-4711-92d3-5ccae773c44b';
const c = new Conn(OWNER_SK,'owner'); await c.connect(); await c.auth();
// live subscription to EVERY workflow lifecycle kind + messages in this channel
const live = 'liveall'; c.subs.set(live,{events:[]});
c.send(['REQ', live, {kinds:[9,40002,46001,46002,46003,46004,46005,46006,46007,46010,46011,46012,46020,46030,46031], '#h':[CH], since: Math.floor(Date.now()/1000)-5}]);
await new Promise(r=>setTimeout(r,1000));
const r = await c.publish({kind:9, content:'start line', tags:[['h',CH]]});
console.log('POST TRIGGER MESSAGE -> OK='+r.ok+' MSG='+JSON.stringify(r.msg));
await new Promise(r=>setTimeout(r,15000));
const evs = c.subs.get(live).events;
console.log('\n--- live events seen on the channel ('+evs.length+') ---');
for(const e of evs) console.log(`kind=${e.kind} id=${e.id.slice(0,12)} content=${JSON.stringify(e.content).slice(0,220)} tags=${JSON.stringify(e.tags)}`);
c.close();
