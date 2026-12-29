import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { preview } from './preview.mjs';

test('首页日期跨年 2027-01-01，三件精选双向循环', async t => {
  const server = preview();
  t.after(()=>server.close());
  await once(server,'listening');
  const browser = await chromium.launch();
  t.after(()=>browser.close());
  const page = await browser.newPage();
  const base = 'http://127.0.0.1:'+server.address().port;
  await page.route('**/library.js', async route=>{
    const response = await route.fetch();
    await route.fulfill({response, body:await response.text()+'\n;featured.splice(0,featured.length,...works.slice(0,3))'});
  });
  await page.goto(base+'/index.html');
  const dates = await page.evaluate(()=>{
    const target = document.createElement('div');
    target.innerHTML = renderUpdates([['2027-01-01','元旦','pond'],['2026-12-31','跨年','lantern']]);
    return Array.from(target.querySelectorAll('time'), el=>[el.dateTime,el.textContent]);
  });
  assert.deepEqual(dates,[['2027-01-01','2027.01.01'],['2026-12-31','2026.12.31']]);
  assert.equal(await page.textContent('#total'),'03');
  await page.click('#prev');
  assert.equal(await page.textContent('.counter b'),'03');
  assert.equal(await page.locator('.meter').evaluate(el=>el.style.getPropertyValue('--progress')),'100%');
  await page.click('#next');
  assert.equal(await page.textContent('.counter b'),'01');
  assert(Math.abs(await page.locator('.meter').evaluate(el=>parseFloat(el.style.getPropertyValue('--progress')))-100/3)<0.001);
});
