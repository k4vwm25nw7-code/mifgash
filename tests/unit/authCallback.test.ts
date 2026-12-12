/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseAuthCallback } from '../../src/lib/authCallback.ts';

describe('parseAuthCallback', () => {
  it('reads the code from the query', () => {
    assert.deepEqual(parseAuthCallback('mifgash://login?code=abc-123'), { code: 'abc-123' });
    assert.deepEqual(parseAuthCallback('mifgash:///login?code=abc'), { code: 'abc' });
  });

  it('reads error_description from the query or the hash', () => {
    assert.deepEqual(parseAuthCallback('mifgash://login?error=access_denied&error_description=Link+expired'), {
      error: 'Link expired',
    });
    assert.deepEqual(parseAuthCallback('mifgash://login#error=x&error_description=Email%20link%20invalid'), {
      error: 'Email link invalid',
    });
  });

  it('ignores other schemes, other paths and links without a code', () => {
    assert.equal(parseAuthCallback(null), null);
    assert.equal(parseAuthCallback('https://evil.example/login?code=abc'), null);
    assert.equal(parseAuthCallback('mifgash://dashboard?code=abc'), null);
    assert.equal(parseAuthCallback('mifgash://loginx?code=abc'), null);
    assert.equal(parseAuthCallback('mifgash://login'), null);
    assert.equal(parseAuthCallback('mifgash://login?state=1'), null);
  });
});
