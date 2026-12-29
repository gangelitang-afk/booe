// node test/pond.mjs — same local setup as site.mjs
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { preview } from './preview.mjs';
import { shoal, swim } from '../public/assets/pond/koi.js';

function checkFish(w, h) {
  const fish = shoal(w, h);
  const food = Array.from({ length: 6 }, (_, i) => ({ x: w / 2 + i, y: h / 2 + i }));
  let bites = 0;
  for (let step = 0; step < 1800; step++) {
    for (const f of fish) {
      swim(f, fish, w, h, 1 / 30, step / 30, food, null);
      if (f.jaw === 1) bites++;
      assert.ok(f.x >= 0 && f.x <= w && f.y >= 0 && f.y <= h, 'fish stays in the pond');
    }
    if (step === 180) assert.equal(food.length, 0, 'all six grains eaten within six seconds');
  }
  assert.equal(bites, 6, 'one ripple per bite');
}

const server = preview();
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];

async function open(url, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: width === 390 ? 3 : 1,
    hasTouch: width < 600,
    isMobile: width < 600,
    reducedMotion: 'reduce',
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text());
  });
  await page.route('**/*', (route) =>
    route
      .request()
      .url()
      .startsWith(base + '/')
      ? route.continue()
      : route.fulfill({ status: 204 }),
  );
  await page.goto(base + url);
  await page.evaluate(() => document.fonts.ready);
  return page;
}
async function stampProof(page) {
  const old = await page.getAttribute('#print', 'src');
  await page.click('#style');
  await page.waitForFunction(
    (prev) => document.querySelector('#save').href && document.querySelector('#print').src !== prev,
    old,
  );
  await page.evaluate(() => document.querySelector('#print').decode());
}
async function checkPond(width, height) {
  const page = await open('/pond.html', width, height);
  const picture = (selector) => page.locator(selector).evaluate((canvas) => canvas.toDataURL());
  const scene = () => picture('#water');
  assert.equal(await page.getAttribute('#pause', 'aria-pressed'), 'true');
  assert.equal(await page.locator('#water').evaluate(el => el.width), width * (width === 390 ? 3 : 1));
  assert.ok(await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('header, .seasons, #hide, .inscription, .hint')]
      .map(el => el.getBoundingClientRect()).filter(r => r.width && r.height);
    return boxes.every((a, i) => a.left >= 0 && a.right <= innerWidth && a.bottom <= innerHeight &&
      boxes.slice(i + 1).every(b => a.right <= b.left || b.right <= a.left ||
        a.bottom <= b.top || b.bottom <= a.top));
  }), 'visible tools and title fit without collisions');
  const first = await scene();
  const plants = new Set();
  for (const i of [0, 1, 2, 3]) {
    await page.click('[data-season="' + i + '"]');
    plants.add(await picture('#plants'));
    assert.equal(await page.locator('.seasons [aria-pressed=true]').count(), 1);
  }
  assert.equal(plants.size, 4);
  assert.ok(first !== (await scene()), 'winter snow replaces summer petals');
  await page.click('[data-season="1"]');
  assert.ok(first === (await scene()), 'season switch preserves frozen fish');
  await page.click('[data-season="3"]');
  const beforeFeed = await scene();
  await page.click('#pause');
  if (width < 600) await page.touchscreen.tap(width / 2, height / 2);
  else await page.mouse.click(width / 2, height / 2);
  await page.waitForTimeout(150);
  await page.click('#pause');
  const still = await scene();
  assert.ok(still !== beforeFeed, 'canvas changed');
  const pellets = await page.evaluate(() => {
    const c = document.querySelector('#water').getContext('2d');
    const { width, height } = c.canvas;
    const pixels = c.getImageData(width / 2 - 70, height / 2 - 70, 140, 140).data;
    return pixels.some((v, i) => i % 4 === 0 && v === 141 && pixels[i + 1] === 68 && pixels[i + 2] === 30);
  });
  assert.ok(pellets, 'tap actually dropped feed');
  await page.waitForTimeout(120);
  assert.ok(still === (await scene()), 'pause freezes the scene');
  await page.click('#hide');
  assert.equal(await page.isVisible('#seal'), false);
  await page.keyboard.press('Escape');
  await page.click('#seal');
  await page.fill('#name', '闲来观鱼');
  await stampProof(page);
  const download = page.waitForEvent('download');
  await page.click('#save');
  const png = await download;
  assert.equal(png.suggestedFilename(), '一池游鱼·寒汀.png');
  assert.equal(await png.failure(), null);
  const [pw, ph, fits] = await page.evaluate(() => {
    const img = document.querySelector('#print');
    const d = document.querySelector('dialog');
    return [img.naturalWidth, img.naturalHeight, d.scrollWidth <= d.clientWidth];
  });
  assert.ok(pw >= width && ph >= height && fits, [pw, ph, fits].join(','));
  await page.keyboard.press('Escape');
  assert.equal(await page.getAttribute('#pause', 'aria-pressed'), 'true');
  await page.click('#pause');
  await page.focus('#water');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.mouse.move(width / 3, height / 2);
  await page.mouse.down();
  await page.mouse.move(width * 0.66, height / 2, { steps: 8 });
  await page.mouse.up();
  await page.click('#sound');
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'true');
  await page.click('#sound');
  await page.waitForSelector('#sound[aria-pressed=false]:enabled');
  await page.goto(base + '/index.html?mode=editorial');
  assert.equal(await page.getAttribute('#resume-browsing', 'href'), 'pond.html');
  await page.close();
  console.log(width, height, 'controls, resume & PNG', pw, ph);
}

async function checkDesk() {
  const { works, sections } = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url)));
  const tour = [...works,...sections].filter(w=>w.inRandomTour);
  const page = await open('/index.html?mode=paper', 1160, 780);
  await page.waitForFunction(() => Boolean(window.__booeDesk));
  await page.dblclick('[data-dock-zone=lab]');
  await page.click('#tab-lab-tool');
  await page.click('#panel-lab-tool [data-desk-open="pond.html"]');
  const frame = page.frameLocator('#pdesk-reader-frame');
  await frame.locator('#water').waitFor();
  assert.equal(await frame.locator('.back').isVisible(), false);
  await frame.locator('#seal').click();
  await frame.locator('#save[href]').waitFor();
  await frame.locator('.close').click();
  await page.click('[data-close-dialog]');
  await page.dblclick('[data-dock-zone=random]');
  await page.waitForSelector('#fortune-again');
  const desk = await page.evaluate(() => {
    const titles = [];
    for (let i = 0; i < booeTourStops.length; i++) {
      if (i) document.querySelector('#fortune-again').click();
      titles.push(document.querySelector('#fortune-title').textContent);
    }
    return titles;
  });
  assert.deepEqual(desk.sort(),tour.map(w=>w.tour?.title || w.title).sort());
  assert.ok(desk.includes('resume-studio 简历工程工作台'));
  assert.ok(desk.includes('一池游鱼'));
  assert.ok(desk.includes('云阙 · 指尖金山水'));
  await page.goto(base + '/index.html?mode=editorial');
  await page.click('#random-tour-btn');
  const stops = await page.evaluate(() => {
    const links = [];
    for (let i = 0; i < booeTourStops.length; i++) {
      if (i) document.querySelector('#tour-next').click();
      links.push(document.querySelector('#tour-go').getAttribute('href'));
    }
    return links;
  });
  assert.deepEqual(stops.sort(),tour.map(w=>w.id+".html").sort());
  assert.ok(stops.includes('resume-studio.html'));
  assert.ok(stops.includes('pond.html'));
  assert.ok(stops.includes('yunque.html'));
  for (const stop of stops) assert.equal((await fetch(base + '/' + stop, { method: 'HEAD' })).status, 200);
  await page.close();
  console.log('Desk reader and both tours passed');
}

try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [320, 568],
    [844, 390],
  ]) {
    checkFish(width, height);
    await checkPond(width, height);
  }
  await checkDesk();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
