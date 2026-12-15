/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { HANDSHAKE_ASPECT, heroArtFrame, heroArtWidth, heroChromeHeight } from '../../src/lib/heroArt.ts';

// space.lg + space.sm: the title's inset from the column edge.
const INSET = 16 + 8;
const TITLE = 184;

describe('hero illustration frame', () => {
  it('keeps the handshake aspect ratio and fills the row', () => {
    const frame = heroArtFrame(INSET);
    assert.equal(frame.gap, INSET);
    assert.equal(frame.box.aspectRatio, HANDSHAKE_ASPECT);
    assert.equal(frame.box.flexGrow, 1);
    assert.equal(frame.box.flexBasis, 0);
    assert.equal(frame.box.minWidth, 0);
    assert.equal(frame.image.width, '100%');
    assert.equal(frame.image.height, '100%');
  });

  it('gives the art equal insets on 375, 393 and 430', () => {
    for (const screen of [375, 393, 430]) {
      const row = screen - 2 * INSET;
      const art = heroArtWidth(row, TITLE, INSET);
      assert.ok(art > TITLE * 0.5, `art ${art} too small at ${screen}`);
      assert.equal(INSET + art + INSET + TITLE + INSET, screen);
      const height = art / HANDSHAKE_ASPECT;
      assert.ok(height > 0 && height < art, 'aspect stays landscape');
    }
  });

  it('resting hero height matches the bar, line, pill and the band under the pill', () => {
    assert.equal(heroChromeHeight(60, 24, 52, 60, 70), 290);
  });
});
