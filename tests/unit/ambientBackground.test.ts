import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(import.meta.dirname, '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

// Routes that draw their own screen. Layouts and the HTML shell are not pages.
function pages(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      out.push(...pages(path));
      continue;
    }
    if (!name.endsWith('.tsx') || name === '_layout.tsx' || name === '+html.tsx') continue;
    out.push(path.slice(root.length + 1));
  }
  return out;
}

describe('topographic background', () => {
  it('stays decorative: no touches, hidden from assistive tech, still the same tile', () => {
    const source = read('src/components/AmbientBackground.tsx');
    assert.match(source, /pointerEvents="none"/);
    assert.match(source, /aria-hidden/);
    assert.match(source, /accessibilityElementsHidden/);
    assert.match(source, /importantForAccessibility="no-hide-descendants"/);
    assert.match(source, /w1\.webp/);
    assert.match(source, /useReducedMotion/);
    assert.match(source, /borderTopLeftRadius: radius\.sheet/);
  });

  it('is on the shared sheet, so a ScreenShell page gets it without its own grid', () => {
    const source = read('src/components/ScreenShell.tsx');
    assert.match(source, /<AmbientBackground \/>/);
    assert.equal(source.match(/TileGrid|w1\.webp/g), null);
  });

  it('keeps the home sheet on the same component', () => {
    const source = read('src/app/(tabs)/index.tsx');
    const sheet = source.slice(source.indexOf('testID="home-sheet"'));
    assert.match(sheet, /<AmbientBackground \/>/);
  });

  it('covers every route from the shell, the component, or a redirect', () => {
    const covered = /AmbientBackground|ScreenShell|LegalPage|<Redirect/;
    for (const path of pages(join(root, 'src/app'))) {
      assert.match(read(path), covered, path);
    }
  });
});
