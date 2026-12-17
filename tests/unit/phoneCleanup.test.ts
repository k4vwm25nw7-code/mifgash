/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { UNVERIFIED_PHONE_GRACE_MS, keepReason } from '../../scripts/lib/phone-cleanup.mjs';
import { PROTECTED_TUTOR_ID, STORE_REVIEW_PRO_EMAIL, STORE_REVIEW_STUDENT_PHONE } from '../../scripts/lib/store-review.mjs';

const NOW = Date.parse('2026-12-17T12:00:00Z');
const OLD = '2026-11-01T00:00:00Z';
const DEMO_ID = '11111111-1111-4111-8111-111111111111';
const ctx = { keepIds: new Set([DEMO_ID]), testPhones: new Set(['972509990077']), nowMs: NOW };
const user = (fields: Record<string, unknown>) => ({ id: '22222222-2222-4222-8222-222222222222', created_at: OLD, ...fields });

describe('phone cleanup: keepReason', () => {
  it('deletes an email-only login and an old unverified phone', () => {
    assert.equal(keepReason(user({ email: 'someone@gmail.com' }), ctx), null);
    assert.equal(keepReason(user({ email: 'someone@gmail.com', phone: '' }), ctx), null);
    assert.equal(keepReason(user({ phone: '972501234567', phone_confirmed_at: null }), ctx), null);
    assert.equal(keepReason(user({ email: 'other@example.com' }), ctx), null);
  });

  it('keeps a verified phone, and a phone sign-up still waiting for its code', () => {
    assert.equal(keepReason(user({ phone: '972501234567', phone_confirmed_at: OLD }), ctx), 'phone');
    const fresh = new Date(NOW - UNVERIFIED_PHONE_GRACE_MS + 60_000).toISOString();
    assert.equal(keepReason(user({ phone: '972501234567', created_at: fresh }), ctx), 'phone_pending');
  });

  it('keeps the protected profile, demo tutors, store-review logins and test logins', () => {
    assert.equal(keepReason(user({ id: PROTECTED_TUTOR_ID, email: 'real@gmail.com' }), ctx), 'protected');
    assert.equal(keepReason(user({ id: DEMO_ID, email: 'x@gmail.com' }), ctx), 'demo');
    assert.equal(keepReason(user({ email: 'demo-tutor-7@example.com' }), ctx), 'demo');
    assert.equal(keepReason(user({ email: STORE_REVIEW_PRO_EMAIL }), ctx), 'store_review');
    assert.equal(keepReason(user({ phone: STORE_REVIEW_STUDENT_PHONE.slice(1) }), ctx), 'store_review');
    assert.equal(keepReason(user({ phone: '972509990077' }), ctx), 'store_review');
    assert.equal(keepReason(user({ email: 'test-p295-0a1b2c3d-0000-4000-8000-000000000001@example.com' }), ctx), 'test');
    assert.equal(keepReason(user({ email: 'test-e2e-0a1b2c3d-0000-4000-8000-000000000001@example.com' }), ctx), 'test');
  });
});

describe('migration 0073: a new login needs a phone', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0073_auth_users_require_phone.sql', import.meta.url), 'utf8');

  it('is a before-insert trigger on auth.users that only adds objects', () => {
    assert.match(sql, /before insert on auth\.users/);
    assert.match(sql, /set search_path = ''/);
    assert.match(sql, /revoke all on function public\.auth_users_require_phone\(\) from public, anon, authenticated/);
    const code = sql.replace(/--.*$/gm, '').replace(/'[^']*'/g, "''");
    assert.doesNotMatch(code, /\b(drop|delete|update|alter|grant|policy)\b/i);
  });

  it('exempts only the reserved example.com domain', () => {
    assert.match(sql, /'@example\\\.com\$'/);
  });
});
