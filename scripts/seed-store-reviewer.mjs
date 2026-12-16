// Seeds the Apple/Google review logins and adds their phones to sms_test_otp.
// The codes are generated or read from the existing auth config and are never
// printed. Only sms_test_otp is patched, plus sms_test_otp_valid_until when
// that expiry is missing or already past (a test OTP does not work after it).
//
// Usage: node scripts/seed-store-reviewer.mjs
import { randomInt } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';

import {
  PROTECTED_TUTOR_ID,
  STORE_REVIEW_PRO_BOOTSTRAP_EMAIL,
  STORE_REVIEW_PRO_EMAIL,
  STORE_REVIEW_PRO_PHONE,
  STORE_REVIEW_STUDENT_PHONE,
  assertNotProtected,
  changedConfigKeys,
  ensureTestOtp,
  parseSmsTestOtp,
  phoneDigits,
  randomTestOtp,
  testOtpValidUntilNeedsRefresh,
} from './lib/store-review.mjs';
import { SUPABASE_ANON_KEY, SUPABASE_URL, adminClient } from './lib/supabase-admin.mjs';

const REF = 'splafkvueovbfavyllfd';
const AUTH_CONFIG = `https://api.supabase.com/v1/projects/${REF}/config/auth`;
const VALID_UNTIL = '2027-12-31T00:00:00Z';
const STUDENT_NAME = 'נועה לוי';

function redact(value) {
  return String(value ?? '').replace(/[0-9]{6,}/g, '[redacted]');
}

async function authConfig(method, body) {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) throw new Error('SUPABASE_ACCESS_TOKEN is not set');
  const response = await fetch(AUTH_CONFIG, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`auth config ${method} failed (HTTP ${response.status}): ${redact(text).slice(0, 240)}`);
  }
  return JSON.parse(text);
}

async function listUsers(admin) {
  const users = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < 1000) return users;
  }
}

function findByPhone(users, phone) {
  const digits = phoneDigits(phone);
  return users.find((user) => phoneDigits(user.phone) === digits) ?? null;
}

function findByEmail(users, email) {
  const wanted = email.toLowerCase();
  return users.find((user) => user.email?.toLowerCase() === wanted) ?? null;
}

async function assertPhoneFree(admin, users, phone, allowedUserId) {
  const taken = findByPhone(users, phone);
  if (taken && taken.id !== allowedUserId) throw new Error('review phone already belongs to another login');
  const { data, error } = await admin.from('tutors').select('id').eq('phone', phone);
  if (error) throw error;
  if (data.some((row) => row.id !== allowedUserId)) {
    throw new Error('review phone already belongs to another tutor profile');
  }
}

async function ensureStudent(admin, users) {
  let user = findByPhone(users, STORE_REVIEW_STUDENT_PHONE);
  if (!user) {
    await assertPhoneFree(admin, users, STORE_REVIEW_STUDENT_PHONE, null);
    const { data, error } = await admin.auth.admin.createUser({
      phone: STORE_REVIEW_STUDENT_PHONE,
      phone_confirm: true,
    });
    if (error) throw new Error(`student create failed: ${redact(error.message)}`);
    user = data.user;
  }
  assertNotProtected(user.id);
  const { data: member, error: memberError } = await admin
    .from('family_members')
    .select('family_id, role')
    .eq('user_id', user.id)
    .single();
  if (memberError) throw memberError;
  if (member.role !== 'parent') throw new Error('student review login is not a parent');
  const { data: profiles, error: profileError } = await admin
    .from('student_profiles')
    .select('id, name')
    .eq('family_id', member.family_id);
  if (profileError) throw profileError;
  if (!profiles?.length) throw new Error('student review family has no profile');
  for (const profile of profiles) {
    if (profile.name === 'ללא שם' || profile.name === 'תלמיד/ה') {
      const { error } = await admin.from('student_profiles').update({ name: STUDENT_NAME }).eq('id', profile.id);
      if (error) throw error;
    }
  }
  return user;
}

async function ensureProUser(admin, users) {
  let user =
    findByEmail(users, STORE_REVIEW_PRO_EMAIL) ??
    findByEmail(users, STORE_REVIEW_PRO_BOOTSTRAP_EMAIL) ??
    findByPhone(users, STORE_REVIEW_PRO_PHONE);
  if (!user) {
    await assertPhoneFree(admin, users, STORE_REVIEW_PRO_PHONE, null);
    const { data, error } = await admin.auth.admin.createUser({
      email: STORE_REVIEW_PRO_BOOTSTRAP_EMAIL,
      email_confirm: true,
      phone: STORE_REVIEW_PRO_PHONE,
      phone_confirm: true,
    });
    if (error) throw new Error(`pro create failed: ${redact(error.message)}`);
    user = data.user;
  }
  assertNotProtected(user.id);
  if (phoneDigits(user.phone) !== phoneDigits(STORE_REVIEW_PRO_PHONE)) {
    await assertPhoneFree(admin, users, STORE_REVIEW_PRO_PHONE, user.id);
    const { error } = await admin.auth.admin.updateUserById(user.id, {
      phone: STORE_REVIEW_PRO_PHONE,
      phone_confirm: true,
    });
    if (error) throw new Error(`pro phone update failed: ${redact(error.message)}`);
  }
  return user;
}

// The insert trigger sets is_test from the login email and the new-tutor mail
// skips throwaway addresses. Use the bootstrap address only until that insert
// has happened, then put the stable address back. A later run leaves the
// stable address in place so the hourly cleanup cannot catch the account.
async function setProEmail(admin, userId, email) {
  const { error } = await admin.auth.admin.updateUserById(userId, { email, email_confirm: true });
  if (error) throw new Error(`pro email update failed: ${redact(error.message)}`);
}

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

async function syncLessonTypes(admin, tutorId, rows) {
  const { data: existing, error } = await admin.from('lesson_types').select('id, minutes').eq('tutor_id', tutorId);
  if (error) throw error;
  const byMinutes = new Map(existing.map((row) => [row.minutes, row.id]));
  for (const row of rows) {
    const id = byMinutes.get(row.minutes);
    const { error: writeError } = id
      ? await admin.from('lesson_types').update({ name: row.name, price_ils: row.price_ils }).eq('id', id)
      : await admin.from('lesson_types').insert(row);
    if (writeError) throw writeError;
    byMinutes.delete(row.minutes);
  }
  for (const id of byMinutes.values()) {
    const { error: deleteError } = await admin.from('lesson_types').delete().eq('id', id);
    if (deleteError) throw deleteError;
  }
}

async function replaceHours(admin, tutorId, rows) {
  const { error: deleteError } = await admin.from('availability_rules').delete().eq('tutor_id', tutorId);
  if (deleteError) throw deleteError;
  const { error } = await admin.from('availability_rules').insert(rows);
  if (error) throw error;
}

async function clearOutbox(admin, tutorId) {
  for (const table of ['tutor_approval_emails', 'tutor_alert_emails', 'admin_tutor_notice_emails']) {
    const { error } = await admin.from(table).delete().eq('tutor_id', tutorId);
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

async function ensureProProfile(admin, user) {
  assertNotProtected(user.id);
  const { data: existing, error: existingError } = await admin
    .from('tutors')
    .select('status, is_test')
    .eq('id', user.id)
    .maybeSingle();
  if (existingError) throw existingError;
  const alreadyHidden = existing?.status === 'approved' && existing?.is_test === true;
  if (!alreadyHidden && user.email?.toLowerCase() !== STORE_REVIEW_PRO_BOOTSTRAP_EMAIL) {
    await setProEmail(admin, user.id, STORE_REVIEW_PRO_BOOTSTRAP_EMAIL);
  }
  const tutor = {
    id: user.id,
    display_name: 'יעל מזרחי',
    photo_url: null,
    phone: STORE_REVIEW_PRO_PHONE,
    email: STORE_REVIEW_PRO_EMAIL,
    whatsapp: null,
    bio: 'מורה למתמטיקה ולאנגלית לבגרויות. שיעורים אונליין ובתל אביב, בקצב של התלמיד.',
    subjects: ['מתמטיקה', 'אנגלית'],
    levels: ['בגרויות'],
    bagrut_units: ['מתמטיקה:4', 'מתמטיקה:5', 'אנגלית:4', 'אנגלית:5'],
    regions: ['תל אביב', 'אונליין'],
    online: true,
    in_person: true,
    base_locality_id: 5000,
    radius_km: 10,
    extra_locality_ids: [],
    excluded_locality_ids: [],
    at_home: false,
    gender: 'women',
    status: 'approved',
    is_demo: false,
    buffer_min: 10,
    horizon_days: 21,
    min_notice_hours: 12,
    cancel_window_hours: 24,
    auto_confirm: false,
  };
  const { error: tutorError } = await admin.from('tutors').upsert(tutor, { onConflict: 'id' });
  if (tutorError) throw tutorError;
  const { error: testFlagError } = await admin.from('tutors').update({ is_test: true }).eq('id', user.id);
  if (testFlagError) throw testFlagError;
  const { error: privateError } = await admin.from('tutor_private').upsert(
    {
      tutor_id: user.id,
      payment_url: null,
      payment_phone: null,
      accepts_bit: false,
      accepts_paybox: false,
      accepts_cash: true,
    },
    { onConflict: 'tutor_id' },
  );
  if (privateError) throw privateError;
  await syncLessonTypes(admin, user.id, [
    { tutor_id: user.id, name: 'שיעור קצר', minutes: 45, price_ils: 100 },
    { tutor_id: user.id, name: 'שיעור פרטי', minutes: 60, price_ils: 130 },
  ]);
  const hours = [];
  for (const weekday of [0, 1, 2, 3, 4]) {
    hours.push({ tutor_id: user.id, weekday, start_min: toMinutes('16:00'), end_min: toMinutes('20:00') });
  }
  await replaceHours(admin, user.id, hours);
  await clearOutbox(admin, user.id);
  if (!alreadyHidden || user.email?.toLowerCase() !== STORE_REVIEW_PRO_EMAIL) {
    await setProEmail(admin, user.id, STORE_REVIEW_PRO_EMAIL);
  }
  const { data: row, error: readError } = await admin
    .from('tutors')
    .select('id, status, is_demo, is_test, display_name')
    .eq('id', user.id)
    .single();
  if (readError) throw readError;
  if (row.status !== 'approved' || row.is_demo !== false || row.is_test !== true) {
    throw new Error('pro review profile is not an approved hidden tutor');
  }
  const { data: role, error: roleError } = await admin.from('profiles').select('role').eq('id', user.id).single();
  if (roleError) throw roleError;
  if (role.role !== 'tutor') throw new Error('pro review login is not a tutor');
}

async function configureTestOtp() {
  const before = await authConfig('GET');
  if (before.sms_otp_length != null && before.sms_otp_length !== 6) {
    throw new Error(`sms_otp_length is ${before.sms_otp_length}, expected 6`);
  }
  let map = before.sms_test_otp ?? '';
  const added = [];
  for (const phone of [STORE_REVIEW_STUDENT_PHONE, STORE_REVIEW_PRO_PHONE]) {
    const digits = phoneDigits(phone);
    if (!parseSmsTestOtp(map).has(digits)) added.push(digits);
    map = ensureTestOtp(map, digits, randomTestOtp(randomInt));
  }
  // The API rejects sms_test_otp unless the expiry is sent in the same request.
  const refreshExpiry = testOtpValidUntilNeedsRefresh(before.sms_test_otp_valid_until, Date.now());
  const patch = {
    sms_test_otp: map,
    sms_test_otp_valid_until: refreshExpiry ? VALID_UNTIL : before.sms_test_otp_valid_until,
  };
  await authConfig('PATCH', patch);
  // The PATCH body is not a full snapshot: compare a fresh GET with the GET
  // from before the call. The PATCH response itself rewrites unset session
  // and captcha fields and must not be treated as the stored config.
  const after = await authConfig('GET');
  const allowed = new Set(['sms_test_otp']);
  if (refreshExpiry) allowed.add('sms_test_otp_valid_until');
  const drifted = changedConfigKeys(before, after).filter((key) => !allowed.has(key));
  if (drifted.length) {
    throw new Error(`auth config changed beyond the test otp: ${drifted.join(', ')}`);
  }
  const raw = String(after.sms_test_otp ?? '');
  for (const phone of [STORE_REVIEW_STUDENT_PHONE, STORE_REVIEW_PRO_PHONE]) {
    if (!raw.includes(phoneDigits(phone))) throw new Error('test otp entry missing after update');
  }
  return {
    codes: parseSmsTestOtp(map),
    added: added.length,
    phoneEnabled: before.external_phone_enabled === true,
    expiryRefreshed: refreshExpiry,
  };
}

async function verifyPhone(phone, code, expectedId) {
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const sent = await client.auth.signInWithOtp({ phone, options: { channel: 'sms' } });
  if (sent.error) throw new Error(`otp send failed: ${redact(sent.error.message)}`);
  const verified = await client.auth.verifyOtp({ phone, token: code, type: 'sms' });
  if (verified.error) throw new Error(`otp verify failed: ${redact(verified.error.message)}`);
  const id = verified.data.user?.id;
  await client.auth.signOut();
  if (id !== expectedId) throw new Error('otp sign-in resolved a different login');
}

async function snapshotProtected(admin) {
  const { data, error } = await admin.from('tutors').select('*').eq('id', PROTECTED_TUTOR_ID).single();
  if (error) throw error;
  return data;
}

const admin = adminClient();
const protectedBefore = await snapshotProtected(admin);
const users = await listUsers(admin);
const otp = await configureTestOtp();
const student = await ensureStudent(admin, users);
const pro = await ensureProUser(admin, await listUsers(admin));
await ensureProProfile(admin, pro);

if (otp.phoneEnabled) {
  await verifyPhone(STORE_REVIEW_STUDENT_PHONE, otp.codes.get(phoneDigits(STORE_REVIEW_STUDENT_PHONE)), student.id);
  await verifyPhone(STORE_REVIEW_PRO_PHONE, otp.codes.get(phoneDigits(STORE_REVIEW_PRO_PHONE)), pro.id);
  console.log('test otp sign-in ok for both review phones');
} else {
  console.log('phone provider is off; test otp saved but sign-in was not exercised');
}

const publicClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data: visible, error: visibleError } = await publicClient.from('tutors').select('id, display_name');
if (visibleError) throw visibleError;
if (visible.some((row) => row.id === pro.id)) throw new Error('pro review profile is visible in public search');
if (!visible.some((row) => row.id === PROTECTED_TUTOR_ID)) throw new Error('protected tutor missing from public search');
const demos = visible.filter((row) => row.id !== PROTECTED_TUTOR_ID);
if (demos.length === 0) throw new Error('public search returned no demo tutors');
const { data: demoRows, error: demoError } = await admin
  .from('tutors')
  .select('id, is_demo')
  .in(
    'id',
    demos.map((row) => row.id),
  );
if (demoRows.length !== 13 || demoRows.some((row) => row.is_demo !== true)) {
  throw new Error(
    `public search is not the 13 demo tutors plus the protected profile: ${visible.map((row) => row.id).join(',')}`,
  );
}

const protectedAfter = await snapshotProtected(admin);
if (JSON.stringify(protectedBefore) !== JSON.stringify(protectedAfter)) {
  throw new Error('protected tutor profile changed');
}

console.log(
  `store-review student ready; pro ready and hidden; sms_test_otp added ${otp.added} number(s)` +
    `${otp.expiryRefreshed ? '; test otp expiry was empty or past and was extended' : ''}`,
);
console.log(`public search: ${visible.length} tutors`);
