import assert from 'node:assert/strict';
import worker,{GameRoom} from '../_worker.js';

// Node's Response rejects 101. Only shim the upgrade shape used by workerd.
globalThis.Response=class extends Response {
  constructor(body,init) {
    if (init?.status!==101) { super(body,init); return; }
    super(null,{headers:init.headers});
    Object.defineProperty(this,'status',{value:101});
    this.webSocket=init.webSocket;
  }
};
globalThis.WebSocketRequestResponsePair=class {
  constructor(request,response) { Object.assign(this,{request,response}); }
};
class Socket {
  sent=[];
  send(data) { this.sent.push(data); this.forward?.(data); }
  close(code) { this.closed=code; this.onclose?.(code); }
  serializeAttachment(a) {
    assert(Buffer.byteLength(JSON.stringify(a))<512);
    this.a=structuredClone(a);
  }
  deserializeAttachment() { return structuredClone(this.a); }
}
globalThis.WebSocketPair=class {
  1=new Socket();
  0={peer:this[1]};
};
class Storage {
  deletes=0;
  async transaction(fn) {
    let value=structuredClone(this.room), alarm=this.alarm;
    const result=await fn({
      async get(k) { assert.equal(k,'room'); return structuredClone(value); },
      async put(k,v) { assert.equal(k,'room'); value=structuredClone(v); },
      setAlarm:async time=>{
        if (this.fail) throw Error('rollback');
        assert(Number.isFinite(time));
        alarm=time;
      }
    });
    this.room=value;
    this.alarm=alarm;
    return result;
  }
  async deleteAll() { this.room=this.alarm=undefined; this.deletes++; }
}
export class Context {
  storage=new Storage();
  sockets=[];
  queue=Promise.resolve();
  constructor() { this.restart(); }
  restart() { this.room=new GameRoom(this); }
  blockConcurrencyWhile(fn) {
    const next=this.queue.then(fn);
    this.queue=next.catch(()=>{});
    return next;
  }
  setWebSocketAutoResponse(pair) {
    assert.equal(pair.request,'p3');
    assert.equal(pair.response,'q3');
    this.pair=pair;
  }
  acceptWebSocket(ws,tags) { ws.tags=tags; this.sockets.push(ws); }
  getWebSockets() { return this.sockets.filter(ws=>!ws.closed); }
  receive(ws,data) {
    return data===this.pair.request ? ws.send(this.pair.response) : this.room.webSocketMessage(ws,data);
  }
  fire() { this.storage.alarm=undefined; return this.room.alarm(); }
}
export function harness() {
  const rooms=new Map();
  const env={GAME_ROOM:{
    idFromName:id=>id,
    get(id) {
      if (!rooms.has(id)) rooms.set(id,new Context());
      return {fetch:req=>rooms.get(id).room.fetch(req)};
    }
  }};
  return {rooms,env,fetch:req=>worker.fetch(req,env,{})};
}
