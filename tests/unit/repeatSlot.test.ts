/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { sameSlotNextWeek, zonedToUtc } from '../../src/lib/domain.ts';

describe('sameSlotNextWeek', () => {
  const lesson = zonedToUtc('2026-12-10', 16 * 60).toISOString();

  it('picks the same weekday and time in the following week', () => {
    // Thursday 17 Dec 2026, 10:00 Israel. Next week’s Thursday is 24 Dec.
    const now = zonedToUtc('2026-12-17', 10 * 60);
    const next = sameSlotNextWeek(lesson, now);
    assert.equal(next?.toISOString(), zonedToUtc('2026-12-24', 16 * 60).toISOString());
  });

  it('from Sunday, skips the Thursday of the current week', () => {
    const now = zonedToUtc('2026-12-20', 8 * 60);
    const next = sameSlotNextWeek(lesson, now);
    assert.equal(next?.toISOString(), zonedToUtc('2026-12-31', 16 * 60).toISOString());
  });

  it('returns null for a broken instant', () => {
    assert.equal(sameSlotNextWeek('not-a-date', new Date()), null);
    assert.equal(sameSlotNextWeek(lesson, new Date(NaN)), null);
  });
});
