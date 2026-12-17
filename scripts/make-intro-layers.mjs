// Mask assets/brand/logo-source.jpg into the intro layers (original pixels only):
// hands.png is the whole logo minus the three sparks, spark-N.png are the sparks.
// Usage: node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/make-intro-layers.mjs
// Needs the dev dependency @playwright/test and Google Chrome, same as make-brand-assets.
import { chromium } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

import { INTRO_SPARK_BOXES } from '../src/lib/intro.ts';
import { compositeIntroLogo, introForegroundDelta, splitIntroLogo } from '../src/lib/introLayers.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = fileURLToPath(new URL('../assets/brand/intro/', import.meta.url));

function png(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 4 + 1);
    for (let x = 0; x < width; x++) {
      const s = (y * width + x) * 4;
      const d = row + 1 + x * 4;
      raw[d] = rgba[s];
      raw[d + 1] = rgba[s + 1];
      raw[d + 2] = rgba[s + 2];
      raw[d + 3] = rgba[s + 3];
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
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const jpg = readFileSync(new URL('../assets/brand/logo-source.jpg', import.meta.url));
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const decoded = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const bytes = g.getImageData(0, 0, w, h).data;
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { w, h, rgba: btoa(bin) };
  }, `data:image/jpeg;base64,${jpg.toString('base64')}`);

  const rgba = Buffer.from(decoded.rgba, 'base64');
  const { w, h } = decoded;
  const layers = splitIntroLogo(rgba, w, h);
  const composite = compositeIntroLogo(layers.plate, layers.hands, layers.sparks, layers.boxes, w, h);
  const delta = introForegroundDelta(rgba, composite, layers.plate);
  if (delta !== 0) throw new Error(`foreground pixels changed (delta ${delta})`);

  const plate = layers.plate.map((c) => c.toString(16).padStart(2, '0')).join('');
  if (plate !== '33106a') throw new Error(`logo plate #${plate} does not match theme logoPlate #33106A`);
  const boxes = JSON.stringify(layers.boxes);
  if (boxes !== JSON.stringify(INTRO_SPARK_BOXES)) {
    throw new Error(`spark boxes changed; set INTRO_SPARK_BOXES in src/lib/intro.ts to ${boxes}`);
  }

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const files = [
    ['hands.png', w, h, layers.hands, layers.counts.hands],
    ...layers.sparks.map((data, k) => [
      `spark-${k + 1}.png`,
      layers.boxes[k].w,
      layers.boxes[k].h,
      data,
      layers.counts.sparks[k],
    ]),
  ];
  for (const [name, fw, fh, data, count] of files) {
    const file = png(fw, fh, data);
    writeFileSync(join(outDir, name), file);
    console.log(`${name}: ${fw}x${fh}, ${file.length} bytes, ${count} pixels`);
  }
  console.log(`plate #${plate}; foreground delta ${delta}; sparks ${boxes}`);
  console.log(`wrote ${outDir.replace(root, '')}`);
} finally {
  await browser.close();
}
