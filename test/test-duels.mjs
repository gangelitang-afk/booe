import assert from 'node:assert/strict';
import {MODES,solve,hand,deal,encode24,decode24,replay,pack,merge} from '../public/assets/games/twenty-rules.js';
import {encode,decode} from '../public/assets/games/duel.js';
import {median,judge,encodeReflex,decodeReflex} from '../public/assets/games/reflex-rules.js';
import {monday,validWeek,weeklyStreams,WeeklyClock} from '../public/assets/office-survivor/core/weekly.js';
import {OfficeSurvivorEngine} from '../public/assets/office-survivor/core/engine.js';

for (const [mode,count] of [['basic',24],['advanced',18]]) {
  const {puzzles,allowFractions}=MODES[mode];
  assert.equal(puzzles.length,count);
  const answer=numbers=>solve(hand(numbers),allowFractions).path;
  for (const numbers of puzzles) assert.equal(replay(numbers,answer(numbers),mode).length,3);
  for (const seed of [0,17,20261228,0xffffffff]) {
    const set=deal(mode,seed);
    assert.equal(new Set(set.map(p=>p.id)).size,5);
    assert.deepEqual(deal(mode,seed),set);
    const paths=set.map(p=>answer(p.numbers));
    const token=encode24({mode,seed,paths,away:true,ms:43210});
    assert(Buffer.byteLength('https://booe.xyz/twenty-four?duel='+token)<=106);
    const {steps,...decoded}=decode24(token);
    assert.deepEqual(decoded,{mode,seed,paths,away:true,ms:43210});
    assert.equal(steps.flat().length,15);
    for (const bad of [token+'=',token.slice(1),'x'.repeat(513),'{}',null,token.slice(0,2)+'!']) assert.throws(()=>decode24(bad));
    for(let i=0;i<token.length;i++) assert.throws(()=>decode24(token.slice(0,i)+(token[i]==='x'?'a':'x')+token.slice(i+1)));
    const data=decode(token,24);
    data[9]=pack(0,'+',0);
    assert.throws(()=>decode24(encode(data)));
  }
  console.log('✓',mode,count,'solutions, deterministic deals, compact checked replays');
}
assert.throws(()=>replay([2,2,6,6],[pack(0,'+',1),pack(0,'*',2),pack(3,'+',5)],'basic'));
assert.throws(()=>merge(hand([1,2,3,4]),pack(0,'/',1),'basic'));
assert.throws(()=>merge(hand([1,0,3,4]),pack(0,'/',1),'advanced'));
assert.throws(()=>replay([1,2,3,4],[pack(0,'+',1),pack(2,'+',3),pack(4,'+',5)],'basic'));
const times=[204,2,233,259,1987];
assert.equal(median(times),233);
assert.throws(()=>median([1,2,3,4]));
assert.throws(()=>median([1,2,3,4,Infinity]));
assert.deepEqual(decodeReflex(encodeReflex(times,3)),{times,ms:233,early:3});
assert.throws(()=>decodeReflex('invalid'));
for (const [a,b,w] of [[-1,null,1],[null,-1,0],[-1,-1,null],[0,16,null],[18,0,1],[10,27,0],[40,null,0],[null,31,1]]) {
  assert.equal(judge(a,b),w);
}
console.log('✓ instance validation, median, simultaneous false starts and 16 ms ties');

const epoch=Date.parse('2026-12-27T16:00:00Z');
const week='2026-12-28';
assert.equal(monday(epoch-1),'2026-12-21');
assert.equal(monday(epoch),week);
assert.equal(monday(epoch+7*86400000-1),week);
assert.equal(monday(epoch+7*86400000),'2027-01-04');
for(const bad of ['2026-12-29','2026-02-30','not-a-date',null]) assert(!validWeek(bad));
const a=weeklyStreams(week), b=weeklyStreams(week);
a.visual(); a.boss(); a.perks(); a.combat(); a.reward();
assert.deepEqual(a.wave(3),b.wave(3));
assert.notDeepEqual(a.wave(3),weeklyStreams('2027-01-04').wave(3));

function trace(fps) {
  const engine=new OfficeSurvivorEngine({width:fps*10,height:fps*15});
  engine.start(week);
  assert(Object.isFrozen(engine.tuning));
  const clock=new WeeklyClock(), log=[];
  clock.advance(1,engine);
  assert.equal(engine.state,'paused');
  assert.equal(engine.elapsed,0);
  engine.togglePause();
  engine.setAutoSkill(true);
  const update=engine.update.bind(engine);
  engine.update=dt=>{
    if (fps===120) engine.random('visual');
    if (clock.ticks%15===0 && engine.enemies.length) {
      const urgent=engine.enemies.reduce((a,b)=>a.y>b.y?a:b);
      engine.setLane(urgent.lane);
    }
    update(dt);
    if (clock.ticks%600===0) log.push([engine.elapsed,engine.san,engine.level,engine.kills,engine.waveIndex,
      engine.enemies.map(e=>[e.lane,e.y,e.hp,e.templateKey]),{...engine.perkLevels}]);
  };
  while (clock.ticks<24000 && engine.state==='playing') {
    clock.advance(1/fps,engine);
    if (engine.state==='levelup') engine.chooseUpgrade(engine.pendingChoices[0].id);
  }
  assert(log.length>=3);
  return [...log,clock.ticks,engine.state];
}
const baseline=trace(60);
for (const fps of [30,90,120]) assert.deepEqual(trace(fps),baseline);
console.log('✓ Shanghai Monday, independent wave draws, pause and 30/60/90/120 Hz match every 600 ticks',baseline.slice(-2));
