import {flight,step,teams} from '../../public/assets/games/ludo-rules.js';
import {choose} from '../../public/assets/games/ludo-ai.js';

export const capacity=4;
export const names=s=>teams.slice(0,s.planes?.length || s.humans);
export const waiting=()=>({phase:'waiting',match:1,humans:1,turnId:0});
export const join=s=>({...s,humans:s.humans+1});

function advance(s,now,die) {
  // Bound CPU, effect backlog and writes even when all seats are automated.
  for (let n=0;n<6 && s.phase==='playing' && s.auto[s.current];n++) {
    s=s.turnStage==='roll' ? step(s,'roll',die()) : step(s,'move',choose(s));
  }
  const ms=s.auto[s.current] ? 3000 : s.turnStage==='roll' ? 20000 : 12000;
  return {...s,deadlineAt:now+ms};
}

export function reduce(s,seat,op,args,now,die) {
  if (op==='start' && seat===0 && s.phase==='waiting' && s.humans>=2) {
    return advance(flight(s.humans,args.fill===true?4:s.humans),now,die);
  }
  if (s.phase!=='playing') throw Error('PHASE');
  if (op==='setAuto' && typeof args.enabled==='boolean' && s.auto[seat]!==args.enabled) {
    const auto=s.auto.slice();
    auto[seat]=args.enabled;
    const t={...s,auto};
    return seat===s.current ? advance({...t,turnId:t.turnId+1},now,die) : t;
  }
  if (seat!==s.current || s.auto[seat]) throw Error('TURN');
  return advance(step(s,op,op==='roll'?die():args.plane),now,die);
}
export function due(s,now,die) {
  const auto=s.auto.slice();
  auto[s.current]=true;
  return advance({...s,auto},now,die);
}
export const rematch=(s,now,die)=>advance(flight(s.humans,s.planes.length,s.match+1),now,die);
