#!/usr/bin/env node
/**
 * Regenerates assets/fonts/MifgashIcons.ttf and the glyph map in src/components/Icon.tsx.
 * Requires fonttools (`pip install fonttools`) for pyftsubset.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Ionicons names used in src/ (including tab `-outline` variants). Update when adding icons. */
export const USED_ICON_NAMES = [
  'add',
  'add-circle-outline',
  'arrow-undo',
  'barbell-outline',
  'calendar',
  'calendar-outline',
  'call-outline',
  'checkmark',
  'chevron-back',
  'chevron-down',
  'chevron-up',
  'close',
  'close-circle',
  'ellipsis-horizontal',
  'grid',
  'grid-outline',
  'heart',
  'heart-outline',
  'home-outline',
  'link-outline',
  'logo-whatsapp',
  'location',
  'location-outline',
  'mail-outline',
  'map-outline',
  'musical-notes-outline',
  'notifications-outline',
  'people-outline',
  'person',
  'person-circle',
  'person-circle-outline',
  'refresh',
  'remove',
  'school-outline',
  'search',
  'search-outline',
  'time',
  'time-outline',
  'videocam-outline',
];

const ioniconsMapPath = join(
  root,
  'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json',
);
const sourceFont = join(
  root,
  'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf',
);
const outFont = join(root, 'assets/fonts/MifgashIcons.ttf');
const iconTsx = join(root, 'src/components/Icon.tsx');

function main() {
const ionicons = JSON.parse(readFileSync(ioniconsMapPath, 'utf8'));
const missing = USED_ICON_NAMES.filter((n) => !(n in ionicons));
if (missing.length) {
  console.error('Unknown Ionicons names:', missing.join(', '));
  process.exit(1);
}

const unicodes = [...new Set(USED_ICON_NAMES.map((n) => ionicons[n]))]
  .sort((a, b) => a - b)
  .map((cp) => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`)
  .join(',');

mkdirSync(dirname(outFont), { recursive: true });
execFileSync('pyftsubset', [sourceFont, `--unicodes=${unicodes}`, `--output-file=${outFont}`], {
  stdio: 'inherit',
});

const size = readFileSync(outFont).length;
if (size >= 15 * 1024) {
  console.error(`MifgashIcons.ttf is ${size} bytes (must be < 15 KB)`);
  process.exit(1);
}

const sortedNames = [...USED_ICON_NAMES].sort();
const glyphLines = sortedNames.map((n) => `  '${n}': ${ionicons[n]},`).join('\n');
const glyphBlock = `const glyphMap = {\n${glyphLines}\n} as const;`;

const markerStart = '// @generated glyph-map-start';
const markerEnd = '// @generated glyph-map-end';
const tsx = readFileSync(iconTsx, 'utf8');
const re = new RegExp(`${markerStart}[\\s\\S]*?${markerEnd}`);
if (!re.test(tsx)) {
  console.error(`Markers not found in ${iconTsx}`);
  process.exit(1);
}
writeFileSync(iconTsx, tsx.replace(re, `${markerStart}\n${glyphBlock}\n${markerEnd}`));

console.log(`Wrote ${outFont} (${size} bytes), updated glyph map (${sortedNames.length} icons).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}