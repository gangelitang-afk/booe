import {link} from './net-room.js';

// QR Model 2, version 5-L, byte mode. One RS block, 108 data and 26 check
// symbols. A fixed version keeps the module pitch integral on the poster.
export function qr(text) {
  const src=new TextEncoder().encode(text);
  if (src.length>106) throw Error('URL_TOO_LONG');
  const bits=[];
  function append(value,n) { while(n) bits.push((value>>--n)&1); }
  append(4,4);
  append(src.length,8);
  src.forEach(b=>append(b,8));
  append(0,4);
  let pad=236;
  while (bits.length<864) { append(pad,8); pad^=253; }
  const mul=(a,b)=>{
    let p=0;
    while (b) {
      if (b&1) p^=a;
      a=(a<<1)^(a&128?0x11d:0);
      b>>=1;
    }
    return p;
  };
  let poly=[1], root=1;
  for (let i=0;i<26;i++) {
    const old=poly;
    poly=[...poly,0];
    old.forEach((a,j)=>poly[j+1]^=mul(a,root));
    root=mul(root,2);
  }
  const ecc=Array(26).fill(0);
  for (let i=0;i<864;i+=8) {
    const lead=bits.slice(i,i+8).reduce((a,b)=>a*2+b)^ecc.shift();
    ecc.push(0);
    for (let j=0;j<26;j++) ecc[j]^=mul(lead,poly[j+1]);
  }
  ecc.forEach(b=>append(b,8));
  const n=37, m=Array.from({length:n},()=>Array(n).fill(null));
  for(let i=0;i<n;i++) m[i][6]=m[6][i]=1-i%2;
  for(const [x,y] of [[3,3],[33,3],[3,33],[30,30]]) {
    const r=x===30?2:4;
    for(let j=-r;j<=r;j++) for(let i=-r;i<=r;i++) {
      if (m[y+j] && x+i>=0 && x+i<n) {
        const d=Math.max(Math.abs(i),Math.abs(j));
        m[y+j][x+i]=+(r===2 ? d!==1 : d!==2 && d!==4);
      }
    }
  }
  // L, mask 0, BCH format word with XOR mask.
  for(let i=0;i<15;i++) {
    const b=(0x77c4>>i)&1;
    if (i<8) m[i<6?i:i+1][8]=b;
    else m[8][i===8?7:14-i]=b;
    if (i<8) m[8][36-i]=b;
    else m[22+i][8]=b;
  }
  m[29][8]=1;
  let k=0, up=true;
  for(let x=36;x>0;x-=2) {
    if (x===6) x--;
    for(let i=0;i<n;i++) {
      const y=up?n-i-1:i;
      for (const col of [x,x-1]) if(m[y][col]===null) m[y][col]=(bits[k++]||0)^+((col+y)%2===0);
    }
    up=!up;
  }
  return m;
}

function invite(net) {
  const {game,code,names,expiresAt,s,humans}=net.view;
  const title=game==='gomoku'?'五子棋':game==='lantern'?'七盏灯':'飞行棋';
  const side=names[net.seat]||'观战席';
  const url=location.origin+link(net);
  const waiting=s.phase==='waiting';
  const minutes=Math.max(0,Math.ceil((expiresAt-net.now())/60000));
  const hint=waiting?'还可等 '+minutes+' 分钟':'对局已开始';
  const action=waiting && humans<(game==='ludo'?4:2) ? (game==='gomoku'?'坐下执白':game==='lantern'?'入座点灯':'入座起飞') : '加入观战';
  return {title,side,code,hint,url,action,text:`来一局${title}！我在${side}，房号 ${code}，${hint}。\n点开链接，选「${action}」\n${url}`};
}
export async function copyInvite(net,box) {
  const {text}=invite(net);
  try {
    await navigator.clipboard.writeText(text);
    box.hidden=true;
    return true;
  } catch {
    box.value=text;
    box.hidden=false;
    box.focus();
    box.select();
    box.setSelectionRange(0,text.length);
    return false;
  }
}
export function poster(net) {
  const {title,side,code,hint,url,action}=invite(net);
  const dark=document.documentElement.dataset.skin==='night';
  const canvas=document.createElement('canvas');
  canvas.width=1080;
  canvas.height=1440;
  const c=canvas.getContext('2d');
  const ink=dark?'#fff8e6':'#342419', accent=dark?'#ffda91':'#a64220';
  const bg=dark?'#101b2a':'#fff4dc';
  c.fillStyle=bg;
  c.fillRect(0,0,1080,1440);
  c.strokeStyle=accent;
  c.lineWidth=3;
  c.strokeRect(40,40,1000,1360);
  c.textAlign='center';
  const line=(text,y,size,color=ink,weight=600)=>{
    c.fillStyle=color;
    c.font=weight+' '+size+'px Arial,"Microsoft YaHei",sans-serif';
    c.fillText(text,540,y);
  };
  line('止一   /   booe.xyz',146,44,accent);
  line('来一局'+title,312,108);
  line('我在'+side+'   ·   '+hint,406,46,ink,400);
  c.fillStyle='white';
  c.fillRect(225,480,630,630);
  c.fillStyle='#000';
  qr(url).forEach((row,y)=>row.forEach((bit,x)=>{ if(bit)c.fillRect(281+x*14,536+y*14,14,14); }));
  line('房号   '+code,1224,72,accent);
  line('长按识别二维码，'+action,1324,42,ink,400);
  return canvas.toDataURL('image/png');
}
