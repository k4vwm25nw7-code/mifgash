import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { introDurationMs, introMotion, shouldPlayIntro } from '../../src/lib/intro.ts';
import {
  assignIntroLayers,
  compositeIntroLayers,
  introCompositeDiff,
} from '../../src/lib/introLayers.ts';

const PLATE = [51, 16, 106];

function blank(w: number, h: number): Uint8Array {
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = PLATE[0];
    rgba[i + 1] = PLATE[1];
    rgba[i + 2] = PLATE[2];
    rgba[i + 3] = 255;
  }
  return rgba;
}

function put(rgba: Uint8Array, w: number, x: number, y: number, rgb: number[]) {
  const i = (y * w + x) * 4;
  rgba[i] = rgb[0];
  rgba[i + 1] = rgb[1];
  rgba[i + 2] = rgb[2];
  rgba[i + 3] = 255;
}

describe('intro timing', () => {
  it('finishes within a second and a half, sparks as the hands meet', () => {
    assert.ok(introDurationMs <= 1500);
    assert.equal(introDurationMs, introMotion.exitAtMs + introMotion.exitMs);
    assert.ok(introMotion.sparkAtMs <= introMotion.slideMs);
    assert.ok(introMotion.sparkAtMs >= introMotion.slideMs - 40);
    assert.ok(introMotion.exitAtMs > introMotion.slideMs);
    assert.ok(introMotion.skipMs < introMotion.exitMs);
  });

  it('plays once per cold start and skips reduced motion', () => {
    assert.equal(shouldPlayIntro(false, false), true);
    assert.equal(shouldPlayIntro(true, false), false);
    assert.equal(shouldPlayIntro(false, true), false);
    assert.equal(shouldPlayIntro(true, true), false);
  });
});

describe('intro layers', () => {
  it('keeps a tied overlap pixel on the hand that is in front and rebuilds the picture', () => {
    const w = 8;
    const h = 8;
    const rgba = blank(w, h);
    const white = [255, 255, 255];
    const edge = [81, 16, 106];
    put(rgba, w, 0, 5, white);
    put(rgba, w, 7, 1, white);
    put(rgba, w, 2, 7, white);
    put(rgba, w, 4, 0, white);
    // Equal-length paths into (3,3). The right hand sits higher, so the tie is its pixel.
    for (const [x, y] of [
      [1, 5],
      [2, 5],
      [3, 5],
      [3, 4],
      [3, 3],
      [6, 2],
      [5, 3],
      [4, 3],
    ]) {
      if (rgba[(y * w + x) * 4] === PLATE[0]) put(rgba, w, x, y, edge);
    }

    const layers = assignIntroLayers(rgba, w, h);
    assert.equal(layers.front, 'right');
    assert.equal(layers.unassigned, 0);
    assert.equal(layers.right[(3 * w + 3) * 4 + 3], 255);
    assert.equal(layers.left[(3 * w + 3) * 4 + 3], 0);
    assert.equal(layers.left[(7 * w + 2) * 4 + 3], 255);
    assert.equal(layers.sparks[(0 * w + 4) * 4 + 3], 255);
    assert.equal(layers.left[(5 * w + 0) * 4 + 3], 255);
    assert.equal(layers.right[(1 * w + 7) * 4 + 3], 255);

    const composite = compositeIntroLayers(layers.plate, layers.left, layers.right, layers.sparks, w, h);
    assert.deepEqual(introCompositeDiff(rgba, composite), { max: 0, changed: 0, pixels: w * h });
  });
});
