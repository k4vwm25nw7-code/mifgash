// Deletes throwaway users left behind by test runs that were killed before
// their teardown: test-e2e-<uuid>@example.com (E2E) and test-<role>-<uuid>@example.com
// (RLS tests). Deleting a user cascades to its tutor row, calendar, bookings and
// reviews. Also test-sms015-<uuid>@example.com, test-ugc050-<uuid>@example.com
// and test-wa020-<uuid>@example.com, test-e2e070-<uuid>@example.com,
// test-e2e210-<uuid>@example.com, test-e2e260-<uuid>@example.com,
// test-e2e370-<uuid>@example.com, test-e2e410-<uuid>@example.com,
// test-scan160-<uuid>@example.com, test-p290-<uuid>@example.com,
// test-pro270-<uuid>@example.com, test-p295-<uuid>@example.com,
// test-pro275-<uuid>@example.com, test-w640-<uuid>@example.com, test-adm310-<uuid>@example.com
// and test-gcal680-<uuid>@example.com, test-gcal1010-<uuid>@example.com,
// test-e2e700-<uuid>@example.com, test-e2e760-<uuid>@example.com,
// test-e2e990-<uuid>@example.com, test-dr900-<uuid>@example.com,
// test-e2e999-<uuid>@example.com, test-e2e910-<uuid>@example.com.
// Demo tutors, the store-review logins (scripts/lib/store-review.mjs) and real
// accounts never match.
// Usage: node scripts/cleanup-test-users.mjs [--min-age-minutes 15] [--dry-run]
import { parseArgs } from 'node:util';

import { isStaleTestUser } from './lib/store-review.mjs';
import { adminClient } from './lib/supabase-admin.mjs';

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
    if (isStaleTestUser(u, cutoff)) stale.push(u);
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
