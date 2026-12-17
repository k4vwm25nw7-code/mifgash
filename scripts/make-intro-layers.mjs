// Cut assets/brand/logo-source.jpg into the intro layers (original pixels only).
// Usage: node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/make-intro-layers.mjs
// Needs the dev dependency @playwright/test and Google Chrome, same as make-brand-assets.
import { chromium } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

import { assignIntroLayers, compositeIntroLayers, introCompositeDiff } from '../src/lib/introLayers.ts';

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
  const layers = assignIntroLayers(rgba, w, h);
  const composite = compositeIntroLayers(layers.plate, layers.left, layers.right, layers.sparks, w, h);
  const diff = introCompositeDiff(rgba, composite);
  if (diff.max > layers.bgMax) {
    throw new Error(`composite differs from the logo by ${diff.max} (limit ${layers.bgMax})`);
  }
  if (layers.unassigned) throw new Error(`${layers.unassigned} foreground pixels were not assigned`);

  mkdirSync(outDir, { recursive: true });
  const files = [
    ['left.png', layers.left],
    ['right.png', layers.right],
    ['sparks.png', layers.sparks],
  ];
  for (const [name, data] of files) {
    const file = png(w, h, data);
    writeFileSync(join(outDir, name), file);
    console.log(`${name}: ${file.length} bytes, ${layers.counts[name.slice(0, -4)]} pixels`);
  }
  let foregroundMax = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (!layers.left[i + 3] && !layers.right[i + 3] && !layers.sparks[i + 3]) continue;
    foregroundMax = Math.max(
      foregroundMax,
      Math.abs(rgba[i] - composite[i]),
      Math.abs(rgba[i + 1] - composite[i + 1]),
      Math.abs(rgba[i + 2] - composite[i + 2]),
    );
  }
  if (foregroundMax !== 0) throw new Error(`foreground pixels changed (delta ${foregroundMax})`);

  const plate = layers.plate.map((c) => c.toString(16).padStart(2, '0')).join('');
  if (plate !== '33106a') throw new Error(`logo plate #${plate} does not match theme logoPlate #33106A`);
  console.log(
    `plate #${plate}; front hand ${layers.front}; foreground delta ${foregroundMax}; plate-fill max channel delta ${diff.max} on ${diff.changed}/${diff.pixels} pixels`,
  );
  console.log(`wrote ${outDir.replace(root, '')}`);
} finally {
  await browser.close();
}
