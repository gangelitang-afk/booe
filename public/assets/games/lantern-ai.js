import {compare,shuffle} from './lantern-rules.js';

function rankCard(hand, lights, pot, random) {
  if (random()<0.25) return hand[Math.floor(random()*hand.length)];
  const rank = lights.filter(v=>v<pot).length;
  return hand[Math.min(rank,hand.length-1)];
}

function rollout(s, seat, card, random) {
  const i = s.roundId-1;
  const lights = s.lamps.slice(i);
  const their = s.hands[1-seat];
  const other = random()<0.5 ? their[Math.floor(random()*their.length)]
    : rankCard(their,lights.slice(1),lights[0]+s.carry,random);
  const route = (hand,pick)=>[pick,...shuffle(hand.filter(v=>v!==pick),random)];
  const a = route(s.hands[seat],card), b = route(their,other);
  let diff = s.scores[seat]-s.scores[1-seat], carry = s.carry;
  for (let j=0;j<lights.length;j++) {
    const result = compare(a[j],b[j]);
    carry += lights[j];
    diff += result*carry;
    if (result) carry=0;
  }
  return (1+Math.sign(diff))/2;
}

export function choose(s, seat=1, level='standard', random=Math.random) {
  const hand = s.hands[seat], i = s.roundId-1;
  if (level==='easy') return rankCard(hand,s.lamps.slice(i+1),s.lamps[i]+s.carry,random);
  if (random()<0.1) return hand[Math.floor(random()*hand.length)];
  let best=-1, pick;
  for (const card of hand) {
    let score=0;
    for (let j=0;j<64;j++) score+=rollout(s,seat,card,random);
    if (score>best || (score===best && pick===1 && s.hands[1-seat].includes(7))) {
      best=score;
      pick=card;
    }
  }
  return pick;
}

if (typeof WorkerGlobalScope!=='undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage=({data})=>self.postMessage({id:data.id,card:choose(data.view)});
}
