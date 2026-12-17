import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  INTRO_LOGO_SIZE,
  INTRO_SPARK_BOXES,
  introDurationMs,
  introMotion,
  shouldPlayIntro,
} from '../../src/lib/intro.ts';
import { compositeIntroLogo, introForegroundDelta, splitIntroLogo } from '../../src/lib/introLayers.ts';

const PLATE = [51, 16, 106];
const WHITE = [255, 255, 255];
const OUTLINE = [40, 10, 90];
// Inside the plate threshold, but enclosed by the hands: it must stay on them.
const NEAR_PLATE = [55, 18, 110];

function blank(w: number, h: number): Uint8Array {
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba.set(PLATE, i);
    rgba[i + 3] = 255;
  }
  return rgba;
}

function fill(rgba: Uint8Array, w: number, x0: number, y0: number, x1: number, y1: number, rgb: number[]) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) rgba.set(rgb, (y * w + x) * 4);
}

// 100 square: three sparks above, one band of hands touching both edges with an
// outline and a near-plate pixel inside.
function logo() {
  const w = 100;
  const h = 100;
  const rgba = blank(w, h);
  fill(rgba, w, 20, 10, 25, 32, WHITE);
  fill(rgba, w, 48, 5, 52, 30, WHITE);
  fill(rgba, w, 75, 10, 80, 32, WHITE);
  fill(rgba, w, 0, 50, 100, 80, WHITE);
  fill(rgba, w, 30, 60, 70, 62, OUTLINE);
  fill(rgba, w, 50, 70, 51, 71, NEAR_PLATE);
  return { rgba, w, h };
}

describe('intro timing', () => {
  it('finishes within a second and a half and pops the sparks one by one after the logo appears', () => {
    assert.ok(introDurationMs <= 1500);
    assert.equal(introDurationMs, introMotion.exitAtMs + introMotion.exitMs);
    assert.equal(introMotion.markFromScale, 0.85);
    assert.equal(introMotion.sparkAtMs.length, 3);
    for (let k = 1; k < 3; k++) assert.ok(introMotion.sparkAtMs[k] > introMotion.sparkAtMs[k - 1]);
    assert.ok(introMotion.sparkAtMs[0] > introMotion.markMs / 2);
    // A short hold with everything in place before the fade.
    assert.ok(introMotion.exitAtMs - introMotion.sparkAtMs[2] >= 300);
    assert.ok(introMotion.skipMs < introMotion.exitMs);
  });

  it('plays once per cold start and skips reduced motion', () => {
    assert.equal(shouldPlayIntro(false, false), true);
    assert.equal(shouldPlayIntro(true, false), false);
    assert.equal(shouldPlayIntro(false, true), false);
    assert.equal(shouldPlayIntro(true, true), false);
  });

  it('places the sparks inside the logo, left to right, above the hands', () => {
    assert.equal(INTRO_SPARK_BOXES.length, 3);
    for (const box of INTRO_SPARK_BOXES) {
      assert.ok(box.x >= 0 && box.y >= 0 && box.w > 0 && box.h > 0);
      assert.ok(box.x + box.w <= INTRO_LOGO_SIZE && box.y + box.h <= INTRO_LOGO_SIZE * 0.4);
    }
    for (let k = 1; k < 3; k++) assert.ok(INTRO_SPARK_BOXES[k].x >= INTRO_SPARK_BOXES[k - 1].x + INTRO_SPARK_BOXES[k - 1].w);
  });
});

describe('intro layers', () => {
  it('keeps the hands whole and lifts out only the three sparks', () => {
    const { rgba, w, h } = logo();
    const layers = splitIntroLogo(rgba, w, h);
    assert.deepEqual(layers.plate, PLATE);
    assert.deepEqual(
      layers.boxes.map((b) => b.x),
      [14, 42, 69],
    );
    assert.deepEqual(layers.counts.sparks, [5 * 22, 4 * 25, 5 * 22]);
    // Every hand pixel, the enclosed near-plate one included, and nothing else.
    assert.equal(layers.counts.hands, 100 * 30);
    for (let p = 0; p < w * h; p++) {
      const y = Math.floor(p / w);
      const onHands = layers.hands[p * 4 + 3] === 255;
      assert.equal(onHands, y >= 50 && y < 80, `pixel ${p}`);
      if (onHands) assert.deepEqual([...layers.hands.subarray(p * 4, p * 4 + 3)], [...rgba.subarray(p * 4, p * 4 + 3)]);
    }

    const composite = compositeIntroLogo(layers.plate, layers.hands, layers.sparks, layers.boxes, w, h);
    assert.equal(introForegroundDelta(rgba, composite, layers.plate), 0);
    assert.deepEqual([...composite], [...rgba]);
  });

  it('refuses a picture without exactly three sparks', () => {
    const { rgba, w, h } = logo();
    fill(rgba, w, 75, 10, 80, 32, PLATE);
    assert.throws(() => splitIntroLogo(rgba, w, h), /expected three sparks, found 2/);
  });
});
