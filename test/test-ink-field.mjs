import assert from 'node:assert/strict';
import { once } from 'node:events';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { preview } from './preview.mjs';

const server = preview();
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port + '/ink-field.html';
const errors = [];
let browser;

async function open(width, height, failGL = false) {
  const page = await browser.newPage({
    viewport:{width,height}, isMobile:width<=640, hasTouch:width<=640, reducedMotion:'reduce'
  });
  page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  if (width===320 && !failGL) await page.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      constructor(...args) { super(...args); window.testAudio = this; }
    };
    window.changeVisibility = hidden => {
      Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });
  if (failGL) await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type.startsWith('webgl') ? null : original.call(this, type, ...args);
    };
  });
  await page.goto(url,{timeout:90000});
  return page;
}

async function targets(page) {
  const small = await page.locator('button:visible,a:visible').evaluateAll(els =>
    els.filter(e=>e.offsetWidth<44 || e.offsetHeight<44).map(e=>e.outerHTML));
  assert.deepEqual(small, []);
}

async function shot(page, name) {
  if (process.env.VERIFY_SHOTS)
    await page.screenshot({path:join(process.env.VERIFY_SHOTS,'ink-field-'+name+'.png')});
}

async function fallback(page) {
  await page.waitForSelector('#fallback:visible');
  await page.locator('#fallback img').evaluate(img=>img.decode());
  assert.match(await page.innerText('#fallback'),/WebGL/);
  assert(await page.locator('#fallback button').isVisible());
  assert(!await page.locator('.hud-bottom').isVisible());
}

try {
  browser = await chromium.launch({args:['--enable-unsafe-swiftshader']});
  for (const [width,height] of [[1440,900],[390,844],[320,568]]) {
    const page = await open(width,height);
    await page.waitForFunction(()=>!!window.__ORRERY__,null,{timeout:60000});
    await page.waitForSelector('#loadingOverlay',{state:'detached'});
    assert(!await page.locator('.drawer:visible').count());
    const hud = await page.evaluate(()=>{
      const bars=[...document.body.children].filter(e=>
        e.id!=='stage' && getComputedStyle(e).position==='fixed' &&
        e.offsetHeight && getComputedStyle(e).opacity!=='0');
      return bars.reduce((n,e)=>n+e.getBoundingClientRect().height,0);
    });
    console.log(width,height,hud+'px', (100*hud/height).toFixed(2)+'%');
    assert(hud>0 && hud<=height*.18);
    await targets(page);
    await shot(page,width+'-closed');
    await page.click('#btnTools');
    await page.waitForSelector('#tools:visible');
    await targets(page);
    await shot(page,width+'-open');
    await page.click('#btnAudioMixer');
    await page.waitForSelector('#audioPopover:visible');
    await targets(page);
    await page.keyboard.press('Escape');
    assert(!await page.isVisible('#tools'));
    await page.click('#btnViews');
    await targets(page);
    await page.click('[data-cam=tourbillon]');
    assert.equal(await page.evaluate(()=>window.__ORRERY__.getState().activeCam),'tourbillon');
    assert(!await page.isVisible('#views'));
    await page.click('#btnViews');
    await page.click('[data-cam=hero]');
    await page.click('#btnExplode');
    assert.equal(await page.evaluate(()=>window.__ORRERY__.getState().explodeTarget),1);
    if (width===320) {
      await page.click('#btnSoundMain');
      await page.waitForFunction(()=>window.testAudio?.state==='running');
      await page.click('#btnPause');
      const frozen = await page.evaluate(()=>{
        window.changeVisibility(true);
        return window.__ORRERY__.getState().simTime;
      });
      await page.waitForFunction(()=>window.testAudio.state==='suspended');
      await page.waitForTimeout(250);
      assert.equal(await page.evaluate(()=>window.__ORRERY__.getState().simTime),frozen);
      await page.evaluate(()=>window.changeVisibility(false));
      await page.waitForFunction(t=>window.testAudio.state==='running' && window.__ORRERY__.getState().simTime>t,frozen);
      await page.click('#btnSoundMain');
      await page.click('#btnPause');
      await page.setViewportSize({width:568,height:320});
      await page.waitForSelector('#tools .hud-top',{state:'attached'});
      assert((await page.locator('.hud-bottom').boundingBox()).height <= 320*.18);
      await targets(page);
      await page.click('#btnTools');
      await targets(page);
      await page.keyboard.press('Escape');
      console.log('Background suspension, audio resume and 568×320 controls passed');
    }
    await page.locator('#stage').evaluate(el=>el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    await fallback(page);
    await page.close();
  }
  const offline = await open(320,568,true);
  await fallback(offline);
  await shot(offline,'fallback');
  await offline.close();
  assert.deepEqual(errors,[]);
  console.log('Orrery controls, context loss and static fallback passed');
} finally {
  await browser?.close();
  server.close();
}
