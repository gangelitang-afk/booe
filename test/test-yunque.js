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
  if (!name.startsWith('lab') && !name.startsWith('collect') && name !== 'desk') {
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
  const clean = name.includes('clean');
  const redInk = name === 'print-mobile';
  if (clean) await page.keyboard.press('s');
  else await page.click('#print');
  await page.waitForSelector('#collect[open]');
  if (clean) {
    await page.check('[value=clean]');
    assert(await page.isHidden('#signing'));
  } else {
    assert.equal(await page.inputValue('#seal'), '止一');
    assert(await page.isChecked('[value=white]'));
    if (redInk) {
      await page.fill('#seal', '云');
      await page.waitForFunction(() => document.querySelector('#preview').width === 240);
      await page.fill('#seal', '山水间');
      await page.fill('#seal', '松风入怀山水');
      assert.equal(await page.inputValue('#seal'), '松风入怀');
      await page.check('[value=red]');
      await page.waitForFunction(() => {
        const die = document.querySelector('#preview');
        return die.getContext('2d').getImageData(20,20,1,1).data[1] > 190;
      });
    }
    await page.waitForFunction((square) => {
      const die = document.querySelector('#preview');
      return die.height === 240 && (die.width === die.height) === square;
    }, redInk);
    await page.evaluate(() => document.fonts.ready);
    await inspect(page);
    await capture(page, 'collect-modal-' + (redInk ? 'mobile' : 'desktop'));
  }
  await page.evaluate(() => {
    document.querySelector('#paper').addEventListener('submit', () => {
      const save = document.querySelector('#save');
      window.inking = save.disabled && save.textContent === '正在研墨落印…';
    }, {once:true});
  });
  const event = page.waitForEvent('download');
  await page.click('#save');
  const download = await event;
  assert(await page.evaluate(() => window.inking));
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
  const size = Math.round(Math.min(height * .082, width * .104));
  const left = Math.round(width * .048), top = height - Math.round(height * .924);
  const crop = async (x, y, w, h) => sharp(await download.path()).extract({
    left: left + Math.round(x * size), top: top + Math.round(y * size),
    width: Math.round(w * size), height: Math.round(h * size)
  }).removeAlpha().raw().toBuffer();
  // Inspect the downloaded pixels, including the empty centre of the stop.
  const ivory = (buf, i) => buf[i] > 220 && buf[i+1] > 205 && buf[i+2] > 168;
  function count(buf, test) {
    let hits = 0;
    for (let i = 0; i < buf.length; i += 3) if (test(buf, i)) hits++;
    return hits;
  }
  const comma = count(await crop(.28, 1.24, .08, .092), ivory);
  const stop = count(await crop(.28, 2.475, .08, .083), ivory);
  if (clean) {
    assert.equal(red + comma + stop, 0);
    assert.equal(count(await crop(.5, .14, 1, 2.1), ivory), 0, 'no title');
  } else {
    assert(red > 600, 'vermilion seal');
    assert(comma > 20 && stop > 20, 'punctuation ' + [comma, stop]);
    assert.equal(count(await crop(.314, 2.512, .01, .01), ivory), 0, 'hollow stop');
    const body = await crop(.89, 2.425, .28, .46);
    const ink = count(body, (p,i) => p[i] > 120 && p[i+1] < 72 && p[i+2] < 64);
    assert(redInk ? ink < body.length / 6 : ink > body.length / 6, 'seal polarity');
  }
  console.log('✓ seal pixels', red, 'comma/stop', comma, stop);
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
async function exercise(page) {
  const key = (k) => page.keyboard.press(k);
  const pressed = (q) => page.getAttribute(q, 'aria-pressed');
  await key('h');
  assert(await page.locator('main').evaluate((m) => m.inert));
  await key('h');
  for (const n of [2, 3, 1]) {
    await key(String(n));
    assert.equal(await pressed('#hours button:nth-child(' + n + ')'), 'true');
    await checkPause(page, false);
  }
  await key('Space');
  await key('s');
  await page.fill('#seal', '');
  await page.keyboard.type('hms2');
  await key('Space');
  assert.equal(await page.inputValue('#seal'), 'hms2');
  assert.equal(await pressed('#sound'), 'false');
  assert.equal(await pressed('#hours button:first-child'), 'true');
  assert(!await page.locator('main').evaluate((m) => m.inert));
  await checkPause(page, true);
  await key('Escape');
  await page.waitForSelector('#collect', {state:'hidden'});
  await key('s');
  await page.mouse.click(8, 8);
  await page.waitForSelector('#collect', {state:'hidden'});

  // Count resources in this page only. Observe the real bell frequency and
  // staged GPU envelopes without adding a public test API to the artwork.
  await page.evaluate(() => {
    const stats = window.probe = { contexts: 0, bells: 0, timers: new Set(), stages: new Set(), allocations: 0 };
    const schedule = window.setTimeout, cancel = window.clearTimeout;
    window.setTimeout = (fn, ms, ...args) => {
      const id = schedule(() => { stats.timers.delete(id); fn(...args); }, ms);
      stats.timers.add(id);
      return id;
    };
    window.clearTimeout = (id) => { stats.timers.delete(id); cancel(id); };
    window.AudioContext = class extends AudioContext {
      constructor() { super(); stats.contexts++; stats.audio = this; }
    };
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function(...args) {
      if (this.frequency.value === 146) stats.bells++;
      return start.apply(this, args);
    };
    const gl = document.querySelector('#scroll').getContext('webgl2');
    for (const method of ['createTexture','createBuffer','createProgram','createFramebuffer']) {
      const create = gl[method].bind(gl);
      gl[method] = (...args) => { stats.allocations++; return create(...args); };
    }
    const draw = gl.drawArrays.bind(gl);
    gl.drawArrays = (...args) => {
      if (args[0] === gl.TRIANGLES) {
        const program = gl.getParameter(gl.CURRENT_PROGRAM);
        const loc = gl.getUniformLocation(program, 'chime');
        const age = loc && gl.getUniform(program, loc);
        if (age > 0) stats.stages.add(Math.min(5, Math.floor(age / .275) + 1));
      }
      draw(...args);
    };
  });
  await key('m');
  await page.waitForSelector('#sound[aria-pressed=true]');
  await key('Space');
  await page.mouse.click(859, 230);
  await page.waitForFunction(() => window.probe.stages.has(5));
  assert.equal(await page.evaluate(() => window.probe.stages.size), 5);
  assert.equal(await page.evaluate(() => window.probe.bells), 1);
  await key('Space');
  const cdp = await page.context().newCDPSession(page);
  async function memory() {
    await cdp.send('HeapProfiler.collectGarbage');
    const {usedSize} = await cdp.send('Runtime.getHeapUsage');
    const {nodes, jsEventListeners} = await cdp.send('Memory.getDOMCounters');
    return {usedSize, nodes, jsEventListeners};
  }
  const baseline = await memory();
  for (let batch = 0; batch < 5; batch++) {
    await page.evaluate(async () => {
      const canvas = document.querySelector('#scroll');
      const hours = document.querySelectorAll('#hours button');
      for (let i = 0; i < 20; i++) {
        hours[i % 3].click();
        document.querySelector('#print').click();
        document.querySelector('#close').click();
        for (const [clientX,clientY] of [[859,230],[440+i,510]]) {
          for (const type of ['pointerdown','pointerup'])
            canvas.dispatchEvent(new PointerEvent(type, {pointerId:1,clientX,clientY}));
        }
        canvas.dispatchEvent(new WheelEvent('wheel',{deltaY: i % 2 ? 140 : -140}));
      }
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY: -90}));
      await new Promise(requestAnimationFrame);
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY: 90}));
      await new Promise(requestAnimationFrame);
    });
    await key('m');
    await page.waitForSelector('#sound[aria-pressed=false]');
    await key('m');
    await page.waitForSelector('#sound[aria-pressed=true]');
  }
  await key('m');
  await page.waitForFunction(() => window.probe.audio.state === 'suspended');
  await checkPause(page, true);
  const after = await memory();
  const resources = await page.evaluate(() => {
    const {contexts, timers, allocations} = window.probe;
    return {contexts, pending: timers.size, allocations};
  });
  console.log('✓ stress', baseline, after, resources);
  assert.deepEqual(resources, {contexts:1, pending:0, allocations:0});
  assert(after.usedSize - baseline.usedSize < 2e6 && after.nodes < baseline.nodes + 40);
  assert(after.jsEventListeners < baseline.jsEventListeners + 15);
  await inspect(page);
}

async function fallback(open) {
  const page = await open(390,844,true);
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type,...args) {
      return type === 'webgl2' ? null : original.call(this,type,...args);
    };
  });
  await page.goto('/yunque.html');
  await page.waitForSelector('body.static');
  assert.match(await page.textContent('output'), /WebGL 2.*静态/);
  assert(await page.isVisible('.back') && await page.isHidden('#print'));
  await page.keyboard.press('s');
  assert(await page.isHidden('#collect'));
  await capture(page, 'fallback');
  await page.close();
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
      await verifyPrint(page, 3840, 2400, 'print-clean-wallpaper');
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
      await page.locator('#scroll').press('0');
      await page.waitForTimeout(1100);
      // SwiftShader readback can take longer than the dissolve. Observe the actual
      // uniforms delivered to WebGL, then compare the final rendered palettes.
      await page.evaluate(() => {
        const gl = document.querySelector('#scroll').getContext('webgl2');
        const send = gl.uniform3fv.bind(gl);
        gl.uniform3fv = (loc, v) => {
          send(loc, v);
          if (!loc) return;
          const program = gl.getParameter(gl.CURRENT_PROGRAM);
          const key = gl.getUniformLocation(program, 'hour');
          if (!key) return;
          const [a,b,c] = gl.getUniform(program, key);
          if (a > 0 && b > 0 && Math.abs(a+b-1) < .001) window.mixed = true;
          if (b === 1) window.atDusk = true;
          if (c === 1) window.atNight = true;
        };
      });
      await page.click('#hours button:nth-child(2)');
      await page.waitForFunction(() => window.atDusk);
      assert(await page.evaluate(() => window.mixed), 'dissolve must include intermediate hues');
      const dusk = await capture(page, 'dusk');
      assert((await imageDiff(before, dusk)) > 22, 'dusk');
      await page.click('#hours button:last-child');
      await page.waitForFunction(() => window.atNight);
      const night = await capture(page, 'moon');
      assert((await imageDiff(dusk, night)) > 18, 'night');
      await checkPause(page, true);
      await page.mouse.click(994, 290);
      const lit = await capture(page, 'pavilion');
      const tower = (png) => sharp(png).extract({left:955,top:235,width:80,height:100})
        .removeAlpha().raw().toBuffer();
      const brightness = (buf) => buf.reduce((sum, c) => sum + c, 0) / buf.length;
      assert(brightness(await tower(lit)) - brightness(await tower(night)) > 5, 'tower lights');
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
      await page.touchscreen.tap(308, 269);
      await checkPause(page, true);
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
        await page.locator('#scroll').press('Space');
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
        await exercise(page);
      }
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  await fallback(open);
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
