import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { activeFilterCount } from '../../src/lib/domain.ts';

describe('activeFilterCount', () => {
  it('matches the chips under the search bar', () => {
    assert.equal(activeFilterCount({}), 0);
    assert.equal(activeFilterCount({ subjects: ['א', 'ב', 'ג'] }), 3);
    assert.equal(activeFilterCount({ subjects: ['א', 'ב'], mode: 'online' }), 3);
    assert.equal(activeFilterCount({ mode: ['online', 'at_home'] }), 1);
    assert.equal(activeFilterCount({ locality: 8600 }), 1);
    assert.equal(activeFilterCount({ domain: 'academic', subjects: ['מתמטיקה'], locality: 1 }), 3);
    assert.equal(
      activeFilterCount({ levels: ['מתחילים'], mode: 'online', day: '2026-01-01', maxPrice: 150 }),
      4,
    );
    assert.equal(activeFilterCount({ subjects: ['מתמטיקה'], units: ['מתמטיקה:4'], levels: ['בגרויות'] }), 3);
  });
});

describe('DayStrip', () => {
  it('groups its radio tiles in one radiogroup', () => {
    const source = readFileSync(new URL('../../src/components/FilterSheet.tsx', import.meta.url), 'utf8');
    const strip = source.slice(source.indexOf('function DayStrip('), source.indexOf('\ntype Props'));
    assert.match(strip, /accessibilityRole="radio"/);
    assert.match(strip, /accessibilityRole="radiogroup"/);
  });
});
