export const lamps = [1,1,2,2,3,3,4];
export const cards = [1,2,3,4,5,6,7];

export function shuffle(values, random) {
  const a = [...values];
  for (let i=a.length-1; i>0; i--) {
    const j = Math.floor(random()*(i+1));
    [a[i],a[j]] = [a[j],a[i]];
  }
  return a;
}

export function compare(a,b) {
  return Math.abs(a-b)===6 ? Math.sign(b-a) : Math.sign(a-b);
}

export function start(order, now, match=1) {
  return {phase:'playing', match, turnId:1, roundId:1, lamps:[...order],
    hands:[[...cards],[...cards]], scores:[0,0], carry:0, extinguished:0,
    misses:[0,0], history:[], sealed:[null,null], opensAt:now, deadlineAt:now+15000};
}

// The first seal changes only the private lock. A hand is never pruned early.
export function seal(s, seat, {roundId,card}, now) {
  if (s.phase!=='playing' || roundId!==s.roundId || now<s.opensAt || now>=s.deadlineAt ||
      s.sealed[seat]!==null || !s.hands[seat].includes(card)) throw Error('ILLEGAL_MOVE');
  const sealed = [...s.sealed];
  sealed[seat] = card;
  const next = {...s,sealed};
  return sealed.includes(null) ? next : resolve(next,now);
}

function reveal(s, last=false) {
  const auto = s.sealed.map(card=>!last && card===null);
  const pair = s.hands.map((hand,i)=>s.sealed[i]??hand[0]);
  const hands = s.hands.map((hand,i)=>hand.filter(v=>v!==pair[i]));
  const misses = auto.map((miss,i)=>last?s.misses[i]:miss?s.misses[i]+1:0);
  const result = compare(...pair);
  const winner = result===0 ? null : result>0 ? 0 : 1;
  const value = s.carry+s.lamps[s.history.length];
  const scores = [...s.scores];
  if (winner!==null) scores[winner]+=value;
  const history = [...s.history,{pair,auto,value,winner}];
  const carry = winner===null ? value : 0;
  return {...s,history,hands,misses,scores,sealed:[null,null],
    carry:last?0:carry,extinguished:last?carry:0};
}

export function resolve(state, now) {
  if (state.phase!=='playing' || (state.sealed.includes(null) && now<state.deadlineAt)) return state;
  let s = reveal(state);
  if (s.roundId===6) {
    s = reveal(s,true);
    const [a,b] = s.scores;
    return {...s,roundId:7,turnId:7,phase:'ended',deadlineAt:null,
      winner:a===b?null:a>b?0:1,reason:'score'};
  }
  if (s.misses.some(n=>n>=2)) {
    const both = s.misses.every(n=>n>=2);
    return {...s,phase:'ended',deadlineAt:null,winner:both?null:s.misses[0]>=2?1:0,
      reason:both?'void':'timeout'};
  }
  return {...s,roundId:s.roundId+1,turnId:s.turnId+1,opensAt:now+1000,deadlineAt:now+16000};
}

export function project(s, viewer) {
  const {phase,match,turnId,roundId,lamps,scores,hands,carry,extinguished,
    history,misses,opensAt,deadlineAt,winner,reason} = s;
  const view = {phase,match,turnId,roundId,lamps,scores,hands,carry,extinguished,
    history,misses,opensAt,deadlineAt,winner,reason};
  if (viewer===0 || viewer===1) {
    view.mySeal = s.sealed?.[viewer]??null;
    view.privateRev = Number(view.mySeal!==null);
  }
  return view;
}
