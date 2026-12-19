/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  PROTECTED_TUTOR_ID,
  STORE_REVIEW_PRO_BOOTSTRAP_EMAIL,
  STORE_REVIEW_PRO_EMAIL,
  STORE_REVIEW_PRO_PHONE,
  STORE_REVIEW_STUDENT_PHONE,
  THROWAWAY_TEST_EMAIL,
  changedConfigKeys,
  ensureTestOtp,
  isStaleTestUser,
  isStoreReviewAccount,
  parseSmsTestOtp,
  phoneDigits,
  randomTestOtp,
  testOtpValidUntilNeedsRefresh,
} from '../../scripts/lib/store-review.mjs';

const OLD = '2020-01-01T00:00:00.000Z';

describe('store review accounts', () => {
  it('keeps the protected tutor id', () => {
    assert.equal(PROTECTED_TUTOR_ID, '502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa');
  });

  it('recognises both reviewer logins and not a throwaway test user', () => {
    assert.equal(isStoreReviewAccount({ phone: STORE_REVIEW_STUDENT_PHONE }), true);
    assert.equal(isStoreReviewAccount({ phone: '972509990041' }), true);
    assert.equal(isStoreReviewAccount({ email: 'Store-Review-Pro@example.com' }), true);
    assert.equal(isStoreReviewAccount({ email: STORE_REVIEW_PRO_BOOTSTRAP_EMAIL }), true);
    assert.equal(isStoreReviewAccount({ email: 'test-e2e-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com' }), false);
  });

  it('is excluded from cleanup even when the bootstrap address matches the cron pattern', () => {
    assert.equal(THROWAWAY_TEST_EMAIL.test(STORE_REVIEW_PRO_BOOTSTRAP_EMAIL), true);
    assert.equal(THROWAWAY_TEST_EMAIL.test(STORE_REVIEW_PRO_EMAIL), false);
    const cutoff = Date.parse('2030-01-01T00:00:00.000Z');
    assert.equal(
      isStaleTestUser({ email: STORE_REVIEW_PRO_BOOTSTRAP_EMAIL, created_at: OLD }, cutoff),
      false,
    );
    assert.equal(
      isStaleTestUser({ phone: STORE_REVIEW_STUDENT_PHONE, created_at: OLD }, cutoff),
      false,
    );
    assert.equal(
      isStaleTestUser(
        { email: 'test-student-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD },
        cutoff,
      ),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-sms015-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-ugc050-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-wa020-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-e2e070-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-e2e210-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-e2e260-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-e2e370-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-e2e410-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-e2e390-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-db420-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-db450-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-scan160-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-p290-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-pro270-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-pro275-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-w640-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-adm310-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-gcal680-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-gcal1010-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-e2e700-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-e2e760-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-e2e990-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-dr900-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-e2e999-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
    assert.equal(
      isStaleTestUser({ email: 'test-e2e910-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@example.com', created_at: OLD }, cutoff),
      true,
    );
  });
});

describe('sms_test_otp merge', () => {
  it('adds a phone and keeps every existing pair', () => {
    const next = ensureTestOtp('14155552671=999999', phoneDigits(STORE_REVIEW_STUDENT_PHONE), '908172');
    const map = parseSmsTestOtp(next);
    assert.equal(map.get('14155552671'), '999999');
    assert.equal(map.get(phoneDigits(STORE_REVIEW_STUDENT_PHONE)), '908172');
    assert.equal(next.includes(' '), false);
  });

  it('does not replace a code that is already configured', () => {
    const phone = phoneDigits(STORE_REVIEW_PRO_PHONE);
    const next = ensureTestOtp(`${phone}=654321`, phone, '908172');
    assert.equal(parseSmsTestOtp(next).get(phone), '654321');
  });

  it('rejects a weak new code and a malformed map', () => {
    const phone = phoneDigits(STORE_REVIEW_STUDENT_PHONE);
    assert.throws(() => ensureTestOtp('', phone, '123456'), /weak/);
    assert.throws(() => ensureTestOtp('', phone, '111111'), /weak/);
    assert.throws(() => ensureTestOtp('not-a-map', phone, '908172'), /phone=code/);
  });

  it('draws a 6-digit code that is not trivial', () => {
    for (let i = 0; i < 40; i++) {
      const code = randomTestOtp((min: number, max: number) => min + Math.floor(Math.random() * (max - min)));
      assert.match(code, /^[0-9]{6}$/);
      assert.notEqual(code, '123456');
      assert.equal(/^(\d)\1{5}$/.test(code), false);
    }
  });

  it('refreshes a missing or past test-otp expiry only', () => {
    const now = Date.parse('2026-12-16T00:00:00.000Z');
    assert.equal(testOtpValidUntilNeedsRefresh(null, now), true);
    assert.equal(testOtpValidUntilNeedsRefresh('2026-12-01T00:00:00Z', now), true);
    assert.equal(testOtpValidUntilNeedsRefresh('2027-06-01T00:00:00Z', now), false);
  });

  it('names changed auth config keys without their values', () => {
    const before = { sms_test_otp: '1=2', sms_provider: 'twilio_verify', site_url: 'https://example.com' };
    const after = { sms_test_otp: '1=3', sms_provider: 'twilio_verify', site_url: 'https://example.com' };
    assert.deepEqual(changedConfigKeys(before, after), ['sms_test_otp']);
  });
});

describe('store review doc', () => {
  it('points to the private repo and names no phone or OTP pair', () => {
    const doc = readFileSync(new URL('../../STORE.md', import.meta.url), 'utf8');
    assert.match(doc, /k4vwm25nw7-code\/mifgash-private/);
    assert.match(doc, /docs\/store-review-login\.md/);
    assert.equal(/999004[01]/.test(doc), false);
    assert.equal(/=\d{4,}/.test(doc), false);
    assert.equal(/\b\d{6}\b/.test(doc), false);
  });
});
