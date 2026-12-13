/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { digitsOnly } from '../../src/lib/domain.ts';

describe('digitsOnly', () => {
  it('strips non-ASCII digits and keeps 0-9', () => {
    assert.equal(digitsOnly(''), '');
    assert.equal(digitsOnly('42'), '42');
    assert.equal(digitsOnly('abc'), '');
    assert.equal(digitsOnly('מחיר12שקל34'), '1234');
    assert.equal(digitsOnly('1a2b3'), '123');
    assert.equal(digitsOnly(' 9 '), '9');
  });
});