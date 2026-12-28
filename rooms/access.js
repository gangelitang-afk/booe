import {alphabet,random,hex,encode,digest,json,validEpoch,validSlot} from './protocol.js';

async function readBody(req) {
  if (req.headers.get('Content-Type')?.split(';')[0].trim()!=='application/json') return null;
  const reader=req.body?.getReader();
  if (!reader) return null;
  const bytes=new Uint8Array(4096);
  let size=0;
  for (;;) {
    const {value,done}=await reader.read();
    if (done) break;
    if (size+value.length>bytes.length) { reader.cancel(); return null; }
    bytes.set(value,size);
    size+=value.length;
  }
  try {
    const obj=JSON.parse(new TextDecoder().decode(bytes.subarray(0,size)));
    if (obj && typeof obj==='object' && !Array.isArray(obj)) return obj;
  } catch {}
  return null;
}

// With ROOM_KEY, a lost create response can be retried on another isolate.
// Without a configured secret, always allocate server-side random candidates.
async function materials(key,seed) {
  if (!key) return ()=>crypto.getRandomValues(new Uint8Array(32));
  const k=await crypto.subtle.importKey('raw',encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return async label=>new Uint8Array(await crypto.subtle.sign('HMAC',k,encode(label+'/'+seed)));
}
async function candidate(derive,i) {
  let code='';
  for (let j=0;;j++) {
    for (const b of await derive('code/'+i+'/'+j)) {
      if (b<240) code+=alphabet[b%30];
      if (code.length===6) return code;
    }
  }
}

export async function routeRoom(req,env) {
  const url=new URL(req.url), h=req.headers;
  const path=url.pathname.match(/^\/(api|ws)\/v3\/(ludo|gomoku|lantern)\/(create|[A-Z2-9]{6})(?:\/(preview|join|resume|state|action))?$/);
  const bad=(error,status=400)=>json({error},status,status===429?{'Retry-After':'60'}:{});
  if (!path) return bad('ROUTE',404);
  const [,kind,game,id,method]=path;
  const ws=kind==='ws', create=id==='create';
  if ((create && (ws || method)) || (!create && (!!method===ws || [...id].some(c=>!alphabet.includes(c))))) return bad('ROUTE',404);
  const op=ws?'socket':create?'init':method;
  const post=!['socket','preview','state'].includes(op);
  if (req.method!==(post?'POST':'GET')) return bad('METHOD',405);
  if ((ws || h.has('Origin')) && h.get('Origin')!==url.origin) return bad('ORIGIN',403);
  if (ws && h.get('Upgrade')?.toLowerCase()!=='websocket') return bad('UPGRADE',426);
  const body=post?await readBody(req):{};
  if (!body || (create && ('code' in body || 'room' in body || 'roomId' in body || url.search))) return bad('BODY');
  const epoch=create?random(16):body.epoch ?? url.searchParams.get('e');
  if ((epoch!==null || op!=='preview') && !validEpoch(epoch)) return bad('EPOCH');
  const key=await digest(Math.floor(Date.now()/86400000)+'/'+(h.get('CF-Connecting-IP')||'local'));
  if (create) {
    if (env.ROOM_CREATE?.limit) {
      if (!(await env.ROOM_CREATE.limit({key})).success) return bad('RATE',429);
    }
  } else if (['join','preview'].includes(op) && env.ROOM_JOIN?.limit) {
    if (!(await env.ROOM_JOIN.limit({key})).success) return bad('RATE',429);
  }

  const issue=create || op==='join', session=issue || op==='resume';
  const slot=issue ? body.slot ?? random(12) : h.get('X-Room-Slot');
  if (!ws && op!=='preview' && !validSlot(slot)) return bad('SLOT');
  const secure=url.protocol==='https:', name=(secure?'__Host-br-':'br_')+slot;
  const cookie=h.get('Cookie')?.split(/;\s*/).find(c=>c.startsWith(name+'='))?.slice(name.length+1);
  const auth=h.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  const attempt=body.attemptSecret ?? random(32);
  if (issue && (!/^[a-f0-9]{64}$/.test(attempt) || typeof attempt!=='string')) return bad('ATTEMPT');
  if (issue && body.attemptSecret && (!Number.isSafeInteger(body.issuedAt) ||
      Date.now()-body.issuedAt>120000 || body.issuedAt-Date.now()>5000)) return json({error:'CLOCK',serverNow:Date.now()},400);
  const seed=[game,id,create?'':epoch,slot,body.issuedAt,attempt].join('/');
  const derive=await materials(issue && env.ROOM_KEY,seed);
  const token=issue ? hex(await derive('cookie')) : cookie;
  const ticket=session?random(16):null, control=session?random(32):null;
  const protocols=h.get('Sec-WebSocket-Protocol')?.split(/,\s*/);
  if (ws && (protocols?.length!==2 || protocols[0]!=='booe.v3' || !/^t\.[a-f0-9]{32}$/.test(protocols[1]))) return bad('TICKET',401);
  for (let i=0;i<(create?5:1);i++) {
    const code=create?await candidate(derive,i):id;
    const ns=env.GAME_ROOM, stub=ns.get(ns.idFromName('r3/'+game+'/'+code));
    const internal='https://room/'+op;
    if (ws) {
      return stub.fetch(new Request(internal,{headers:{
        Upgrade:'websocket','Sec-WebSocket-Protocol':'booe.v3','X-Epoch':epoch,
        'X-Ticket':await digest(protocols[1].slice(2))
      }}));
    }
    const data={game,code,epoch,slot,watch:body.watch===true,
      cookie:token && await digest(game+code+slot+token),auth:auth && await digest(auth),
      attempt:issue && await digest(seed),expected:body.fence,
      ticket:ticket && await digest(ticket),control:control && await digest(control),
      privateRev:url.searchParams.get('privateRev'),since:url.searchParams.get('since'),pending:url.searchParams.get('pendingId'),
      message:op==='action'?body:null};
    const result=await stub.fetch(new Request(internal,{method:'POST',body:JSON.stringify(data)}));
    const out=await result.json();
    if (create && result.status===409 && out.error==='CODE_TAKEN') continue;
    if (!result.ok || !session) return json(out,result.status);
    const headers={};
    if (issue) headers['Set-Cookie']=name+'='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=7200'+(secure?'; Secure':'');
    const {reuseControl,...publicData}=out;
    return json({...publicData,control:reuseControl?auth:control,ticket,slot},result.status,headers);
  }
  return bad('BUSY',503);
}
