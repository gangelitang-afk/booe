import assert from 'node:assert/strict';
import {harness} from './room-harness.mjs';
import {start,seal,resolve,project,lamps,compare,shuffle} from '../public/assets/games/lantern-rules.js';
import * as plugin from '../rooms/rules/lantern.js';
import {choose} from '../public/assets/games/lantern-ai.js';

function check(s) {
  assert.equal(s.scores[0]+s.scores[1]+s.carry+s.extinguished+
    s.lamps.slice(s.history.length).reduce((a,b)=>a+b,0),16);
  assert.equal(s.hands[0].length,7-s.history.length);
  return s;
}
const play=(s,i,card,now=s.opensAt)=>check(seal(s,i,{roundId:s.roundId,card},now));
const pair=(s,a,b)=>play(play(s,0,a),1,b);
for (let a=1;a<=7;a++) for (let b=1;b<=7;b++)
  assert.equal(compare(a,b),a===1&&b===7?1:a===7&&b===1?-1:Math.sign(a-b));
const first=start([2,3,1,1,2,3,4],1000);
let s=pair(first,4,4);
assert.equal(s.carry,2);
assert.throws(()=>play(s,0,1,s.opensAt-1));
assert.throws(()=>play(s,0,1,s.deadlineAt));
assert.throws(()=>play(s,0,4));
assert.throws(()=>play(play(s,0,2),0,3));
s=pair(s,1,7);
assert.deepEqual(s.scores,[5,0]);
s=pair(s,7,1);
for(const card of [2,3,5]) s=pair(s,card,card);
assert.equal(s.history.length,7);
assert.equal(s.extinguished,10);
assert.equal(s.winner,0);
s=start(lamps,0);
for(let i=1;i<=6;i++) s=pair(s,i,i);
assert.equal(s.extinguished,16);
assert.equal(s.winner,null);
const timeout=s=>check(resolve(s,s.deadlineAt));
s=timeout(play(first,1,6));
assert.deepEqual(s.history[0].pair,[1,6]);
assert.deepEqual(s.history[0].auto,[true,false]);
assert.equal(timeout(play(s,1,7)).winner,1);
assert.equal(timeout(timeout(first)).reason,'void');
assert.deepEqual(pair(s,3,2).misses,[0,0]);
s=first;
for (const i of [1,2,3,4]) s=pair(s,i,i);
assert.equal(timeout(timeout(s)).reason,'score');
let draws=0;
const shuffled=plugin.rematch(s,0,()=>{draws++; return 0;});
assert.equal(draws,6);
assert.notDeepEqual(shuffled.lamps,s.lamps);
assert.equal(shuffled.match,2);
for (const viewer of [1,-1]) {
  const view=state=>JSON.stringify(project(state,viewer));
  assert.equal(view(play(first,0,5)),view(play(first,0,7,10001)));
  assert.equal(view(first),view(play(first,0,7)));
}
for (const viewer of [0,-1]) {
  assert.equal(JSON.stringify(project(play(first,1,2),viewer)),JSON.stringify(project(play(first,1,5),viewer)));
}
assert.throws(()=>seal(first,0,{roundId:2,card:1},first.opensAt));
for (const invalid of [null,'1',0,8,1.5]) assert.throws(()=>play(first,1,invalid));
console.log('✓ lantern/1 comparison, carry, extinction, timing, forfeits and byte-identical projections');

let time=Date.now();
Date.now=()=>time;
const {fetch,rooms}=harness();
const origin='https://booe.xyz';
async function api(op,u,body={},params='') {
  const path=origin+'/api/v3/lantern/'+(u?u.code+'/':'')+op;
  const headers={'Content-Type':'application/json'};
  if(u) Object.assign(headers,{'X-Room-Slot':u.slot,Authorization:'Bearer '+u.control});
  const res=await fetch(new Request(path+(op==='state'?'?e='+u.epoch+params:''),{
    headers,...(op==='state'?{}:{method:'POST',body:JSON.stringify({epoch:u?.epoch,...body})})}));
  return res.json();
}
const a=await api('create'), b=await api('join',a), w=await api('join',a,{watch:true});
const ctx=rooms.get('r3/lantern/'+a.code);
const state=async u=>(await api('state',u)).snapshot;
async function socket(u) {
  const res=await fetch(new Request(origin+'/ws/v3/lantern/'+u.code+'?e='+u.epoch,
    {headers:{Origin:origin,Upgrade:'websocket','Sec-WebSocket-Protocol':'booe.v3, t.'+u.ticket}}));
  return res.webSocket.peer;
}
function message(u,v,card) {
  return {v:3,game:'lantern',epoch:u.epoch,code:u.code,fence:u.fence,clientMsgId:crypto.randomUUID(),
    match:v.s.match,baseSeq:v.seq,turnId:v.s.turnId,op:card?'seal':'rematch',
    args:card?{roundId:v.s.roundId,card}:{}};
}
const [wa,wb,ww]=await Promise.all([a,b,w].map(socket));
let v=await state(a);
const before=await Promise.all([b,w].map(state));
const msg=message(a,v,7);
await ctx.receive(wa,JSON.stringify(msg));
assert.equal(wb.sent.length,1);
assert.equal(ww.sent.length,1);
assert.equal(JSON.parse(wa.sent.at(-1)).ack.privateRev,1);
ctx.restart();
assert.equal((await state(a)).s.mySeal,7);
assert.equal((await api('state',b,{},'&pendingId='+msg.clientMsgId)).ack,undefined);
assert.equal((await api('state',w,{},'&pendingId='+msg.clientMsgId)).ack,undefined);
assert.equal((await api('action',a,msg)).ack.duplicate,true);
assert.equal((await api('action',a,message(a,v,2))).error,'ILLEGAL_MOVE');
assert.deepEqual(await Promise.all([b,w].map(state)),before);
for (const rev of [0,1]) assert.equal((await api('state',a,{},'&since='+v.seq+'&privateRev='+rev)).unchanged,!!rev);
assert.equal((await api('action',w,message(w,v,3))).error,'WATCH_ONLY');
assert.equal((await api('action',b,message(b,b.snapshot,1))).snapshot.s.scores[1],v.s.lamps[0]);
assert.equal(JSON.parse(ww.sent.at(-1)).snapshot.s.mySeal,undefined);
time+=1000;
v=await state(a);
assert.equal((await api('action',b,{...message(b,v,3),baseSeq:b.snapshot.seq})).error,'STALE_TURN');
const moves=await Promise.all([a,b].map(u=>api('action',u,message(u,v,3))));
assert.deepEqual(moves.map(m=>m.ack.acceptedSeq).sort(),[v.seq,v.seq+1]);
assert.equal((await state(b)).s.history.length,2);
for (let i=0;i<2;i++) { time=ctx.storage.alarm; ctx.restart(); await ctx.fire(); }
const ended=await state(a);
assert.equal(ended.s.history.length,4);
assert.equal(ended.s.history[2].auto.every(Boolean),true);
assert.equal(ended.s.reason,'void');
assert.equal((await api('action',a,message(a,ended))).snapshot.s.phase,'ended');
const again=(await api('action',b,message(b,ended))).snapshot.s;
assert.equal(again.match,2);
assert.deepEqual(again.lamps.slice().sort(),lamps);
assert.equal(again.mySeal,null);
assert.equal(again.history.length,0);
assert.equal((await api('action',a,message(a,ended,4))).error,'STALE_TURN');
const round=await state(a);
time=round.s.deadlineAt;
assert.equal((await api('action',a,message(a,round,2))).error,'STALE_TURN');
assert.deepEqual((await state(a)).s.history[0].pair,[1,1]);
await ctx.fire();
assert.equal((await state(a)).s.history.length,1);
console.log('✓ v3 HTTP/WS private receipts, concurrent seals, hibernation, alarms and rematch');

let seed=20261228;
const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
for(let j=0;j<500;j++){
  s=start(shuffle(lamps,random),0);
  while(s.phase==='playing') {
    s=pair(s,choose(project(s,0),0,'easy',random),choose(project(s,1),1,'standard',random));
  }
  assert.equal(s.history.length,7);
}
console.log('✓ 500 complete AI games, all legal and conserved');
