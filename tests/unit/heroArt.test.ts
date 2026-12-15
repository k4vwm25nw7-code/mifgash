/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ART_LINE_RATIO,
  HANDSHAKE_ASPECT,
  HERO_ART_FLEX,
  heroArtCap,
  heroArtFrame,
  heroArtLayout,
  heroArtWidth,
  heroChromeHeight,
} from '../../src/lib/heroArt.ts';

// space.lg + space.sm: the title's inset from the column edge.
const INSET = 16 + 8;
const OUTER = 16;
const EDGE = 8;
// Heebo 900 "קל לקבוע" at 52px with the headline letter-spacing.
const TITLE = 216;
const LINE = 62;

describe('hero illustration frame', () => {
  it('caps the handshake at 1.4 lines and keeps its aspect', () => {
    const frame = heroArtFrame(INSET, EDGE, LINE);
    const cap = heroArtCap(LINE);
    assert.equal(frame.gap, INSET);
    assert.equal(frame.edge, EDGE);
    assert.equal(frame.box.aspectRatio, HANDSHAKE_ASPECT);
    assert.equal(frame.box.flexGrow, HERO_ART_FLEX);
    assert.ok(frame.box.flexGrow > frame.edgeSpacer.flexGrow);
    assert.equal(frame.box.flexBasis, 0);
    assert.equal(frame.box.minWidth, 0);
    assert.equal(frame.box.maxHeight, LINE * ART_LINE_RATIO);
    assert.equal(frame.box.maxWidth, cap.maxWidth);
    assert.equal(cap.maxWidth, cap.maxHeight * HANDSHAKE_ASPECT);
    assert.equal(frame.edgeSpacer.minWidth, EDGE);
    assert.equal(frame.edgeSpacer.flexBasis, EDGE);
    assert.equal(frame.gapSpacer.minWidth, INSET);
    assert.equal(frame.gapSpacer.flexBasis, INSET);
    assert.equal(frame.edgeSpacer.flexGrow, frame.gapSpacer.flexGrow);
    assert.equal(frame.image.width, '100%');
    assert.equal(frame.image.height, '100%');
  });

  it('gives the art equal insets on 375, 393 and 430', () => {
    for (const screen of [375, 393, 430]) {
      const row = screen - 2 * INSET;
      const natural = heroArtWidth(row, TITLE, INSET);
      const layout = heroArtLayout(screen, OUTER, TITLE, INSET, EDGE, LINE);
      assert.ok(natural > 0, `natural width at ${screen}`);
      assert.equal(OUTER + EDGE, INSET);
      assert.ok(Math.abs(layout.width - Math.min(natural, heroArtCap(LINE).maxWidth)) < 1e-9);
      assert.ok(layout.height <= LINE * ART_LINE_RATIO + 1e-9, `height ${layout.height} at ${screen}`);
      assert.ok(Math.abs(layout.width / layout.height - HANDSHAKE_ASPECT) < 1e-9);
      assert.ok(layout.height > LINE * 0.8, `art still reads next to the title at ${screen}`);
      // Three margins: left inset, gap, right inset. The shared margin is all three.
      assert.ok(Math.abs(layout.margin * 3 + layout.width + TITLE - screen) < 1e-6, `margins at ${screen}`);
      assert.ok(layout.margin + 1e-9 >= INSET, `margin does not shrink at ${screen}`);
    }
  });

  it('stops growing the art once it reaches the line cap', () => {
    const narrow = heroArtLayout(375, OUTER, TITLE, INSET, EDGE, LINE);
    const wide = heroArtLayout(430, OUTER, TITLE, INSET, EDGE, LINE);
    assert.ok(narrow.height < LINE * ART_LINE_RATIO - 1, '375 still has width to spare under the cap');
    assert.ok(Math.abs(narrow.margin - INSET) < 1e-9);
    assert.ok(Math.abs(wide.height - LINE * ART_LINE_RATIO) < 1e-9);
    assert.ok(wide.margin > INSET, '430 opens the margins instead of a taller drawing');
    assert.ok(wide.width < heroArtWidth(430 - 2 * INSET, TITLE, INSET));
  });

  it('resting hero height matches the bar, line, pill and the band under the pill', () => {
    assert.equal(heroChromeHeight(60, 24, LINE, 60, 70), 300);
  });
});
