const MODES = {
  basic: {
    label: '初版',
    allowFractions: false,
    rules: '每次选两张牌，合成一张。当前为初版（纯整数运算，仅允许整除、不出现分数），让最后一张牌等于 24。',
    puzzles: [
      [1, 2, 3, 4], [2, 2, 6, 6], [2, 3, 4, 5], [2, 5, 5, 9],
      [3, 4, 6, 8], [1, 2, 7, 8], [2, 2, 3, 9], [2, 3, 5, 7],
      [3, 5, 7, 9], [4, 5, 6, 7], [1, 3, 7, 9], [2, 4, 6, 8],
      [3, 3, 6, 6], [3, 4, 4, 8], [4, 4, 8, 8], [1, 2, 6, 9],
      [2, 3, 6, 9], [2, 4, 7, 8], [3, 5, 6, 8], [1, 4, 6, 8],
      [3, 6, 6, 9], [4, 6, 6, 8], [1, 2, 4, 8], [2, 3, 4, 6]
    ]
  },
  advanced: {
    label: '进阶版',
    allowFractions: true,
    rules: '每次选两张牌，合成一张。当前为进阶版（允许分数运算，含经典高难题），让最后一张牌等于 24。',
    puzzles: [
      [1, 3, 4, 6], [3, 3, 8, 8], [1, 5, 5, 5], [4, 4, 7, 7],
      [1, 6, 6, 8], [1, 4, 5, 6], [3, 3, 7, 7], [2, 2, 6, 6],
      [1, 2, 3, 4], [2, 3, 4, 5], [2, 5, 5, 9], [3, 4, 6, 8],
      [1, 2, 7, 8], [2, 2, 3, 9], [2, 3, 5, 7], [3, 5, 7, 9],
      [4, 5, 6, 7], [1, 3, 7, 9]
    ]
  }
};

const symbols = { '+': '+', '-': '−', '*': '×', '/': '÷' };


function simplify(numerator, denominator) {
  let a = Math.abs(numerator);
  let b = Math.abs(denominator);
  while (b) [a, b] = [b, a % b];
  const divisor = denominator < 0 ? -a : a;
  return [numerator / divisor, denominator / divisor];
}

function calculate([a, b], op, [c, d], allowFractions) {
  switch (op) {
    case '+': return simplify(a * d + b * c, b * d);
    case '-': return simplify(a * d - b * c, b * d);
    case '*': return simplify(a * c, b * d);
    case '/': {
      if (c === 0) return null;
      const result = simplify(a * d, b * c);
      if (!allowFractions && result[1] !== 1) return null;
      return result;
    }
  }
}

const display = ([n, d]) => d === 1 ? String(n) : n + '/' + d;
const equals24 = ([n, d]) => n === 24 * d;
const stepText = (left, op, right) => display(left) + ' ' + symbols[op] + ' ' + display(right);

function solve(cards, allowFractions, firstStep = '', path=[]) {
  if (cards.length === 1) {
    return equals24(cards[0].value) ? { path, firstStep, expression: cards[0].expression } : null;
  }
  for (const [i, left] of cards.entries()) {
    for (const [j, right] of cards.entries()) {
      if (i === j) continue;
      const rest = cards.filter((_, index) => index !== i && index !== j);
      for (const op of Object.keys(symbols)) {
        const value = calculate(left.value, op, right.value, allowFractions);
        if (!value) continue;
        const expression = '(' + left.expression + symbols[op] + right.expression + ')';
        const solution = solve(
          [...rest, { value, expression, id:8-cards.length }],
          allowFractions,
          firstStep || stepText(left.value, op, right.value),
          [...path,pack(left.id,op,right.id)]
        );
        if (solution) return solution;
      }
    }
  }
  return null;
}

import {encode,decode} from './duel.js';
export {MODES,display,equals24,solve,stepText,calculate};

// Version 1 fixes the two banks above, the shuffle and the four operation codes.
export function deal(mode,seed) {
  if (!['basic','advanced'].includes(mode) || !Number.isInteger(seed) || seed<0 || seed>0xffffffff) throw Error('题库错误');
  function shuffled(list) {
    const copy=[...list];
    for (let i=copy.length-1;i>0;i--) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const j=Math.floor((i+1)*seed/2**32);
      [copy[i],copy[j]]=[copy[j],copy[i]];
    }
    return copy;
  }
  const bank=MODES[mode].puzzles;
  return shuffled(bank.map((_,id)=>id)).slice(0,5).map(id=>({id,numbers:shuffled(bank[id])}));
}
export const hand=numbers=>numbers.map((n,id)=>({id,value:[n,1],expression:String(n)}));
const ops=['+','-','*','/'];
export function pack(a,op,b) {
  if (!ops.includes(op) || ![a,b].every(n=>Number.isInteger(n) && n>=0 && n<6)) throw Error('无效算式');
  return (a<<5)|(b<<2)|ops.indexOf(op);
}
export function merge(cards,move,mode) {
  if (!Number.isInteger(move) || move<0 || move>255) throw Error('无效步骤');
  const a=cards.find(c=>c.id===(move>>5)), b=cards.find(c=>c.id===((move>>2)&7));
  if (!a || !b || a===b) throw Error('无效数字牌');
  const op=ops[move&3], value=calculate(a.value,op,b.value,MODES[mode].allowFractions);
  if (!value) throw Error('运算不合法');
  const next=cards.filter(c=>c!==a && c!==b);
  next.splice(Math.min(cards.indexOf(a),cards.indexOf(b)),0,{
    id:8-cards.length,value,expression:'('+a.expression+symbols[op]+b.expression+')'
  });
  return {cards:next,label:stepText(a.value,op,b.value)+' = '+display(value)};
}
export function replay(numbers,path,mode) {
  if (path.length!==3) throw Error('需要三步');
  let cards=hand(numbers);
  const labels=path.map(move=>{
    const next=merge(cards,move,mode);
    cards=next.cards;
    return next.label;
  });
  if (cards.length!==1 || !equals24(cards[0].value)) throw Error('未得到 24');
  return labels;
}
export function encode24({mode,seed,ms,away,paths}) {
  if (!Number.isInteger(ms) || ms<1 || ms>0xffffffff || typeof away!=='boolean' || paths.length!==5) throw Error('战书错误');
  const bytes=new Uint8Array(24), fields=new DataView(bytes.buffer);
  bytes[0]=0x10+(mode==='advanced'?2:0)+Number(away);
  fields.setUint32(1,seed);
  fields.setUint32(5,ms);
  deal(mode,seed).forEach(({numbers},i)=>{
    replay(numbers,paths[i],mode);
    bytes.set(paths[i],9+3*i);
  });
  return encode(bytes);
}
export function decode24(token) {
  const bytes=decode(token,24), fields=new DataView(bytes.buffer);
  const mode=bytes[0]&2?'advanced':'basic', away=!!(bytes[0]&1);
  const seed=fields.getUint32(1), ms=fields.getUint32(5);
  const paths=Array.from({length:5},(_,i)=>[...bytes.slice(9+3*i,12+3*i)]);
  const result={mode,away,seed,ms,paths};
  if (encode24(result)!==token) throw Error('版本不支持');
  return {...result,steps:deal(mode,seed).map(({numbers},i)=>replay(numbers,paths[i],mode))};
}
