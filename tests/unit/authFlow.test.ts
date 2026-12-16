/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  cleanCode,
  isEmail,
  isSixDigitCode,
  otpErrorMessage,
  PHONE_OTP_CHANNEL,
  RESEND_SECONDS,
  shouldApplySignupWhatsappOptIn,
  SIGNUP_OPT_IN_WINDOW_MS,
} from '../../src/lib/authFlow.ts';

describe('phone OTP channel', () => {
  it('sends the sign-in code by SMS', () => {
    assert.equal(PHONE_OTP_CHANNEL, 'sms');
  });
});

describe('code input', () => {
  it('keeps at most six digits from typed or pasted text', () => {
    assert.equal(cleanCode('12 34-56'), '123456');
    assert.equal(cleanCode('1234567'), '123456');
    assert.equal(cleanCode('קוד: 042'), '042');
  });

  it('accepts exactly six digits', () => {
    assert.ok(isSixDigitCode('012345'));
    for (const code of ['', '12345', '1234567', '12345a']) assert.ok(!isSixDigitCode(code), code);
  });

  it('checks email shape', () => {
    assert.ok(isEmail('a.b@example.co.il'));
    for (const v of ['', 'a@b', 'a b@example.com', '0501234567']) assert.ok(!isEmail(v), v);
  });

  it('waits a minute before a resend', () => {
    assert.equal(RESEND_SECONDS, 60);
  });
});

describe('signup whatsapp opt-in', () => {
  const now = new Date('2026-12-16T18:00:00.000Z');

  it('records only an unchecked box on a login created just now', () => {
    const created = new Date(now.getTime() - 30_000).toISOString();
    assert.equal(shouldApplySignupWhatsappOptIn(created, now, false), true);
    assert.equal(shouldApplySignupWhatsappOptIn(created, now, true), false);
    assert.equal(SIGNUP_OPT_IN_WINDOW_MS, 10 * 60 * 1000);
  });

  it('leaves an existing login alone', () => {
    const created = new Date(now.getTime() - SIGNUP_OPT_IN_WINDOW_MS - 1000).toISOString();
    assert.equal(shouldApplySignupWhatsappOptIn(created, now, false), false);
    assert.equal(shouldApplySignupWhatsappOptIn('not-a-date', now, false), false);
  });
});

describe('otpErrorMessage', () => {
  const rate = 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.';
  const badCode = 'הקוד שגוי או שפג תוקפו. אפשר לבקש קוד חדש.';

  it('names rate limits by code or HTTP 429, on both steps', () => {
    for (const code of ['over_sms_send_rate_limit', 'over_email_send_rate_limit', 'over_request_rate_limit']) {
      assert.equal(otpErrorMessage({ code, status: 400 }, 'send'), rate, code);
    }
    assert.equal(otpErrorMessage({ status: 429 }, 'verify'), rate);
  });

  it('reports a wrong or expired code only when verifying', () => {
    assert.equal(otpErrorMessage({ code: 'otp_expired', status: 403 }, 'verify'), badCode);
    assert.equal(otpErrorMessage({ status: 403 }, 'verify'), badCode);
    assert.equal(otpErrorMessage({ code: 'invalid_credentials' }, 'verify'), badCode);
    assert.notEqual(otpErrorMessage({ code: 'otp_expired' }, 'send'), badCode);
  });

  it('refuses a phone or email that belongs to another login instead of merging', () => {
    assert.match(otpErrorMessage({ code: 'phone_exists', status: 422 }, 'send'), /המספר כבר שייך לחשבון אחר/);
    assert.match(otpErrorMessage({ code: 'email_exists', status: 422 }, 'send'), /המייל כבר שייך לחשבון אחר/);
  });

  it('names an address the server rejects', () => {
    assert.match(otpErrorMessage({ code: 'validation_failed', status: 400 }, 'send'), /לא תקינים/);
  });

  it('falls back to a generic message per step for unknown errors', () => {
    assert.equal(otpErrorMessage(new Error('network'), 'send'), 'לא הצלחנו לשלוח את הקוד. נסו שוב בעוד דקה.');
    // A failed WhatsApp send is a 500 without a code in supabase-js.
    assert.equal(otpErrorMessage({ status: 500 }, 'send'), 'לא הצלחנו לשלוח את הקוד. נסו שוב בעוד דקה.');
    assert.equal(otpErrorMessage(undefined, 'verify'), 'לא הצלחנו לבדוק את הקוד. נסו שוב.');
  });
});
