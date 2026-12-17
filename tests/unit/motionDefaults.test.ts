import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  bagrutUnitOptions,
  bagrutUnitToken,
  FITNESS_SUBJECTS,
  firstOpenSlot,
  parseRememberedFilters,
  rememberedFilters,
  serializeRememberedFilters,
} from '../../src/lib/domain.ts';
import { formatRelativeDay } from '../../src/lib/format.ts';

describe('firstOpenSlot', () => {
  const a = new Date('2026-12-18T08:00:00Z');
  const b = new Date('2026-12-18T09:00:00Z');
  it('is the first slot of the first day with slots', () => {
    assert.deepEqual(
      firstOpenSlot([
        { day: '2026-12-17', slots: [] },
        { day: '2026-12-18', slots: [a, b] },
        { day: '2026-12-19', slots: [new Date('2026-12-19T06:00:00Z')] },
      ]),
      { day: '2026-12-18', slot: a },
    );
  });
  it('is null when every day is full', () => {
    assert.equal(firstOpenSlot([{ day: '2026-12-17', slots: [] }]), null);
    assert.equal(firstOpenSlot([]), null);
  });
});

describe('formatRelativeDay', () => {
  it('names today and tomorrow, then the date', () => {
    assert.equal(formatRelativeDay('2026-12-17', '2026-12-17'), 'היום');
    assert.equal(formatRelativeDay('2026-12-18', '2026-12-17'), 'מחר');
    assert.equal(formatRelativeDay('2026-12-20', '2026-12-17'), 'יום ראשון 20/12');
  });
  it('falls back to the date before the day is known', () => {
    assert.equal(formatRelativeDay('2026-12-17', null), 'יום חמישי 17/12');
  });
});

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
