// Post-build for serving at root on Netlify: point the PWA manifest at "/".
import { readFileSync, writeFileSync } from 'node:fs';
const p = 'dist/manifest.webmanifest';
const m = JSON.parse(readFileSync(p, 'utf8'));
m.start_url = '/';
m.scope = '/';
writeFileSync(p, JSON.stringify(m, null, 2) + '\n');
