import assert from 'node:assert/strict';
import {Context,harness} from './room-harness.mjs';
import {GomokuRoom,LudoRoom} from '../_worker.js';
import * as five from '../rooms/rules/gomoku.js';

let time=Date.now();
Date.now=()=>time;
const {env,rooms,fetch}=harness();
const origin='https://booe.xyz';
async function api(game,op,user,body={},extra='') {
  const headers={Origin:origin,'Content-Type':'application/json'};
  if (user) {
    headers['X-Room-Slot']=user.slot;
    if (user.control) headers.Authorization='Bearer '+user.control;
    if (user.cookie) headers.Cookie=user.cookie;
  }
  const url=origin+'/api/v3/'+game+'/'+(user?user.code+'/':'')+op;
  const res=await fetch(new Request(url+(op==='state'?'?e='+user.epoch+extra:''),{
    headers,...(op==='state'?{}:{method:'POST',body:JSON.stringify({epoch:user?.epoch,...body})})
  }));
  const cookie=res.headers.get('Set-Cookie');
  if (cookie) assert.match(cookie,/^__Host-br-.*HttpOnly; SameSite=Lax;.*Secure$/);
  return {...await res.json(),status:res.status,cookie:cookie?.split(';')[0]};
}
function msg(u,op,args={},v=u.snapshot) {
  return {v:3,game:v.game,epoch:u.epoch,code:u.code,fence:u.fence,clientMsgId:crypto.randomUUID(),
    match:v.s.match,baseSeq:v.seq,turnId:v.s.turnId,op,args};
}
const send=(u,m)=>api(m.game,'action',u,m);
const context=u=>rooms.get('r3/'+u.snapshot.game+'/'+u.code);
const state=u=>api(u.snapshot.game,'state',u);
const move=async(u,op,args={})=>send(u,msg(u,op,args,(await state(u)).snapshot));
const upgrade=u=>fetch(new Request(origin+'/ws/v3/'+u.snapshot.game+'/'+u.code+'?e='+u.epoch,
  {headers:{origin,Upgrade:'websocket','Sec-WebSocket-Protocol':'booe.v3, t.'+u.ticket}}));

for (const Room of [LudoRoom,GomokuRoom]) {
  const r=new Room({id:{name:'1234'}});
  const ws={send(){}};
  assert.equal((await r.fetch(new Request(origin,{headers:{Upgrade:'websocket'}}))).status,410);
  r.conns.set(ws,{playerId:'a'});
  r.players=['a','b'].map((id,i)=>({id,color:i?'yellow':'red',planes:[12,0,0,0]}));
  r.phase='playing';
  if (Room===LudoRoom) {
    Object.assign(r,{turnStage:'choose',movable:[0],dice:1});
    for(let i=0;i<2;i++) r.onMessage(ws,{type:'move',plane:0});
    assert.equal(r.players[0].planes[0],13);
    assert.equal(r.fxSeq,1);
    r.clearAuto();
    r.onMessage(ws,{type:'start'});
    assert.equal(r.turnStage,'wait');
  } else r.moveCount=1;
  r.onMessage(ws,{type:'restart'});
  assert.equal(Room===LudoRoom?r.players[0].planes[0]:r.moveCount,Room===LudoRoom?13:1);
}
const c=new Context();
const init=i=>c.room.run('init',{game:'gomoku',code:'ABCDEF',epoch:'a'.repeat(32),slot:String(i),attempt:String(i)});
c.storage.fail=true;
await assert.rejects(init(0),/rollback/);
assert.equal(c.storage.room,undefined);
c.storage.fail=false;
const race=await Promise.all(Array.from({length:100},(_,i)=>init(i)));
assert.equal(race.filter(r=>r.status===201).length,1);
assert.equal(race.filter(r=>r.status===409).length,99);
assert.equal(c.storage.room.members.length,1);
console.log('✓ legacy phase guards, atomic rollback, 100 competing creates');
assert.equal((await api('ludo','create',null,{code:'ABCDEF'})).status,400);
env.ROOM_CREATE={limit:()=>({success:false})};
assert.equal((await api('ludo','create')).status,429);
delete env.ROOM_CREATE;
const a=await api('gomoku','create');
assert.equal(a.status,201);
assert.match(a.code,/^[23456789ABCDEFGHJKMNPQRSTVWXYZ]{6}$/);
const g=context(a);
assert.equal(g.storage.alarm,time+600000);
const joins=await Promise.all(Array.from({length:20},()=>api('gomoku','join',a)));
assert.equal(joins.filter(r=>r.status===409).length,19);
const b=joins.find(r=>r.status===200);
assert.equal(b.seat,1);
const watcher=await api('gomoku','join',a,{watch:true});
assert.equal((await move(watcher,'place',{x:7,y:7})).status,403);
for (const x of [null,'1',-1,1.4,15]) assert.equal((await move(a,'place',{x,y:0})).status,409);
assert.equal((await move(a,'emote',{id:'text'})).status,400);
assert.equal((await move(a,'emote',{id:'nice'})).status,200);
assert.equal((await move(a,'emote',{id:'gg'})).status,429);
assert.equal((await move(a,'place',{x:7,y:7})).status,200);
assert.equal((await move(b,'rematch')).status,409);
assert.equal((await move(b,'restart')).status,409);
assert.equal(g.storage.room.s.board[7][7],1);
assert.equal((await move(a,'undoAsk',{moveId:1})).status,409);
assert.equal((await move(a,'undoAsk',{moveId:2})).status,200);
assert.equal(g.storage.alarm,time+15000);
assert.equal((await move(b,'undoReply',{moveId:2,accept:true})).snapshot.s.board[7][7],0);
await move(a,'place',{x:7,y:7});
assert.equal((await move(a,'undoAsk',{moveId:4})).status,409);
await move(b,'place',{x:8,y:8});
await move(b,'undoAsk',{moveId:5});
time+=15000;
await g.fire();
assert.equal(g.storage.room.s.undo,null);
assert.equal(g.storage.alarm,time+165000);
time=g.storage.alarm;
await g.fire();
assert.equal(g.storage.room.s.winner,1);
assert.equal(g.storage.alarm,time+600000);
assert.equal((await move(a,'rematch')).snapshot.s.phase,'ended');
assert.equal((await move(b,'rematch')).snapshot.s.black,1);
assert.equal((await move(b,'resign')).status,409);
assert.equal((await move(b,'resign',{confirm:true})).snapshot.s.winner,0);
const full=five.join(five.waiting(),time);
full.board.forEach(row=>row.fill(1));
full.board[14][14]=0;
assert.equal(five.reduce(full,0,'place',{x:14,y:14},time).winner,0);
console.log('✓ last-seat race, spectators, coordinates, phrases, undo, timeout, vote and swap');

const red=await api('ludo','create'), yellow=await api('ludo','join',red);
const l=context(red),store=l.storage;
assert.equal((await move(yellow,'start')).status,409);
await move(red,'start');
assert.equal(store.alarm,time+20000);
assert.equal((await move(red,'start')).status,409);
const up=await upgrade(red);
assert.equal(up.status,101);
assert.equal(up.headers.get('Sec-WebSocket-Protocol'),'booe.v3');
assert.equal((await upgrade(red)).status,401);
const ws=up.webSocket.peer;
await l.receive(ws,'p3');
assert.equal(ws.sent.at(-1),'q3');
// Seed two eligible planes in storage so any die leads to choose.
store.room.s.planes[0]=[12,16,0,0];
const roll=msg(red,'roll',{},(await state(red)).snapshot);
await l.receive(ws,JSON.stringify(roll));
const rolled=JSON.parse(ws.sent.at(-1));
assert.equal(rolled.ack.duplicate,false);
assert.equal(store.room.s.turnStage,'choose');
assert.equal(store.alarm,time+12000);
const before=structuredClone(store.room);
l.restart();
for(let i=0;i<30;i++) {
  const again=await send(red,roll);
  assert.equal(again.ack.acceptedSeq,rolled.ack.acceptedSeq);
  assert.equal(again.ack.duplicate,true);
}
assert.deepEqual(store.room,before);
assert.equal((await send(red,{...roll,args:{dice:6}})).error,'ID_REUSE');
const check=await api('ludo','state',red,{},'&since='+rolled.snapshot.seq+'&pendingId='+roll.clientMsgId);
assert(check.unchanged && check.ack.duplicate);
const play=msg(red,'move',{plane:0},rolled.snapshot);
await l.receive(ws,JSON.stringify(play));
const after=structuredClone(store.room.s);
assert((await send(red,play)).ack.duplicate);
assert.equal((await send(red,{...play,clientMsgId:'different'})).error,'STALE_TURN');
assert.deepEqual(store.room.s,after);
assert.equal(after.fxSeq,2);
const newer=await api('ludo','resume',{...red,control:null},{fence:red.fence});
assert.equal(newer.seat,0);
assert.equal(newer.fence,2);
assert.equal(ws.closed,4409);
assert.equal((await send(newer,play)).error,'FENCED');
assert.equal((await send(red,play)).status,401);
assert.equal((await api('ludo','resume',red,{fence:1})).error,'FENCED');
assert.equal((await state(newer)).snapshot.s.dice,rolled.snapshot.s.dice);
assert(!JSON.stringify(newer.snapshot).includes(red.slot));
const slow=after.current;
time=store.alarm;
await l.fire();
assert(store.room.s.auto[slow]);
assert(store.room.s.fxSeq>after.fxSeq && store.room.s.fxSeq<=after.fxSeq+6);
assert.equal((await move(slow?yellow:newer,'setAuto',{enabled:false})).snapshot.s.auto[slow],false);
console.log('✓ hibernation, one-use WS ticket, WS/HTTP receipts, dice, fencing and autopilot');
const wait=await api('ludo','create');
time+=30001;
assert.equal((await upgrade(wait)).status,401);
time+=570000;
for (const room of [g,context(wait)]) {
  await room.fire();
  assert.equal(room.storage.room,undefined);
  assert.equal(room.storage.alarm,undefined);
  assert.equal(room.storage.deletes,1);
}
time=store.room.hard;
await l.fire();
assert.equal(store.deletes,1);
const count=rooms.size;
env.DB={prepare:()=>({first:async()=>({count:0})})};
assert.equal((await fetch(new Request(origin+'/api/guestbook'))).status,200);
assert.equal(rooms.size,count);
console.log('✓ waiting, ended and hard expiry, guestbook isolation');

const localURL='http://127.0.0.1/api/v3/gomoku/create';
const localRes=await fetch(new Request(localURL,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}));
assert.match(localRes.headers.get('Set-Cookie'),/^br_.*HttpOnly; SameSite=Lax/);
assert(!localRes.headers.get('Set-Cookie').includes('Secure'));
assert.equal((await fetch(new Request(localURL,{method:'POST',headers:{Origin:'https://example.com'}}))).status,403);
assert.equal((await fetch(new Request(origin+'/api/ludo/create',{method:'POST'}))).status,410);
const empty=await fetch(new Request(origin+'/ws/v3/ludo/234567?e='+'a'.repeat(32),
  {headers:{origin,Upgrade:'websocket','Sec-WebSocket-Protocol':'booe.v3, t.'+'a'.repeat(32)}}));
assert([401,404].includes(empty.status));
assert(!rooms.get('r3/ludo/234567')?.storage.room);
const temp=await localRes.json();
const resumed=await api('gomoku','resume',temp,{fence:temp.fence});
assert.equal(resumed.seat,0); // only the memory bearer is supplied
assert.equal(resumed.fence,temp.fence);
const badView=await fetch(new Request(origin+'/api/v3/gomoku/'+temp.code+'/preview?e='+'0'.repeat(32)));
assert.equal(badView.status,410);
const first=await api('gomoku','create');
for (let i=0;i<35;i++) {
  time+=3100;
  assert.equal((await move(first,'emote',{id:'wait'})).status,200);
}
const ring=context(first).storage.room.members[0].receipts;
assert.equal(ring.length,32);
assert.equal(ring[0].acceptedSeq,5);
assert.equal(ring.at(-1).acceptedSeq,36);
const req={slot:'a'.repeat(24),attemptSecret:'b'.repeat(64),issuedAt:time};
env.ROOM_KEY=crypto.randomUUID();
const repeated=await Promise.all(Array.from({length:10},()=>api('gomoku','create',null,req)));
assert.equal(new Set(repeated.map(x=>x.epoch)).size,1);
assert.equal(context(repeated[0]).storage.room.members.length,1);
const oldNamespace=env.GAME_ROOM;
let calls=0;
env.GAME_ROOM={idFromName:name=>name,get:()=>({fetch:async()=>{
  calls++;
  return Response.json({error:'CODE_TAKEN'},{status:409});
}})};
assert.equal((await api('gomoku','create')).status,503);
assert.equal(calls,5);
env.GAME_ROOM=oldNamespace;
console.log('✓ HTTP cookie and bearer-only resume, stale epoch, empty WS, 32-entry ring, keyed retry, collision cap');

// Use a controlled clock, but let the room draw all dice itself.
const group=[await api('ludo','create')];
for (let i=1;i<4;i++) group.push(await api('ludo','join',group[0]));
assert.equal((await api('ludo','join',group[0])).status,409);
const host=group[0], four=context(host);
assert.deepEqual((await move(host,'start',{fill:false})).snapshot.names,['红队','黄队','蓝队','绿队']);
for (const u of group.slice(1)) assert.equal((await move(u,'setAuto',{enabled:true})).status,200);
const firstDue=four.storage.alarm;
time=firstDue-1;
await four.fire();
assert.equal(four.storage.room.s.fxSeq,0);
assert.equal(four.storage.alarm,firstDue);
for(let i=0;i<500 && four.storage.room.s.phase==='playing';i++) {
  const before=four.storage.room.s.fxSeq;
  time=four.storage.alarm;
  await four.fire();
  const n=four.storage.room.s.fxSeq-before;
  assert(n>0 && n<=6);
}
const final=(await state(host)).snapshot;
assert.equal(final.s.phase,'ended');
assert(final.s.planes[final.s.winner].every(pos=>pos===59));
const votes=await Promise.all(group.map(u=>send(u,msg(u,'rematch',{},final))));
assert(votes.every(v=>v.status===200));
const next=(await state(host)).snapshot;
assert.equal(next.s.match,2);
assert.equal(next.s.current,1);
assert.deepEqual(next.s.auto,[false,false,false,false]);
assert.equal(next.s.fxSeq,0);
assert.equal((await send(host,msg(host,'rematch',{},final))).error,'STALE_TURN');
console.log('✓ four-seat Ludo, early alarm, bounded autoplay through victory and concurrent rematch');
