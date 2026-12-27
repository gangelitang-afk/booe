// 五子棋 UI 真实交互测试。使用本仓库页面和 Playwright 管理的 Chromium。
'use strict';
let pass = 0,
  fail = 0;
function ok(cond, label) {
  if (cond) {
    pass++;
    console.log('  ✓ ' + label);
  } else {
    fail++;
    console.log('  ✗ ' + label);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

require('./browser.cjs')(async (open) => {
  const page = await open(1280, 800);
  const evalJs = (expr) => page.evaluate(expr);
  await page.addInitScript(`
      window.__errs = [];
      window.addEventListener('error', e => __errs.push(String(e.message)));
      window.__click = (gx, gy) => {
        const cv = document.getElementById('board');
        const r = cv.getBoundingClientRect();
        const k = r.width / cv.width; // canvas 坐标 → CSS 像素
        const x = r.left + (PAD + gx * CELL) * k + 1;
        const y = r.top + (PAD + gy * CELL) * k + 1;
        cv.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true }));
      };
    `);
  await page.goto('/gomoku.html');
  ok(
    (await evalJs(`typeof GomokuCore === 'object' && !!GomokuCore.SIZE`)) === true,
    '页面加载：GomokuCore 已就绪',
  );

  // ===== 测试 1：双人模式真实点击，黑方五连获胜 =====
  ok((await evalJs('mode')) === 'pvp', '默认双人同屏模式');
  // 黑: (3,7)(4,7)(5,7)(6,7)(7,7)；白填边角
  const seq = [
    [3, 7],
    [0, 0],
    [4, 7],
    [0, 1],
    [5, 7],
    [0, 2],
    [6, 7],
    [0, 3],
    [7, 7],
  ];
  for (const [gx, gy] of seq) {
    await evalJs(`__click(${gx},${gy})`);
    await sleep(60);
  }
  ok((await evalJs('hist.length')) === 9, `点击 9 次全部落子 (hist=${await evalJs('hist.length')})`);
  ok((await evalJs('board[7][5]')) === 1, '黑方棋子落在 (5,7)');
  ok((await evalJs('board[0][0]')) === 2, '白方棋子落在 (0,0)');
  ok((await evalJs('!!winInfo')) === true, '五连判定触发 winInfo');
  ok(
    (await evalJs('JSON.stringify(winInfo)')) ===
      JSON.stringify([
        [3, 7],
        [4, 7],
        [5, 7],
        [6, 7],
        [7, 7],
      ]),
    `胜利连线坐标正确 (${await evalJs('JSON.stringify(winInfo)')})`,
  );
  ok(
    (await evalJs(`document.getElementById('winBanner').classList.contains('hidden')`)) === false,
    '胜利横幅弹出',
  );
  ok((await evalJs('score.b')) === 1, '黑方局分 +1');

  // 悔棋：撤掉胜局恢复可下
  await evalJs(`undo()`);
  ok(
    (await evalJs(`document.getElementById('winBanner').classList.contains('hidden')`)) === true,
    '悔棋后横幅关闭',
  );

  // ===== 测试 2：人机·我先手，落子后 AI 应答 =====
  await evalJs(`setMode('pveb')`);
  await sleep(100);
  ok((await evalJs('hist.length')) === 0, '人机模式重开局');
  await evalJs(`__click(7,7)`);
  await sleep(120); // 人类落子即时
  ok((await evalJs('hist.length')) === 1, '我方落子成功');
  await sleep(900); // AI 280ms 延迟 + 计算
  ok((await evalJs('hist.length')) === 2, 'AI 已应答一手');
  ok((await evalJs('hist[1].color')) === 2, 'AI 执白');
  ok((await evalJs('board[hist[1].y][hist[1].x]')) === 2, 'AI 棋子真实落在棋盘上');

  // ===== 测试 3：人机·AI 先手 =====
  await evalJs(`setMode('pvew')`);
  await sleep(900);
  ok((await evalJs('hist.length')) === 1, 'AI 先手已落子');
  ok((await evalJs('hist[0].x')) === 7 && (await evalJs('hist[0].y')) === 7, 'AI 先手落天元');
  ok((await evalJs('hist[0].color')) === 1, 'AI 先手执黑');

  // ===== 测试 4：占子拒绝（点已有子的交叉点）=====
  await evalJs(`__click(7,7)`); // 点 AI 已占的天元
  await sleep(100);
  ok((await evalJs('hist.length')) === 1, '点击已占点位不会多出一子');

  // 错误收集
  const errs = await evalJs('__errs');
  ok(Array.isArray(errs) && errs.length === 0, `页面零 JS 报错 (${errs ? errs.join(';') : ''})`);

  if (process.argv[2]) {
    await evalJs("setMode('pveb'); __click(7,7)");
    await sleep(900);
    await page.screenshot({ path: process.argv[2] });
  }
  console.log('结果:', pass, '通过,', fail, '失败');
  if (fail) process.exitCode = 1;
});
