// Local-only Chromium harness shared by the page regression tests.
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../public');
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};

module.exports = async function run(test) {
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
    fs.readFile(file, (err, data) => {
      if (err) return res.writeHead(404).end();
      res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
      res.end(data);
    });
  });
  let browser;
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseURL = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
    async function open(width, height, touch = false, options = {}) {
      const page = await browser.newPage({
        baseURL,
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
        deviceScaleFactor: touch ? 2 : 1,
        ...options,
      });
      await page.route('**/*', (route) => {
        const url = route.request().url();
        if (url.startsWith(baseURL + '/')) return route.continue();
        // Some older pages include optional external font stylesheets.
        return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
      });
      return page;
    }
    await test(open);
  } finally {
    await browser?.close();
    server.close();
  }
};
