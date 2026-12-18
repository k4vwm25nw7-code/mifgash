import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { activeFilterCount, parseMaxPrice, rememberedFilters } from '../../src/lib/domain.ts';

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

describe('manual price cap', () => {
  it('accepts positive whole numbers only', () => {
    assert.equal(parseMaxPrice('150'), 150);
    assert.equal(parseMaxPrice(' 80 '), 80);
    assert.equal(parseMaxPrice('9999'), 9999);
    for (const bad of ['', '0', '-5', '1.5', 'abc', '10000', '1e3', null, 12.5, 0]) {
      assert.equal(parseMaxPrice(bad), undefined, String(bad));
    }
  });

  it('remembers any valid cap, not only presets', () => {
    assert.deepEqual(rememberedFilters({ maxPrice: 120 }), { maxPrice: 120 });
    assert.deepEqual(rememberedFilters({ maxPrice: 0 }), {});
  });
});

describe('profile alert sheet', () => {
  it('does not treat a missing result list as a load, and names the five-alert limit', () => {
    const sheet = readFileSync(new URL('../../src/components/FilterSheet.tsx', import.meta.url), 'utf8');
    const profile = readFileSync(new URL('../../src/app/(tabs)/profile.tsx', import.meta.url), 'utf8');
    assert.match(sheet, /const counting = countLoading \?\? \(count === null && !failed\)/);
    assert.match(profile, /countLoading=\{false\}/);
    assert.match(profile, /e\.message === 'alert_limit' \? ALERT_LIMIT_MESSAGE/);
  });
});

describe('PriceFilter', () => {
  it('offers no limit or a typed number, with a numeric keyboard', () => {
    const source = readFileSync(new URL('../../src/components/FilterSheet.tsx', import.meta.url), 'utf8');
    assert.match(source, /label: 'ללא הגבלה'/);
    assert.match(source, /label: 'עד סכום'/);
    assert.match(source, /keyboardType="number-pad"/);
    assert.match(source, /placeholder="למשל 150"/);
    assert.doesNotMatch(source, /PRICE_CAPS/);
  });
});
