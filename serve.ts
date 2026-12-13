// Lantern Depths — tiny static server for local play-testing.
// Serves game/ at http://localhost:8080, no dependencies. Run: node serve.ts

import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(join(here, 'game'));
const port = Number.parseInt(process.env.PORT || '8080', 10);

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const server = createServer((req, res) => {
  const rawPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const safePath = normalize(join(root, rawPath === '/' ? 'index.html' : rawPath));
  if (!safePath.startsWith(root + '/') && safePath !== root) {
    res.writeHead(403, { 'content-type': 'text/plain' });
    res.end('forbidden');
    return;
  }
  if (!existsSync(safePath) || !statSync(safePath).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(safePath)] || 'application/octet-stream' });
  createReadStream(safePath).pipe(res);
});

server.listen(port, () => {
  console.log(`Lantern Depths at http://localhost:${port}  (serving game/)`);
});
