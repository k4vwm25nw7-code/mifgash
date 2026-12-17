/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { heroChromeHeight, heroCollapseDistance } from '../../src/lib/homeHero.ts';

// space.lg, the search pill, radius.xl + space.lg (the sheet overlap plus a short lip).
const BAR = 60;
const PAD = 16;
const PILL = 60;
const BELOW = 40;

describe('compact home hero', () => {
  it('is the bar, the gap, the pill and the band under the pill', () => {
    assert.equal(heroChromeHeight(BAR, PAD, PILL, BELOW), 176);
  });

  it('finishes collapsing once the pill has moved under the bar', () => {
    const distance = heroCollapseDistance(PAD, PILL);
    assert.equal(distance, PAD + PILL);
    assert.ok(distance < heroChromeHeight(BAR, PAD, PILL, BELOW));
    assert.equal(distance, 76);
  });
});
