import {encode,decode} from './duel.js';

export function median(times) {
  if (times.length!==5 || !times.every(t=>Number.isInteger(t) && t>=0 && t<=0xffffffff)) throw Error('需要五次有效成绩');
  return [...times].sort((a,b)=>a-b)[2];
}

// null means no tap. Negative means before the signal.
export function judge(a,b) {
  if (a===null && b===null) return null;
  if (a<0 || b<0) return a<0 && b<0 ? null : a<0 ? 1 : 0;
  if (a===null) return 1;
  if (b===null) return 0;
  return Math.abs(a-b)<=16 ? null : a<b?0:1;
}

export function encodeReflex(times,early) {
  median(times);
  if (!Number.isInteger(early) || early<0 || early>0xffffffff) throw Error('抢跑次数无效');
  const bytes=new Uint8Array(25), view=new DataView(bytes.buffer);
  bytes[0]=0x21;
  [...times,early].forEach((n,i)=>view.setUint32(1+i*4,n));
  return encode(bytes);
}

export function decodeReflex(token) {
  const data=decode(token,25), view=new DataView(data.buffer);
  if (data[0]!==0x21) throw Error('版本不支持');
  const times=Array.from({length:5},(_,i)=>view.getUint32(1+i*4));
  return {times,ms:median(times),early:view.getUint32(21)};
}
