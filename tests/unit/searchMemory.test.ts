import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  applyRememberedFilters,
  bagrutUnitOptions,
  bagrutUnitToken,
  FITNESS_SUBJECTS,
  parseRememberedFilters,
  parseRememberedSort,
  rememberedFilters,
  serializeRememberedFilters,
  sortToApply,
} from '../../src/lib/domain.ts';

describe('remembered search filters', () => {
  const units = bagrutUnitToken('מתמטיקה', bagrutUnitOptions('מתמטיקה')[0]);
  const fitness = FITNESS_SUBJECTS[0];

  it('round-trips the category and its picks', () => {
    const q = {
      domain: 'academic' as const,
      subjects: ['מתמטיקה'],
      levels: ['בגרויות'],
      units: [units],
      mode: ['online' as const, 'in_person' as const],
      maxPrice: 150,
      week: true,
    };
    assert.deepEqual(parseRememberedFilters(serializeRememberedFilters(q)), q);
  });

  it('never keeps the locality or a day', () => {
    const raw = serializeRememberedFilters({ domain: 'music', locality: 5000, day: '2026-12-18' } as never);
    assert.deepEqual(parseRememberedFilters(raw), { domain: 'music' });
  });

  it('stores nothing when no filter is set', () => {
    assert.equal(serializeRememberedFilters({}), null);
    assert.equal(serializeRememberedFilters({ locality: 5000 }), null);
  });

  it('drops values outside the vocabulary or the category', () => {
    assert.deepEqual(
      rememberedFilters({
        domain: 'music',
        subjects: ['מתמטיקה', 'גיטרה', 7],
        levels: ['nope'],
        mode: ['online', 'teleport'],
        maxPrice: 120,
        week: 'yes',
        gender: 'women',
      }),
      { domain: 'music', subjects: ['גיטרה'], mode: ['online'] },
    );
  });

  it('keeps the gender only in a category that offers it', () => {
    assert.deepEqual(rememberedFilters({ domain: 'fitness', subjects: [fitness], gender: 'women' }), {
      domain: 'fitness',
      subjects: [fitness],
      gender: 'women',
    });
    assert.deepEqual(rememberedFilters({ gender: 'men' }), {});
  });

  it('drops bagrut units without the bagrut level', () => {
    assert.deepEqual(rememberedFilters({ subjects: ['מתמטיקה'], units: [units] }), { subjects: ['מתמטיקה'] });
  });

  it('accepts an old single mode', () => {
    assert.deepEqual(rememberedFilters({ mode: 'at_home' }), { mode: ['at_home'] });
  });

  it('ignores broken or foreign entries', () => {
    assert.deepEqual(parseRememberedFilters('{not json'), {});
    assert.deepEqual(parseRememberedFilters('[1,2]'), {});
    assert.deepEqual(parseRememberedFilters('null'), {});
    assert.deepEqual(parseRememberedFilters(null), {});
  });
});

describe('applyRememberedFilters', () => {
  const stored = {
    domain: 'music' as const,
    subjects: ['גיטרה'],
    mode: ['at_home' as const],
    maxPrice: 150,
  };

  it('fills an empty search and keeps the locality and the day', () => {
    const current = { locality: 5000, day: '2026-12-18' };
    assert.deepEqual(applyRememberedFilters(current, stored), { ...stored, ...current });
  });

  it('lets a category link replace the category and drop the other picks', () => {
    assert.deepEqual(applyRememberedFilters({ domain: 'fitness' }, stored), {
      domain: 'fitness',
      mode: ['at_home'],
      maxPrice: 150,
    });
  });

  it('lets a location link replace only the location', () => {
    assert.deepEqual(applyRememberedFilters({ mode: ['online'] }, stored), {
      ...stored,
      mode: ['online'],
    });
  });

  it('leaves the query untouched when nothing was stored', () => {
    const current = { domain: 'music' as const };
    assert.equal(applyRememberedFilters(current, {}), current);
  });
});

describe('remembered sort', () => {
  it('keeps a sort with the filters and drops the default', () => {
    const raw = serializeRememberedFilters({ domain: 'music' }, 'price_asc');
    assert.equal(parseRememberedSort(raw), 'price_asc');
    assert.deepEqual(parseRememberedFilters(raw), { domain: 'music' });
    assert.equal(serializeRememberedFilters({ domain: 'music' }, 'recommended'), JSON.stringify({ domain: 'music' }));
  });

  it('remembers nearest only while a locality is selected', () => {
    assert.equal(serializeRememberedFilters({ locality: 5000 }, 'nearest'), JSON.stringify({ sort: 'nearest' }));
    assert.equal(serializeRememberedFilters({}, 'nearest'), null);
    assert.equal(sortToApply('nearest', true), 'nearest');
    assert.equal(sortToApply('nearest', false), 'recommended');
    assert.equal(sortToApply(null, true), 'recommended');
    assert.equal(sortToApply(parseRememberedSort('{"sort":"sideways"}'), true), 'recommended');
  });

  it('keeps only the sort when no filter is set', () => {
    const raw = serializeRememberedFilters({}, 'rating');
    assert.equal(raw, JSON.stringify({ sort: 'rating' }));
    assert.deepEqual(parseRememberedFilters(raw), {});
  });
});
