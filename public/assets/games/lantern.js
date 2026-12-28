import {cards,lamps,shuffle,start,seal,resolve,project} from './lantern-rules.js';
import {choose} from './lantern-ai.js';
import {NetRoom,activeRooms,preview} from '../v2/net-room.js';
import {copyInvite,poster} from '../v2/room-share.js';

const $=id=>document.getElementById(id);
const phrases={nice:'好一手！',wait:'稍等一下',ready:'准备好了',oops:'失算了',gg:'承让了',again:'再来一局？'};
const errors={CODE:'请检查房号',FULL:'座位已满，可试试观战',MISSING:'没有找到房间',EXPIRED:'房间已过期',
  FENCED:'已在其他页面续座',NO_SEAT:'座位凭证失效',RATE:'稍后再试',ILLEGAL_MOVE:'未封签，请检查本轮时间',STALE_TURN:'已同步新局面'};
let net,local,mode,info,level='standard',selected,ready,previous,worker,job=0,timer,toast,phrase;
const state=()=>net?.view?.s??project(local,0);
const now=()=>net?net.now():Date.now();
function notice(text) {
  $('toast').textContent=errors[text]||text;
  $('toast').hidden=false;
  clearTimeout(toast);
  toast=setTimeout(()=>$('toast').hidden=true,2600);
}
function show(target) {
  mode=target;
  $('solo').setAttribute('aria-pressed',String(target==='solo'));
  $('online').setAttribute('aria-pressed',String(target!=='solo'));
  $('lobby').hidden=target!=='lobby';
  $('scene').hidden=$('controls').hidden=target==='lobby';
  $('level').hidden=target!=='solo';
  $('room').hidden=target!=='room';
}
function stop() {
  net?.stop();
  net=null;
  previous=phrase=selected=null;
  job++;
  clearTimeout(timer);
  $('invite').close();
  $('download').hidden=$('fallback').hidden=true;
}

// Decide from the AI's own projection before enabling any human input.
function prepare() {
  const id=++job, view=project(local,1);
  ready=false;
  function commit(card) {
    if (id!==job || ready) return;
    clearTimeout(timer);
    if (!local.history.length) local={...local,opensAt:Date.now(),deadlineAt:Infinity};
    local=seal(local,1,{roundId:local.roundId,card},local.opensAt);
    ready=true;
    render();
  }
  const easy=()=>commit(choose(view,1,'easy'));
  if (level==='easy') return easy();
  try {
    worker??=new Worker(new URL('./lantern-ai.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{ if (data.id===id) commit(data.card); };
    worker.postMessage({id,view});
    timer=setTimeout(easy,250);
  } catch { easy(); }
}
function solo() {
  stop();
  history.replaceState(null,'',location.pathname);
  show('solo');
  local=start(shuffle(lamps,Math.random),Date.now());
  prepare();
  render();
}
function advance(next) {
  local=next;
  if (local.phase==='playing') prepare();
  render();
}
function open(s) {
  return s.phase==='playing' && (net ? net.seat>=0 && !net.busy : ready) &&
    now()>=s.opensAt && now()<s.deadlineAt && s.mySeal===null;
}
function hand(s) {
  const can=open(s), ended=s.phase==='ended', seat=net?.seat??0;
  for (const [i,b] of [...$('hand').children].entries()) {
    const used=!s.hands[Math.max(0,seat)].includes(i+1);
    b.disabled=used || !can;
    b.classList.toggle('used',used);
    b.setAttribute('aria-pressed',String((s.mySeal??selected)===i+1));
  }
  const voted=net?.view.votes.includes(seat);
  $('seal').disabled=ended ? !!(net?.busy || voted || seat<0) : !can || !selected;
  $('seal').textContent=seat<0?'观战中':ended?(voted?'等对方同意':net?'同意复赛':'再点七盏灯'):
    s.mySeal?'已封 '+s.mySeal+' · 等待揭签':net?.pending?'提交中…':
    selected?'封签 · 本轮出 '+selected:'选一张火签，再封签';
}
function tick() {
  if (mode==='lobby') return;
  const s=state();
  if (s.phase!=='playing') return;
  if (!net && ready && now()>=s.deadlineAt) return advance(resolve(local,now()));
  const sec=Math.max(0,Math.ceil((s.deadlineAt-now())/1000));
  const label=now()<s.opensAt?'揭签':Number.isFinite(sec)?sec+' 秒':'15 秒';
  if ($('time').textContent!==label) {
    $('time').textContent=label;
    if ([5,3,1].includes(sec)) $('announce').textContent='还剩 '+sec+' 秒';
    hand(s);
  }
}
function render() {
  if (net && !net.view) return;
  const s=state(), me=Math.max(0,net?.seat??0), them=1-me, watch=net?.seat===-1;
  if (net) {
    const waiting=$('scene').hidden;
    show('room');
    $('code').textContent='房号 '+net.code;
    $('room').textContent=net.code+' · 邀请';
    $('connection').textContent=(net.view.names[net.seat]||'观战席')+' · '+net.transport+' · '+net.view.spectators+' 人观战';
    const p=net.view.phrase;
    if (p && phrase!==p.at) { phrase=p.at; notice(net.view.names[p.seat]+' · '+phrases[p.id]); }
    $('return').hidden=s.phase==='waiting';
    $('chat').textContent=s.phase==='waiting'?'等待另一位玩家入座，入座后立即计时。':watch?'观战席只读':'对局短语';
    document.querySelector('.quick').hidden=watch || s.phase==='waiting';
    if (s.phase!=='waiting' && waiting) {
      $('download').hidden=$('fallback').hidden=true;
      $('invite').close();
    }
    if (s.phase==='waiting') {
      $('scene').hidden=$('controls').hidden=true;
      if (!$('invite').open) $('invite').showModal();
      return;
    }
  }
  const key=s.match+'-'+s.roundId+'-'+s.phase;
  if (key!==previous) {
    selected=null;
    $('announce').textContent='第 '+s.roundId+' 盏，甲 '+s.scores[0]+' 分，乙 '+s.scores[1]+' 分';
    previous=key;
    $('last').classList.remove('reveal');
    requestAnimationFrame(()=>$('last').classList.add('reveal'));
  }
  const us=watch?'甲席':'我', other=watch?'乙席':net?'对手':level==='standard'?'标准对手':'入门对手';
  const ended=s.phase==='ended';
  $('mine').textContent=us+'  '+s.scores[me]+' 分';
  $('rival').textContent=other+'  '+s.scores[them]+' 分';
  $('left').textContent='余签  '+(s.hands[them].join(' ')||'无');
  $('lamps').replaceChildren(...s.lamps.map((value,i)=>{
    const el=document.createElement('span'), h=s.history[i];
    el.textContent=value;
    if (h) {
      el.dataset.mark=h.winner===null?'＝':h.winner===me?'●':'○';
      el.setAttribute('aria-label',value+'分，'+(h.winner===null?'平':h.winner===me?'胜':'负'));
    } else if (i+1===s.roundId) el.className='current';
    return el;
  }));
  $('round').textContent=ended?'终局':'第 '+s.roundId+' 盏';
  $('points').textContent=ended?'终':s.lamps[s.roundId-1]+s.carry;
  $('pot').textContent=ended?'灯座 '+s.extinguished+' 分':'积 '+s.carry+' · 共 '+$('points').textContent+' 分';
  const line=h=>{
    const pick=i=>(h.auto[i]?'代出 ':'')+h.pair[i];
    const result=h.winner===null?(ended && h===s.history[6]?'熄灭':'平签'):(h.winner===me?us:other)+'得 '+h.value+' 分';
    return us+' '+pick(me)+' · '+other+' '+pick(them)+'　'+result;
  };
  const last=ended?(s.reason==='void'?'双方连续代出 · 流局':(s.reason==='timeout'?'连续代出 · ':'')+
    (s.winner===null?'和局':(s.winner===me?us:other)+'胜')):s.history.length?line(s.history.at(-1)):'各挑一张，大的得灯。1 遇 7 反胜。';
  if ($('last').textContent!==last) $('last').textContent=last;
  $('tip').textContent=ended?'本局揭签记录':net?net.transport+' · '+(watch?'观战':net.view.names[me])+' · 点房号发送短语':
    s.history.length?'同签滚灯 · 连续两轮代出判负':'选签起计 15 秒 · 同签滚灯';
  $('record').replaceChildren(...(ended?s.history:[]).map((h,i)=>{
    const p=document.createElement('p');
    p.textContent=(i+1)+'　'+line(h);
    return p;
  }));
  if (ended) $('time').textContent=s.scores[me]+' ∶ '+s.scores[them];
  hand(s);
  tick();
}
for (const card of cards) {
  const b=document.createElement('button');
  b.textContent=card;
  b.onclick=()=>{
    if (!open(state())) return;
    if (!net && local.deadlineAt===Infinity) local={...local,deadlineAt:Date.now()+15000};
    selected=card;
    hand(state());
  };
  $('hand').append(b);
}
$('seal').onclick=()=>{
  const s=state();
  if (s.phase==='ended') return net?net.act('rematch'):solo();
  if (!selected || !open(s)) return;
  const args={roundId:s.roundId,card:selected};
  if (net) net.act('seal',args);
  else {
    const at=Date.now();
    advance(at>=s.deadlineAt?resolve(local,at):seal(local,0,args,at));
  }
};
$('level').onclick=()=>{
  level=level==='standard'?'easy':'standard';
  $('level').textContent=level==='standard'?'切换入门':'切换标准';
  solo();
};
$('guide').onclick=()=>$('rules').showModal();
$('room').onclick=()=>$('invite').showModal();
$('solo').onclick=()=>{ if (mode!=='solo') solo(); };
$('online').onclick=()=>net?$('invite').showModal():lobby();
$('leave').onclick=()=>{ stop(); history.replaceState(null,'',location.pathname); lobby(); };
$('invite').onclose=()=>{ if (net?.view?.s.phase==='waiting') $('leave').click(); };
$('copy').onclick=async()=>{
  if (await copyInvite(net,$('fallback'))) $('copy').textContent='已复制';
  setTimeout(()=>$('copy').textContent='复制邀请',1800);
};
$('poster').onclick=()=>{
  const a=$('download');
  a.href=a.firstElementChild.src=poster(net);
  a.hidden=false;
};
for (const [id,text] of Object.entries(phrases)) {
  const b=document.createElement('button');
  b.textContent=text;
  b.onclick=()=>{ $('invite').close(); net.act('emote',{id}); };
  document.querySelector('.quick').append(b);
}
function lobby() {
  stop();
  show('lobby');
  $('entry').hidden=true;
  $('info').textContent='双方入座即开局。房间等候 10 分钟。';
  const row=activeRooms().find(r=>r.game==='lantern');
  $('resume').hidden=!row;
  if (row) resume(row);
}
function resume(row) {
  $('resume').hidden=false;
  $('resume').textContent='回到房间 '+row.code;
  $('resume').onclick=()=>enter('resume',row);
}
async function lookup(code,epoch) {
  $('entry').hidden=$('resume').hidden=true;
  $('info').textContent='查找中…';
  try {
    info=await preview('lantern',code,epoch);
    $('info').textContent='房号 '+code+(info.humans===2?' · 已满座':' · 入座即开始');
    $('join').hidden=info.humans===2;
    $('entry').hidden=false;
    const row=activeRooms().find(r=>r.game==='lantern' && r.epoch===info.epoch);
    if (row) { resume(row); if (row.seat>=0) $('join').hidden=true; }
  } catch(e) { $('info').textContent=errors[e.message]||'未找到房间，请重试'; }
}
async function enter(action,data=info) {
  if (net) return;
  const client=net=new NetRoom('lantern',render,notice);
  try { await client.enter(action,data); }
  catch (e) {
    if (client!==net) return;
    stop();
    $('info').textContent=errors[e.message]||'连接失败，请重试';
  }
}
$('create').onclick=()=>enter('create',{});
$('join').onclick=()=>enter('join');
$('watch').onclick=()=>enter('watch');
$('lookup').onsubmit=e=>{e.preventDefault(); lookup(e.target.elements[0].value.trim().toUpperCase());};
const params=new URLSearchParams(location.search);
if (params.has('room')) { lobby(); lookup(params.get('room'),params.get('e')); }
else solo();
setInterval(tick,100);
