/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cronSecretMatches, timingSafeEqualHex } from '../../supabase/functions/cronSecret.ts';

describe('cronSecretMatches', () => {
  it('accepts the same secret and rejects a different one, a missing header, and a missing secret', async () => {
    assert.equal(await cronSecretMatches('cron-secret-value', 'cron-secret-value'), true);
    assert.equal(await cronSecretMatches('cron-secret-value', 'cron-secret-other'), false);
    assert.equal(await cronSecretMatches(null, 'cron-secret-value'), false);
    assert.equal(await cronSecretMatches('', 'cron-secret-value'), false);
    assert.equal(await cronSecretMatches('cron-secret-value', undefined), false);
    assert.equal(await cronSecretMatches('cron-secret-value', ''), false);
  });

  it('compares equal-length digests without stopping on the first byte', () => {
    assert.equal(timingSafeEqualHex('ab', 'ab'), true);
    assert.equal(timingSafeEqualHex('ab', 'ac'), false);
    assert.equal(timingSafeEqualHex('ab', 'abc'), false);
  });
});
