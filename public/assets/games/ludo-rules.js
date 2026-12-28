// Plane positions are relative to their own runway. Only track collisions use absolute cells.
export const teams = ['红队','黄队','蓝队','绿队'];
export const starts = [39,13,26,0];
export const specials = {6:'jump',9:'bomb',12:'meteor'};
export const cell = (seat,pos) => (starts[seat]+pos-1)%52;

export function flight(humans, total=humans, match=1) {
  if (![2,3,4].includes(total) || humans<1 || humans>total) throw Error('SEATS');
  return {
    match, phase:'playing', current:(match-1)%total, humans, dice:null,
    turnStage:'roll', turnId:1, sixStreak:0, movable:[], winner:null, fx:[], fxSeq:0,
    planes:Array.from({length:total},()=>[0,0,0,0]),
    auto:teams.slice(0,total).map((_,i)=>i>=humans)
  };
}

export function legal(planes,dice) {
  return planes.flatMap((p,i)=>p<59 && (p>0 || dice===6) ? [i] : []);
}

export function landing(s,plane,dice) {
  const seat=s.current, from=s.planes[seat][plane];
  const step=from+dice, special=specials[step] || null;
  const to=special==='bomb' ? 0 : special ? step+4 : step>59 ? 118-step : step;
  const kicked=[];
  if (to && to<=52) s.planes.forEach((ps,i)=>{
    if (i!==seat) ps.forEach((p,j)=>{
      if (p>0 && p<=52 && cell(i,p)===cell(seat,to)) kicked.push([i,j]);
    });
  });
  return {seat,plane,dice,from,to,special,kicked};
}

// A transition consumes its stage immediately, including forced moves.
export function step(s,op,value) {
  if (s.phase!=='playing') throw Error('PHASE');
  const t={...s,turnId:s.turnId+1,movable:[]};
  let fx={seat:s.current,seq:++t.fxSeq,dice:s.dice};
  let plane=value;
  if (op==='roll' && s.turnStage==='roll') {
    if (!Number.isInteger(value) || value<1 || value>6) throw Error('DICE');
    fx.rolled=true;
    fx.dice=t.dice=value;
    t.sixStreak=value===6 ? s.sixStreak+1 : 0;
    fx.penalty=t.sixStreak===3;
    const list=fx.penalty ? [] : legal(s.planes[s.current],value);
    if (list.length>1) {
      t.movable=list;
      t.turnStage='choose';
    }
    plane=list.length===1 ? list[0] : undefined;
  } else if (op!=='move' || s.turnStage!=='choose' || !s.movable.includes(value)) {
    throw Error('ILLEGAL_MOVE');
  }
  let reward=false;
  if (plane!==undefined) {
    fx={...fx,...landing(s,plane,t.dice)};
    t.planes=s.planes.map(row=>row.slice());
    t.planes[t.current][plane]=fx.to;
    for (const [i,j] of fx.kicked) t.planes[i][j]=0;
    if (t.planes[t.current].every(p=>p===59)) {
      t.winner=t.current;
      t.phase=t.turnStage='ended';
    } else reward=t.dice===6 || fx.kicked.length>0;
  }
  if (!t.movable.length && t.phase==='playing') {
    t.turnStage='roll';
    if (!reward) {
      t.current=(t.current+1)%t.planes.length;
      t.sixStreak=0;
    }
  }
  t.fx=[...s.fx.slice(-15),fx];
  return t;
}
