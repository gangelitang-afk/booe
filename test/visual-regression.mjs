// node test/visual-regression.mjs [--update] · Playwright Chromium + sharp
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { preview } from './preview.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sharp = require('sharp');
assert(process.argv.slice(2).every(arg=>arg==='--update'),'usage: node test/visual-regression.mjs [--update]');
const update = process.argv.includes('--update');
const dir = new URL('./baselines/',import.meta.url);
const cases = {
  index: '#still', lab: '#cards img', 'resume-studio': '#preview img',
  gomoku: '#board svg', lantern: '#hand button', courtyard: '#paper-world-shell.is-entered canvas'
};
const sizes = [[1440,900],[390,844]];
const expected = [];
const errors = [];
const server = preview();
await once(server,'listening');
const baseURL = 'http://127.0.0.1:'+server.address().port;
let browser;

async function capture(id, width, height) {
  const mobile = width === 390;
  const page = await browser.newPage({
    baseURL, viewport:{width,height}, isMobile:mobile, hasTouch:mobile, deviceScaleFactor:1,
    locale:'zh-CN', timezoneId:'Asia/Shanghai', colorScheme:'light', reducedMotion:'reduce',
    serviceWorkers:'block'
  });
  try {
    page.on('pageerror', e=>errors.push([id,e.message]));
    page.on('console', m=>{ if(m.type()==='error') errors.push([id,m.text()]); });
    await page.route('**/*',route=>route.request().url().startsWith(baseURL+'/') ?
      route.continue() : route.fulfill({status:204}));
    await page.clock.setFixedTime(new Date('2026-12-29T04:00:00Z'));
    await page.addInitScript(()=>{
      // Stop the courtyard before its first real-time frame, then use its capture clock.
      if (location.pathname==='/courtyard.html') {
        Object.defineProperty(window,'__papercraft',{configurable:true,set(scene){
          scene.setPaused(true);
          Object.defineProperty(window,'__papercraft',{value:scene,writable:true,configurable:true});
        }});
      }
      let seed = 42;
      Math.random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 2**32);
    });
    const response = await page.goto('/'+id+'.html',{timeout:90000});
    assert.equal(response.status(),200);
    await page.addStyleTag({content:`*,*::before,*::after {
      animation:none !important; transition:none !important; caret-color:transparent !important;
      scroll-behavior:auto !important;
    }`});
    await page.waitForSelector(cases[id],{timeout:90000});
    await page.evaluate(async ()=>{
      await document.fonts.ready;
      await Promise.all([...document.images].filter(img=>{
        const box = img.getBoundingClientRect();
        return img.getAttribute('src') && box.width && box.top < innerHeight && box.bottom > 0;
      }).map(img=>img.decode()));
      if (window.__papercraft) {
        window.__papercraft.restart();
        window.__papercraft.step(4);
      }
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    return await page.screenshot({animations:'disabled',caret:'hide'});
  } finally {
    await page.close();
  }
}

async function pixels(buffer,width,height) {
  const {data,info} = await sharp(buffer).removeAlpha().raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height,info.channels],[width,height,3]);
  return data;
}

try {
  if (update) await mkdir(dir,{recursive:true});
  browser = await chromium.launch({args:['--enable-unsafe-swiftshader','--force-color-profile=srgb']});
  for (const [width,height] of sizes) for (const id of Object.keys(cases)) {
    const name = `${id}-${width}x${height}.webp`;
    expected.push(name);
    const path = new URL(name,dir);
    const png = await capture(id,width,height);
    const actual = await pixels(png,width,height);
    if (update) {
      assert.deepEqual(errors,[]);
      await writeFile(path, await sharp(png).webp({lossless:true,effort:4}).toBuffer());
      console.log('Updated',name);
      continue;
    }
    const baseline = await pixels(await readFile(path),width,height);
    let changed = 0;
    // Ignore small antialiasing variations. Fail above 0.1% changed pixels.
    for (let i=0;i<actual.length;i+=3) {
      if (Math.abs(actual[i]-baseline[i])>20 || Math.abs(actual[i+1]-baseline[i+1])>20 ||
          Math.abs(actual[i+2]-baseline[i+2])>20) changed++;
    }
    const ratio = changed/(width*height);
    console.log(name,changed,'pixels',(ratio*100).toFixed(4)+'%');
    if (ratio>0.001) errors.push([name,changed]);
  }
  assert.deepEqual((await readdir(dir)).sort(),expected.sort());
  assert.deepEqual(errors,[]);
  console.log(expected.length,'visual checks passed');
} finally {
  await browser?.close();
  server.close();
}
