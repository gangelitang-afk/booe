// ============================================================
// 飞行棋线上对战 e2e 测试（对生产环境 booe.xyz）
// 用法: node test/test-ludo-live.js
// 思路: 每个客户端常驻记录最新 state，轮询断言（无广播竞态）
// ============================================================
'use strict';
const WSMini = require('./wsmini');
const HOST = 'https://booe.xyz';
const WSHOST = 'wss://booe.xyz';

let pass = 0, fail = 0;
function ok(cond, label) {
  if (cond) { pass++; console.log('  ✓ ' + label); }
  else { fail++; console.log('  ✗ ' + label); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

function makeClient(roomId, name) {
  const ws = new WSMini(`${WSHOST}/ws/ludo/${roomId}`);
  ws.last = null;        // 最新 state
  ws.errors = [];        // 服务端 error 消息
  ws.onmessage = raw => {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.type === 'state') ws.last = m;
    if (m.type === 'error') ws.errors.push(m.msg);
  };
  ws.name = name;
  return ws;
}

// 轮询直到条件成立或超时
async function until(fn, timeoutMs, label) {
  const t0 = Date.now();
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() - t0 > timeoutMs) throw new Error('超时等待: ' + label);
    await sleep(60);
  }
}

async function main() {
  console.log('===== 飞行棋线上对战 e2e =====');

  // 1. 创建房间
  const res = await fetch(HOST + '/api/ludo/create', { method: 'POST', signal: AbortSignal.timeout(10000) });
  const data = await res.json();
  ok(data.ok === true && /^\d{4}$/.test(data.roomId), `创建房间成功，房间号 ${data.roomId}`);
  const roomId = data.roomId;

  // 2. 甲加入（joined 消息一次性捕获）
  const P1 = makeClient(roomId, '测试甲');
  let p1joined = null;
  const prevMsg1 = P1.onmessage;
  P1.onmessage = raw => { prevMsg1(raw); try { const m = JSON.parse(raw); if (m.type === 'joined') p1joined = m; } catch (e) {} };
  P1.onopen = () => P1.send(JSON.stringify({ type: 'join', name: '测试甲' }));
  P1.connect();
  await until(() => p1joined, 8000, '甲 joined');
  ok(typeof p1joined.playerId === 'string' && !!p1joined.color, `甲加入，执色 ${p1joined.color}`);

  // 3. 乙加入
  const P2 = makeClient(roomId, '测试乙');
  let p2joined = null;
  const prevMsg2 = P2.onmessage;
  P2.onmessage = raw => { prevMsg2(raw); try { const m = JSON.parse(raw); if (m.type === 'joined') p2joined = m; } catch (e) {} };
  P2.onopen = () => P2.send(JSON.stringify({ type: 'join', name: '测试乙' }));
  P2.connect();
  await until(() => p2joined, 8000, '乙 joined');
  ok(p2joined.playerId !== p1joined.playerId, `乙加入，执色 ${p2joined.color}，与甲不同`);

  // 4. 等待室：广播 2 人
  const wait2 = await until(() => {
    const s = P1.last;
    return (s && s.phase === 'waiting' && s.players.length === 2) ? s : null;
  }, 8000, '等待室 2 人');
  ok(wait2.players.length === 2 && wait2.players[0].id === p1joined.playerId, '等待室广播 2 人，先入者为房主');

  // 5. 房主开始
  P1.send(JSON.stringify({ type: 'start' }));
  await until(() => P1.last && P1.last.phase === 'playing' && P2.last && P2.last.phase === 'playing',
    8000, '进入对局');
  ok(P1.last.current === 0 && P1.last.players.length === 2, '对局开始，房主先手，两端同步');

  // 6. 掷六或踢飞会奖励再掷，不能用轮次奇偶猜测当前玩家。
  // 首六次若都无法起飞，继续到首次走子，最多 36 次。
  const clients = [P1, P2];
  let completedTurns = 0, moves = 0;
  for (let t = 0; t < 36 && (t < 6 || !moves); t++) {
    const turn = await until(() => {
      const a = P1.last, b = P2.last;
      return a.turnStage === 'roll' && b.turnStage === 'roll' &&
        a.current === b.current && a.fx?.seq === b.fx?.seq && a;
    }, 10000, '双方同步到下一掷');
    const me = clients[turn.current];
    me.send(JSON.stringify({ type: 'roll' }));
    const rolled = await until(() => {
      const s = me.last;
      return s.fx?.kind === 'roll' && s.fx.seq !== turn.fx?.seq && s;
    }, 10000, me.name + ' 掷骰');
    ok(Number.isInteger(rolled.dice) && rolled.dice >= 1 && rolled.dice <= 6,
       me.name + ' 掷出 ' + rolled.dice);
    if (rolled.turnStage === 'choose' && rolled.movable.length) {
      const plane = rolled.movable[0];
      if (rolled.movable.length > 1) me.send(JSON.stringify({type:'move', plane}));
      const moved = await until(() => {
        const s = me.last;
        return s.fx?.kind === 'move' && s.fx.seq !== rolled.fx.seq && s;
      }, 10000, me.name + ' 走子');
      ok(moved.fx.plane === plane && moved.players[turn.current].planes[plane] === moved.fx.to,
        me.name + ' 走子落点与广播一致');
      moves++;
    }
    await until(() => clients.every(c => c.last.turnStage === 'roll' &&
      (c.last.fx?.seq !== turn.fx?.seq || c.last.current !== turn.current)), 10000, '推进至下一掷');
    completedTurns++;
  }
  ok(completedTurns >= 6 && moves > 0, '至少六次有效掷骰并完成走子');
  ok(JSON.stringify(P1.last.players) === JSON.stringify(P2.last.players), '双方棋盘一致');
  ok(P1.errors.length === 0 && P2.errors.length === 0,
     `全程无服务端报错 (${P1.errors.concat(P2.errors).join(';') || '干净'})`);

  P1.close(); P2.close();
  await sleep(300);

  console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
  process.exit(fail ? 1 : 0);
}

main().catch(e => { console.error('测试失败:', e.message); process.exit(1); });