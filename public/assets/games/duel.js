import {qr} from '../v2/room-share.js';

// A checksum catches transcription errors. Results and clocks are self-reported.
function checksum(bytes) {
  let n=0x811c9dc5;
  for (const b of bytes) n=Math.imul(n^b,16777619);
  return n>>>0;
}
export function encode(bytes) {
  const data=new Uint8Array(bytes.length+4);
  data.set(bytes);
  new DataView(data.buffer).setUint32(bytes.length,checksum(bytes));
  return btoa(String.fromCharCode(...data)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function decode(token,size) {
  if (typeof token!=='string' || token.length>512 || !/^[A-Za-z0-9_-]+$/.test(token)) throw Error('格式错误');
  const raw=atob(token.replaceAll('-','+').replaceAll('_','/'));
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)).slice(0,size);
  if (bytes.length!==size || encode(bytes)!==token) throw Error('校验失败');
  return bytes;
}
export const seconds=ms=>(ms/1000).toFixed(2)+' 秒';
export function share(box,title,detail,url,lines=[]) {
  box.hidden=false;
  box.replaceChildren();
  const add=(tag,text)=>{
    const node=document.createElement(tag);
    node.textContent=text;
    box.append(node);
    return node;
  };
  const copy=add('button',lines.length?'复制本周战报':'复制微信战书');
  const print=add('button',lines.length?'生成战报海报 PNG':'二维码海报');
  const text=add('textarea',[title,detail,...lines,'成绩自报 · 一起来挑战',url].join('\n'));
  text.readOnly=true;
  text.hidden=true;
  text.setAttribute('aria-label','长按复制');
  const download=add('a','');
  download.hidden=true;
  download.download='booe-challenge.png';
  copy.onclick=async()=>{
    try {
      await navigator.clipboard.writeText(text.value);
      copy.textContent='已复制';
    } catch {
      text.hidden=false;
      text.focus();
      text.select();
    }
  };
  print.onclick=()=>{
    const canvas=document.createElement('canvas');
    canvas.width=1080;
    canvas.height=1440;
    const c=canvas.getContext('2d'), dark=document.documentElement.dataset.skin==='night';
    const ink=dark?'#f4f5f6':'#30241d', gold=dark?'#ffda91':'#a64220';
    c.fillStyle=dark?'#0b1016':'#fffcf6';
    c.fillRect(0,0,1080,1440);
    c.strokeStyle=gold;
    c.lineWidth=3;
    c.strokeRect(38,38,1004,1364);
    c.textAlign='center';
    function line(str,y,size,color=ink) {
      c.fillStyle=color;
      c.font='bold '+size+'px "Microsoft YaHei",sans-serif';
      c.fillText(str,540,y,920);
    }
    line('止一   /   booe.xyz',142,44,gold);
    line(title,282,80);
    line(detail,402,58,gold);
    lines.forEach((str,i)=>line(str,488+i*62,40));
    const top=lines.length?720:552;
    c.fillStyle='#fff';
    c.fillRect(270,top,540,540);
    c.fillStyle='#000';
    qr(url).forEach((row,y)=>row.forEach((bit,x)=>{if(bit)c.fillRect(318+x*12,top+48+y*12,12,12);}));
    line('成绩自报  ·  长按识别二维码挑战',1340,40,gold);
    const img=new Image();
    img.alt='长按保存或点图下载 PNG';
    img.src=download.href=canvas.toDataURL('image/png');
    download.replaceChildren(img);
    download.hidden=false;
  };
}
