// Only a locator is persisted. The opaque seat credential stays in HttpOnly
// cookies, and neither the bearer nor the one-use WS ticket survives this page.
const key='booe:r3:index';
const hex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,'0')).join('');
export const validCode=code=>/^[23456789ABCDEFGHJKMNPQRSTVWXYZ]{6}$/.test(code);
export const link=({game,code,epoch})=>'/'+game+'?room='+code+'&e='+epoch;
function save(rows) {
  try { localStorage.setItem(key,JSON.stringify(rows.slice(0,6))); } catch {}
}
export function activeRooms() {
  try {
    const all=JSON.parse(localStorage.getItem(key)||'[]');
    const rows=all.filter(r=>r.expiresAt>Date.now() && r.at>Date.now()-86400000 &&
      ['gomoku','ludo','lantern'].includes(r.game) && validCode(r.code) &&
      /^[a-f0-9]{32}$/.test(r.epoch) && /^[a-f0-9]{24}$/.test(r.slot));
    if (all.length!==rows.length) save(rows);
    return rows;
  } catch { return []; }
}
async function request(path,body,headers={}) {
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),7000);
  try {
    const res=await fetch('/api/v3/'+path,{headers,signal:controller.signal,cache:'no-store',
      ...(body?{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
    const data=await res.json();
    if (!res.ok) throw Object.assign(Error(data.error),data);
    return data;
  } finally { clearTimeout(timeout); }
}
export async function preview(game,code,epoch) {
  if (!validCode(code)) throw Error('CODE');
  return (await request(game+'/'+code+'/preview'+(epoch?'?e='+encodeURIComponent(epoch):''))).preview;
}

export class NetRoom {
  constructor(game,change,notice) {
    Object.assign(this,{game,change,notice,generation:0,offset:0});
    const events=new AbortController();
    this.events=events;
    const visibility=()=>{
      if (!this.slot || this.stopped) return;
      clearTimeout(this.wake);
      if (document.hidden) {
        this.disconnect();
        this.resuming=false;
        this.locked=true;
      } else this.wake=setTimeout(()=>this.recover(),120);
    };
    for (const type of ['pageshow','online','visibilitychange']) {
      window.addEventListener(type,visibility,{signal:events.signal});
    }
  }
  get path() { return this.game+'/'+this.code+'/'; }
  get headers() { return {'X-Room-Slot':this.slot,Authorization:'Bearer '+this.control}; }
  get busy() { return !!(this.pending || this.locked || this.stopped); }
  now() { return Date.now()+this.offset; }
  remember(remove=false) {
    const rows=activeRooms().filter(r=>r.slot!==this.slot);
    if (!remove) {
      const {game,code,epoch,seat,slot,fence}=this;
      rows.unshift({game,code,epoch,seat,slot,fence,at:Date.now(),
        expiresAt:this.view.expiresAt-this.offset,lastSeq:this.view.seq});
    }
    save(rows);
  }
  async enter(mode,info={}) {
    let data;
    if (mode==='resume') {
      data=await request(this.game+'/'+info.code+'/resume',{epoch:info.epoch,fence:info.fence},
        {'X-Room-Slot':info.slot});
    } else {
      const path=this.game+'/'+(mode==='create'?'create':info.code+'/join');
      const body={v:3,epoch:info.epoch,watch:mode==='watch',attemptSecret:hex(32),issuedAt:Date.now(),slot:hex(12)};
      try { data=await request(path,body); }
      catch(e) {
        if (e.error!=='CLOCK') throw e;
        data=await request(path,{...body,issuedAt:e.serverNow});
      }
    }
    if (this.stopped) return;
    this.session(data);
    try { history.replaceState(null,'',link(this)); } catch {}
  }
  session(data) {
    const {code,epoch,slot,seat,fence,control,ticket}=data;
    Object.assign(this,{code,epoch,slot,seat,fence,control,locked:false,transport:'同步中'});
    if (this.pending) this.pending.fence=fence;
    this.accept(data);
    this.connect(ticket);
    if (this.pending) this.sync();
  }
  accept(data) {
    const v=data.snapshot;
    if (v && v.epoch===this.epoch && (!this.view || v.seq>this.view.seq || (v.seq===this.view.seq &&
        (v.s.privateRev??0)>=(this.view.s.privateRev??0)))) {
      this.view=v;
      this.offset=v.serverNow-Date.now();
      this.remember();
    }
    if (data.ack && this.pending && data.ack.clientMsgId===this.pending.clientMsgId && this.view.seq>=data.ack.acceptedSeq) {
      this.pending=null;
      clearTimeout(this.check);
    }
    this.change();
  }
  disconnect() {
    this.generation++;
    for (const t of ['ping','pong','check','poll','retry','opening','wake','renew']) clearTimeout(this[t]);
    this.ws?.close();
    this.ws=null;
    this.syncing=false;
  }
  stop(reason) {
    this.stopped=true;
    this.disconnect();
    this.events.abort();
    if (reason) {
      if (['EXPIRED','MISSING','NO_SEAT'].includes(reason)) this.remember(true);
      this.transport='只读';
      this.notice(reason);
      this.change();
    }
  }
  connect(ticket) {
    const gen=this.generation;
    const url=(location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+
      '/ws/v3/'+this.game+'/'+this.code+'?e='+this.epoch;
    let ws;
    try { ws=this.ws=new WebSocket(url,['booe.v3','t.'+ticket]); }
    catch { return this.fallback(); }
    this.opening=setTimeout(()=>this.fallback(),5000);
    const beat=()=>{
      this.ping=setTimeout(()=>{
        if (gen!==this.generation || document.hidden) return;
        if (ws.readyState!==1) return this.fallback();
        ws.send('p3');
        this.pong=setTimeout(()=>this.recover(),8000);
      },8000);
    };
    ws.onopen=()=>{
      if (gen!==this.generation) return;
      clearTimeout(this.opening);
      this.transport='实时联机';
      this.change();
      beat();
      this.renew=setTimeout(()=>this.recover(),300000);
    };
    ws.onmessage=e=>{
      if (gen!==this.generation) return;
      if (e.data==='q3') { clearTimeout(this.pong); beat(); return; }
      const data=JSON.parse(e.data);
      if (data.error) this.failure(data, data.clientMsgId);
      else this.accept(data);
    };
    ws.onclose=e=>{
      if (gen!==this.generation) return;
      if (e.code===4409 || e.code===4410) return this.stop(e.code===4409?'FENCED':'EXPIRED');
      this.fallback();
    };
  }
  fallback() {
    this.disconnect();
    if (document.hidden || this.stopped) return;
    this.transport='网页同步';
    this.change();
    const gen=this.generation;
    const poll=async()=>{
      await this.sync();
      if (gen===this.generation) this.poll=setTimeout(poll,3500);
    };
    poll();
    this.retry=setTimeout(()=>this.recover(),30000);
  }
  async recover() {
    if (this.stopped || document.hidden || this.resuming) return;
    this.disconnect();
    const gen=this.generation;
    this.resuming=this.locked=true;
    this.transport='恢复中';
    this.change();
    try {
      const data=await request(this.path+'resume',{epoch:this.epoch,fence:this.fence},this.headers);
      if (gen===this.generation) {
        this.resuming=false;
        this.session(data);
      }
    } catch(e) {
      if (gen!==this.generation) return;
      this.resuming=false;
      if (['FENCED','NO_SEAT','EXPIRED','MISSING'].includes(e.error)) this.stop(e.error);
      else this.fallback();
    }
  }
  failure(e,id) {
    if (['FENCED','EXPIRED','MISSING','NO_SEAT'].includes(e.error)) return this.stop(e.error);
    if (e.error==='CONTROL') return this.recover();
    if (id && id===this.pending?.clientMsgId && e.error) {
      this.pending=null;
      clearTimeout(this.check);
      this.notice(e.error);
      this.sync();
    }
    this.change();
  }
  async sync() {
    if (this.syncing || this.stopped || document.hidden) return;
    this.syncing=true;
    const gen=this.generation, p=this.pending;
    try {
      const data=await request(this.path+'state?e='+this.epoch+
        (p?'&pendingId='+p.clientMsgId:'&since='+this.view.seq+'&privateRev='+(this.view.s.privateRev??0)),null,this.headers);
      if (gen!==this.generation) return;
      this.locked=false;
      if (!this.ws) this.transport='网页同步';
      this.accept(data);
      if (p && p===this.pending) {
        if (!this.retried && Date.now()-this.sentAt<30000) {
          this.retried=true;
          this.post(p);
        } else if (Date.now()-this.sentAt>=30000) {
          this.pending=null;
          this.notice('UNKNOWN');
          this.change();
        }
      }
    } catch(e) {
      if (gen!==this.generation) return;
      this.locked=true;
      this.transport='断线 · 只读';
      this.failure(e);
      if (gen===this.generation && this.ws) this.fallback();
    } finally {
      if (gen===this.generation) {
        this.syncing=false;
        if (this.pending) this.waitAck();
      }
    }
  }
  waitAck() {
    clearTimeout(this.check);
    this.check=setTimeout(()=>this.sync(),2500);
  }
  async post(p) {
    const gen=this.generation;
    try {
      const data=await request(this.path+'action',p,this.headers);
      if (gen===this.generation) this.accept(data);
    } catch(e) { if (gen===this.generation) this.failure(e,p.clientMsgId); }
  }
  act(op,args={}) {
    if (this.busy || this.seat<0) return;
    const {s,seq}=this.view;
    const p=this.pending={v:3,game:this.game,code:this.code,epoch:this.epoch,fence:this.fence,
      match:s.match,turnId:s.turnId,baseSeq:seq,clientMsgId:hex(16),op,args};
    this.sentAt=Date.now();
    this.retried=false;
    this.waitAck();
    if (this.ws?.readyState===1) this.ws.send(JSON.stringify(p));
    else this.post(p);
    this.change();
  }
}
