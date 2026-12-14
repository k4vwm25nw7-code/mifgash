/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  STALE_CLAIM_MINUTES,
  isStaleClaimCandidate,
  staleClaimCutoffIso,
} from '../../supabase/functions/send-tutor-notices/staleClaims.ts';

const MAX_ATTEMPTS = 8;

describe('staleClaimCutoffIso', () => {
  it('is now minus STALE_CLAIM_MINUTES', () => {
    const now = Date.parse('2026-06-01T12:00:00.000Z');
    const expected = new Date(now - STALE_CLAIM_MINUTES * 60 * 1000).toISOString();
    assert.equal(staleClaimCutoffIso(now), expected);
  });
});

describe('isStaleClaimCandidate', () => {
  const cutoff = '2026-06-01T11:30:00.000Z';

  it('is true when unsent, claimed before cutoff, and under max attempts', () => {
    assert.equal(
      isStaleClaimCandidate(
        { sent_at: null, claimed_at: '2026-06-01T11:00:00.000Z', attempts: 3 },
        cutoff,
        MAX_ATTEMPTS,
      ),
      true,
    );
  });

  it('is false when already sent', () => {
    assert.equal(
      isStaleClaimCandidate(
        { sent_at: '2026-06-01T12:00:00.000Z', claimed_at: '2026-06-01T11:00:00.000Z', attempts: 0 },
        cutoff,
        MAX_ATTEMPTS,
      ),
      false,
    );
  });

  it('is false when unclaimed', () => {
    assert.equal(
      isStaleClaimCandidate({ sent_at: null, claimed_at: null, attempts: 0 }, cutoff, MAX_ATTEMPTS),
      false,
    );
  });

  it('is false when claim is newer than cutoff', () => {
    assert.equal(
      isStaleClaimCandidate(
        { sent_at: null, claimed_at: '2026-06-01T11:45:00.000Z', attempts: 0 },
        cutoff,
        MAX_ATTEMPTS,
      ),
      false,
    );
  });

  it('is false at max attempts', () => {
    assert.equal(
      isStaleClaimCandidate(
        { sent_at: null, claimed_at: '2026-06-01T11:00:00.000Z', attempts: MAX_ATTEMPTS },
        cutoff,
        MAX_ATTEMPTS,
      ),
      false,
    );
  });
});
