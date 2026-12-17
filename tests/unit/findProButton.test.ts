/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(import.meta.dirname, '..', '..');

const SCREENS = [
  'src/app/(tabs)/favorites.tsx',
  'src/app/(tabs)/my-bookings.tsx',
  'src/app/join.tsx',
  'src/app/login.tsx',
  'src/app/book.tsx',
  'src/app/+not-found.tsx',
];

describe('find-a-pro button', () => {
  it('is one secondary Button with the shared label and no copied colours', () => {
    const source = readFileSync(join(root, 'src/components/FindProButton.tsx'), 'utf8');
    assert.match(source, /export const FIND_PRO_LABEL = ACTION\.findPros/);
    assert.match(readFileSync(join(root, 'src/lib/copy.ts'), 'utf8'), /findPros: 'חיפוש בעלי מקצוע'/);
    assert.match(source, /<Button title=\{FIND_PRO_LABEL\} variant="secondary"/);
    assert.doesNotMatch(source, /StyleSheet|backgroundColor|primaryTint|colors\./);
  });

  it('replaces the old empty-state labels', () => {
    const app = SCREENS.map((file) => readFileSync(join(root, file), 'utf8')).join('\n');
    assert.doesNotMatch(app, /מציאת בעל מקצוע/);
    assert.doesNotMatch(app, /['"]לחיפוש בעלי מקצוע['"]/);
    for (const file of SCREENS) {
      const source = readFileSync(join(root, file), 'utf8');
      assert.match(source, /<FindProButton/, file);
    }
  });
});
