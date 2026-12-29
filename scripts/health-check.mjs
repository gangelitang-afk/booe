// GET only. No headers with credentials, cookies, response bodies or target URLs in the report.
import { parseArgs } from 'node:util';

const report = {ok:false, pages:0, stylesheets:0, version:null, stats:false, anonymous:false, externalFonts:0, failures:[]};
async function inspect() {
  const {values} = parseArgs({options:{'base-url':{type:'string',default:'https://booe.xyz'}}});
  const base = new URL(values['base-url']);
  if (!['http:','https:'].includes(base.protocol) || base.username || base.password ||
      base.pathname!=='/' || base.search || base.hash) throw Error();
  const {works,pages,site:expected} = await import('./catalog-meta.mjs');
  const {version} = expected;
  const styles = new Set();
  const failures = report.failures;

  async function get(path, mime) {
    let url = new URL(path,base);
    const clean = path.replace(/\.html$/,'');
    for (let i=0;i<3;i++) {
      // Allow only the clean-URL redirect of this exact static page.
      if (url.origin!==base.origin || url.username || url.password || url.search || url.hash ||
          ![path,clean,clean+'/'].includes(url.pathname)) throw Error();
      const res = await fetch(url,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(12000)});
      if (res.status>=300 && res.status<400 && res.headers.has('location')) {
        await res.body?.cancel();
        url = new URL(res.headers.get('location'),url);
        continue;
      }
      if (res.status!==200 || !mime.test(res.headers.get('content-type')||'')) throw Error();
      return res.text();
    }
    throw Error();
  }
  function scan(source,path) {
    const parent = new URL(path,base);
    const external = raw=>new URL(raw,parent).origin!==base.origin;
    if (/fonts\.(googleapis|gstatic)\.com/i.test(source)) report.externalFonts++;
    for (const [face] of source.matchAll(/@font-face\s*\{[^}]*\}/gi)) {
      for (const [,url] of face.matchAll(/url\(\s*['"]?([^'")\s]+)/gi)) {
        if (!url.startsWith('data:') && external(url)) report.externalFonts++;
      }
    }
    function stylesheet(raw) {
      const url = new URL(raw,parent);
      if (external(raw)) { report.externalFonts++; return; }
      if (!/^\/(?:assets|fonts)\/[\w./-]+\.css$/i.test(url.pathname)) throw Error();
      styles.add(url.pathname);
    }
    for (const [tag] of source.matchAll(/<link\b[^>]*>/gi)) {
      const href = tag.match(/\bhref\s*=\s*["']?([^"'\s>]+)/i)?.[1];
      if (!href) continue;
      if (/\brel\s*=\s*["']?stylesheet\b/i.test(tag)) stylesheet(href);
      if (/\bas\s*=\s*["']?font\b/i.test(tag) && external(href)) report.externalFonts++;
    }
    for (const [,href] of source.matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)/gi)) stylesheet(href);
  }
  async function check(label,fn) {
    try { await fn(); } catch { failures.push(label); }
  }
  await check('stats',async ()=>{
    const {site} = JSON.parse(await get('/stats.json',/application\/json/i));
    if (Object.entries(expected).some(([key,value])=>site[key]!==value)) throw Error();
    report.stats=true;
    report.version=version;
  });
  await check('library',async ()=>{
    const js = await get('/assets/v2/library.js',/javascript/i);
    if (!js.split('\n')[0].includes(version)) throw Error();
  });
  for (const {id} of pages) await check('page/'+id,async ()=>{
    if (!/^[a-z0-9-]+$/.test(id)) throw Error();
    const path = id==='index'?'/':'/'+id+'.html';
    const html = await get(path,/text\/html/i);
    if (!/<title\b[^>]*>[^<]+<\/title>/i.test(html)) throw Error();
    if (['index','lab'].includes(id) &&
        (!html.includes('name="catalog-version" content="'+version+'"') ||
         !html.includes('<sup>'+works.length+'</sup>'))) throw Error();
    scan(html,path);
    report.pages++;
  });
  for (const path of styles) await check('css/'+report.stylesheets,async ()=>{
    scan(await get(path,/text\/css/i),path);
    report.stylesheets++;
  });
  if (report.externalFonts) failures.push('external-fonts');
  await check('anonymous',async ()=>{
    const data = JSON.parse(await get('/api/guestbook',/application\/json/i));
    if (data.ok!==true || data.private!==true || !Number.isSafeInteger(data.count) || data.count<0 ||
        Object.keys(data).some(k=>!['ok','private','count'].includes(k))) throw Error();
    report.anonymous=true;
  });
  report.ok = failures.length===0;
}
try { await inspect(); } catch { report.failures.push('configuration'); }
console.log(JSON.stringify(report));
if (!report.ok) process.exitCode=1;
