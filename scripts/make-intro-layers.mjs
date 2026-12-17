// Mask assets/brand/logo-source.jpg into the intro layers (original pixels only):
// hand-left.png and hand-right.png are the two hands with their arms, spark-N.png
// the sparks. Fingertips the front hand wraps around the clasp stay with that
// hand. Stacked on the logo's plate colour they must give the logo back.
// Usage: node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/make-intro-layers.mjs
// Needs the dev dependency @playwright/test and Google Chrome, same as make-brand-assets.
import { chromium } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

import { colors } from '../src/components/theme.ts';
import { INTRO_LAYER_BOXES } from '../src/lib/intro.ts';
import { compositeIntroLogo, hexColor, introCompositeDelta, splitIntroLogo } from '../src/lib/introLayers.ts';

// Rounding of alpha on the soft rims; anything more means a layer lost or changed pixels.
const MAX_STROKE_DELTA = 2;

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
  const composite = compositeIntroLogo(layers, w, h);
  const delta = introCompositeDelta(rgba, composite, layers, w);
  if (delta.strokes > MAX_STROKE_DELTA) throw new Error(`the layers do not give the logo back (delta ${delta.strokes})`);

  const plate = hexColor(layers.plate);
  if (plate !== colors.logoPlate) throw new Error(`logo plate ${plate}; set colors.logoPlate in theme.ts to it`);
  const boxes = { left: layers.left.box, right: layers.right.box, sparks: layers.sparks.map((s) => s.box) };
  if (JSON.stringify(boxes) !== JSON.stringify(INTRO_LAYER_BOXES)) {
    throw new Error(`layer boxes changed; set INTRO_LAYER_BOXES in src/lib/intro.ts to ${JSON.stringify(boxes)}`);
  }

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const files = [
    ['hand-left.png', layers.left],
    ['hand-right.png', layers.right],
    ...layers.sparks.map((layer, k) => [`spark-${k + 1}.png`, layer]),
  ];
  for (const [name, { box, data, pixels }] of files) {
    const file = png(box.w, box.h, data);
    writeFileSync(join(outDir, name), file);
    console.log(`${name}: ${box.w}x${box.h} at ${box.x},${box.y}, ${file.length} bytes, ${pixels} pixels`);
  }
  console.log(`plate ${plate}; delta on the strokes ${delta.strokes}, on the bare plate ${delta.plate} (JPEG noise)`);
  console.log(`wrote ${outDir.replace(root, '')}`);
} finally {
  await browser.close();
}
