// node test/preview.mjs — loopback only, serves public/ without live bindings.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../public', import.meta.url));
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.mp3': 'audio/mpeg',
};

export function preview(port = 0) {
  const server = createServer(async (req, res) => {
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      // An empty local inbox counter. No letters, room service or outbound requests.
      if (path === '/api/guestbook') {
        return res
          .writeHead(200, { 'Content-Type': 'application/json' })
          .end('{"ok":true,"private":true,"count":0}');
      }
      const file = resolve(root, '.' + (path === '/' ? '/index.html' : path));
      if (!file.startsWith(root + sep) || !(await stat(file)).isFile()) throw Error();
      res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file)
        .on('error', () => res.destroy())
        .pipe(res);
    } catch {
      res.writeHead(404).end();
    }
  });
  return server.listen(port, '127.0.0.1');
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  preview(8787).on('listening', () => console.log('http://127.0.0.1:8787/pond.html  (static preview)'));
}
