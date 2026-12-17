/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { keyboardLift, keyboardOverlap, keyboardPlatform } from '../../src/lib/keyboardLift.ts';

describe('keyboardLift', () => {
  it('ignores a missing or negative keyboard', () => {
    assert.equal(keyboardOverlap(0), 0);
    assert.equal(keyboardOverlap(-4), 0);
    assert.equal(keyboardOverlap(Number.NaN), 0);
    assert.equal(keyboardOverlap(320.4), 320);
  });

  it('lifts a sheet on every platform and a full screen except Android', () => {
    assert.equal(keyboardLift('ios', 'sheet', 300), 300);
    assert.equal(keyboardLift('android', 'sheet', 300), 300);
    assert.equal(keyboardLift('web', 'sheet', 280.2), 280);
    assert.equal(keyboardLift('ios', 'screen', 300), 300);
    assert.equal(keyboardLift('web', 'screen', 300), 300);
    assert.equal(keyboardLift('android', 'screen', 300), 0);
    assert.equal(keyboardLift('other', 'screen', 300), 300);
    assert.equal(keyboardPlatform('android'), 'android');
    assert.equal(keyboardPlatform('windows'), 'other');
  });
});