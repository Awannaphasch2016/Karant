import { Conn } from './buzz.mjs';
import { randomUUID } from 'crypto';

const OWNER_SK='76ae03ba6b590de291f665f8140c627eeab540d8651636166041f3df3c062499';
const c = new Conn(OWNER_SK, 'owner');
await c.connect();
console.log('CONNECTED. pubkey=', c.pk);
const a = await c.auth();
console.log('AUTH ->', JSON.stringify({ok:a.ok, msg:a.msg}));
if (!a.ok) { console.log('RAW LOG:', c.log.join('\n')); process.exit(1); }

const chanId = randomUUID();
const r = await c.publish({ kind:9007, content:'', tags:[
  ['h', chanId], ['name','karant-spike'], ['about','Buzz spike channel'],
  ['visibility','open'], ['channel_type','stream'] ]});
console.log('CREATE_CHANNEL ->', JSON.stringify({id:r.id, ok:r.ok, msg:r.msg}));
console.log('CHANNEL_ID=' + chanId);
c.close();
