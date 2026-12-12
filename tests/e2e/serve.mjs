// Tiny static server for the web export, the way GitHub Pages serves it:
// /mifgash/<file> is dist/<file>, /mifgash/<route> is dist/<route>.html and
// anything else is dist/404.html. Local only (binds to localhost).
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const DIST = join(import.meta.dirname, '..', '..', 'dist');
const BASE = '/mifgash';
const PORT = Number(process.env.E2E_PORT ?? 8081);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

// A file inside dist for the request path, or null.
function resolve(path) {
  const rel = normalize(decodeURIComponent(path)).replace(/^[/\\]+/, '');
  for (const candidate of [rel || 'index.html', `${rel}.html`, join(rel, 'index.html')]) {
    const file = join(DIST, candidate);
    if (!file.startsWith(DIST + sep)) return null;
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
}

function send(res, status, file) {
  res.writeHead(status, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
}

createServer((req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');
  if (pathname === '/' || pathname === BASE) {
    res.writeHead(302, { location: `${BASE}/` });
    res.end();
    return;
  }
  const file = pathname.startsWith(`${BASE}/`) ? resolve(pathname.slice(BASE.length)) : null;
  if (file) send(res, 200, file);
  else send(res, 404, join(DIST, '404.html'));
}).listen(PORT, 'localhost', () => console.log(`Serving dist on http://localhost:${PORT}${BASE}/`));
