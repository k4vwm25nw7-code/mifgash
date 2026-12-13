import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { USED_ICON_NAMES } from '../../scripts/build-icon-font.mjs';

const root = join(import.meta.dirname, '../..');
const srcRoot = join(root, 'src');

function collectSrcFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, name.name);
    if (name.isDirectory()) out.push(...collectSrcFiles(path));
    else if (name.name.endsWith('.ts') || name.name.endsWith('.tsx')) out.push(path);
  }
  return out;
}

/** Names referenced on Icon / legacy Ionicons `name=` props and `icon:` fields in src/. */
function iconNamesInSource(): Set<string> {
  const names = new Set<string>();
  const skip = /Icon\.tsx$/;
  const nameProp = /<Icon\b[^>]*\bname=\{?['"`]([^'"`]+)['"`]/g;
  const iconField = /\bicon:\s*['"`]([^'"`]+)['"`]/g;
  const iconProp = /\bicon="([^"]+)"/g;
  const tabOutline = /\$\{item\.icon\}-outline/g;

  for (const file of collectSrcFiles(srcRoot)) {
    if (skip.test(file)) continue;
    const text = readFileSync(file, 'utf8');
    if (tabOutline.test(text)) {
      for (const base of ['search', 'heart', 'calendar', 'grid', 'time', 'person-circle'] as const) {
        names.add(base);
        names.add(`${base}-outline`);
      }
    }
    for (const re of [nameProp, iconField, iconProp]) {
      re.lastIndex = 0;
      for (const m of text.matchAll(re)) {
        if (!m[1].includes('${')) names.add(m[1]);
      }
    }
    if (/\bicon=\{expanded \? 'chevron-up' : 'chevron-down'\}/.test(text)) {
      names.add('chevron-up');
      names.add('chevron-down');
    }
    const dynamic = /\bname=\{icon\}/g;
    if (dynamic.test(text)) {
      names.add('add');
      names.add('remove');
    }
    const localityPin = /chosen \? 'location' : 'location-outline'/g;
    if (localityPin.test(text)) {
      names.add('location');
      names.add('location-outline');
    }
    const pickerPin = /selected \? 'location' : 'location-outline'/g;
    if (pickerPin.test(text)) {
      names.add('location');
      names.add('location-outline');
    }
  }
  return names;
}

function parseGlyphMap(): Set<string> {
  const iconTsx = readFileSync(join(root, 'src/components/Icon.tsx'), 'utf8');
  const block = iconTsx.match(/const glyphMap = \{([\s\S]*?)\} as const;/);
  assert.ok(block);
  const names = new Set<string>();
  for (const m of block[1].matchAll(/'([^']+)':/g)) names.add(m[1]);
  return names;
}

describe('icons', () => {
  it('glyph map matches the build script name list', () => {
    const fromScript = new Set(USED_ICON_NAMES);
    const fromMap = parseGlyphMap();
    assert.deepEqual([...fromMap].sort(), [...fromScript].sort());
  });

  it('every icon name used in src/ is in the glyph map', () => {
    const used = iconNamesInSource();
    const map = parseGlyphMap();
    const missing = [...used].filter((n) => !map.has(n)).sort();
    assert.deepEqual(missing, [], `missing from glyph map: ${missing.join(', ')}`);
  });
});