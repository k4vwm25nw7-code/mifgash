import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { activeFilterCount } from '../../src/lib/domain.ts';

describe('activeFilterCount', () => {
  it('counts each filter dimension once, including locality', () => {
    assert.equal(activeFilterCount({}), 0);
    assert.equal(activeFilterCount({ locality: 8600 }), 1);
    assert.equal(activeFilterCount({ domain: 'academic', subjects: ['מתמטיקה'], locality: 1 }), 3);
    assert.equal(
      activeFilterCount({ domain: 'music', levels: ['מתחילים'], mode: 'online', day: '2026-01-01', maxPrice: 150 }),
      5,
    );
  });
});
