import C from '../../gomoku-core.js';
import {flight,step,teams} from './ludo-rules.js';
import {choose} from './ludo-ai.js';
import {fiveBoard,flightBoard,colors} from './boards.js';
import {NetRoom,activeRooms,preview,validCode} from '../v2/net-room.js';
import {copyInvite,poster} from '../v2/room-share.js';

const $=id=>document.getElementById(id);
const game=document.body.dataset.game, five=game==='gomoku';
const labels=['执黑','执白'];
const phrases={nice:'好棋！',wait:'稍等一下',ready:'准备好了',oops:'手滑了',gg:'打得漂亮',again:'再来一局'};
const errors={CODE:'请输入 6 位房号',MISSING:'房间不存在或已到期',EXPIRED:'这份邀请已过期',FULL:'座位已满，可以观战',
  NO_SEAT:'找不到原座凭证，可观战或重新入座',FENCED:'座位已在另一页接管',RATE:'操作太快，请稍后再试',
  STALE_TURN:'棋局已更新，请重新选择',ILLEGAL_MOVE:'当前不能这样操作',UNKNOWN:'未确认操作，请核对棋盘',BUSY:'房间繁忙，请稍后再试'};
let toastTimer;
function toast(text) {
  $('toast').textContent=errors[text] || text;
  $('toast').hidden=false;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').hidden=true,2800);
}
const button=(op,text,disabled=false,cls='')=>`<button data-do="${op}" class="${cls}" ${disabled?'disabled':''}>${text}</button>`;
const row=(...parts)=>'<div class="row">'+parts.join('')+'</div>';
const strip=(a,b)=>`<div class="strip"><span>${a}</span><span>${b}</span></div>`;
const pad=n=>String(n).padStart(2,'0');
const clock=deadline=>`<span id="clock" data-time="${deadline}"></span>`;
function tick() {
  const el=$('clock');
  if (!el) return;
  const n=Math.max(0,Math.ceil((+el.dataset.time-(net?.now()??Date.now()))/1000));
  el.textContent=pad(Math.floor(n/60))+':'+pad(n%60);
}
setInterval(tick,500);

let mode=0, local, ai=1, net, warm=false, invite, joining=false, lastPhrase;
let aiTimer, animation, playingFx=false, drawn, seen=0, round, shownDice, fxText='';
const board=five ? fiveBoard($('board'),p=>play('place',p)) : flightBoard($('board'),plane=>play('move',{plane}));
const online=()=>net?.view && !warm;
const state=()=>online()?net.view.s:local;
const mySeat=()=>online()?net.seat:five?(ai===null?local.current:1-ai):0;
const names=()=>online()?net.view.names:five?labels:teams;

function resetEffects() {
  clearTimeout(animation);
  clearTimeout(aiTimer);
  playingFx=false;
  drawn=round=shownDice=null;
  fxText='';
}
function reset() {
  resetEffects();
  if (five) {
    local={phase:'playing',board:C.createBoard(),moves:[],black:0,current:0,match:1};
  } else {
    local=flight(1,4);
    if (mode===1) local.planes=[[14,23,53,0],[11,38,0,59],[19,48,54,0],[6,32,0,59]];
  }
}
function localPlace({x,y}) {
  const s=local;
  if (!C.inBoard(x,y) || s.board[y][x] || s.phase!=='playing') return;
  const seat=s.current;
  s.board[y][x]=seat+1;
  const moves=[...s.moves,{x,y,seat}];
  const line=C.winLine(s.board,x,y);
  local={...s,moves,line,current:1-seat};
  if (line || C.isFull(s.board)) Object.assign(local,{phase:'ended',winner:line?seat:'draw',reason:line?'五子连珠':'满盘'});
}
function localUndo() {
  const count=ai!==null && local.current!==ai?2:1;
  for (const m of local.moves.splice(-count)) local.board[m.y][m.x]=0;
  local={...local,current:local.moves.length%2};
}
function play(op,args={}) {
  const s=state();
  if (!s || playingFx || s.phase!=='playing' || mySeat()!==s.current) return;
  if (online()) return net.act(op,args);
  if (five) localPlace(args);
  else local=step(s,op,op==='roll'?1+Math.floor(Math.random()*6):args.plane);
  render();
}
function scheduleAI() {
  clearTimeout(aiTimer);
  if (online() || !local || local.phase!=='playing' || playingFx) return;
  const s=local;
  if (five?ai!==s.current:!s.auto[s.current]) return;
  aiTimer=setTimeout(()=>{
    if (s!==local || online()) return;
    if (five) localPlace(C.aiMove(s.board,ai+1,2-ai));
    else local=s.turnStage==='roll'?step(s,'roll',1+Math.floor(Math.random()*6)):step(s,'move',choose(s));
    render();
  },five?350:260);
}

// Render queued effects only once. A first snapshot (including a reload) is
// already authoritative and never replays that room's old flights.
function animate(s) {
  if (round!==s.match || !drawn || s.fx[0]?.seq>seen+1) {
    resetEffects();
    round=s.match;
    seen=s.fxSeq;
    drawn=s.planes.map(a=>a.slice());
    shownDice=s.dice;
  }
  if (playingFx) return;
  const fx=s.fx.find(e=>e.seq>seen);
  if (!fx) {
    drawn=s.planes.map(a=>a.slice());
    board(drawn,mySeat(),s.current===mySeat() && !s.auto[s.current]?s.movable:[]);
    return;
  }
  seen=fx.seq;
  playingFx=true;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const forced=fx.rolled && fx.plane!==undefined;
  const batch=s.fxSeq>seen;
  const delay=reduced?40:batch?(fx.plane===undefined?260:670):forced?1600:fx.rolled?520:700;
  shownDice=fx.dice;
  const action=fx.penalty?'三连 6 作废':fx.special==='bomb'?'炸弹回巢':fx.special==='jump'?'跳格 +4':
    fx.special==='meteor'?'流星 +4':fx.kicked?.length?'踢回 '+fx.kicked.length+' 架':fx.to===59?'抵达终点':
    fx.plane!==undefined?(fx.plane+1)+' 号机前进':fx.dice+' 点';
  fxText=teams[fx.seat]+' · '+action;
  board(drawn,-1);
  animation=setTimeout(()=>{
    if (fx.plane!==undefined) {
      drawn[fx.seat][fx.plane]=fx.to;
      for (const [i,j] of fx.kicked) drawn[i][j]=0;
      board(drawn,-1);
    }
    animation=setTimeout(()=>{ playingFx=false; render(); },delay*(forced ? .6 : .95));
  },delay*(forced ? .4 : .05));
}
function records(v) {
  const key='booe:r3:gomoku:results';
  let list=[];
  try {
    list=JSON.parse(localStorage.getItem(key)||'[]');
    if (v?.s.phase==='ended' && net.seat>=0) {
      const id=[v.epoch,v.s.match,net.seat].join('/');
      if (!list.some(item=>item.id===id)) {
        const result=v.s.winner==='draw'?'和':v.s.winner===net.seat?'胜':'负';
        list=[{id,result,side:v.names[net.seat],count:v.s.moves.length},...list].slice(0,20);
        localStorage.setItem(key,JSON.stringify(list));
      }
    }
  } catch { return ''; }
  return list.length ? `<details><summary>近 ${list.length} 局联机战绩 · ${list.filter(a=>a.result==='胜').length} 胜</summary>
    ${list.filter(a=>labels.includes(a.side) && ['胜','负','和'].includes(a.result)).map(a=>strip(a.side+' · '+Number(a.count)+' 手',a.result)).join('')}</details>`:'';
}
function renderFive(s,mine) {
  const me=mySeat(), last=s.moves.at(-1);
  const versus=online()?names():ai===null?labels:ai===1?['我','电脑']:['电脑','我'];
  const black=versus[s.black],white=versus[1-s.black];
  let panel=`<div class="score"><span><i class="stone"></i>${black}</span><small>VS</small><span>${white}<i class="stone white"></i></span></div>`;
  if (s.phase==='playing') {
    const turn=s.current===s.black?'黑':'白';
    panel+=strip(`<h2>${!online() && ai===null || me<0?turn+'棋落子':mine?'请落子 · 执'+turn:online()?'等待对方':'电脑思考中'}</h2>`,
      (online()?clock(s.deadlineAt)+' · ':'')+s.moves.length+' 手');
    if (online() && me>=0) {
      if (s.undo) {
        panel+=s.undo.seat===me?'<p>已提出悔棋，等待答复</p>':
          '<p>对方想撤回上一手</p>'+row(button('agree','同意'),button('decline','拒绝'));
      }
      panel+=row(button('ask',s.used[me]?'已申请过':'申请悔棋',net.busy || last?.seat!==me || s.used[me]),
        button('resign','认负',net.busy));
    } else if (!online()) {
      panel+=row(button('undo','悔棋',!last || ai!==null && s.moves.length===1 && ai===0),button('restart','重新开局'));
    }
  }
  board(s,mine && !net?.busy && s.phase==='playing');
  return panel;
}
function renderFlight(s,mine) {
  animate(s);
  const me=mySeat(), rolling=s.turnStage==='roll';
  const muted=playingFx || !mine || s.auto[me] || net?.busy;
  const turn=playingFx?fxText:mine && !s.auto[me]?(rolling?'轮到你掷骰':s.dice+' 点 · 请选择飞机'):teams[s.current]+'行动中';
  let panel=`<div class="teams">${s.planes.map((a,i)=>`<span class="${s.current===i?'turn':''}" style="--team:${colors[i]}">${teams[i]}${i===me?' · 我':''}<small>${i>=s.humans?'电脑':s.auto[i]?'托管':'到达'} ${a.filter(p=>p===59).length}/4</small></span>`).join('')}</div>`;
  if (s.phase==='playing' || playingFx) {
    panel+=strip(`<h2>${turn}</h2>`,online()?clock(s.deadlineAt):'掷 6 起飞');
    if (!rolling && !playingFx && mine && !s.auto[me]) {
      panel+=`<div class="fleet">${s.planes[me].map((p,i)=>button('fly'+i,(i+1)+' 号机<small>'+(p===0?'停机坪':p===59?'已抵达':p+' 格')+'</small>',muted || !s.movable.includes(i),s.movable.includes(i)?'primary':'')).join('')}</div>`;
    }
    if (rolling || playingFx || !mine) panel+=button('roll',`<span class="die${playingFx?' rolling':''}">${'⚀⚁⚂⚃⚄⚅'[(shownDice||6)-1]}</span> ${muted?(shownDice?shownDice+' 点':'等待掷骰'):'掷骰子'}`,muted,'primary big');
    if (online() && me>=0) panel+=button('auto',s.auto[me]?'接回操控':'交给电脑托管',net.busy);
    if (!online()) panel+=button('restart','重新开局');
  } else board(s.planes,-1);
  return panel;
}
function result(s) {
  const me=mySeat(), winner=s.winner;
  const text=winner==='draw'?'平局':(me<0 || !online() && five && ai===null)?names()[winner]+'获胜':winner===me?'你赢了！':names()[winner]+'获胜';
  let again='';
  if (online() && me>=0) {
    const voted=net.view.votes.includes(me);
    again=button('rematch',voted?'等待对方确认':five?'换色再来一局':'再飞一局',voted || net.busy,'primary');
  } else if (!online()) again=button('restart','再来一局',false,'primary');
  return strip('<h2>'+text+'</h2>',s.reason||'四机抵达')+row(again,'<a href="play.html">回游戏大厅</a>')+
    '<a href="pond.html">去池边看一会儿鱼 →</a>';
}

function render() {
  const v=net?.view;
  if (mode===2 && !v) return;
  if (warm && v.s.phase!=='waiting') {
    warm=false;
    resetEffects();
    toast('朋友已入座，正式开局');
  }
  const s=state(), me=mySeat();
  const waiting=v?.s.phase==='waiting';
  const mine=s.current===me;
  $('lobby').hidden=true;
  $('session').hidden=!v;
  $('session').innerHTML=v ? strip('<strong>'+v.code+'</strong> · '+(v.names[net.seat]||'观战'),net.transport)+
    (waiting?strip(warm?'热身中 · 好友入座自动开局':'等待朋友入座',clock(v.expiresAt)):'')+
    (waiting?row(button('share','复制约战文案',false,'primary'),button('poster','约战海报')):'')+
    (net.stopped?button('reenter','重新进入房间'):''):'';
  let panel='', more='';
  if (waiting && !warm) {
    if (five) {
      board(v.s,false);
      panel='<h2>黑棋已就位</h2><p>发给朋友，等对方坐下执白。</p>'+button('warm','先和电脑热身');
    } else {
      board(flight(v.humans,4).planes.slice(0,v.humans),-1);
      panel='<h2>'+v.humans+' / 4 人已入座</h2><p>'+v.names.join(' · ')+'</p>';
      if (me===0) {
        panel+=button('start','按当前人数起飞',v.humans<2 || net.busy,'primary');
        if (v.humans<4) panel+=button('fill','补电脑至 4 人',v.humans<2 || net.busy);
        if (v.humans<2) panel+='<p>至少再来一位朋友就能出发。</p>';
      } else panel+='<p>等待房主选择人数并开局。</p>';
    }
  } else {
    panel=five?renderFive(s,mine):renderFlight(s,mine);
    if (s.phase==='ended' && !playingFx) panel+=result(s);
    if (!online() && five && ai!==null) {
      more+=row(button('first','我先手',false,ai===1?'choice':''),button('second','我后手',false,ai===0?'choice':''));
    }
    if (!v) more+=five?'<p>按住预览，松手落子。先连五子者胜。</p>':
      '<p>箭头和流星前进 4 格，炸弹回巢。掷出 6 或踢中对手可再掷一次。</p>';
  }
  if (v) {
    if (v.phrase && v.phrase.at!==lastPhrase && net.now()-v.phrase.at<6000) {
      lastPhrase=v.phrase.at;
      toast(v.names[v.phrase.seat]+' · '+phrases[v.phrase.id]);
    }
    if (!waiting) more+=row(button('share','邀朋友观战'),button('poster','分享海报'));
    if (five) more+=strip('观战席 · '+v.spectators+' 人',me<0?'只看不落子':'第 '+v.s.match+' 局');
  }
  $('social').innerHTML=v && net.seat>=0 && !net.stopped ?
    '<div class="quick">'+Object.entries(phrases).map(([id,t])=>button('say-'+id,t,net.busy)).join('')+'</div>':'';
  $('panel').innerHTML=panel;
  $('more').innerHTML=more+(five?records(v):'');
  tick();
  scheduleAI();
}

function lobby(info) {
  invite=info;
  $('lobby').hidden=false;
  for (const id of ['panel','session','social','more']) $(id).innerHTML='';
  let html='';
  const saved=activeRooms().filter(r=>r.game===game && (!info || r.epoch===info.epoch));
  if (info) {
    const canJoin=info.phase==='waiting' && info.humans<(five?2:4);
    html=strip('<strong>'+info.code+'</strong>',canJoin?'等你入座':'可观战')+
      (canJoin?button('join',five?'坐下执白':'入座起飞',false,'primary'):'')+
      button('watch','加入观战')+button('other','其他房间');
  } else {
    html='<h2>约朋友联机</h2><p>开房后复制邀请发给朋友，10 分钟内入座。</p>'+
      button('create','创建房间',false,'primary big')+
      row('<input id="code" maxlength="6" placeholder="6 位房号" aria-label="房号" autocomplete="off">',button('lookup','查找房间'));
  }
  $('lobby').innerHTML=saved.map(r=>button('resume-'+r.slot,'回到 '+r.code+' · '+(r.seat<0?'观战席':'原座'))).join('')+html;
}
let lookupId=0;
async function lookup(code,e) {
  const id=++lookupId;
  try {
    const info=await preview(game,code,e);
    if (id===lookupId && !net) lobby(info);
  } catch(err) { if (id===lookupId) toast(errors[err.message]||'无法读取邀请，请检查房号或网络'); }
}
function switchMode(n) {
  if (joining) return;
  lookupId++;
  if (net) net.stop();
  net=null;
  warm=false;
  mode=n;
  ai=n===1?null:1;
  $('copy').hidden=true;
  document.querySelectorAll('[data-mode]').forEach(el=>el.setAttribute('aria-pressed',Number(el.dataset.mode)===n));
  reset();
  if (mode===2) {
    if (five) board(local,false);
    else board(local.planes,-1);
    lobby();
  } else render();
}
async function enter(op,info) {
  if (joining) return;
  joining=true;
  lookupId++;
  const session=new NetRoom(game,render,toast);
  net=session;
  $('lobby').querySelectorAll('button').forEach(b=>b.disabled=true);
  try { await net.enter(op,info); }
  catch(e) {
    session.stop();
    net=null;
    if (e.error==='FENCED' && info && e.fence) {
      info.fence=e.fence;
      joining=false;
      if (confirm('另一页正在使用这个座位。接管后，另一页将变为只读。')) return enter('resume',info);
    }
    toast(errors[e.message]||'暂时连不上，请稍后再试');
    lobby(invite);
  } finally { joining=false; }
}
$('guide').onclick=()=>$('rules').showModal();
document.addEventListener('click',async e=>{
  const el=e.target.closest('button');
  if (!el || el.disabled) return;
  if (el.dataset.mode!==undefined) {
    const next=Number(el.dataset.mode);
    if (next===mode || joining) return;
    if (net && !net.stopped && !confirm('离开此页后计时继续，可从游戏大厅回到原座。')) return;
    history.replaceState(null,'',location.pathname);
    return switchMode(next);
  }
  const op=el.dataset.do;
  if (!op) return;
  if (op.startsWith('resume-')) {
    const r=activeRooms().find(r=>r.slot===op.slice(7));
    if (r) return enter('resume',r);
  }
  if (op.startsWith('say-')) return net.act('emote',{id:op.slice(4)});
  if (op.startsWith('fly')) return play('move',{plane:Number(op.slice(3))});
  switch(op) {
    case 'lookup': return lookup($('code').value.trim().toUpperCase());
    case 'other': history.replaceState(null,'',location.pathname); return lobby();
    case 'create': return enter('create');
    case 'watch': case 'join': return enter(op,invite);
    case 'reenter': location.reload(); return;
    case 'share': toast(await copyInvite(net,$('copy'))?'邀请已复制，发给微信好友吧':'请长按选中的邀请文案复制'); return;
    case 'poster': {
      const data=poster(net);
      $('print').querySelector('img').src=data;
      $('print').querySelector('a').href=data;
      $('print').showModal();
      return;
    }
    case 'warm': warm=true; ai=1; reset(); break;
    case 'start': case 'fill': return net.act('start',{fill:op==='fill'});
    case 'auto': return net.act('setAuto',{enabled:!state().auto[mySeat()]});
    case 'roll': return play('roll');
    case 'ask': return net.act('undoAsk',{moveId:state().moves.at(-1).moveId});
    case 'agree': case 'decline': return net.act('undoReply',{moveId:state().undo.moveId,accept:op==='agree'});
    case 'resign': if (confirm('确定认负？本局将由对方获胜。')) net.act('resign',{confirm:true}); return;
    case 'rematch': return net.act('rematch');
    case 'undo': localUndo(); break;
    case 'first': case 'second': ai=op==='first'?1:0; reset(); break;
    case 'restart': reset(); break;
  }
  render();
});
const params=new URLSearchParams(location.search);
const code=params.get('room')?.toUpperCase(), epoch=params.get('e');
switchMode(code?2:0);
if (code) {
  if (!validCode(code)) toast('CODE');
  else lookup(code,epoch);
}
