import {median,judge,encodeReflex,decodeReflex} from './reflex-rules.js';
import {share} from './duel.js';

const $=id=>document.getElementById(id);
const pads=[$('north'),$('south')], arena=$('arena');
const bestKey='booe_reaction_best';
const held=new Set();
let mode,phase,ignoreUntil=0,round=0,change,finish,signal,taps,score,times,early,friend,best,attempts=0;
try {
  const n=Number(localStorage.getItem(bestKey));
  if (Number.isFinite(n) && n>0) best=n;
} catch {}
function age(ms) {
  const labels=['超快，试试能否复现','职业电竞级','约 18–25 岁','约 25–35 岁','约 35–45 岁','约 45–55 岁','约 55–65 岁','约 65–75 岁','约 75 岁以上'];
  return labels[[150,200,240,275,310,350,400,460,Infinity].findIndex(n=>ms<n)];
}
function display(title,tip='') {
  arena.dataset.phase=phase;
  pads.forEach((pad,i)=>{
    pad.replaceChildren();
    const add=(tag,text)=>{
      const el=document.createElement(tag);
      el.textContent=text;
      pad.append(el);
    };
    if (mode==='split') add('b',(i?'乙':'甲')+'　'+score[i]+' 分');
    add('strong',title);
    add('span',tip);
  });
}
function cancel() {
  round++;
  clearTimeout(change);
  clearTimeout(finish);
  taps=[null,null];
  phase='idle';
}
function interrupt() {
  held.clear();
  if (phase==='idle' || phase==='over') return;
  cancel();
  display('本轮取消','轻点重新开始');
}
function select(id) {
  cancel();
  mode=id;
  ignoreUntil=0;
  score=[0,0];
  early=0;
  times=[];
  $('share').hidden=true;
  for(const b of document.querySelectorAll('nav button')) b.setAttribute('aria-pressed',String(b.id===mode));
  arena.classList.toggle('split',id==='split');
  pads[0].hidden=id!=='split';
  $('rules').textContent=id==='split'?'面对面各守半屏，先得 3 分胜。抢跑送分，双抢或相差 ≤16 毫秒重来。':
    id==='single'?'等屏幕变红，看到「点！」立刻按下。':'测满五轮取中位数，抢跑另计。'+(friend?'朋友 '+friend.ms+' ms，抢跑 '+friend.early+' 次。':'');
  $('results').textContent=id==='single' && best?'最佳纪录 '+best+' ms':'';
  display(id==='duel'?'第 1 / 5 轮':'轻点开始',id==='split'?'等两边一起变红':'变红时，越快越好');
}
function settle() {
  const winner=judge(...taps);
  const foul=taps.some(t=>t<0);
  const text=winner===null?(foul?'双抢跑':'同时按下'):(winner?'乙':'甲')+(foul?'得分 · 对方抢跑':'得分');
  if (winner!==null) score[winner]++;
  cancel();
  ignoreUntil=performance.now()+350;
  if (score.includes(3)) {
    phase='over';
    display((winner?'乙':'甲')+'获胜','轻点再战');
  } else display(text,'轻点开始下一轮');
}
function begin() {
  if (phase==='over') select(mode);
  cancel();
  phase='waiting';
  const id=round;
  display('等变红…',mode==='duel'?'第 '+(times.length+1)+' / 5 轮':'别抢跑');
  change=setTimeout(()=>{
    if (id!==round) return;
    if (taps.some(t=>t<0)) return settle();
    phase='ready';
    display('点！');
    signal=performance.now();
  },1500+Math.random()*3500);
}
function tap(i,stamp) {
  if (stamp<ignoreUntil) return;
  if (phase==='idle' || phase==='over') return begin();
  if (taps[i]!==null) return;
  const elapsed=phase==='waiting'?-1:stamp-signal;
  taps[i]=elapsed;
  if (mode==='split') {
    if (taps.every(t=>t!==null)) return settle();
    // Let a second false start count up to the actual signal. After it,
    // allow a frame plus dispatch slack; judge compares event timestamps.
    if (phase==='ready') {
      const id=round;
      finish=setTimeout(()=>{ if (id===round) settle(); },42);
    }
    return;
  }
  cancel();
  if (elapsed<0) {
    early++;
    display('抢跑了','轻点重试');
    if (mode==='duel') $('results').textContent='有效 '+times.length+' 轮 · 抢跑 '+early+' 次';
    return;
  }
  const ms=Math.round(elapsed);
  if (mode==='single') {
    attempts++;
    if (ms>0 && (!best || ms<best)) {
      best=ms;
      try { localStorage.setItem(bestKey,String(ms)); } catch {}
    }
    display(ms+' ms','轻点再测');
    $('results').textContent='年龄娱乐参照 · '+age(ms)+'\n已试 '+attempts+' 次 · 最佳 '+(best??'—')+' ms';
    return;
  }
  times.push(ms);
  $('results').textContent=times.join(' / ')+' ms · 抢跑 '+early+' 次';
  if (times.length<5) return display(ms+' ms','轻点开始第 '+(times.length+1)+' 轮');
  phase='over';
  const value=median(times);
  display(value+' ms','五轮中位数 · 轻点重赛');
  if (friend) $('results').textContent+='\n'+(friend.ms===value?'中位数相同':(value<friend.ms?'你':'朋友')+'快 '+Math.abs(value-friend.ms)+' ms');
  share($('share'),'眼明手快 · 五轮战书','中位数 '+value+' ms · 抢跑 '+early+' 次 · 设备有延迟',
    location.origin+'/reflex?duel='+encodeReflex(times,early));
}
pads.forEach((pad,i)=>{
  pad.addEventListener('pointerdown',e=>{
    if (e.button!==0 || held.has(e.pointerId)) return;
    e.preventDefault();
    held.add(e.pointerId);
    tap(i,e.timeStamp);
  });
  pad.addEventListener('keydown',e=>{
    if (e.code==='Space' || e.code==='Enter') {
      e.preventDefault();
      if (!e.repeat) tap(i,e.timeStamp);
    }
  });
});
addEventListener('pointerup',e=>held.delete(e.pointerId));
addEventListener('pointercancel',interrupt);
addEventListener('orientationchange',interrupt);
screen.orientation?.addEventListener('change',interrupt);
document.addEventListener('visibilitychange',()=>{ if (document.hidden) interrupt(); });
for (const b of document.querySelectorAll('nav button')) b.addEventListener('click',()=>select(b.id));
const params=new URLSearchParams(location.search);
if (params.has('duel')) {
  try {
    if (params.getAll('duel').length!==1) throw Error();
    friend=decodeReflex(params.get('duel'));
    select('duel');
  } catch { select('single'); $('results').textContent='无效战书，已回到单人测速。'; }
} else select('single');
