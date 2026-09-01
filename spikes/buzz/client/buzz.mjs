import WebSocket from 'ws';
import { finalizeEvent, getPublicKey } from 'nostr-tools/pure';

const RELAY_WS = process.env.BUZZ_WS || 'ws://localhost:3000';
const RELAY_URL_TAG = process.env.BUZZ_RELAY_URL || 'ws://localhost:3000';

export function hexToBytes(h){ return Uint8Array.from(Buffer.from(h,'hex')); }

export class Conn {
  constructor(skHex, label){ this.sk = hexToBytes(skHex); this.pk = getPublicKey(this.sk); this.label = label; this.log = []; }
  connect(){ return new Promise((res, rej) => {
    const ws = new WebSocket(RELAY_WS); this.ws = ws;
    this.pending = new Map(); this.subs = new Map(); this.authed = false;
    ws.on('open', () => res());
    ws.on('error', rej);
    ws.on('message', (raw) => {
      const line = raw.toString(); this.log.push(line);
      let m; try { m = JSON.parse(line); } catch { return; }
      const [t] = m;
      if (t === 'AUTH') { this.challenge = m[1]; if (this.onAuth) this.onAuth(m[1]); }
      else if (t === 'OK') { const p = this.pending.get(m[1]); if (p) { p(m); this.pending.delete(m[1]); } if (this.authId && m[1]===this.authId){ this.authed = m[2]; if(this.onAuthOk) this.onAuthOk(m); } }
      else if (t === 'EVENT') { const s = this.subs.get(m[1]); if (s) s.events.push(m[2]); }
      else if (t === 'EOSE') { const s = this.subs.get(m[1]); if (s && s.done) { s.done(); s.done = null; } }
      else if (t === 'CLOSED') { const s = this.subs.get(m[1]); if (s) { s.closed = m[2]; if (s.done) { s.done(); s.done = null; } } }
      else if (t === 'NOTICE') { /* recorded in log */ }
    });
  }); }
  send(arr){ this.ws.send(JSON.stringify(arr)); }
  async auth(){
    if (!this.challenge) await new Promise(r => { this.onAuth = r; setTimeout(r, 3000); });
    if (!this.challenge) return { ok:false, reason:'no AUTH challenge received' };
    const ev = finalizeEvent({ kind:22242, created_at:Math.floor(Date.now()/1000),
      tags:[['relay',RELAY_URL_TAG],['challenge',this.challenge]], content:'' }, this.sk);
    this.authId = ev.id;
    const p = new Promise(r => { this.onAuthOk = r; setTimeout(()=>r(['OK',ev.id,false,'timeout waiting for OK']), 5000); });
    this.send(['AUTH', ev]);
    const m = await p;
    return { ok: m[2], msg: m[3], event: ev };
  }
  publish(tmpl){
    const ev = finalizeEvent({ created_at: Math.floor(Date.now()/1000), tags: [], content: '', ...tmpl }, this.sk);
    const p = new Promise(r => { this.pending.set(ev.id, r); setTimeout(()=>r(['OK',ev.id,null,'TIMEOUT: no OK within 8s']), 8000); });
    this.send(['EVENT', ev]);
    return p.then(m => ({ id: ev.id, ok: m[2], msg: m[3], event: ev }));
  }
  req(filter, ms=3000){
    const id = 'sub'+Math.random().toString(36).slice(2,8);
    const s = { events: [], closed: null };
    this.subs.set(id, s);
    const p = new Promise(r => { s.done = r; setTimeout(()=>{ if(s.done){s.done();s.done=null;} }, ms); });
    this.send(['REQ', id, filter]);
    return p.then(()=>{ this.send(['CLOSE', id]); return s; });
  }
  close(){ try{ this.ws.close(); }catch{} }
}
