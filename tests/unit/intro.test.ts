import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  INTRO_LAYER_BOXES,
  INTRO_LOGO_SIZE,
  INTRO_SLIDE_FROM,
  introDurationMs,
  introMotion,
  introPose,
  shouldPlayIntro,
} from '../../src/lib/intro.ts';
import { compositeIntroLogo, hexColor, introCompositeDelta, splitIntroLogo } from '../../src/lib/introLayers.ts';

const PLATE = [52, 17, 107];
const WHITE = [255, 255, 255];
const OUTLINE = [36, 8, 83];
// Half white over the plate, and a rim pixel darker than the plate.
const SOFT = [154, 136, 181];
const DARK_RIM = [44, 13, 92];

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

const at = (rgba: Uint8Array, w: number, x: number, y: number) => [...rgba.subarray((y * w + x) * 4, (y * w + x) * 4 + 3)];

// 100 square: three sparks above; a left arm from the left edge and a right arm
// from the right edge that lies over it, framed by an outline where they cross.
function logo() {
  const w = 100;
  const h = 100;
  const rgba = blank(w, h);
  fill(rgba, w, 20, 10, 25, 32, WHITE);
  fill(rgba, w, 48, 5, 52, 30, WHITE);
  fill(rgba, w, 75, 10, 80, 32, WHITE);
  fill(rgba, w, 0, 50, 60, 80, WHITE);
  fill(rgba, w, 38, 38, 100, 72, OUTLINE);
  fill(rgba, w, 40, 40, 100, 70, WHITE);
  fill(rgba, w, 10, 49, 20, 50, SOFT);
  fill(rgba, w, 10, 80, 20, 81, DARK_RIM);
  return { rgba, w, h };
}

describe('intro motion', () => {
  it('lasts about a second and a half to two seconds, in order: slide, shake, sparks, hold, fade', () => {
    const m = introMotion;
    assert.ok(introDurationMs >= 1500 && introDurationMs <= 2000);
    assert.equal(introDurationMs, m.exitAtMs + m.exitMs);
    assert.equal(m.sparkAtMs.length, 3);
    assert.ok(m.sparkAtMs[0] >= m.slideMs);
    for (let k = 1; k < 3; k++) assert.ok(m.sparkAtMs[k] > m.sparkAtMs[k - 1]);
    // A short hold with everything in place before the fade.
    assert.ok(m.exitAtMs - (m.sparkAtMs[2] + m.sparkMs) >= 100);
    assert.ok(m.skipMs < m.exitMs);
  });

  it('starts with both hands just out of the mark and ends exactly in the logo pose', () => {
    const start = introPose(0);
    assert.equal(start.leftX, INTRO_SLIDE_FROM.left);
    assert.equal(start.rightX, INTRO_SLIDE_FROM.right);
    const { left, right } = INTRO_LAYER_BOXES;
    assert.ok(left.x + left.w + start.leftX * INTRO_LOGO_SIZE <= 0);
    assert.ok(right.x + start.rightX * INTRO_LOGO_SIZE >= INTRO_LOGO_SIZE);
    for (const s of start.sparks) assert.equal(s.opacity, 0);
    assert.equal(start.exit, 0);

    const end = introPose(introMotion.exitAtMs);
    assert.deepEqual([end.leftX, end.rightX, end.shakeY, end.exit], [0, 0, 0, 0]);
    for (const s of end.sparks) assert.deepEqual(s, { opacity: 1, scale: 1 });
    assert.equal(introPose(introDurationMs).exit, 1);
  });

  it('slides each hand only toward the middle and shakes the clasp up and down', () => {
    let lastLeft = -Infinity;
    let lastRight = Infinity;
    let up = 0;
    let down = 0;
    for (let t = 0; t <= introDurationMs; t += 5) {
      const pose = introPose(t);
      // An arm never comes off its edge of the mark.
      assert.ok(pose.leftX <= 0 && pose.leftX >= lastLeft, `left at ${t}`);
      assert.ok(pose.rightX >= 0 && pose.rightX <= lastRight, `right at ${t}`);
      lastLeft = pose.leftX;
      lastRight = pose.rightX;
      if (t < introMotion.slideMs) assert.equal(pose.shakeY, 0);
      else {
        assert.equal(pose.leftX, 0);
        up = Math.min(up, pose.shakeY);
        down = Math.max(down, pose.shakeY);
      }
      assert.ok(Math.abs(pose.shakeY) <= introMotion.shakeShare);
    }
    assert.ok(up < -0.01 && down > 0.01);
    assert.equal(introPose(introMotion.slideMs + introMotion.shakeMs).shakeY, 0);
  });

  it('pops the sparks one by one with a small overshoot', () => {
    const t = introMotion.sparkAtMs[0] + introMotion.sparkMs / 2;
    const [first, , last] = introPose(t).sparks;
    assert.ok(first.opacity > 0.5 && last.opacity === 0);
    const peak = Math.max(
      ...Array.from({ length: 50 }, (_, k) => introPose(introMotion.sparkAtMs[0] + k * 6).sparks[0].scale),
    );
    assert.ok(peak > 1 && peak < 1.15);
  });

  it('plays once per cold start and skips reduced motion', () => {
    assert.equal(shouldPlayIntro(false, false), true);
    assert.equal(shouldPlayIntro(true, false), false);
    assert.equal(shouldPlayIntro(false, true), false);
    assert.equal(shouldPlayIntro(true, true), false);
  });

  it('keeps every layer inside the logo, the sparks left to right in the top part', () => {
    const { left, right, sparks } = INTRO_LAYER_BOXES;
    for (const box of [left, right, ...sparks]) {
      assert.ok(box.x >= 0 && box.y >= 0 && box.w > 0 && box.h > 0);
      assert.ok(box.x + box.w <= INTRO_LOGO_SIZE && box.y + box.h <= INTRO_LOGO_SIZE);
    }
    assert.equal(left.x, 0);
    assert.equal(right.x + right.w, INTRO_LOGO_SIZE);
    for (let k = 1; k < 3; k++) assert.ok(sparks[k].x >= sparks[k - 1].x + sparks[k - 1].w);
    for (const s of sparks) assert.ok(s.y + s.h <= INTRO_LOGO_SIZE * 0.4);
  });
});

describe('intro layers', () => {
  it('splits the hands at the outline, gives it to the hand in front, and rebuilds the logo', () => {
    const { rgba, w, h } = logo();
    const layers = splitIntroLogo(rgba, w, h);
    assert.deepEqual(layers.plate, PLATE);
    assert.equal(hexColor(layers.plate), '#34116B');
    assert.deepEqual(layers.left.box, { x: 0, y: 49, w: 60, h: 32 });
    assert.deepEqual(layers.right.box, { x: 38, y: 38, w: 62, h: 34 });
    assert.deepEqual(
      layers.sparks.map((s) => s.box.x),
      [20, 48, 75],
    );
    // The right hand holds its whole outline, the left hand stops at it.
    const right = (x: number, y: number) => layers.right.data[((y - 38) * 62 + x - 38) * 4 + 3];
    assert.equal(right(38, 60), 255);
    assert.equal(right(70, 39), 255);
    assert.equal(right(99, 55), 255);

    const composite = compositeIntroLogo(layers, w, h);
    assert.deepEqual(introCompositeDelta(rgba, composite, layers, w), { strokes: 0, plate: 0 });
  });

  it('keeps soft rims as alpha over the plate, also when darker than the plate', () => {
    const { rgba, w, h } = logo();
    const { left } = splitIntroLogo(rgba, w, h);
    const px = (x: number, y: number) => [...left.data.subarray(((y - 49) * left.box.w + x) * 4, ((y - 49) * left.box.w + x) * 4 + 4)];
    const soft = px(12, 49);
    assert.ok(soft[3] > 100 && soft[3] < 160, `soft alpha ${soft[3]}`);
    // Unmixed towards white, not a purple fringe.
    assert.ok(soft[0] > 240 && soft[1] > 240 && soft[2] > 240, `soft colour ${soft}`);
    const dark = px(12, 80);
    assert.ok(dark[3] > 0 && dark[3] < 255);
    assert.ok(dark[0] < PLATE[0] && dark[2] < PLATE[2]);
    assert.deepEqual(at(rgba, w, 12, 80), DARK_RIM);
  });

  it('refuses a picture without exactly three sparks', () => {
    const { rgba, w, h } = logo();
    fill(rgba, w, 75, 10, 80, 32, PLATE);
    assert.throws(() => splitIntroLogo(rgba, w, h), /expected three sparks, found 2/);
  });

  it('refuses hands that meet without an outline between them', () => {
    const { rgba, w, h } = logo();
    fill(rgba, w, 38, 60, 41, 70, WHITE);
    assert.throws(() => splitIntroLogo(rgba, w, h), /regions 1 and 2 touch/);
  });

  it('gives a wrapped fingertip to the hand it does not lie against', () => {
    const { rgba, w, h } = logo();
    // Outline from the left palm out to a tip, with plate outside the outline.
    fill(rgba, w, 8, 79, 30, 97, OUTLINE);
    fill(rgba, w, 12, 83, 26, 93, WHITE);
    const layers = splitIntroLogo(rgba, w, h);
    const alpha = (layer: { box: { x: number; y: number; w: number; h: number }; data: Uint8Array }, x: number, y: number) => {
      const { box, data } = layer;
      if (x < box.x || y < box.y || x >= box.x + box.w || y >= box.y + box.h) return 0;
      return data[((y - box.y) * box.w + (x - box.x)) * 4 + 3];
    };
    // The tip and its outline travel with the right hand. The left palm stays put.
    assert.equal(alpha(layers.right, 18, 88), 255);
    assert.equal(alpha(layers.right, 10, 88), 255);
    assert.equal(alpha(layers.left, 18, 88), 0);
    assert.equal(alpha(layers.left, 5, 60), 255);
    // A hole inside the left palm, not open to the plate, stays with that palm.
    fill(rgba, w, 4, 60, 12, 70, OUTLINE);
    fill(rgba, w, 6, 62, 10, 68, WHITE);
    const holed = splitIntroLogo(rgba, w, h);
    assert.equal(alpha(holed.left, 7, 64), 255);
    assert.equal(alpha(holed.right, 7, 64), 0);
    assert.equal(introCompositeDelta(rgba, compositeIntroLogo(holed, w, h), holed, w).strokes, 0);

    // A tip split from the front hand by its own outline stays with that hand.
    const again = logo();
    fill(again.rgba, again.w, 70, 72, 92, 96, OUTLINE);
    fill(again.rgba, again.w, 74, 76, 88, 92, WHITE);
    const own = splitIntroLogo(again.rgba, again.w, again.h);
    assert.equal(alpha(own.right, 80, 84), 255);
    assert.equal(alpha(own.left, 80, 84), 0);
    assert.equal(introCompositeDelta(again.rgba, compositeIntroLogo(own, again.w, again.h), own, again.w).strokes, 0);
  });
});
