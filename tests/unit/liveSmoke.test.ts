/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ANON_BLOCKED_TABLES,
  checkAnonTableBlocked,
  checkApprovedTutorsAreDemoOnly,
  checkBundleReference,
  checkLivePageStatus,
  findMainScriptSrc,
  liveAppUrl,
  readPublicConfig,
} from '../../scripts/live-smoke.mjs';

const SAMPLE_CONFIG = readPublicConfig(`
export const SUPABASE_URL = 'https://example.supabase.co';
export const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiJ9';
export const PUBLIC_WEB_URL = 'https://k4vwm25nw7-code.github.io';
`);

describe('readPublicConfig', () => {
  it('parses url, anon key and public web base', () => {
    assert.equal(SAMPLE_CONFIG.supabaseUrl, 'https://example.supabase.co');
    assert.equal(SAMPLE_CONFIG.supabaseAnonKey, 'eyJhbGciOiJIUzI1NiJ9');
    assert.equal(SAMPLE_CONFIG.publicWebUrl, 'https://k4vwm25nw7-code.github.io');
  });
});

describe('liveAppUrl', () => {
  it('points at the GitHub Pages app path', () => {
    assert.equal(liveAppUrl(SAMPLE_CONFIG), 'https://k4vwm25nw7-code.github.io/mifgash/');
  });
});

describe('findMainScriptSrc', () => {
  it('resolves a relative bundle script against the page URL', () => {
    const html =
      '<html><body><script src="/mifgash/_expo/static/js/web/entry-abc123.js" defer></script></body></html>';
    assert.equal(
      findMainScriptSrc(html, 'https://k4vwm25nw7-code.github.io/mifgash/'),
      'https://k4vwm25nw7-code.github.io/mifgash/_expo/static/js/web/entry-abc123.js',
    );
  });
});

describe('checkLivePageStatus', () => {
  it('accepts 200 only', () => {
    assert.equal(checkLivePageStatus('200').ok, true);
    assert.equal(checkLivePageStatus('404').ok, false);
  });
});

describe('checkBundleReference', () => {
  it('requires a script src', () => {
    assert.equal(checkBundleReference(null).ok, false);
    assert.equal(checkBundleReference('/mifgash/entry.js').ok, true);
  });
});

describe('checkApprovedTutorsAreDemoOnly', () => {
  it('requires at least one row and every row is_demo', () => {
    assert.equal(checkApprovedTutorsAreDemoOnly([]).ok, false);
    assert.equal(checkApprovedTutorsAreDemoOnly([{ id: 'a', is_demo: true }]).ok, true);
    assert.equal(checkApprovedTutorsAreDemoOnly([{ id: 'b', is_demo: false }]).ok, false);
  });
});

describe('checkAnonTableBlocked', () => {
  it('allows 401, 403 and empty 200', () => {
    assert.equal(checkAnonTableBlocked(401, '').ok, true);
    assert.equal(checkAnonTableBlocked(403, '').ok, true);
    assert.equal(checkAnonTableBlocked(200, '[]').ok, true);
  });

  it('rejects rows in the body', () => {
    assert.equal(checkAnonTableBlocked(200, '[{"id":"x"}]').ok, false);
  });
});

describe('ANON_BLOCKED_TABLES', () => {
  it('includes bookings and outbox tables', () => {
    const names = ANON_BLOCKED_TABLES.map((t) => t.table);
    assert.ok(names.includes('bookings'));
    assert.ok(names.includes('tutor_booking_emails'));
  });
});