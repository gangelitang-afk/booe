import * as lantern from './rules/lantern.js';
import * as gomoku from './rules/gomoku.js';
import * as ludo from './rules/ludo.js';
import {json,fail,random,validId,phrases,encode} from './protocol.js';

// One registration per version. Existing rooms keep their original reducer.
const registry={lantern:{1:lantern},gomoku:{1:gomoku},ludo:{1:ludo}};
const rules=r=>registry[r.game][r.version];
const ttl=600000;
const nextAlarm=r=>Math.min(r.expiresAt,r.s.deadlineAt??Infinity,r.s.undo?.until??Infinity);
const fields={
  seal:['roundId','card'], place:['x','y'], undoAsk:['moveId'], undoReply:['moveId','accept'], resign:['confirm'],
  start:['fill'], move:['plane'], roll:[], setAuto:['enabled'], emote:['id'], rematch:[]
};
const players=r=>r.members.filter(m=>m.seat>=0);
function snapshot(r,now,viewer) {
  const {game,code,epoch,seq,expiresAt,s,votes,phrase}=r;
  const names=rules(r).names(s);
  return {game,code,epoch,seq,expiresAt,serverNow:now,names,s:rules(r).project?rules(r).project(s,viewer):s,votes,phrase,
    humans:players(r).length,spectators:r.members.length-players(r).length};
}
function update(r,s,now) {
  if (s.phase==='ended' && r.s.phase!=='ended') {
    r.expiresAt=Math.min(r.hard,now+ttl);
    s={...s,deadlineAt:null};
  } else if (s.phase==='playing') r.expiresAt=r.hard;
  if (s.match!==r.s.match) { r.votes=[]; r.phrase=null; }
  r.s=s;
  r.seq++;
  if (r.game==='lantern') r.roundSeq=r.seq;
}
function fresh(x,now) {
  return {game:x.game,code:x.code,epoch:x.epoch,version:1,seq:0,
    s:registry[x.game][1].waiting(),members:[],votes:[],hard:now+7200000,expiresAt:now+ttl};
}
function session(r,x,op,now,die) {
  let reuseControl=false;
  let m=r.members.find(m=>m.slot===x.slot);
  if (op==='resume') {
    if (!m) return fail('NO_SEAT',401);
    const same=x.auth && m.control===x.auth && x.expected===m.fence && now<m.controlUntil;
    reuseControl=!!same;
    if (!same) {
      if (!x.cookie || x.cookie!==m.cookie) return fail('NO_SEAT',401);
      if (x.expected!==m.fence) return fail('FENCED',409,{fence:m.fence});
      m.fence++;
      m.conn=null;
    }
  } else if (m) {
    if (x.attempt!==m.attempt || m.cookie!==x.cookie || (m.seat<0)!==x.watch ||
        m.fence!==1 || m.conn) return fail('SLOT_TAKEN',409);
  } else {
    const count=players(r).length, plugin=rules(r);
    if (x.watch) {
      if (op==='init' || r.members.length-count>=4) return fail('FULL',409);
    } else if (r.s.phase!=='waiting' || count>=plugin.capacity) return fail('FULL',409);
    m={slot:x.slot,cookie:x.cookie,attempt:x.attempt,seat:x.watch?-1:count,
      fence:1,receipts:[],actions:[]};
    r.members.push(m);
    if (count && !x.watch) update(r,plugin.join(r.s,now,die),now);
    else r.seq++;
  }
  m.ticket=x.ticket;
  m.ticketUntil=now+30000;
  if (!reuseControl) m.control=x.control;
  m.controlUntil=now+ttl;
  return {reuseControl,seat:m.seat,fence:m.fence,epoch:r.epoch,code:r.code,expiresAt:r.expiresAt,
    status:op==='init'?201:200,dirty:true};
}
function receipt(m,id) {
  const item=m.receipts.find(a=>a.clientMsgId===id);
  if (item) return {clientMsgId:id,acceptedSeq:item.acceptedSeq,privateRev:item.privateRev,duplicate:true};
}
function action(r,m,a,now,die) {
  if (m.seat<0) return fail('WATCH_ONLY',403);
  if (!a || a.v!==3 || a.game!==r.game || a.code!==r.code || a.epoch!==r.epoch ||
      !validId(a.clientMsgId) || typeof a.op!=='string' || !a.args ||
      typeof a.args!=='object' || Array.isArray(a.args)) return fail('MESSAGE');
  if (m.fence!==a.fence) return fail('FENCED',409);
  const {op,args,clientMsgId,match,baseSeq,turnId}=a;
  const fingerprint=JSON.stringify([match,baseSeq,turnId,op,Object.keys(args).sort().map(k=>[k,args[k]])]);
  if (fingerprint.length>192) return fail('MESSAGE');
  const prior=m.receipts.find(e=>e.clientMsgId===clientMsgId);
  if (prior) return prior.fingerprint===fingerprint ? {ack:receipt(m,clientMsgId)} : fail('ID_REUSE',409);
  if (!Object.hasOwn(fields,op) || Object.keys(args).some(k=>!fields[op].includes(k))) return fail('ILLEGAL_MOVE',409);
  if (op==='start' && 'fill' in args && typeof args.fill!=='boolean') return fail('MESSAGE');
  // A spectator or phrase can advance the public cursor during a blind
  // round. The hand, round and deadline stay fixed until resolution.
  const sameRound=r.game==='lantern' && op==='seal' && Number.isSafeInteger(baseSeq) &&
    baseSeq>=r.roundSeq && baseSeq<=r.seq;
  if (match!==r.s.match || (op!=='rematch' && op!=='emote' &&
     (turnId!==r.s.turnId || (!sameRound && baseSeq!==r.seq)))) return fail('STALE_TURN',409);
  const recent=m.actions.filter(t=>now-t<10000);
  if (recent.length>=20) return fail('RATE',429);
  if (op==='emote') {
    if (!phrases.includes(args.id)) return fail('PHRASE');
    if (now-m.lastPhrase<3000) return fail('RATE',429);
    m.lastPhrase=now;
    r.phrase={seat:m.seat,id:args.id,at:now};
    r.seq++;
  } else if (op==='rematch') {
    if (r.s.phase!=='ended' || r.votes.includes(m.seat)) return fail('PHASE',409);
    r.votes.push(m.seat);
    if (r.votes.length===players(r).length) update(r,rules(r).rematch(r.s,now,die),now);
    else r.seq++;
  } else {
    let next;
    try { next=rules(r).reduce(r.s,m.seat,op,args,now,die); }
    catch { return fail('ILLEGAL_MOVE',409); }
    if (r.game==='lantern' && op==='seal' && next.turnId===r.s.turnId) r.s=next;
    else update(r,next,now);
  }
  const privateRev=rules(r).project?.(r.s,m.seat).privateRev;
  m.actions=[...recent,now];
  m.receipts=[...m.receipts.slice(-31),{clientMsgId,fingerprint,privateRev,acceptedSeq:r.seq}];
  return {ack:{clientMsgId,privateRev,acceptedSeq:r.seq,duplicate:false},dirty:true};
}
function execute(r,op,x,now,die) {
  if (op==='alarm') return {};
  if (op==='init' && r.seq && r.members[0].attempt!==x.attempt) return fail('CODE_TAKEN',409);
  if (op!=='init' && r.epoch!==x.epoch && !(op==='preview' && x.epoch===null)) return fail('EXPIRED',410);
  if (op==='preview') return {preview:{game:r.game,code:r.code,epoch:r.epoch,phase:r.s.phase,
    humans:players(r).length,expiresAt:r.expiresAt,serverNow:now}};
  if (['init','join','resume'].includes(op)) return session(r,x,op,now,die);
  if (op==='socket') {
    const m=r.members.find(m=>m.ticket && m.ticket===x.ticket && now<m.ticketUntil);
    if (!m) return fail('TICKET',401);
    m.ticket=null;
    m.conn=x.conn;
    return {attach:{slot:m.slot,epoch:r.epoch,fence:m.fence,conn:x.conn},dirty:true};
  }
  const m=r.members.find(m=>m.slot===x.slot);
  if (!m) return fail('NO_SEAT',401);
  if (x.conn) {
    if (x.conn!==m.conn || x.fence!==m.fence) return fail('FENCED',409);
  } else if (!x.auth || x.auth!==m.control || now>=m.controlUntil) return fail('CONTROL',401);
  if (op==='state') return {ack:receipt(m,x.pending),unchanged:String(r.seq)===x.since &&
    (!rules(r).project || String(rules(r).project(r.s,m.seat).privateRev??0)===x.privateRev),
    serverNow:now,deadlineAt:r.s.deadlineAt};
  if (op==='action') return action(r,m,x.message,now,die);
  return fail('ROUTE',404);
}

export class GameRoom {
  constructor(ctx) {
    this.ctx=ctx;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p3','q3'));
  }
  async fetch(req) {
    const op=new URL(req.url).pathname.slice(1);
    const x=op==='socket' ? {epoch:req.headers.get('X-Epoch'),ticket:req.headers.get('X-Ticket'),conn:random(12)} : await req.json();
    const out=await this.run(op,x);
    if (!out.attach) return json(out,out.status);
    const [client,server]=Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server,[out.attach.slot]);
    server.serializeAttachment(out.attach);
    this.send(server,{snapshot:out.snapshot});
    return new Response(null,{status:101,webSocket:client,headers:{'Sec-WebSocket-Protocol':'booe.v3'}});
  }
  async webSocketMessage(ws,data) {
    let message;
    if (typeof data==='string' && data.length<=4096 && encode(data).length<=4096) {
      try { message=JSON.parse(data); } catch {}
    }
    if (!message) return ws.close(4400,'MESSAGE');
    const result=await this.run('action',{...ws.deserializeAttachment(),message});
    this.send(ws,{...result,clientMsgId:validId(message.clientMsgId)?message.clientMsgId:null});
  }
  webSocketClose(ws) { try { ws.close(1000); } catch {} }
  webSocketError(ws) { try { ws.close(1011); } catch {} }
  alarm() { return this.run('alarm',{}); }
  send(ws,data) { try { ws.send(JSON.stringify(data)); } catch {} }

  run(op,x) {
    // Keep cleanup outside the KV transaction, under the same input gate, so
    // deleteAll cannot race a new occupant. No network I/O while gated.
    return this.ctx.blockConcurrencyWhile(async()=>{
      const now=Date.now(), storage=this.ctx.storage;
      const bytes=crypto.getRandomValues(new Uint8Array(64));
      const result=await storage.transaction(async tx=>{
        let r=await tx.get('room');
        if (r && now>=r.expiresAt) return {expired:true};
        if (!r && op!=='init') return {out:fail('MISSING',404)};
        r??=fresh(x,now);
        const seq=r.seq, previous=nextAlarm(r);
        let index=0;
        const die=r.game==='lantern' ? ()=>{
          if (index+4>bytes.length) throw Error('entropy exhausted');
          index+=4;
          return new DataView(bytes.buffer).getUint32(index-4)/4294967296;
        } : ()=>{
          while (bytes[index]>=252) index++;
          if (index>=bytes.length) throw Error('entropy exhausted');
          return 1+bytes[index++]%6;
        };
        if (r.s.phase==='playing' && now>=previous) update(r,rules(r).due(r.s,now,die),now);
        const {dirty,...out}=execute(r,op,x,now,die);
        const changed=r.seq!==seq;
        if (changed || dirty) await tx.put('room',r);
        if (r.seq && (!seq || op==='alarm' || previous!==nextAlarm(r))) await tx.setAlarm(nextAlarm(r));
        return {r,out,changed,dirty};
      });
      if (result.expired) {
        await storage.deleteAll();
        for (const ws of this.ctx.getWebSockets()) try { ws.close(4410,'EXPIRED'); } catch {}
        return op==='init'?fail('CODE_TAKEN',409):fail('EXPIRED',410);
      }
      const {r,out,changed,dirty}=result;
      if (!r) return out;
      const view=slot=>snapshot(r,now,r.members.find(m=>m.slot===slot)?.seat);
      if (changed || dirty) for (const ws of this.ctx.getWebSockets()) {
        const a=ws.deserializeAttachment();
        const m=r.members.find(m=>m.slot===a.slot);
        if (a.epoch!==r.epoch || a.fence!==m?.fence || a.conn!==m?.conn) {
          try { ws.close(4409,'FENCED'); } catch {}
        } else if (changed) this.send(ws,{snapshot:view(a.slot)});
      }
      if (!out.error && !out.preview && !out.unchanged && op!=='alarm') out.snapshot=view(out.attach?.slot??x.slot);
      return out;
    });
  }
}
