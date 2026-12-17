// Regenerates every app, store and web icon from assets/brand/logo-source.jpg.
// The logo is only resized, cropped to rounded corners or padded, never recoloured;
// the Android monochrome layer is the logo's light parts as a white mask.
// Usage: node scripts/make-brand-assets.mjs   (needs the dev dependency @playwright/test and Google Chrome)
import { chromium } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

// The logo's plate colour at its edges; also the splash and adaptive icon background in app.json.
const PLATE = '#35136A';
// Visible part of an Android adaptive icon: 72 of its 108 dp.
const ADAPTIVE_SCALE = 688 / 1024;
// Corner radius of the rounded in-app mark and the og-image tile, as a share of the side.
const CORNER = 0.21;
// The logo tile on the og image (1200x630): x, y and side, covering the previous tile.
const OG_TILE = { x: 878, y: 138, size: 204 };

const path = (rel) => fileURLToPath(new URL(`../${rel}`, import.meta.url));
const dataUrl = (rel, mime) => `data:${mime};base64,${readFileSync(path(rel)).toString('base64')}`;

function png(width, height, rgba, alpha) {
  const channels = alpha ? 4 : 3;
  const raw = Buffer.alloc((width * channels + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * channels + 1);
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < channels; c++) raw[row + 1 + x * channels + c] = rgba[(y * width + x) * 4 + c];
    }
  }
  const chunk = (name, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(name, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = alpha ? 6 : 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Each job: canvas size, what to draw, and the output file. Runs in the page.
const JOBS = [
  { out: 'assets/images/icon.png', w: 1024, h: 1024, draw: 'full' },
  { out: 'assets/images/splash-icon.png', w: 1024, h: 1024, draw: 'full' },
  { out: 'assets/images/favicon.png', w: 48, h: 48, draw: 'full' },
  { out: 'public/icon-192.png', w: 192, h: 192, draw: 'full' },
  { out: 'public/icon-512.png', w: 512, h: 512, draw: 'full' },
  { out: 'public/apple-touch-icon.png', w: 180, h: 180, draw: 'full' },
  { out: 'assets/images/android-icon-background.png', w: 1024, h: 1024, draw: 'plate' },
  { out: 'assets/images/android-icon-foreground.png', w: 1024, h: 1024, draw: 'adaptive', alpha: true },
  { out: 'assets/images/android-icon-monochrome.png', w: 1024, h: 1024, draw: 'mono', alpha: true },
  { out: 'assets/images/logo.webp', w: 132, h: 132, draw: 'rounded', webp: true },
  { out: 'public/og-image.png', w: 1200, h: 630, draw: 'og' },
];

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const results = await page.evaluate(
    async ({ logoSrc, ogSrc, jobs, plate, adaptive, corner, ogTile }) => {
      const load = async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return img;
      };
      const logo = await load(logoSrc);
      const og = await load(ogSrc);
      // Halve step by step before the last resize so small icons stay sharp and smooth.
      const scaled = (size) => {
        let src = logo;
        let side = logo.naturalWidth;
        while (side / 2 >= size) {
          side = Math.round(side / 2);
          const c = document.createElement('canvas');
          c.width = c.height = side;
          const g = c.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.drawImage(src, 0, 0, side, side);
          src = c;
        }
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(src, 0, 0, size, size);
        return c;
      };
      const rounded = (g, x, y, size) => {
        g.save();
        g.beginPath();
        g.roundRect(x, y, size, size, size * corner);
        g.clip();
        g.drawImage(scaled(size), x, y);
        g.restore();
      };
      return jobs.map((job) => {
        const c = document.createElement('canvas');
        c.width = job.w;
        c.height = job.h;
        const g = c.getContext('2d');
        if (job.draw === 'full') g.drawImage(scaled(job.w), 0, 0);
        if (job.draw === 'plate') {
          g.fillStyle = plate;
          g.fillRect(0, 0, job.w, job.h);
        }
        if (job.draw === 'adaptive' || job.draw === 'mono') {
          const side = Math.round(job.w * adaptive);
          const at = Math.round((job.w - side) / 2);
          g.drawImage(scaled(side), at, at);
        }
        if (job.draw === 'mono') {
          const d = g.getImageData(0, 0, job.w, job.h);
          for (let i = 0; i < d.data.length; i += 4) {
            const lum = 0.2126 * d.data[i] + 0.7152 * d.data[i + 1] + 0.0722 * d.data[i + 2];
            const a = Math.max(0, Math.min(1, (lum - 110) / 70)) * (d.data[i + 3] / 255);
            d.data[i] = d.data[i + 1] = d.data[i + 2] = 255;
            d.data[i + 3] = Math.round(a * 255);
          }
          g.putImageData(d, 0, 0);
        }
        if (job.draw === 'rounded') rounded(g, 0, 0, job.w);
        if (job.draw === 'og') {
          g.drawImage(og, 0, 0);
          rounded(g, ogTile.x, ogTile.y, ogTile.size);
        }
        if (job.webp) return { out: job.out, webp: c.toDataURL('image/webp', 0.95) };
        const bytes = g.getImageData(0, 0, job.w, job.h).data;
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return { out: job.out, w: job.w, h: job.h, alpha: !!job.alpha, rgba: btoa(bin) };
      });
    },
    {
      logoSrc: dataUrl('assets/brand/logo-source.jpg', 'image/jpeg'),
      ogSrc: dataUrl('public/og-image.png', 'image/png'),
      jobs: JOBS,
      plate: PLATE,
      adaptive: ADAPTIVE_SCALE,
      corner: CORNER,
      ogTile: OG_TILE,
    },
  );
  for (const r of results) {
    const file = r.webp
      ? Buffer.from(r.webp.split(',')[1], 'base64')
      : png(r.w, r.h, Buffer.from(r.rgba, 'base64'), r.alpha);
    writeFileSync(path(r.out), file);
    console.log(`${r.out}: ${file.length} bytes`);
  }
} finally {
  await browser.close();
}
