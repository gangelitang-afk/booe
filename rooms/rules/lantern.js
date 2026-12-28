import {lamps,shuffle,start,seal,resolve} from '../../public/assets/games/lantern-rules.js';
export {project} from '../../public/assets/games/lantern-rules.js';

export const capacity = 2;
export const names = () => ['甲席','乙席'];
export const waiting = () => ({phase:'waiting',match:1,turnId:0});
export const join = (s,now,random) => start(shuffle(lamps,random),now);
export const rematch = (s,now,random) => start(shuffle(lamps,random),now,s.match+1);
export const due = resolve;
export function reduce(s,seat,op,args,now) {
  if (op!=='seal') throw Error('ILLEGAL_MOVE');
  return seal(s,seat,args,now);
}
