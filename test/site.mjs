// node test/site.mjs (Node 22 + Playwright Chromium)
import { chromium } from 'playwright';
import { readdir } from 'node:fs/promises';
import { once } from 'node:events';
import { preview } from './preview.mjs';

const files = (await readdir(new URL('../public/', import.meta.url))).filter((f) => f.endsWith('.html'));
const server = preview();
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const failures = new Set();
const links = new Set(files.map((f) => '/' + f));
const fragments = new Set();
const anchors = new Map();

try {
  const { site } = await (await fetch(base + '/stats.json')).json();
  const count = files.filter((f) => !['404.html', 'm.html'].includes(f)).length;
  if (site.pages !== count) failures.add('stats.json page count');
  for (const width of [1440, 390]) {
    const ctx = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 900 },
      hasTouch: width === 390,
      isMobile: width === 390,
    });
    // Keep the run local and deterministic, including web font fallbacks.
    await ctx.route('**/*', (route) =>
      route
        .request()
        .url()
        .startsWith(base + '/')
        ? route.continue()
        : route.fulfill({ status: 204 }),
    );
    for (const file of [...files, 'index.html?mode=editorial']) {
      const page = await ctx.newPage();
      const fail = (msg) => failures.add(width + ' ' + file + ' ' + msg);
      page.on('pageerror', (e) => fail(e.message));
      page.on('console', (e) => {
        if (e.type() === 'error') fail(e.text().slice(0, 180));
      });
      page.on('response', (r) => {
        if (r.status() >= 400) fail(r.status() + ' ' + r.url());
      });
      try {
        const response = await page.goto(base + '/' + file);
        if (response.status() !== 200) fail('HTTP ' + response.status());
        await page.waitForTimeout(file.startsWith('index') || file === 'ink-field.html' ? 750 : 120);
        const result = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - innerWidth,
          ids: [...document.querySelectorAll('[id]')].map((el) => el.id),
          links: [
            ...document.querySelectorAll('a[href], [data-desk-open], img[src], script[src], link[href]'),
          ]
            .map(
              (el) =>
                new URL(
                  el.dataset.deskOpen || el.getAttribute('href') || el.getAttribute('src'),
                  location.href,
                ),
            )
            .filter((u) => u.origin === location.origin)
            .map((u) => u.pathname + u.hash),
        }));
        if (file === 'lab.html' && (await page.locator('.projects > a').count()) !== site.experiments)
          fail('experiment count');
        if (
          file === 'play.html' &&
          (await page.locator('.game-card:not(.game-card--draft)').count()) !== site.games
        )
          fail('game count');
        if (
          ['index.html', 'play.html', 'lab.html', 'booe.html'].includes(file) &&
          !result.links.includes('/pond.html')
        )
          fail('missing pond link');
        if (result.overflow > 0) fail('overflow ' + result.overflow + 'px');
        anchors.set(new URL(page.url()).pathname, new Set(result.ids));
        for (const link of result.links) {
          links.add(link.split('#')[0]);
          if (link.includes('#')) fragments.add(link);
        }
      } catch (e) {
        fail(e.message);
      }
      await page.close();
    }
    await ctx.close();
    console.log(width, files.length + 1, 'page loads');
    console.log([...failures].filter((item) => item.startsWith(String(width))));
  }
  for (const path of links) {
    const res = await fetch(base + path, { method: 'HEAD' });
    if (res.status !== 200) failures.add(path + ' HTTP ' + res.status);
  }
  for (const link of fragments) {
    const [path, hash] = link.split('#');
    if (anchors.has(path) && !anchors.get(path).has(decodeURIComponent(hash))) failures.add(link);
  }
  console.log(links.size, 'local paths,', fragments.size, 'anchors');
  if (failures.size) {
    console.error([...failures]);
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  server.close();
}
