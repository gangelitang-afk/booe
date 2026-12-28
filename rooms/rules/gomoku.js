import C from '../../public/gomoku-core.js';

export const capacity=2;
export const names=s=>s.black===0 ? ['执黑','执白'] : ['执白','执黑'];
export const waiting=()=>({
  phase:'waiting',match:1,turnId:0,black:0,current:0,board:C.createBoard(),
  moves:[],undo:null,used:[false,false],winner:null
});
export const join=(s,now)=>({...s,phase:'playing',turnId:1,deadlineAt:now+180000});
export function rematch(s,now) {
  return join({...waiting(),black:1-s.black,current:1-s.black,match:s.match+1},now);
}
const end=(s,winner,reason)=>({...s,phase:'ended',winner,reason,undo:null});
export function due(s,now) {
  return now>=s.deadlineAt ? end(s,1-s.current,'超时') : {...s,undo:null};
}
export function reduce(s,seat,op,a,now) {
  if (s.phase!=='playing' || ![0,1].includes(seat)) throw Error('PHASE');
  const last=s.moves.at(-1);
  if (op==='resign' && a.confirm===true) return end(s,1-seat,'认负');
  if (op==='undoAsk' && !s.used[seat] && last?.seat===seat && a.moveId===last.moveId) {
    const used=s.used.slice();
    used[seat]=true;
    return {...s,used,undo:{seat,moveId:last.moveId,until:now+15000}};
  }
  const next={...s,turnId:s.turnId+1,deadlineAt:now+180000,undo:null};
  if (op==='undoReply' && s.undo && s.undo.seat!==seat && now<s.undo.until &&
      a.moveId===s.undo.moveId && last.moveId===a.moveId && typeof a.accept==='boolean') {
    if (!a.accept) return {...s,undo:null};
    const board=s.board.map(r=>r.slice());
    board[last.y][last.x]=0;
    return {...next,board,current:last.seat,moves:s.moves.slice(0,-1)};
  }
  const {x,y}=a;
  if (op!=='place' || seat!==s.current || !C.inBoard(x,y) || s.board[y][x]) throw Error('ILLEGAL_MOVE');
  next.board=s.board.map(r=>r.slice());
  next.board[y][x]=seat===s.black?1:2;
  next.moves=[...s.moves,{x,y,seat,moveId:next.turnId}];
  const line=C.winLine(next.board,x,y);
  if (line) return end({...next,line},seat,'五子连珠');
  if (C.isFull(next.board)) return end(next,'draw','满盘');
  return {...next,current:1-seat};
}
