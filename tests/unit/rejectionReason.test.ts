/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  REJECTION_REASON_MAX,
  rejectionReasonError,
  trimRejectionReason,
} from '../../src/lib/domain.ts';

describe('trimRejectionReason', () => {
  it('returns null for empty or whitespace', () => {
    assert.equal(trimRejectionReason(null), null);
    assert.equal(trimRejectionReason(undefined), null);
    assert.equal(trimRejectionReason('   '), null);
  });

  it('trims surrounding whitespace', () => {
    assert.equal(trimRejectionReason('  hello  '), 'hello');
  });
});

describe('rejectionReasonError', () => {
  it('accepts empty and in-range text', () => {
    assert.equal(rejectionReasonError(null), null);
    assert.equal(rejectionReasonError(''), null);
    assert.equal(rejectionReasonError('א'.repeat(REJECTION_REASON_MAX)), null);
  });

  it('rejects overlong text', () => {
    assert.equal(rejectionReasonError('א'.repeat(REJECTION_REASON_MAX + 1)), 'rejection reason too long');
  });
});