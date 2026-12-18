import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  INTRO_LAYER_BOXES,
  INTRO_LOGO_SIZE,
  introDurationMs,
  introMotion,
  introPose,
  introStart,
  introVideo,
  nextIntro,
  shouldPlayIntro,
  type IntroEvent,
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
  it('lasts about two seconds, in order: logo in, sparks, hold, fade', () => {
    const m = introMotion;
    assert.ok(introDurationMs === 2070);
    assert.equal(introDurationMs, m.exitAtMs + m.exitMs);
    assert.equal(m.sparkAtMs.length, 3);
    assert.ok(m.sparkAtMs[0] >= m.logoMs * 0.8);
    for (let k = 1; k < 3; k++) assert.ok(m.sparkAtMs[k] > m.sparkAtMs[k - 1]);
    // A short hold with everything in place before the fade.
    assert.ok(m.exitAtMs - (m.sparkAtMs[2] + m.sparkMs) >= 100);
    assert.ok(m.skipMs < m.exitMs);
  });

  it('starts with an invisible, slightly small logo and ends in the logo pose', () => {
    const start = introPose(0);
    assert.deepEqual(start.logo, { opacity: 0, scale: introMotion.logoFrom });
    for (const s of start.sparks) assert.equal(s.opacity, 0);
    assert.equal(start.exit, 0);

    const end = introPose(introMotion.exitAtMs);
    assert.deepEqual(end.logo, { opacity: 1, scale: 1 });
    for (const s of end.sparks) assert.deepEqual(s, { opacity: 1, scale: 1 });
    assert.equal(introPose(introDurationMs).exit, 1);
  });

  it('eases the logo in without overshoot', () => {
    let last = introPose(0).logo;
    for (let t = 5; t <= introDurationMs; t += 5) {
      const { logo } = introPose(t);
      assert.ok(logo.opacity >= last.opacity && logo.scale >= last.scale && logo.scale <= 1, `at ${t}`);
      last = logo;
    }
  });

  it('pops the sparks one by one', () => {
    const t = introMotion.sparkAtMs[0] + introMotion.sparkMs / 2;
    const [first, second, last] = introPose(t).sparks;
    assert.ok(first.opacity > 0.5 && first.scale > introMotion.sparkFrom);
    assert.ok(second.opacity < first.opacity && last.opacity === 0);
  });

  it('plays once per cold start and skips reduced motion', () => {
    assert.equal(shouldPlayIntro(false, false), true);
    assert.equal(shouldPlayIntro(true, false), false);
    assert.equal(shouldPlayIntro(false, true), false);
    assert.equal(shouldPlayIntro(true, true), false);
  });

  it('keeps every layer inside the logo, the sparks left to right in the top part', () => {
    const { hands, sparks } = INTRO_LAYER_BOXES;
    for (const box of [hands, ...sparks]) {
      assert.ok(box.x >= 0 && box.y >= 0 && box.w > 0 && box.h > 0);
      assert.ok(box.x + box.w <= INTRO_LOGO_SIZE && box.y + box.h <= INTRO_LOGO_SIZE);
    }
    for (let k = 1; k < 3; k++) assert.ok(sparks[k].x >= sparks[k - 1].x + sparks[k - 1].w);
    for (const s of sparks) assert.ok(s.y + s.h <= hands.y + hands.h && s.y + s.h <= INTRO_LOGO_SIZE * 0.4);
  });
});

describe('intro video', () => {
  const run = (...events: IntroEvent[]) => events.reduce(nextIntro, introStart);

  it('plays the portrait clip, then fades into the app', () => {
    assert.deepEqual(run('play'), { phase: 'video', face: 'video' });
    assert.deepEqual(run('play', 'ended'), { phase: 'exit', face: 'video' });
    assert.deepEqual(run('play', 'ended', 'done'), { phase: 'off', face: 'video' });
    // A clip that started is cut off only well after its 1.67 s.
    assert.ok(introVideo.startTimeoutMs < introVideo.maxMs);
    assert.ok(introVideo.maxMs > 1670 + 1000);
  });

  it('skips on a tap at any point before it is gone', () => {
    for (const before of [[], ['play'], ['play', 'ended'], ['play', 'failed']] as IntroEvent[][]) {
      const skipped = run(...before, 'tap');
      assert.equal(skipped.phase, 'skip', before.join());
      assert.deepEqual(nextIntro(skipped, 'tap'), skipped);
      // Late news from the video or the start decision does not bring it back.
      for (const late of ['play', 'ended', 'failed'] as IntroEvent[]) assert.deepEqual(nextIntro(skipped, late), skipped);
      assert.equal(nextIntro(skipped, 'done').phase, 'off');
    }
  });

  it('never shows under reduced motion or a second time in one run', () => {
    assert.deepEqual(run('quiet'), { phase: 'off', face: 'none' });
    for (const e of ['play', 'tap', 'ended', 'failed', 'done'] as IntroEvent[]) assert.equal(run('quiet', e).phase, 'off');
  });

  it('falls back to the logo motion when the video cannot play', () => {
    assert.deepEqual(run('play', 'failed'), { phase: 'logo', face: 'logo' });
    // A late error or end from the dropped video changes nothing.
    assert.deepEqual(run('play', 'failed', 'failed', 'ended'), { phase: 'logo', face: 'logo' });
    assert.deepEqual(run('play', 'failed', 'done'), { phase: 'exit', face: 'logo' });
    assert.equal(run('play', 'failed', 'done', 'done').phase, 'off');
    // Once the clip has ended, an error no longer starts the logo motion.
    assert.equal(run('play', 'ended', 'failed').phase, 'exit');
  });
});

describe('intro layers', () => {
  it('keeps the handshake in one piece, the sparks apart, and rebuilds the logo', () => {
    const { rgba, w, h } = logo();
    const layers = splitIntroLogo(rgba, w, h);
    assert.deepEqual(layers.plate, PLATE);
    assert.equal(hexColor(layers.plate), '#34116B');
    assert.deepEqual(layers.hands.box, { x: 0, y: 38, w: 100, h: 43 });
    assert.deepEqual(
      layers.sparks.map((s) => s.box.x),
      [20, 48, 75],
    );
    // The outline between the hands stays in the one layer.
    const alpha = (x: number, y: number) => layers.hands.data[((y - 38) * 100 + x) * 4 + 3];
    assert.equal(alpha(38, 60), 255);
    assert.equal(alpha(5, 60), 255);
    assert.equal(alpha(99, 55), 255);

    const composite = compositeIntroLogo(layers, w, h);
    assert.deepEqual(introCompositeDelta(rgba, composite, layers, w), { strokes: 0, plate: 0 });
  });

  it('keeps soft rims as alpha over the plate, also when darker than the plate', () => {
    const { rgba, w, h } = logo();
    const { hands } = splitIntroLogo(rgba, w, h);
    const px = (x: number, y: number) => [...hands.data.subarray(((y - hands.box.y) * hands.box.w + x) * 4, ((y - hands.box.y) * hands.box.w + x) * 4 + 4)];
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
});
