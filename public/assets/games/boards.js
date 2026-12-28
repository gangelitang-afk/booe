import {cell} from './ludo-rules.js';

const range=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const circle=(x,y,r,fill,extra='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const point=i=>40+i*40;
const stone=(x,y,color)=>circle(point(x),point(y),18,`url(#stone${color})`,'filter="url(#shade)"');

function wood() {
  return `<svg viewBox="0 0 640 640" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="wood" x2="1" y2=".55"><stop stop-color="var(--wood)"/><stop offset=".5" stop-color="var(--wood)"/><stop offset="1" stop-color="var(--grain)"/></linearGradient>
    <radialGradient id="stone1" cx=".34" cy=".22" r=".8"><stop stop-color="#79767a"/><stop offset=".5" stop-color="#252329"/><stop offset=".9" stop-color="#0a0910"/><stop offset="1" stop-color="#393438"/></radialGradient>
    <radialGradient id="stone2" cx=".34" cy=".22" r=".8"><stop stop-color="#fff"/><stop offset=".6" stop-color="#fffbef"/><stop offset="1" stop-color="#b8b0a0"/></radialGradient>
    <filter id="shade" x="-30%" y="-30%" width="170%" height="180%"><feDropShadow dx="1" dy="3" stdDeviation="2" flood-opacity=".5"/></filter>
    <filter id="fiber"><feTurbulence type="fractalNoise" baseFrequency=".008 .39" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
    <clipPath id="edge"><rect x="7" y="5" width="626" height="620" rx="26"/></clipPath>
  </defs>
  <rect x="6" y="4" width="628" height="624" rx="26" fill="url(#wood)" stroke="#fff3" stroke-width="3"/>
  <g clip-path="url(#edge)"><rect width="640" height="640" filter="url(#fiber)" opacity=".39" style="mix-blend-mode:overlay"/></g>
  <g stroke="var(--line)" fill="none">
    <rect x="40" y="40" width="560" height="560" stroke-width="2.5"/>
    ${range(13,i=>`<path d="M40 ${point(i+1)}h560 M${point(i+1)} 40v560" stroke-width="1.35"/>`)}
  </g>
  ${[[3,3],[3,11],[7,7],[11,3],[11,11]].map(([i,j])=>circle(point(i),point(j),5,'var(--line)')).join('')}
  <g fill="var(--line)" font-size="14" font-family="Arial" text-anchor="middle">
    ${range(15,i=>`<text x="${point(i)}" y="24">${String.fromCharCode(65+i)}</text><text x="22" y="${point(i)+5}">${15-i}</text>`)}
  </g><g id="stones"></g><g id="aim"></g></svg>`;
}

export function fiveBoard(el,place) {
  el.innerHTML=wood();
  const aim=el.querySelector('#aim');
  let cursor, state, enabled;
  function preview(p) {
    cursor=p;
    if (!p || !enabled || state.board[p.y][p.x]) { aim.innerHTML=''; return; }
    aim.innerHTML=`<g opacity=".62">${stone(p.x,p.y,state.current===state.black?1:2)}</g>
      <path transform="translate(${point(p.x)} ${point(p.y)})" d="M-22 -12v-10h10 M12 -22h10v10 M22 12v10h-10 M-12 22h-10v-10" stroke="#df4221" stroke-width="4" fill="none"/>`;
  }
  function hit(e) {
    const r=el.getBoundingClientRect();
    const x=Math.round((e.clientX-r.left)*16/r.width)-1;
    const y=Math.round((e.clientY-r.top)*16/r.height)-1;
    return x>=0 && x<15 && y>=0 && y<15 ? {x,y} : null;
  }
  el.onpointermove=e=>preview(hit(e));
  el.onpointerdown=e=>{ el.setPointerCapture(e.pointerId); preview(hit(e)); };
  el.onpointerleave=el.onpointercancel=()=>preview(null);
  el.onpointerup=e=>{
    const p=hit(e);
    preview(null);
    if (e.isPrimary && e.button===0 && p && enabled && !state.board[p.y][p.x]) place(p);
  };
  el.onkeydown=e=>{
    if (!enabled) return;
    const {x,y}=cursor || {x:7,y:7};
    if (e.key==='Enter' && !state.board[y][x]) return place({x,y});
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    preview({x:(15+x+(e.key==='ArrowRight')-(e.key==='ArrowLeft'))%15,
      y:(15+y+(e.key==='ArrowDown')-(e.key==='ArrowUp'))%15});
  };
  return (s,can)=>{
    enabled=can;
    if (state===s) return;
    state=s;
    preview(null);
    let svg=s.moves.map(({x,y})=>stone(x,y,s.board[y][x])).join('');
    const last=s.moves.at(-1);
    if (last) svg+=circle(point(last.x),point(last.y),5,'#ef5031','stroke="#ffefd4"');
    if (s.line) svg+=`<polyline points="${s.line.map(([x,y])=>point(x)+','+point(y)).join(' ')}" stroke="#e94123" stroke-width="6" fill="none" stroke-linecap="round"/>`;
    el.querySelector('#stones').innerHTML=svg;
  };
}

export const colors=['#d44a3b','#df9517','#3678cd','#249679'];
const quadrants=[3,1,2,0];
const track=[[1,6],[2,6],[3,6],[4,6],[5,6],[6,5],[6,4],[6,3],[6,2],[6,1],[6,0],[7,0],[8,0]];
const jet='M0 -17Q4 -16 4 -6L16 3V7L4 3L3 11L8 15V17L0 15L-8 17V15L-3 11L-4 3L-16 7V3L-4 -6Q-4 -16 0 -17Z';
const center=n=>40+n*40;
function rotate(x,y,q) {
  for (let n=0;n<q;n++) [x,y]=[14-y,x];
  return [center(x),center(y)];
}
function position(i,j,p) {
  const q=quadrants.indexOf(i);
  if (p===0) return rotate(1.35+j%2*2.3,1.35+Math.floor(j/2)*2.3,q);
  if (p>=53) return rotate(p-52,7,q);
  const a=cell(i,p);
  return rotate(...track[a%13],Math.floor(a/13));
}
function airport() {
  return `<svg viewBox="0 0 640 640" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="sky" x2=".7" y2="1"><stop stop-color="#f9f5e8"/><stop offset="1" stop-color="#e2dbc9"/></linearGradient>
    <filter id="lift" x="-30%" y="-30%" width="160%" height="175%"><feDropShadow dx="1" dy="4" stdDeviation="2.5" flood-opacity=".36"/></filter>
    <path id="jet" d="${jet}"/>
  </defs>
  <rect x="2" y="3" width="636" height="634" rx="34" fill="#978674"/>
  <rect x="3" y="1" width="634" height="629" rx="34" fill="url(#sky)" stroke="#fffc" stroke-width="3"/>
  ${range(4,q=>{
    const i=quadrants[q], color=colors[i];
    return `<g transform="rotate(${q*90} 320 320)" fill="${color}">
      <rect x="20" y="20" width="237" height="237" rx="23"/>
      <path d="M36 56Q36 36 56 36H222Q242 36 242 56V222Q242 242 222 242H56Q36 242 36 222Z" stroke="#fff9" stroke-width="2" stroke-dasharray="9 7" fill="none"/>
      <path d="M44 213L213 44M68 237L237 68" opacity=".16" stroke="white" stroke-width="16"/>
      ${range(4,j=>circle(94+j%2*92,94+Math.floor(j/2)*92,39,'#ffffffe5'))}
      ${range(13,j=>{
        const [x,y]=track[j];
        const mark={0:'➜',5:'⇈',8:'●',11:'★'}[j];
        return `<g transform="translate(${center(x)} ${center(y)})">
          <rect x="-19" y="-19" width="38" height="38" rx="8" fill="${mark?color:'#fffefa'}"/>
          ${mark?`<text font-family="Segoe UI Symbol,sans-serif" y="9" text-anchor="middle" font-size="26" fill="white">${mark}</text>`:circle(0,0,5,color,'opacity=".75"')}
          ${j===8?'<path d="M2 -6q1 -8 10 -7" stroke="white" fill="none" stroke-width="3"/>':''}
        </g>`;
      })}
      ${range(6,j=>`<rect x="${61+40*j}" y="301" rx="7" width="38" height="38" opacity="${.4+j*.09}"/>
        <path d="M${76+40*j} 312l8 8 -8 8" stroke="white" stroke-width="4" fill="none"/>`)}
      <path d="M260 260L320 320 260 380Z"/>
    </g>`;
  })}
  ${circle(320,320,29,'#fff9ec')}<path fill="#403b38" d="M320 298l5 17 17 5-17 5-5 17-5-17-17-5 17-5Z"/>
  <g id="air"></g></svg>`;
}

export function flightBoard(el,move) {
  el.innerHTML=airport();
  const air=el.querySelector('#air');
  let size=0;
  air.onclick=e=>{
    const target=e.target.closest('[data-legal]');
    if (target) move(+target.dataset.legal);
  };
  return (planes,seat,choices=[])=>{
    if (size!==planes.length) {
      size=planes.length;
      air.innerHTML=range(size,i=>range(4,j=>`<g class="fly" id="p${i}${j}">
        <g filter="url(#lift)">${circle(0,0,22,colors[i],'stroke="white" stroke-width="3"')}
        <use href="#jet" transform="rotate(35)" fill="white"/></g></g>`));
    }
    planes.forEach((row,i)=>row.forEach((p,j)=>{
      const node=el.querySelector('#p'+i+j);
      const [x,y]=position(i,j,p);
      const stack=p?row.slice(0,j).filter(n=>n===p).length:0;
      node.style.transform=`translate(${x+stack*6}px,${y-stack*6}px)`;
      node.style.display=p===59?'none':'';
      const legal=i===seat && choices.includes(j);
      if (legal) node.dataset.legal=j;
      else delete node.dataset.legal;
      if (p || legal) {
        node.innerHTML=`${circle(0,0,20,colors[i],`stroke="${legal?'#fff09b':'white'}" stroke-width="4"`)}
          <text y="8" font-size="24" fill="white" font-weight="bold" text-anchor="middle">${j+1}</text>`;
        node.dataset.number='1';
      } else if (node.dataset.number) {
        node.innerHTML=`<g filter="url(#lift)">${circle(0,0,22,colors[i],'stroke="white" stroke-width="3"')}<use href="#jet" transform="rotate(35)" fill="white"/></g>`;
        delete node.dataset.number;
      }
    }));
  };
}
