/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { formatIls, formatPrice, parsePrice, startingPrice } from '../../src/lib/domain.ts';

describe('parsePrice', () => {
  it('accepts 0 for a free service', () => {
    assert.equal(parsePrice('0', 100000), 0);
  });
  it('accepts whole shekels up to the cap', () => {
    assert.equal(parsePrice('150', 100000), 150);
    assert.equal(parsePrice('100000', 100000), 100000);
  });
  it('rejects empty, negative, fractional, non-numeric and over-cap input', () => {
    for (const raw of ['', '-1', '-0', '1.5', 'abc', '12a', ' 5', '1e3', '100001']) {
      assert.equal(parsePrice(raw, 100000), null, raw);
    }
  });
});

describe('formatPrice', () => {
  it('shows a 0 price as חינם', () => {
    assert.equal(formatPrice(0), 'חינם');
  });
  it('shows other prices in shekels', () => {
    assert.equal(formatPrice(150), '₪150');
  });
});

describe('formatIls', () => {
  it('keeps zero as a shekel sum and groups thousands', () => {
    assert.equal(formatIls(0), '₪0');
    assert.equal(formatIls(150), '₪150');
    assert.equal(formatIls(1800), '₪1,800');
  });
});

describe('startingPrice', () => {
  it('is the lowest price above 0 when there are paid services', () => {
    assert.equal(startingPrice([0, 180, 150]), 150);
  });
  it('is 0 when every service is free', () => {
    assert.equal(startingPrice([0, 0]), 0);
  });
  it('is null without services', () => {
    assert.equal(startingPrice([]), null);
  });
});
