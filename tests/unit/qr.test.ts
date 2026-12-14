/// <reference types="node" />
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import { qrDataCodewords, qrMatrix, qrSvg, qrVersionFor, rsEcc, svgDataUri } from '../../src/lib/qr.ts';

const LINK = 'https://mifgash-il.pages.dev/t?id=AbCdEfGhIjKlMnOpQrStUv';

describe('qr encoder', () => {
  it('computes Reed-Solomon codewords of the ISO 18004 example (1-M, "01234567")', () => {
    const data = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
    assert.deepEqual(rsEcc(data, 10), [0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55]);
  });

  it('picks the smallest level-M version and refuses more than 213 bytes', () => {
    assert.equal(qrVersionFor(14), 1);
    assert.equal(qrVersionFor(15), 2);
    assert.equal(qrVersionFor(62), 4);
    assert.equal(qrVersionFor(63), 5);
    assert.equal(qrVersionFor(213), 10);
    assert.equal(qrVersionFor(214), null);
    assert.equal(qrMatrix('x'.repeat(214)), null);
  });

  it('pads the data with the alternating pad bytes', () => {
    const cw = qrDataCodewords([0x41], 1);
    assert.equal(cw.length, 16);
    assert.deepEqual(cw.slice(0, 4), [0x40, 0x14, 0x10, 0xec]);
    assert.deepEqual(cw.slice(4, 6), [0x11, 0xec]);
  });

  it('draws finders, timing, the dark module and a valid level-M format word', () => {
    const m = qrMatrix(LINK)!;
    const size = m.length;
    assert.equal(size, 33);
    for (const [x0, y0] of [
      [0, 0],
      [size - 7, 0],
      [0, size - 7],
    ]) {
      for (let i = 0; i < 7; i++) {
        assert.equal(m[y0][x0 + i], true);
        assert.equal(m[y0 + 6][x0 + i], true);
      }
      assert.equal(m[y0 + 3][x0 + 3], true);
      assert.equal(m[y0 + 1][x0 + 1], false);
    }
    for (let i = 8; i < size - 8; i++) assert.equal(m[6][i], i % 2 === 0);
    assert.equal(m[size - 8][8], true);

    let bits = 0;
    for (let i = 0; i < 8; i++) bits |= (m[8][size - 1 - i] ? 1 : 0) << i;
    for (let i = 8; i < 15; i++) bits |= (m[size - 15 + i][8] ? 1 : 0) << i;
    const word = bits ^ 0x5412;
    assert.equal(word >>> 13, 0, 'error correction level M');
    let rem = word >>> 10;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    assert.equal(rem & 0x3ff, word & 0x3ff, 'BCH remainder');
  });

  it('is stable for a profile link (matrix checked with an independent decoder)', () => {
    const m = qrMatrix(LINK)!;
    const digest = createHash('sha256')
      .update(m.map((r) => r.map((d) => (d ? '1' : '0')).join('')).join('\n'))
      .digest('hex');
    assert.equal(digest, 'e2566d49bbb24a03657a70a3c453c5e625190eac0c3a97c2881c279b81373383');
  });

  it('renders an SVG with a quiet zone and the given colours', () => {
    const svg = qrSvg(LINK, { dark: 'black', light: 'white' })!;
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 41 41"/);
    assert.match(svg, /<rect width="41" height="41" fill="white"\/>/);
    assert.match(svg, /<path d="M4 4h1v1h-1z/);
    assert.match(svg, /fill="black"\/><\/svg>$/);
    assert.equal(qrSvg('x'.repeat(300), { dark: 'black', light: 'white' }), null);
    assert.ok(svgDataUri(svg).startsWith('data:image/svg+xml;charset=utf-8,%3Csvg'));
  });
});
