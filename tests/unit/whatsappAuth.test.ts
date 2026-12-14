/// <reference types="node" />
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { whatsappAuthEnabled } from '../../src/lib/whatsappAuth.ts';

describe('whatsappAuthEnabled', () => {
  const key = 'EXPO_PUBLIC_WHATSAPP_AUTH';

  afterEach(() => {
    delete process.env[key];
  });

  it('is false when unset or not exactly true', () => {
    delete process.env[key];
    assert.equal(whatsappAuthEnabled(), false);
    process.env[key] = 'false';
    assert.equal(whatsappAuthEnabled(), false);
    process.env[key] = '1';
    assert.equal(whatsappAuthEnabled(), false);
  });

  it('is true when env is the string true', () => {
    process.env[key] = 'true';
    assert.equal(whatsappAuthEnabled(), true);
  });
});