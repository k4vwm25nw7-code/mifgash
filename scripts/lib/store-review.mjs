// Store-review identities and the sms_test_otp map merge.
// Import-free. The OTP itself is never stored here.

export const PROTECTED_TUTOR_ID = '502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa';

// Israeli mobiles, +9725 and eight digits. Not in the demo range +972500000001–013.
export const STORE_REVIEW_STUDENT_PHONE = '+972509990040';
export const STORE_REVIEW_PRO_PHONE = '+972509990041';
export const STORE_REVIEW_PRO_EMAIL = 'store-review-pro@example.com';
// Used only while the pro row is inserted, so tutors_set_is_test marks is_test
// and alert enqueue skips the row. The seed renames this to STORE_REVIEW_PRO_EMAIL
// before it returns. The hourly cron still matches this address; do not leave it.
export const STORE_REVIEW_PRO_BOOTSTRAP_EMAIL =
  'test-tutor-04000000-0000-4000-8000-000000000040@example.com';

export const THROWAWAY_TEST_EMAIL = /^test-(e2e|student|tutor|admin)-[0-9a-f-]{36}@example\.com$/;
export const SMS_LANE_TEST_EMAIL = /^test-sms015-[0-9a-f-]{36}@example\.com$/;
// Report/block RLS users. Kept off the cron pattern so a parallel cleanup does not delete them.
export const UGC_LANE_TEST_EMAIL = /^test-ugc050-[0-9a-f-]{36}@example\.com$/;
// Moderation-access RLS users. Kept off the cron pattern so a parallel cleanup does not delete them.
export const SCAN160_LANE_TEST_EMAIL = /^test-scan160-[0-9a-f-]{36}@example\.com$/;
// Pro automations (brief 270). Kept off the cron pattern so a parallel cleanup does not delete them.
export const PRO270_LANE_TEST_EMAIL = /^test-pro270-[0-9a-f-]{36}@example\.com$/;
// Weekly digest channels (brief 275). Kept off the cron pattern so a parallel cleanup does not delete them.
export const PRO275_LANE_TEST_EMAIL = /^test-pro275-[0-9a-f-]{36}@example\.com$/;
export const W640_LANE_TEST_EMAIL = /^test-w640-[0-9a-f-]{36}@example\.com$/;
// Tutor with the admin flag (brief 310). Kept off the cron pattern so a parallel cleanup does not delete it.
export const ADM310_LANE_TEST_EMAIL = /^test-adm310-[0-9a-f-]{36}@example\.com$/;
// Google Calendar lane (brief 680). Kept off the cron pattern so a parallel cleanup does not delete it.
export const GCAL680_LANE_TEST_EMAIL = /^test-gcal680-[0-9a-f-]{36}@example\.com$/;
// Student Google Calendar lane (brief 1010). Kept off the cron pattern so a parallel cleanup does not delete it.
export const GCAL1010_LANE_TEST_EMAIL = /^test-gcal1010-[0-9a-f-]{36}@example\.com$/;
// Reliability lane (brief 700). Kept off the cron pattern so a parallel cleanup does not delete it.
export const E2E700_LANE_TEST_EMAIL = /^test-e2e700-[0-9a-f-]{36}@example\.com$/;
// Family removal lane (brief 760). Kept off the cron pattern so a parallel cleanup does not delete it.
export const E2E760_LANE_TEST_EMAIL = /^test-e2e760-[0-9a-f-]{36}@example\.com$/;
// Profile move lane (brief 990). Kept off the cron pattern so a parallel cleanup does not delete it.
export const E2E990_LANE_TEST_EMAIL = /^test-e2e990-[0-9a-f-]{36}@example\.com$/;
// WhatsApp notice RLS users. Kept off the cron pattern so a parallel cleanup does not delete them.
export const WA_LANE_TEST_EMAIL = /^test-wa020-[0-9a-f-]{36}@example\.com$/;
// Promised-flow e2e users. Not the shared throwaway pattern, so the cron skips
// them; this script still removes a killed run.
export const E2E070_LANE_TEST_EMAIL = /^test-e2e070-[0-9a-f-]{36}@example\.com$/;
// Tutor-card e2e users. Not the shared throwaway pattern, so the cron skips
// them; this script still removes a killed run.
export const E2E210_LANE_TEST_EMAIL = /^test-e2e210-[0-9a-f-]{36}@example\.com$/;
// UX convenience e2e users. Not the shared throwaway pattern, so the cron skips
// them; this script still removes a killed run.
export const E2E260_LANE_TEST_EMAIL = /^test-e2e260-[0-9a-f-]{36}@example\.com$/;
// Compact-hero e2e users (brief 370). Kept off the cron pattern so a parallel cleanup does not delete them.
export const E2E370_LANE_TEST_EMAIL = /^test-e2e370-[0-9a-f-]{36}@example\.com$/;
// Find-a-pro button e2e (brief 410). Kept off the cron pattern so a parallel cleanup does not delete them.
export const E2E410_LANE_TEST_EMAIL = /^test-e2e410-[0-9a-f-]{36}@example\.com$/;
// Admin-visibility lane (brief 390). Kept off the cron pattern so a parallel cleanup does not delete them.
export const E2E390_LANE_TEST_EMAIL = /^test-e2e390-[0-9a-f-]{36}@example\.com$/;
// Test-row visibility lane (brief 420). Kept off the cron pattern so a parallel cleanup does not delete them.
export const DB420_LANE_TEST_EMAIL = /^test-db420-[0-9a-f-]{36}@example\.com$/;
// Test-tutor child rows lane (brief 450). Kept off the cron pattern so a parallel cleanup does not delete them.
export const DB450_LANE_TEST_EMAIL = /^test-db450-[0-9a-f-]{36}@example\.com$/;
// Phone-first auth lane. Kept off the cron pattern so a parallel cleanup does not delete them.
export const P290_LANE_TEST_EMAIL = /^test-p290-[0-9a-f-]{36}@example\.com$/;
// Phone-required lane. Kept off the cron pattern so a parallel cleanup does not delete them.
export const P295_LANE_TEST_EMAIL = /^test-p295-[0-9a-f-]{36}@example\.com$/;
// Decline-reason lane (brief 900). Kept off the cron pattern so a parallel cleanup does not delete them.
export const DR900_LANE_TEST_EMAIL = /^test-dr900-[0-9a-f-]{36}@example\.com$/;
// In-app notice fallback lane (brief 999). Kept off the cron pattern so a parallel cleanup does not delete them.
export const E2E999_LANE_TEST_EMAIL = /^test-e2e999-[0-9a-f-]{36}@example\.com$/;
// Same-button unblock lane (brief 910). Kept off the cron pattern so a parallel cleanup does not delete them.
export const E2E910_LANE_TEST_EMAIL = /^test-e2e910-[0-9a-f-]{36}@example\.com$/;

const OTP_MAP = /^([0-9]{1,15}=[0-9]+,?)*$/;

export function phoneDigits(phone) {
  return String(phone ?? '').replace(/\D/g, '');
}

export function isStoreReviewAccount(user) {
  const email = String(user?.email ?? '').trim().toLowerCase();
  const phone = phoneDigits(user?.phone);
  return (
    email === STORE_REVIEW_PRO_EMAIL ||
    email === STORE_REVIEW_PRO_BOOTSTRAP_EMAIL ||
    phone === phoneDigits(STORE_REVIEW_STUDENT_PHONE) ||
    phone === phoneDigits(STORE_REVIEW_PRO_PHONE)
  );
}

// npm run cleanup:test-users. The cron job only knows THROWAWAY_TEST_EMAIL.
export function isStaleTestUser(user, cutoffMs) {
  if (isStoreReviewAccount(user)) return false;
  const email = String(user?.email ?? '');
  if (
    !THROWAWAY_TEST_EMAIL.test(email) &&
    !SMS_LANE_TEST_EMAIL.test(email) &&
    !UGC_LANE_TEST_EMAIL.test(email) &&
    !SCAN160_LANE_TEST_EMAIL.test(email) &&
    !PRO270_LANE_TEST_EMAIL.test(email) &&
    !PRO275_LANE_TEST_EMAIL.test(email) &&
    !W640_LANE_TEST_EMAIL.test(email) &&
    !ADM310_LANE_TEST_EMAIL.test(email) &&
    !GCAL680_LANE_TEST_EMAIL.test(email) &&
    !GCAL1010_LANE_TEST_EMAIL.test(email) &&
    !E2E700_LANE_TEST_EMAIL.test(email) &&
    !E2E760_LANE_TEST_EMAIL.test(email) &&
    !E2E990_LANE_TEST_EMAIL.test(email) &&
    !WA_LANE_TEST_EMAIL.test(email) &&
    !E2E070_LANE_TEST_EMAIL.test(email) &&
    !E2E210_LANE_TEST_EMAIL.test(email) &&
    !E2E260_LANE_TEST_EMAIL.test(email) &&
    !E2E370_LANE_TEST_EMAIL.test(email) &&
    !E2E410_LANE_TEST_EMAIL.test(email) &&
    !E2E390_LANE_TEST_EMAIL.test(email) &&
    !DB420_LANE_TEST_EMAIL.test(email) &&
    !DB450_LANE_TEST_EMAIL.test(email) &&
    !P290_LANE_TEST_EMAIL.test(email) &&
    !P295_LANE_TEST_EMAIL.test(email) &&
    !DR900_LANE_TEST_EMAIL.test(email) &&
    !E2E999_LANE_TEST_EMAIL.test(email) &&
    !E2E910_LANE_TEST_EMAIL.test(email)
  ) {
    return false;
  }
  return Date.parse(user?.created_at) < cutoffMs;
}

export function assertNotProtected(id) {
  if (id === PROTECTED_TUTOR_ID) {
    throw new Error('refusing to modify the protected tutor profile');
  }
}

export function parseSmsTestOtp(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return new Map();
  if (!OTP_MAP.test(text)) throw new Error('sms_test_otp is not in phone=code form');
  const map = new Map();
  for (const part of text.split(',').filter(Boolean)) {
    const eq = part.indexOf('=');
    map.set(part.slice(0, eq), part.slice(eq + 1));
  }
  return map;
}

export function formatSmsTestOtp(map) {
  return [...map.entries()].map(([phone, code]) => `${phone}=${code}`).join(',');
}

function assertStrongCode(code) {
  if (!/^[0-9]{6}$/.test(code) || code === '123456' || /^(\d)\1{5}$/.test(code)) {
    throw new Error('refusing a weak test code');
  }
}

// Adds phoneDigits=code when that phone is absent. Existing pairs, including
// an existing code for the same phone, stay as they are.
export function ensureTestOtp(existing, phoneDigitsValue, code) {
  if (!/^[0-9]{11,15}$/.test(phoneDigitsValue)) throw new Error('bad test phone');
  const map = parseSmsTestOtp(existing);
  if (!map.has(phoneDigitsValue)) {
    assertStrongCode(code);
    map.set(phoneDigitsValue, code);
  }
  const formatted = formatSmsTestOtp(map);
  if (!OTP_MAP.test(formatted)) throw new Error('sms_test_otp merge is not valid');
  return formatted;
}

export function randomTestOtp(randomInt) {
  for (let i = 0; i < 30; i++) {
    const code = String(randomInt(0, 1000000)).padStart(6, '0');
    if (code === '123456' || /^(\d)\1{5}$/.test(code)) continue;
    return code;
  }
  throw new Error('could not generate a test code');
}

// Keys whose values differ. Values are not returned.
export function changedConfigKeys(before, after) {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  const changed = [];
  for (const key of keys) {
    if (JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key])) changed.push(key);
  }
  return changed.sort();
}

export function testOtpValidUntilNeedsRefresh(value, nowMs) {
  if (value == null || value === '') return true;
  const t = Date.parse(value);
  if (Number.isNaN(t)) return true;
  return t <= nowMs;
}
