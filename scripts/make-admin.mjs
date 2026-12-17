// Usage: node scripts/make-admin.mjs <phone|email>
// A phone (e.g. 050-1234567) names a login that has already signed in by SMS.
// An email creates the user if missing (confirmed, no email sent); since
// migration 0073 only @example.com test addresses can be created without a phone.
// Sets role admin.
import { normalizeIsraeliPhone } from '../src/lib/domain.ts';
import { phoneDigits } from './lib/store-review.mjs';
import { adminClient, ensureUser } from './lib/supabase-admin.mjs';

const target = process.argv[2] ?? '';
const phone = target.includes('@') ? null : normalizeIsraeliPhone(target);
if (!target || (phone && 'error' in phone)) {
  console.error('Usage: node scripts/make-admin.mjs <phone|email>');
  process.exit(1);
}

async function findUserByPhone(admin, wanted) {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const user = data.users.find((u) => phoneDigits(u.phone) === wanted);
    if (user) return user;
    if (data.users.length < 1000) return null;
  }
}

const admin = adminClient();
const user = phone ? await findUserByPhone(admin, phoneDigits(phone.phone)) : await ensureUser(admin, target);
if (!user) {
  console.error('No login with that phone yet: sign in once by SMS, then run this again.');
  process.exit(1);
}
const { error } = await admin.from('profiles').update({ role: 'admin' }).eq('id', user.id);
if (error) throw error;
console.log('Admin role granted.');
