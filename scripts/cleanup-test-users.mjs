// Deletes throwaway users left behind by test runs that were killed before
// their teardown: test-e2e-<uuid>@example.com (E2E) and test-<role>-<uuid>@example.com
// (RLS tests). Deleting a user cascades to its tutor row, calendar, bookings and
// reviews. Demo tutors and real accounts never match.
// Usage: node scripts/cleanup-test-users.mjs [--min-age-minutes 15] [--dry-run]
import { parseArgs } from 'node:util';

import { adminClient } from './lib/supabase-admin.mjs';

const TEST_EMAIL = /^test-(e2e|student|tutor|admin)-[0-9a-f-]{36}@example\.com$/;
// SMS sign-in spec users. Kept off TEST_EMAIL so a parallel run's cleanup
// (which shares that pattern with the cron job) does not delete them.
const SMS_LOGIN_EMAIL = /^test-sms015-[0-9a-f-]{36}@example\.com$/;
// Report/block RLS users. Kept off TEST_EMAIL so a parallel run's cleanup does not delete them.
const UGC_EMAIL = /^test-ugc050-[0-9a-f-]{36}@example\.com$/;

const { values } = parseArgs({
  options: {
    'min-age-minutes': { type: 'string', default: '15' },
    'dry-run': { type: 'boolean', default: false },
  },
});
const cutoff = Date.now() - Number(values['min-age-minutes']) * 60_000;
const admin = adminClient();

const stale = [];
for (let page = 1; ; page++) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  for (const u of data.users) {
    if (u.email && (TEST_EMAIL.test(u.email) || SMS_LOGIN_EMAIL.test(u.email) || UGC_EMAIL.test(u.email)) && Date.parse(u.created_at) < cutoff) stale.push(u);
  }
  if (data.users.length < 1000) break;
}

let deleted = 0;
for (const u of stale) {
  if (values['dry-run']) continue;
  await admin.storage.from('avatars').remove([`${u.id}/avatar.jpg`]);
  const { error } = await admin.auth.admin.deleteUser(u.id);
  if (error && error.status !== 404) throw new Error(`${u.id}: ${error.message}`);
  deleted++;
}
console.log(values['dry-run'] ? `${stale.length} test user(s) would be deleted` : `deleted ${deleted} test user(s)`);
