// node test/site.mjs (Node 22 + Playwright Chromium)
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readdir, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { preview } from './preview.mjs';

const root = new URL('../public/', import.meta.url);
execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/build-catalog.mjs',root)),'--check'],{stdio:'inherit'});
const {works:entries,sections,categories}=JSON.parse(await readFile(new URL('../data/catalog.json',root),'utf8'));
const updates=JSON.parse(await readFile(new URL('../data/updates.json',root),'utf8'));
const featured=entries.filter(w=>w.featuredRank).sort((a,b)=>a.featuredRank-b.featuredRank);
const files = (await readdir(root)).filter(f => f.endsWith('.html'));
const readers = entries.filter(w=>w.type===2 || ['job-radar','resume-studio'].includes(w.id)).map(w=>w.id);
const archives = ['procurement','hermes','reddit','m'];
const hubs = [...sections.map(w=>w.id),'404'];
const games=entries.filter(w=>w.type===4).sort((a,b)=>(a.playRank??Infinity)-(b.playRank??Infinity)).map(w=>w.id);
const works=entries.map(w=>w.id);
const variants = ['index.html?skin=warm','index.html?skin=night','index.html?mode=paper',
  'index.html?mode=editorial','courtyard.html?mode=editorial'];
const stylesAndPages = (await readdir(root,{recursive:true})).filter(f=>/\.(html|css)$/i.test(f));
let fontHits = 0;
for (const file of stylesAndPages) {
  const source = await readFile(new URL(file.replaceAll('\\','/'),root),'utf8');
  const hits = source.match(/fonts\.(?:googleapis|gstatic)\.com/gi)?.length || 0;
  if (hits) console.error(file,hits);
  fontHits += hits;
}
assert.equal(fontHits,0,'external Google Fonts references');
console.log(stylesAndPages.length,'HTML/CSS files, Google Fonts:',fontHits);
const server = preview();
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
const failures = new Set();
const links = new Set([...files, ...variants, 'india-report.pdf','stats.json'].map(f => '/' + f));
let browser;

async function checkHome(page, file) {
  const skin = file.endsWith('night') ? 'night' : 'warm';
  const other = skin === 'warm' ? 'night' : 'warm';
  async function check(value) {
    await page.waitForSelector('html[data-skin='+value+'] #theme[aria-checked='+String(value==='night')+']');
    const box = await page.locator('h1').boundingBox();
    assert(box && box.y >= 0 && box.y+box.height <= page.viewportSize().height, 'headline outside viewport');
    assert.equal(await page.locator('h1').textContent(), featured[0].title);
    assert(await page.locator('#still').evaluate(e=>e.naturalWidth>0));
    if (value === 'warm') assert.equal(await page.locator('.projection').evaluate(e=>getComputedStyle(e).borderLeftWidth),'6px');
  }
  await check(skin);
  const latest=updates.map(u=>u.date).sort().reverse().slice(0,3);
  assert.deepEqual(await page.locator('#dates time').allTextContents(),latest.map(d=>d.replaceAll('-','.')));
  await page.click('#theme');
  await check(other);
  await page.click('#theme');
  await check(skin);
  for (const [i,{id}] of featured.entries()) {
    const progress=await page.locator('.meter').evaluate(el=>parseFloat(el.style.getPropertyValue('--progress')));
    assert(Math.abs(progress-100*(i+1)/featured.length)<0.001);
    assert.equal(await page.getAttribute('#enter','href'),id+'.html');
    await page.click('#next');
  }
  await page.click('#save');
  await page.click('#saved');
  assert.equal(await page.locator('#cards a').count(),1);
  assert.equal(await page.getAttribute('#cards a','href'),featured[0].id+'.html');
  await page.click('#saved');
  await page.click('#save');
  await page.click('#cards [data-work=pond]');
  assert.equal(await page.getAttribute('dialog[open] .links a','href'),'pond.html');
  await page.keyboard.press('Escape');
  for (const [query,id] of [['resume-studio','resume-studio'],['AI','agent-memory'],['鸭哥','axioms'],['联机','gomoku'],['剪纸','courtyard'],['庭院','courtyard']]) {
    await page.keyboard.press('Control+k');
    await page.fill('dialog input',query);
    await page.click('#results [data-work='+id+']');
    assert.equal(await page.getAttribute('dialog .links a.primary','href'),id+'.html'+(id==='axioms'?'#a05':''));
    await page.keyboard.press('Escape');
  }
}

async function checkLibrary(page, site) {
  const paths = await page.locator('.projects a').evaluateAll(els=>els.map(e=>e.getAttribute('href')));
  assert.deepEqual(paths.sort(), works.map(id=>id+'.html').sort());
  assert.equal(paths.length,site.experiments+site.games);
  for (const filter of [...categories.keys()].reverse()) {
    const count=entries.filter(w=>!filter || w.type===filter).length;
    await page.click('[data-filter="'+filter+'"]');
    assert.equal(await page.locator('.projects a').count(),count);
  }
  await page.click('#list');
  assert.equal(await page.locator('.rows .card').count(),works.length);
  await page.click('#grid');
  await page.locator('#cards img').evaluateAll(els=>Promise.all(els.map(e=>{e.loading='eager';return e.decode()})));
}

async function checkLetter(page) {
  let payload;
  await page.route('**/api/guestbook',route=>{
    if (route.request().method()==='POST') payload=route.request().postDataJSON();
    return route.fulfill({json:{ok:true,count:1}});
  });
  assert((await page.locator('#msgContent').boundingBox()).y<520,'letter body too low');
  await page.fill('#msgContent','本机测试');
  await page.fill('#msgName','测试');
  await page.click('#submitBtn');
  await page.waitForSelector('#sendStage:not([hidden])');
  assert.deepEqual(payload,{content:'本机测试',name:'测试',contact:'',website:''});
  await page.reload();
  assert.equal(await page.textContent('.receipt-item__content'),'本机测试');
}

// Measure actual controls, including controls inside flex or disclosure wrappers.
async function checkHeader(page) {
  const bad=await page.locator('header.wrap,header.mast').evaluate(header=>{
    const els=[...header.querySelectorAll('a,button,summary')].filter(el=>el.getClientRects().length);
    const errors=[];
    for (const [i,a] of els.entries()) {
      const r=a.getBoundingClientRect();
      if (r.left<0 || r.right>innerWidth || r.width<1) errors.push(a.innerText+' outside');
      for (const b of els.slice(i+1)) {
        const s=b.getBoundingClientRect();
        if (r.left<s.right && r.right>s.left && r.top<s.bottom && r.bottom>s.top)
          errors.push(a.innerText+' overlaps '+b.innerText);
      }
    }
    return errors;
  });
  assert.deepEqual(bad,[]);
}

async function checkUpgrade(page, file, width) {
  if (file==='m.html') await page.waitForURL('**/index.html');
  const previous = await page.getAttribute('html','data-skin');
  const next = previous==='night'?'warm':'night';
  await page.click('#theme');
  assert.equal(await page.getAttribute('html','data-skin'),next);
  assert.equal(await page.evaluate(()=>localStorage.getItem('booe.skin')),next);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  await page.click('#theme');
  if (file==='procurement.html') {
    const initial = await page.innerText('#result');
    await page.fill('#search','__no_jobs__');
    assert.equal(await page.locator('.job').count(),0);
    await page.fill('#search','');
    assert.equal(await page.innerText('#result'),initial);
    await page.selectOption('#scope','all');
    await page.selectOption('#order','b');
    await page.click('#next');
    assert.match(await page.innerText('#page'),/^2 /);
    await page.selectOption('#company',{index:1});
    assert.match(await page.innerText('#page'),/^1 /);
    assert(await page.locator('.job').count()>0);
  }
  if (file==='hermes.html' || file==='reddit.html') {
    assert.match(await page.textContent('#updatedAt'),/2026-08-22 18:49/);
    const hermes = file==='hermes.html';
    assert.equal(await page.locator(hermes?'.model-row':'.post-item').count(),hermes?5:12);
  }
  if (file==='resume-studio.html') {
    const cards = page.locator('[data-style]');
    assert.equal(await cards.count(),6);
    for (const button of await cards.all()) {
      await button.click();
      const style=await button.getAttribute('data-style');
      assert.equal(await page.getAttribute('#preview img','src'),'assets/resume-studio/'+style+'.webp');
      await page.locator('#preview img').evaluate(img=>img.decode());
    }
    await page.click('#preview');
    await page.click('#zoom');
    assert(await page.isVisible('dialog[open] .sheet.full'));
    await page.keyboard.press('Escape');
    assert(!await page.isVisible('dialog'));
    await page.context().grantPermissions(['clipboard-read','clipboard-write']);
    for (const button of await page.locator('[data-copy]').all()) {
      await button.click();
      await page.waitForFunction(el=>el.textContent==='已复制',await button.elementHandle());
      assert.equal((await page.evaluate(()=>navigator.clipboard.readText())).replaceAll('\r\n','\n'),await page.textContent('#'+await button.getAttribute('data-copy')));
    }
  }
}

async function geometry(page, file, width) {
  if (width===390 && file==='axioms.html') {
    const box=await page.locator('#tbl-all-axioms').boundingBox();
    assert(box.width>=300 && box.height<140,'caption '+JSON.stringify(box));
    assert(await page.locator('.table-scroll:has(#tbl-all-axioms)').evaluate(e=>e.scrollHeight<=e.clientHeight+1));
    console.log('axioms caption',box.width,'x',box.height);
  }
  if (width===390 && file==='zishen.html') {
    const cells=await page.locator('#ziwei-grid .palace-cell').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().width));
    assert.equal(cells.length,12);
    assert(Math.min(...cells)>=120,'palace widths '+cells);
    console.log('12 palaces, minimum width',Math.min(...cells));
  }
  if (file==='job-radar.html' && width<=390) {
    assert(await page.locator('.hero-actions').evaluate(e=>e.scrollWidth<=e.clientWidth &&
      [...e.children].every(a=>a.scrollWidth<=a.clientWidth && a.getBoundingClientRect().right<=innerWidth)));
  }
}

try {
  browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
  const {site}=await (await fetch(base+'/stats.json')).json();
  assert.equal(site.pages,files.filter(f=>!['404.html','m.html'].includes(f)).length);
  assert.equal(site.pages,entries.length+sections.length);
  assert.equal(site.games,games.length);
  assert.equal(site.experiments,entries.filter(w=>w.type!==4).length);
  assert.equal(site.site_updated_at,[...updates.map(u=>u.date),...entries.map(w=>w.publishedAt)].sort().at(-1));
  for(const file of ['index.html','lab.html']) {
    const source=await readFile(new URL(file,root),'utf8');
    assert(source.includes('<sup>'+works.length+'</sup>'));
    assert(source.includes('name="catalog-version" content="'+site.version+'"'));
    for (const id of works) assert(source.includes('href="'+id+'.html"'), 'static link '+id);
  }
  for (const width of [1440,390,561,320]) {
    const full = width===1440 || width===390;
    const ctx=await browser.newContext({baseURL:base,viewport:{width,height:width===1440?900:844},
      hasTouch:width<600,isMobile:width<600,reducedMotion:'reduce'});
    // No live services or remote fonts during the regression run.
    await ctx.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.fulfill({status:204}));
    const anchors=new Map(),fragments=new Set();
    const cases=full?[...files,...variants]:[...hubs,...readers,...archives,...games].map(s=>s+'.html');
    for (const file of cases) {
      const page=await ctx.newPage();
      page.setDefaultTimeout(10000);
      const fail=msg=>failures.add(width+' '+file+' '+msg);
      page.on('pageerror',e=>fail(e.message));
      page.on('console',e=>{if(e.type()==='error')fail(e.text().slice(0,180))});
      page.on('response',r=>{if(r.status()>=400)fail(r.status()+' '+r.url())});
      try {
        const response=await page.goto('/'+file,{timeout:60000});
        assert.equal(response.status(),200);
        if (file.startsWith('index.html?mode=')) {
          await page.waitForURL(base+'/'+file.replace('index','courtyard'));
          assert.equal(await page.getAttribute('html','data-view-mode'),file.split('=')[1]);
        }
        if (page.url().includes('courtyard.html') && await page.getAttribute('html','data-view-mode')==='paper') {
          await page.waitForFunction(()=>!!window.__booeDesk?.walkToZone,null,{timeout:60000});
          await page.waitForSelector('.is-entered .pdesk-brand-card a[href="./"]',{timeout:60000});
        }
        await page.waitForTimeout(file==='ink-field.html'?750:120);
        const result=await page.evaluate(()=>({
          ids:[...document.querySelectorAll('[id]')].map(e=>e.id),
          links:[...document.querySelectorAll('a[href],[data-desk-open],img[src],script[src],link[href],source[src],audio[src],form[action]')]
            .map(e=>new URL(e.dataset.deskOpen||e.getAttribute('href')||e.getAttribute('action')||e.getAttribute('src'),document.baseURI))
            .filter(u=>u.origin===location.origin).map(u=>u.pathname+u.search+u.hash),
          overflow:document.documentElement.scrollWidth-innerWidth,
        }));
        if(result.overflow>0)fail('overflow '+result.overflow+'px');
        anchors.set(new URL(page.url()).pathname,new Set(result.ids));
        for(const link of result.links){
          links.add(link.split('#')[0]);
          if(link.includes('#'))fragments.add(link);
        }
        if(['index.html','play.html','lab.html','booe.html'].includes(file))
          assert(result.links.includes('/pond.html'),'missing pond link');
        const entry=entries.find(w=>file===w.id+'.html');
        if (entry?.inResumeBrowsing) {
          assert.equal(await page.evaluate(()=>localStorage.getItem('booe:last-visited')),entry.id);
        }
        if (file==='lantern.html') {
          assert.equal(await page.locator('#hand button').count(),7);
          assert.equal(await page.locator('#lamps span').count(),7);
          assert(await page.locator('#seal').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
          assert(await page.locator('button:visible,header a').evaluateAll(nodes=>
            nodes.every(n=>n.offsetWidth>=44 && n.offsetHeight>=44)));
          await page.click('#hand button:first-child');
          await page.click('#seal');
          await page.waitForFunction(()=>document.querySelector('#round').textContent==='第 2 盏');
        }
        if (file==='courtyard.html?mode=editorial') {
          const expected=[...entries,...sections].filter(w=>w.inRandomTour).map(w=>w.id+'.html');
          assert.deepEqual(await page.evaluate(()=>booeTourStops.map(w=>w.href)),expected);
        }
        await geometry(page,file,width);
        if(await page.locator('#theme').count())await checkHeader(page);
        if([...archives,'resume-studio'].includes(file.split('.')[0])) await checkUpgrade(page,file,width);
        if(!full)continue;
        if(file==='lab.html')await checkLibrary(page,site);
        if(file==='play.html')assert.deepEqual(await page.locator('.game-card').evaluateAll(els=>els.map(e=>e.getAttribute('href'))),games.map(id=>id+'.html'));
        if(file==='talk.html'&&width===390)await checkLetter(page);
        if(file==='index.html'||file.startsWith('index.html?skin='))await checkHome(page,file);
        if(readers.includes(file.split('.')[0])){
          await page.click('#font-toggle');
          assert.equal(await page.getAttribute('#font-toggle','aria-pressed'),'true');
          assert(await page.locator('#contents').isVisible());
        }
      } catch(e) {fail(e.message.slice(0,480))}
      finally {await page.close()}
    }
    if(full)for(const link of fragments){
      const url=new URL(link,base);
      const path=url.pathname==='/'?'/index.html':url.pathname;
      if(!anchors.get(path)?.has(decodeURIComponent(url.hash.slice(1)))) failures.add(width+' missing anchor '+link);
    }
    await ctx.close();
    console.log(width,cases.length,'page loads,',fragments.size,'anchors', [...failures].filter(s=>s.startsWith(String(width))));
  }
  for(const path of links){
    const res=await fetch(base+path,{method:'HEAD',redirect:'manual'});
    if(res.status!==200)failures.add(path+' HTTP '+res.status);
  }
  console.log(links.size,'local paths');
  if(failures.size){console.error([...failures]);process.exitCode=1}
  else console.log('All site checks passed');
} finally {
  await browser?.close();
  server.close();
}
