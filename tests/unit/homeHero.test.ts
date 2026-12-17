/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  heroChromeHeight,
  heroCollapseDistance,
  WORDMARK_ASPECT,
  WORDMARK_MAX_WIDTH,
  WORDMARK_MIN_WIDTH,
  WORDMARK_PX_H,
  WORDMARK_PX_W,
  wordmarkHeightForWidth,
  wordmarkWidthCss,
  wordmarkWidthForViewport,
} from '../../src/lib/homeHero.ts';

const BAR = 60;
const PAD = 16;
const GAP = 12;
const PILL = 60;
const BELOW = 40;

describe('home wordmark hero', () => {
  it('keeps the cropped asset aspect', () => {
    assert.equal(WORDMARK_PX_W, 975);
    assert.equal(WORDMARK_PX_H, 501);
    assert.equal(WORDMARK_ASPECT, WORDMARK_PX_W / WORDMARK_PX_H);
  });

  it('scales across phones and caps on a wide window', () => {
    const small = wordmarkWidthForViewport(320);
    const phone = wordmarkWidthForViewport(375);
    const large = wordmarkWidthForViewport(430);
    const desktop = wordmarkWidthForViewport(1280);
    assert.ok(small >= WORDMARK_MIN_WIDTH);
    assert.ok(phone > small);
    assert.ok(large > phone);
    assert.equal(desktop, WORDMARK_MAX_WIDTH);
    assert.ok(large <= desktop);
    const tallest = wordmarkHeightForWidth(desktop);
    assert.ok(tallest < 200, `desktop mark is ${tallest}px tall`);
    assert.ok(wordmarkHeightForWidth(small) < tallest);
    assert.equal(wordmarkWidthCss(), 'clamp(220px, 78vw, 360px)');
  });

  it('sizes the resting hero and the collapse from the wordmark block', () => {
    const mark = wordmarkHeightForWidth(WORDMARK_MAX_WIDTH);
    const height = heroChromeHeight(BAR, PAD, mark, GAP, PILL, BELOW);
    assert.equal(height, BAR + PAD + mark + GAP + PILL + BELOW);
    const distance = heroCollapseDistance(PAD, mark, GAP, PILL);
    assert.equal(distance, PAD + mark + GAP + PILL);
    assert.ok(distance < height);
  });
});
