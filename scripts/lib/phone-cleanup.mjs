// Which logins the one-time phone cleanup (scripts/delete-phoneless-users.mjs)
// deletes. Import-free apart from store-review.mjs, so `node --test` loads it.
import { PROTECTED_TUTOR_ID, isStoreReviewAccount, phoneDigits } from './store-review.mjs';

// Throwaway test logins of any lane (test-<lane>-<uuid>@example.com); their own
// teardown and cleanup:test-users remove them, and parallel runs still use them.
export const LANE_TEST_EMAIL = /^test-[a-z0-9]+-[0-9a-f-]{36}@example\.com$/;
export const DEMO_TUTOR_EMAIL = /^demo-tutor-[0-9]+@example\.com$/;
// A phone sign-up that is still waiting for its SMS code is left alone.
export const UNVERIFIED_PHONE_GRACE_MS = 60 * 60_000;

// Why a login is kept, or null when it is deleted. A login is deleted when it
// has no verified phone. keepIds: demo tutor ids; testPhones: sms_test_otp digits.
export function keepReason(user, { keepIds, testPhones, nowMs }) {
  const email = String(user?.email ?? '').trim().toLowerCase();
  const phone = phoneDigits(user?.phone);
  if (user?.id === PROTECTED_TUTOR_ID) return 'protected';
  if (keepIds.has(user?.id) || DEMO_TUTOR_EMAIL.test(email)) return 'demo';
  if (isStoreReviewAccount(user) || (phone && testPhones.has(phone))) return 'store_review';
  if (LANE_TEST_EMAIL.test(email)) return 'test';
  if (phone && user?.phone_confirmed_at) return 'phone';
  if (phone && Date.parse(user?.created_at) > nowMs - UNVERIFIED_PHONE_GRACE_MS) return 'phone_pending';
  return null;
}
