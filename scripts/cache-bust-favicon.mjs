// Expo appends <link rel="icon" href="/favicon.ico"> after +html.tsx renders.
// Point that link at the same cache-bust query as the explicit icon link.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const from = 'href="/favicon.ico"';
const to = 'href="/favicon.ico?v=3"';

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      walk(path);
      continue;
    }
    if (!name.endsWith('.html')) continue;
    const html = readFileSync(path, 'utf8');
    if (!html.includes(from)) continue;
    writeFileSync(path, html.replaceAll(from, to));
  }
}

walk(new URL('../dist', import.meta.url).pathname);
