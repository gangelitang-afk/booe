// node test/test-yunque.js [screenshot-directory]   (playwright + sharp)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const filename = (name) => (out ? path.join(out, name + '.png') : undefined);
async function capture(page, name) {
  const png = await page.screenshot({ path: filename(name) });
  const { channels } = await sharp(png).stats();
  assert(channels[0].stdev > 18 && channels[1].stdev > 18, name + ' must contain detail');
  if (!name.startsWith('lab') && name !== 'desk') {
    const top = await sharp(png).resize(64, 64, { fit: 'fill' })
      .extract({ left: 8, top: 6, width: 48, height: 23 }).removeAlpha().raw().toBuffer();
    assert(top.reduce((sum, c) => sum + c, 0) / top.length > 40, name + ' missing sky');
  }
  return png;
}
async function imageDiff(a, b) {
  const sample = (png) => sharp(png).resize(160, 90).removeAlpha().raw().toBuffer();
  const [x, y] = await Promise.all([sample(a), sample(b)]);
  return x.reduce((sum, value, i) => sum + Math.abs(value - y[i]), 0) / x.length;
}
async function verifyPrint(page, width, height, name) {
  const event = page.waitForEvent('download');
  await page.click('#print');
  const download = await event;
  assert.match(download.suggestedFilename(), /^云阙.*\.png$/);
  if (out) await download.saveAs(filename(name));
  const img = sharp(await download.path());
  const meta = await img.metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ['png', width, height]);
  const { channels } = await img.stats();
  for (const channel of channels.slice(0, 3))
    assert(channel.stdev > 16 && channel.max - channel.min > 120);
  const stamp = await img.extract({ left: 0, top: 0, width: Math.floor(width * .23),
    height: Math.floor(height * .42) }).removeAlpha().raw().toBuffer();
  let red = 0;
  for (let i = 0; i < stamp.length; i += 3)
    if (stamp[i] > 120 && stamp[i + 1] < 72 && stamp[i + 2] < 64) red++;
  assert(red > 600, 'vermilion seal');
  console.log(
    '✓ PNG',
    width,
    height,
    'σ',
    channels.slice(0, 3).map((c) => c.stdev.toFixed(1)),
  );
}
async function checkPause(page, paused) {
  const action = paused ? '继续播放' : '暂停';
  const pause = page.locator('#pause');
  assert.equal(await pause.getAttribute('aria-pressed'), String(paused));
  assert.equal(await pause.getAttribute('aria-label'), action);
  assert.equal(await pause.getAttribute('title'), action);
  assert.equal(await pause.locator('.pause').isVisible(), !paused);
  assert.equal(await pause.locator('.play').isVisible(), paused);
}
async function restore(page) {
  const lost = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const gl = canvas.getContext('webgl2');
    const ext = gl.getExtension('WEBGL_lose_context');
    if (!ext) return false;
    window.originalCanvas = canvas;
    canvas.addEventListener('webglcontextlost', () => setTimeout(() => ext.restoreContext(), 120),
      { once: true });
    ext.loseContext();
    return true;
  });
  assert(lost);
  await page.waitForFunction(() => performance.getEntriesByName('yunque-draw').length === 2);
  assert(await page.evaluate(() => document.querySelector('canvas[data-ready]') === window.originalCanvas));
  await inspect(page);
}
async function inspect(page) {
  const result = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    const boxes = [...document.querySelectorAll('button,a,input')].map((el) =>
      el.getBoundingClientRect(),
    );
    return [
      gl.getError(),
      gl.isContextLost(),
      document.documentElement.scrollWidth > innerWidth,
      boxes.some((b) => b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight),
      localStorage.getItem('booe:last-visited'),
    ];
  });
  assert.deepEqual(result, [0, false, false, false, 'yunque']);
}
require('./browser.cjs')(async (open) => {
  const errors = [];
  for (const [w, h, mobile] of [
    [1440, 900, false],
    [390, 844, true],
    [1280, 720, false],
    [844, 390, true],
    [360, 740, true],
  ]) {
    const page = await open(w, h, mobile, { reducedMotion: w === 360 ? 'reduce' : 'no-preference' });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' || /GL_INVALID|WebGL.*error|INVALID_OPERATION/i.test(m.text()))
        errors.push(m.text());
    });
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    page.on('request', (r) => {
      if (!r.url().startsWith('http://127.0.0.1:')) errors.push(r.url());
    });
    await page.goto('/yunque.html');
    await page.waitForSelector('canvas[data-ready]');
    await page.evaluate(() => document.fonts.ready);
    await inspect(page);
    console.log(
      '✓',
      w,
      h,
      'ready ms',
      await page.evaluate(() =>
        Math.round(performance.getEntriesByName('yunque-draw')[0]?.startTime || performance.now()),
      ),
    );
    await checkPause(page, w === 360);
    if (mobile && h > w) {
      assert.equal(await page.locator('.guide').innerText().then((s) => s.replace(/\n/g, '')),
        '拖动山与日轻点起风双指缩放');
    }
    if (w === 1440) {
      const before = await capture(page, 'desktop');
      await page.click('#pause');
      await checkPause(page, true);
      await verifyPrint(page, 3840, 2400, 'print');
      await page.waitForFunction(() => !document.querySelector('output').value);
      const pressed = (sel) => page.getAttribute(sel, 'aria-pressed');
      assert.equal(await pressed('#sound'), 'false');
      await page.click('#sound');
      await page.waitForSelector('#sound[aria-pressed=true]');
      await page.mouse.move(677, 273);
      await page.mouse.down();
      await page.mouse.move(785, 211, { steps: 4 });
      await page.mouse.up();
      assert((await imageDiff(before, await page.screenshot())) > 3, 'light');
      await page.keyboard.press('0');
      await page.mouse.move(620, 490);
      await page.mouse.down();
      await page.mouse.move(527, 477, { steps: 5 });
      await page.mouse.up();
      await page.mouse.wheel(0, -110);
      await page.waitForTimeout(850);
      assert((await imageDiff(before, await page.screenshot())) > 6, 'pan/zoom');
      await page.click('#pause');
      assert.equal(await pressed('#pause'), 'false');
      await page.locator('#wind').press('End');
      assert.equal(await page.inputValue('#wind'), '100');
      await page.mouse.click(761, 580);
      await page.waitForTimeout(400);
      await page.click('#pause');
      await page.click('#sound');
      assert.equal(await pressed('#sound'), 'false');
      await checkPause(page, true);
      await page.locator('canvas').press('0');
      await page.waitForTimeout(1100);
      const dawn = await page.screenshot();
      await page.click('#hours button:nth-child(2)');
      await page.waitForTimeout(650);
      const midway = await page.screenshot();
      await page.waitForTimeout(1400);
      const dusk = await capture(page, 'dusk');
      assert((await imageDiff(dawn, midway)) > 2 && (await imageDiff(midway, dusk)) > 2,
        'dissolve must include intermediate hues');
      assert((await imageDiff(before, dusk)) > 22, 'dusk');
      await page.click('#hours button:last-child');
      await page.waitForTimeout(1950);
      const night = await capture(page, 'moon');
      assert((await imageDiff(dusk, night)) > 18, 'night');
      await page.click('#hide');
      await page.waitForFunction(
        () => document.querySelector('main').inert && !document.querySelector('output').value,
      );
      assert.equal(await page.locator('main').evaluate((e) => getComputedStyle(e).opacity), '0');
      await page.keyboard.press('Escape');
      assert(!(await page.locator('main').evaluate((e) => e.inert)));
      await inspect(page);
    } else if (w === 390) {
      const portrait = await capture(page, 'mobile');
      await page.tap('#pause');
      await checkPause(page, true);
      await verifyPrint(page, 1774, 3840, 'print-mobile');
      await page.waitForFunction(() => !document.querySelector('output').value);
      const session = await page.context().newCDPSession(page);
      const touch = (type, points) =>
        session.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: points.map((x, id) => ({ x, y: 440, id })),
        });
      await touch('touchStart', [140, 250]);
      await touch('touchMove', [99, 291]);
      await touch('touchEnd', []);
      await page.waitForTimeout(650);
      assert((await imageDiff(portrait, await page.screenshot())) > 7, 'pinch');
      await page.tap('#pause');
      await page.touchscreen.tap(157, 536);
      await page.waitForTimeout(500);
      assert.equal(await page.evaluate(() => scrollY), 0);
      await inspect(page);
    } else {
      const image = await capture(page, 'view-' + w);
      if (w === 360 || w === 844) {
        const session = await page.context().newCDPSession(page);
        const insets = w === 360 ? { top: 47, bottom: 34 } : { left: 47, right: 47, bottom: 21 };
        await session.send('Emulation.setSafeAreaInsetsOverride', { insets });
        await inspect(page);
        const gap = await page.locator('footer').evaluate((el) => innerHeight - el.getBoundingClientRect().bottom);
        assert(gap >= insets.bottom + 8, 'home indicator clearance');
      }
      if (w === 360) {
        await page.locator('canvas').press('Space');
        await checkPause(page, false);
        await page.keyboard.press('Space');
        await checkPause(page, true);
        await page.tap('#hours button:last-child');
        await restore(page);
        await checkPause(page, true);
        assert.equal(await page.locator('#hours button:last-child').getAttribute('aria-pressed'), 'true');
        console.log('✓ context restored in place, reduced motion, keyboard, labels');
      }
      if (w === 1280) {
        await page.waitForTimeout(2400);
        assert((await imageDiff(image, await page.screenshot())) > 2, 'real-time animation');
        await inspect(page);
        await page.mouse.click(536, 442);
        await page.waitForTimeout(930);
        await capture(page, 'motion');
      }
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  const lab = await open(1440, 900);
  await lab.goto('/lab.html');
  const card = lab.locator('.projects a.yunque');
  await card.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await capture(lab, 'lab');
  await card.click();
  await lab.waitForSelector('canvas[data-ready]');
  await lab.close();
  const phone = await open(390, 844, true);
  await phone.goto('/lab.html');
  await phone
    .locator('.yunque')
    .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await capture(phone, 'lab-mobile');
  await phone.close();
  const desk = await open(1440, 900, false, { reducedMotion: 'reduce' });
  await desk.goto('/index.html?mode=paper');
  await desk.waitForFunction(() => !!window.__booeDesk?.walkToZone);
  await desk.locator('[data-dock-zone="lab"]').dblclick();
  await desk.locator('#tab-lab-tool').click();
  await desk.locator('#panel-lab-tool [data-desk-open="yunque.html"]').click();
  const reader = desk.frameLocator('#pdesk-reader-frame');
  await reader.locator('canvas[data-ready]').waitFor();
  assert(await reader.locator('html.in-paper-desk').count());
  await capture(desk, 'desk');
  await desk.click('[data-close-dialog]');
  await desk.locator('#pdesk-reader').waitFor({ state: 'hidden' });
  await desk.close();
  console.log('✓ desktop, touch, pinch, audio, hours, hide, print, lab, WebGL, offline');
});
