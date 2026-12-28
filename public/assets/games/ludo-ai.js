import {landing} from './ludo-rules.js';

export function choose(s) {
  const score=i=>{
    const {to,from,kicked}=landing(s,i,s.dice);
    if (to===59) return 10000;
    if (!to) return -500-from;
    return kicked.length*120 + (from===0 ? 24 : 0) + (to>52 ? 28 : 0) + to-from + to/8;
  };
  return s.movable.reduce((a,b)=>score(b)>score(a)?b:a);
}
