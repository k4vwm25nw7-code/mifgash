// Regenerates assets/images/bg/w1.webp, the topographic contour tile behind the home tutor list.
// Usage: node scripts/make-bg-tile.mjs   (needs the dev dependency @playwright/test and Google Chrome)
import { chromium } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const TILE = 720; // points; rendered at 1.5x
const SCALE = 1.5;
const SEED = 7;
const GRID = 480;
const LEVEL_STEP = 0.05;
const MAJOR_EVERY = 5;
const ALPHA_LEVELS = 16; // posterized coverage keeps the lossless WebP small with no visible banding
const VIOLET = [109, 40, 217];
const TAU = Math.PI * 2;
const OUT = fileURLToPath(new URL('../assets/images/bg/w1.webp', import.meta.url));

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round1 = (n) => Math.round(n * 10) / 10;

// Contour lines of a smooth field that repeats every tile, found with marching squares.
function contourPaths() {
  const r = rng(SEED);
  const comps = [];
  for (let i = 0; i < 9; i++) {
    let kx = Math.floor(r() * 7) - 3;
    let ky = Math.floor(r() * 7) - 3;
    if (kx === 0 && ky === 0) kx = 1;
    comps.push({ kx, ky, a: (0.6 + r() * 0.8) / Math.pow(Math.hypot(kx, ky), 0.9), p: r() * TAU });
  }
  const w1 = r() * TAU;
  const w2 = r() * TAU;
  const field = (u, v) => {
    const uu = u + 0.05 * Math.sin(TAU * 2 * v + w1);
    const vv = v + 0.05 * Math.sin(TAU * 3 * u + w2);
    return comps.reduce((s, c) => s + c.a * Math.sin(TAU * (c.kx * uu + c.ky * vv) + c.p), 0);
  };
  const g = [];
  let lo = Infinity;
  let hi = -Infinity;
  for (let j = 0; j < GRID; j++) {
    const row = new Float64Array(GRID);
    for (let i = 0; i < GRID; i++) {
      row[i] = field(i / GRID, j / GRID);
      lo = Math.min(lo, row[i]);
      hi = Math.max(hi, row[i]);
    }
    g.push(row);
  }
  const cell = TILE / GRID;
  const minor = [];
  const major = [];
  const table = {
    1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]],
    8: [[2, 3]], 9: [[0, 2]], 10: [[0, 1], [2, 3]], 11: [[1, 2]], 12: [[1, 3]], 13: [[0, 1]], 14: [[3, 0]],
  };
  for (let n = Math.ceil(lo / LEVEL_STEP); n <= Math.floor(hi / LEVEL_STEP); n++) {
    const lv = n * LEVEL_STEP;
    const out = n % MAJOR_EVERY === 0 ? major : minor;
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const i2 = (i + 1) % GRID;
        const j2 = (j + 1) % GRID;
        const c = [g[j][i], g[j][i2], g[j2][i2], g[j2][i]];
        const idx = (c[0] > lv ? 1 : 0) | (c[1] > lv ? 2 : 0) | (c[2] > lv ? 4 : 0) | (c[3] > lv ? 8 : 0);
        if (idx === 0 || idx === 15) continue;
        const point = (e) => {
          const [a, b, x, y] =
            e === 0 ? [c[0], c[1], i, j] : e === 1 ? [c[1], c[2], i + 1, j] : e === 2 ? [c[3], c[2], i, j + 1] : [c[0], c[3], i, j];
          const t = (lv - a) / (b - a);
          return e === 0 || e === 2 ? [(x + t) * cell, y * cell] : [x * cell, (y + t) * cell];
        };
        for (const [a, b] of table[idx]) {
          const p = point(a);
          const q = point(b);
          out.push(`M${round1(p[0])} ${round1(p[1])}L${round1(q[0])} ${round1(q[1])}`);
        }
      }
    }
  }
  return { minor: minor.join(''), major: major.join('') };
}

const stroke = (d, width, opacity) =>
  `<g opacity="${opacity}"><path d="${d}" fill="none" stroke="rgb(${VIOLET.join(',')})" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/></g>`;

// Draws the tile 3x3 times and crops the middle one, so lines crossing an edge stay continuous.
async function renderPng() {
  const { minor, major } = contourPaths();
  const uses = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => `<use href="#t" x="${i * TILE}" y="${j * TILE}"/>`)).join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${3 * TILE}" height="${3 * TILE}" viewBox="0 0 ${3 * TILE} ${3 * TILE}">` +
    `<defs><g id="t">${stroke(minor, 0.7, 0.12)}${stroke(major, 1.15, 0.17)}</g></defs><g>${uses}</g></svg>`;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 3 * TILE, height: 3 * TILE }, deviceScaleFactor: SCALE });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    return await page.screenshot({ omitBackground: true, clip: { x: TILE, y: TILE, width: TILE, height: TILE } });
  } finally {
    await browser.close();
  }
}

// One violet colour with posterized alpha compresses far better than the renderer's slightly noisy colours.
async function compress(png) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage();
    const dataUrl = await page.evaluate(
      async ([b64, levels, violet]) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const px = data.data;
        for (let i = 0; i < px.length; i += 4) {
          px[i] = violet[0];
          px[i + 1] = violet[1];
          px[i + 2] = violet[2];
          px[i + 3] = Math.round((Math.round((px[i + 3] / 255) * (levels - 1)) / (levels - 1)) * 255);
        }
        ctx.putImageData(data, 0, 0);
        return canvas.toDataURL('image/webp', 1);
      },
      [png.toString('base64'), ALPHA_LEVELS, VIOLET],
    );
    if (!dataUrl.startsWith('data:image/webp')) throw new Error('browser did not encode WebP');
    return Buffer.from(dataUrl.split(',')[1], 'base64');
  } finally {
    await browser.close();
  }
}

const webp = await compress(await renderPng());
writeFileSync(OUT, webp);
console.log(`wrote ${OUT} (${Math.round(webp.length / 1024)} KB)`);
