import assert from 'node:assert/strict';
import {flight,step,legal,landing} from './public/assets/games/ludo-rules.js';
import {choose} from './public/assets/games/ludo-ai.js';
import * as rules from './rooms/rules/ludo.js';

for (let i=0;i<4;i++) {
  const s=flight(4);
  s.current=i;
  for (const [from,dice,to] of [[0,6,10],[8,1,0],[10,2,16],[58,4,56],[58,1,59]]) {
    s.planes[i]=[from,59,59,59];
    assert.equal(step(s,'roll',dice).planes[i][0],to);
    assert.equal(s.planes[i][0],from);
  }
}
const s=flight(2);
s.planes=[[12,0,0,0],[39,39,0,0]];
const kicked=step(s,'roll',1);
assert.deepEqual(kicked.planes,[[13,0,0,0],[0,0,0,0]]);
assert.equal(kicked.current,0);
assert.throws(()=>step(kicked,'move',0));
assert.throws(()=>step(s,'roll','6'));
assert.deepEqual(step({...s,sixStreak:2},'roll',6).planes,s.planes);
assert.equal(step({...s,sixStreak:2},'roll',6).current,1);
s.planes[0]=[53,59,59,59];
assert.equal(step(s,'roll',6).winner,0);
s.planes[0]=[8,58,0,59];
assert.equal(choose(step(s,'roll',1)),1);
assert.equal(landing(s,0,1).special,'bomb');
assert.throws(()=>rules.reduce(s,1,'roll',{},0,()=>6));
assert.throws(()=>rules.reduce(s,0,'start',{},0,()=>6));
for (let n=2;n<=4;n++) {
  for(let seed=1;seed<=1000;seed++) {
    let t=flight(n), rng=seed;
    for (let k=0;k<5000 && t.phase==='playing';k++) {
      rng=(Math.imul(rng,1664525)+1013904223)>>>0;
      if (t.turnStage==='choose') {
        assert.deepEqual(t.movable,legal(t.planes[t.current],t.dice));
        assert(t.movable.length>1);
        t=step(t,'move',choose(t));
      } else t=step(t,'roll',1+Math.floor(rng*6/4294967296));
      assert(t.planes.every(row=>row.every(p=>p>=0 && p<=59)));
    }
    assert.equal(t.phase,'ended',String(seed));
    assert(t.planes[t.winner].every(p=>p===59));
  }
}
console.log('Ludo rules passed · 3000 seeded games');
