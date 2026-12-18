import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { LEGACY_WEB_ORIGIN, originAllowed, PUBLIC_WEB_ORIGIN } from '../../supabase/functions/publicOrigins.ts';

describe('edge function browser origins', () => {
  it('allows the current site, the previous site, localhost, and no Origin', () => {
    assert.equal(PUBLIC_WEB_ORIGIN, 'https://comen-il.pages.dev');
    assert.equal(LEGACY_WEB_ORIGIN, 'https://mifgash-il.pages.dev');
    assert.equal(originAllowed(null), true);
    assert.equal(originAllowed(PUBLIC_WEB_ORIGIN), true);
    assert.equal(originAllowed(LEGACY_WEB_ORIGIN), true);
    assert.equal(originAllowed('http://localhost'), true);
    assert.equal(originAllowed('http://localhost:8081'), true);
  });

  it('redirects the old host to the same path and keeps internal ids', () => {
    const redirects = readFileSync('deploy/mifgash-il-redirect/_redirects', 'utf8');
    assert.match(redirects, /^\/ https:\/\/comen-il\.pages\.dev\/ 301$/m);
    assert.match(redirects, /^\/\* https:\/\/comen-il\.pages\.dev\/:splat 301$/m);
    const expo = JSON.parse(readFileSync('app.json', 'utf8')).expo;
    assert.equal(expo.scheme, 'mifgash');
    assert.equal(expo.ios.bundleIdentifier, 'com.mifgash.app');
    assert.equal(expo.android.package, 'com.mifgash.app');
    assert.deepEqual(expo.ios.associatedDomains, ['applinks:comen-il.pages.dev']);
  });

  it('rejects a foreign origin and a lookalike host', () => {
    assert.equal(originAllowed('https://evil.example'), false);
    assert.equal(originAllowed('https://comen-il.pages.dev.evil.example'), false);
    assert.equal(originAllowed('http://comen-il.pages.dev'), false);
    assert.equal(originAllowed('https://localhost'), false);
    assert.equal(originAllowed('http://127.0.0.1'), false);
  });
});
