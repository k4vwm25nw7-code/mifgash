// One-time cleanup for phone-only sign-in: deletes every login without a
// verified phone, except the demo tutors, the protected profile, the store-review
// logins (and any phone in sms_test_otp) and throwaway test logins
// (rules: scripts/lib/phone-cleanup.mjs). Dependent rows go through the existing
// cascades, like cleanup:test-users. Prints counts only, never ids, emails or phones.
// Needs the service role key file and SUPABASE_ACCESS_TOKEN (to read sms_test_otp).
// Usage: node scripts/delete-phoneless-users.mjs --dry-run
//        node scripts/delete-phoneless-users.mjs --yes
import { parseArgs } from 'node:util';

import { keepReason } from './lib/phone-cleanup.mjs';
import { PROTECTED_TUTOR_ID, assertNotProtected, parseSmsTestOtp } from './lib/store-review.mjs';
import { adminClient } from './lib/supabase-admin.mjs';

const { values } = parseArgs({
  options: {
    'dry-run': { type: 'boolean', default: false },
    yes: { type: 'boolean', default: false },
  },
});
if (values['dry-run'] === values.yes) {
  console.error('Usage: node scripts/delete-phoneless-users.mjs --dry-run | --yes');
  process.exit(1);
}

async function smsTestPhones() {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) throw new Error('SUPABASE_ACCESS_TOKEN is not set');
  const response = await fetch('https://api.supabase.com/v1/projects/splafkvueovbfavyllfd/config/auth', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`auth config read failed (HTTP ${response.status})`);
  const config = await response.json();
  return new Set(parseSmsTestOtp(config.sms_test_otp).keys());
}

const admin = adminClient();
const { data: demos, error: demoError } = await admin.from('tutors').select('id').eq('is_demo', true);
if (demoError) throw demoError;
if (demos.length !== 13) throw new Error(`expected 13 demo tutors, found ${demos.length}`);
const keepIds = new Set(demos.map((row) => row.id));
const testPhones = await smsTestPhones();
const nowMs = Date.now();

const users = [];
for (let page = 1; ; page++) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  users.push(...data.users);
  if (data.users.length < 1000) break;
}

const kept = {};
const doomed = [];
for (const user of users) {
  const reason = keepReason(user, { keepIds, testPhones, nowMs });
  if (reason) kept[reason] = (kept[reason] ?? 0) + 1;
  else doomed.push(user);
}
if (!users.some((user) => user.id === PROTECTED_TUTOR_ID)) throw new Error('protected login not found');

const doomedIds = doomed.map((user) => user.id);
const { data: roles, error: roleError } = doomedIds.length
  ? await admin.from('profiles').select('role').in('id', doomedIds)
  : { data: [], error: null };
if (roleError) throw roleError;
const byRole = {};
for (const row of roles) byRole[row.role] = (byRole[row.role] ?? 0) + 1;

console.log(`logins: ${users.length}`);
console.log(`kept: ${JSON.stringify(kept)}`);
console.log(`without a verified phone: ${doomed.length} ${JSON.stringify(byRole)}`);
if (values['dry-run']) process.exit(0);

let deleted = 0;
for (const user of doomed) {
  assertNotProtected(user.id);
  if (keepIds.has(user.id)) throw new Error('refusing to delete a demo tutor');
  await admin.storage.from('avatars').remove([`${user.id}/avatar.jpg`]);
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error && error.status !== 404) throw new Error(`delete failed: ${error.message}`);
  deleted++;
}
console.log(`deleted ${deleted} login(s)`);
