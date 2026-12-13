// Validates store icon/splash PNG dimensions and colour type (IHDR), like tests/unit/appConfig.test.ts.
import { readFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const { expo } = JSON.parse(readFileSync(new URL('app.json', root), 'utf8'));

function readPng(relative) {
  const file = readFileSync(new URL(relative, root));
  if (file.toString('ascii', 12, 16) !== 'IHDR') throw new Error(`${relative}: not a PNG`);
  return {
    path: relative,
    width: file.readUInt32BE(16),
    height: file.readUInt32BE(20),
    colourType: file[25],
  };
}

function expectSize(png, w, h) {
  if (png.width !== w || png.height !== h) {
    throw new Error(`${png.path}: expected ${w}x${h}, got ${png.width}x${png.height}`);
  }
}

function expectColour(png, type, label) {
  if (png.colourType !== type) {
    throw new Error(`${png.path}: expected colour type ${type} (${label}), got ${png.colourType}`);
  }
}

try {
  const icon = readPng(expo.icon);
  expectSize(icon, 1024, 1024);
  expectColour(icon, 2, 'RGB, no alpha');

  const { adaptiveIcon } = expo.android;
  for (const [key, rel] of [
    ['foreground', adaptiveIcon.foregroundImage],
    ['background', adaptiveIcon.backgroundImage],
    ['monochrome', adaptiveIcon.monochromeImage],
  ]) {
    const png = readPng(rel);
    expectSize(png, 1024, 1024);
    if (key === 'background') expectColour(png, 2, 'RGB, no alpha');
  }

  const splashPlugin = expo.plugins.find((p) => (Array.isArray(p) ? p[0] : p) === 'expo-splash-screen');
  if (!splashPlugin || !Array.isArray(splashPlugin)) throw new Error('expo-splash-screen plugin missing');
  const splashPath = splashPlugin[1].image;
  if (!splashPath) throw new Error('splash image path missing in expo-splash-screen config');
  readPng(splashPath);
  console.log('Store assets OK:', [
    expo.icon,
    adaptiveIcon.foregroundImage,
    adaptiveIcon.backgroundImage,
    adaptiveIcon.monochromeImage,
    splashPath,
  ].join(', '));
} catch (error) {
  console.error(`check-store-assets: ${error.message}`);
  process.exit(1);
}
