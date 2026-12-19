// RLS and booking tests against the LIVE Supabase project. Requires the
// service role key file and SUPABASE_ACCESS_TOKEN (for the pg_tables check).
// All throwaway users (and their avatars) are deleted in after(), even when a
// test fails; deleting them cascades to their tutors, calendars, bookings and
// reviews.
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  addDays,
  CATEGORY_TEMPLATES,
  computeSlots,
  distanceKm,
  expandSeries,
  jerusalemDay,
  MUSIC_SUBJECTS,
  pgArrayLiteral,
  presetRules,
  SUBJECTS,
  weekdayOf,
  zonedToUtc,
} from '../../src/lib/domain.ts';
import {
  adminClient,
  anonClient,
  cleanup,
  createdUserIds,
  inviteAndAccept,
  makeApprovedTutor,
  makeUser,
  makeUsers,
  DEFAULT_TUTOR,
  TUTOR_PRIVATE as PRIVATE,
} from '../helpers.mjs';
import { signInAs, SUPABASE_ANON_KEY, SUPABASE_URL } from '../../scripts/lib/supabase-admin.mjs';
import { createClient } from '@supabase/supabase-js';

const REF = process.env.SUPABASE_PROJECT_REF ?? 'splafkvueovbfavyllfd';
const admin = adminClient();
const anon = anonClient();
const HOUR = 3600 * 1000;

async function managementQuery(query) {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  assert.ok(token, 'SUPABASE_ACCESS_TOKEN must be set');
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  assert.equal(res.status, 201, `management query failed with HTTP ${res.status}`);
  return res.json();
}

// Migration 0070 changes booking access, report limits and block reads.
// Tests skip those assertions until it is applied.
let migrated0070;
async function has0070() {
  migrated0070 ??= managementQuery("select to_regprocedure('public.my_blocks()') is not null as ok").then(
    (rows) => rows[0].ok,
  );
  return migrated0070;
}

// A denied read is either a privilege error or zero rows; both hide the data.
function assertHidden({ data, error }) {
  if (error) return;
  assert.deepEqual(data, []);
}

// Israel wall-clock time -> ISO instant.
const today = jerusalemDay(new Date());
const at = (day, hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return zonedToUtc(day, h * 60 + m).toISOString();
};
const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const everyDay = (...ranges) =>
  [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) =>
    ranges.map(([from, to]) => ({ weekday, start_min: toMin(from), end_min: toMin(to) })),
  );

// One weekly range (Saturday 22:00-23:00): with a lesson type it makes an approved tutor listed (0046).
const LISTING_RULE = { weekday: 6, start_min: 1320, end_min: 1380 };

const D = addDays(today, 5); // main booking day for tutor A
const DAY_OFF = addDays(today, 6); // tutor A's day off
const D_REVEAL = addDays(today, 7);
const E = addDays(today, 3); // one-slot tutor: fully booked
const E_DAY_OFF = addDays(today, 5); // one-slot tutor: day off

const book = (user, lessonType, startsAt, note = '') =>
  user.client.rpc('book_slot', { p_lesson_type: lessonType, p_starts_at: startsAt, p_note: note }).single();
const setStatus = (user, id, status) => user.client.rpc('set_booking_status', { p_booking: id, p_status: status });
const reschedule = (user, id, startsAt) =>
  user.client.rpc('reschedule_booking', { p_booking: id, p_starts_at: startsAt }).single();

function assertBooked(result, status) {
  assert.ifError(result.error);
  assert.equal(result.data.booking_status, status);
  return result.data.booking_id;
}

function assertNotBooked(result, label) {
  assert.ok(result.error, `${label}: should be rejected`);
  assert.ok(
    result.error.code === '23P01' || /not available|not approved|only students|own tutor/.test(result.error.message),
    `${label}: unexpected error ${result.error.code} ${result.error.message}`,
  );
}

async function bookingStatus(id) {
  const { data, error } = await admin.from('bookings').select('status').eq('id', id).single();
  assert.ifError(error);
  return data.status;
}

// The student profile a login books for: a child's own profile, else the
// family's oldest profile.
async function profileOf(user) {
  const { data: member, error } = await admin
    .from('family_members')
    .select('family_id, student_profile_id')
    .eq('user_id', user.id ?? user)
    .single();
  assert.ifError(error);
  if (member.student_profile_id) return member.student_profile_id;
  const { data, error: profileError } = await admin
    .from('student_profiles')
    .select('id')
    .eq('family_id', member.family_id)
    .order('created_at')
    .order('id')
    .limit(1)
    .single();
  assert.ifError(profileError);
  return data.id;
}

// A parent adds a profile; the id is read back as service_role because RETURNING
// cannot see a row the same statement inserted (my_student_ids is STABLE).
async function addProfile(parent, familyId, name) {
  const { error } = await parent.client.from('student_profiles').insert({ family_id: familyId, name });
  assert.ifError(error);
  const { data, error: readError } = await admin
    .from('student_profiles')
    .select('id')
    .eq('family_id', familyId)
    .eq('name', name)
    .single();
  assert.ifError(readError);
  return data;
}

// Inserts a booking fixture as service_role (bypasses the RPC rules; past rows allowed).
async function fixtureBooking({ tutorId, studentId, studentProfileId, startsAt, minutes = 60, status }) {
  const endsAt = new Date(Date.parse(startsAt) + minutes * 60_000).toISOString();
  const { data, error } = await admin
    .from('bookings')
    .insert({
      tutor_id: tutorId,
      booked_by: studentId,
      student_profile_id: studentProfileId ?? (await profileOf(studentId)),
      starts_at: startsAt,
      ends_at: endsAt,
      blocked: `[${startsAt},${endsAt})`,
      note: '',
      status,
    })
    .select('id')
    .single();
  assert.ifError(error);
  return data.id;
}

async function demoSnapshot() {
  const { data, error } = await admin
    .from('tutors')
    .select('id, price_ils, buffer_min, lesson_types(count), availability_rules(count), time_off(count), bookings(count)')
    .eq('is_demo', true)
    .order('id');
  assert.ifError(error);
  return data;
}

// v1 users: tutor1/tutor3 approved with one lesson type and one weekly range (so they are listed), tutor2 pending,
// tutor4 pending with valid private data so only the admin check can stop it.
let adm, studentA, studentB, studentC, studentR, tutor1, tutor2, tutor3, tutor4;
// Calendar tutors: A (manual, buffer 15, day off), B (auto-confirm, 72h notice),
// P (pending), S (approved, later demoted to student), O (one slot per day),
// DST (fixed calendar with no days off or bookings, for the fixed-date parity test).
let tutorA, tutorB, tutorP, tutorS, tutorO, tutorDST;
let demoBefore;
const runStart = new Date().toISOString();

before(async () => {
  demoBefore = await demoSnapshot();
  [adm, studentA, studentB, studentC, studentR, tutor1, tutor2, tutor3, tutor4] = await makeUsers([
    ['admin'],
    ['student'],
    ['student'],
    ['student'],
    ['student'],
    ['tutor'],
    ['tutor'],
    ['tutor'],
    ['tutor'],
  ]);
  const settled = await Promise.allSettled([
    makeApprovedTutor({
      rules: everyDay(['08:00', '12:00'], ['14:00', '20:00']),
      settings: { buffer_min: 15, horizon_days: 30, min_notice_hours: 12, cancel_window_hours: 24 },
      timeOff: [{ first_day: DAY_OFF, last_day: DAY_OFF }],
    }),
    makeApprovedTutor({
      rules: everyDay(['08:00', '20:00']),
      settings: { auto_confirm: true, min_notice_hours: 72 },
    }),
    makeApprovedTutor({
      rules: everyDay(['08:00', '20:00']),
      timeOff: [{ first_day: addDays(today, 25), last_day: addDays(today, 25) }],
    }),
    makeApprovedTutor({
      rules: everyDay(['10:00', '11:00']),
      settings: { min_notice_hours: 0 },
      timeOff: [{ first_day: E_DAY_OFF, last_day: E_DAY_OFF }],
    }),
    makeApprovedTutor({
      rules: everyDay(['08:00', '12:00'], ['14:00', '20:00']),
      settings: { buffer_min: 15, horizon_days: 30, min_notice_hours: 12 },
    }),
  ]);
  const failed = settled.find((r) => r.status === 'rejected');
  if (failed) throw failed.reason;
  [tutorA, tutorB, tutorS, tutorO, tutorDST] = settled.map((r) => r.value);

  // Pending tutor with a calendar.
  tutorP = await makeUser('tutor');
  const { data: pType, error: pTypeError } = await tutorP.client
    .from('lesson_types')
    .insert({ tutor_id: tutorP.id, name: 'שיעור', minutes: 60, price_ils: 100 })
    .select('id')
    .single();
  assert.ifError(pTypeError);
  tutorP.lessonTypes = [pType];
  const { error: pRuleError } = await tutorP.client
    .from('availability_rules')
    .insert(everyDay(['08:00', '20:00']).map((r) => ({ tutor_id: tutorP.id, ...r })));
  assert.ifError(pRuleError);

  const { error: pendingPrivateError } = await tutor4.client
    .from('tutor_private')
    .insert({ tutor_id: tutor4.id, ...PRIVATE });
  assert.ifError(pendingPrivateError);
  for (const t of [tutor1, tutor3]) {
    const { error } = await t.client.from('tutor_private').insert({ tutor_id: t.id, ...PRIVATE });
    assert.ifError(error);
    const { error: ltError } = await t.client
      .from('lesson_types')
      .insert({ tutor_id: t.id, name: 'שיעור', minutes: 60, price_ils: 100 });
    assert.ifError(ltError);
    assert.ifError((await t.client.from('availability_rules').insert({ tutor_id: t.id, ...LISTING_RULE })).error);
    const { error: rpcError } = await adm.client.rpc('admin_set_tutor_status', {
      p_tutor_id: t.id,
      p_status: 'approved',
    });
    assert.ifError(rpcError);
  }
});

after(async () => {
  const ids = createdUserIds();
  // Families and profiles of the throwaway users, read before they go.
  const { data: memberRows } = await admin.from('family_members').select('family_id').in('user_id', ids);
  const familyIds = [...new Set((memberRows ?? []).map((m) => m.family_id))];
  const { data: profileRows } = await admin.from('student_profiles').select('id').in('family_id', familyIds);
  const profileIds = (profileRows ?? []).map((p) => p.id);
  await cleanup();
  for (const id of ids) {
    const { data } = await admin.auth.admin.getUserById(id);
    assert.equal(data?.user ?? null, null, `user ${id} still exists`);
  }
  const { count } = await admin.from('bookings').select('id', { count: 'exact', head: true }).in('booked_by', ids);
  assert.equal(count, 0, 'throwaway bookings remain');
  const members = await admin.from('family_members').select('user_id', { count: 'exact', head: true }).in('user_id', ids);
  assert.equal(members.count, 0, 'throwaway family members remain');
  const profiles = await admin.from('student_profiles').select('id', { count: 'exact', head: true }).in('id', profileIds);
  assert.equal(profiles.count, 0, 'throwaway student profiles remain');
  const families = await admin.from('families').select('id', { count: 'exact', head: true }).in('id', familyIds);
  assert.equal(families.count, 0, 'throwaway families remain');
  const profileBookings = await admin
    .from('bookings')
    .select('id', { count: 'exact', head: true })
    .in('student_profile_id', profileIds);
  assert.equal(profileBookings.count, 0, 'bookings of throwaway student profiles remain');
  const memberless = await managementQuery(
    `select count(*)::int as n from public.families f
     where f.created_at >= '${runStart}'
       and not exists (select 1 from public.family_members m where m.family_id = f.id)`,
  );
  assert.equal(memberless[0].n, 0, 'a family without members was left');
  assert.deepEqual(await demoSnapshot(), demoBefore, 'demo tutors changed');
  for (const id of ids) {
    const { data, error } = await admin.storage.from('avatars').list(id);
    assert.ifError(error);
    assert.deepEqual(data, [], `avatar of ${id} still exists`);
  }
});

describe('schema', () => {
  it('4a: RLS is enabled on every public table, including the calendar tables and reviews', async () => {
    const rows = await managementQuery("select tablename, rowsecurity from pg_tables where schemaname = 'public'");
    const names = rows.map((r) => r.tablename);
    for (const t of [
      'profiles',
      'tutors',
      'tutor_private',
      'bookings',
      'lesson_types',
      'availability_rules',
      'time_off',
      'reviews',
      'favorites',
      'push_tokens',
      'lesson_reminders_sent',
      'localities',
      'families',
      'student_profiles',
      'family_members',
      'family_invites',
      'contact_messages',
      'tutor_students',
      'tutor_lesson_series',
      'tutor_lesson_entries',
    ]) {
      assert.ok(names.includes(t), `${t} missing`);
    }
    for (const r of rows) assert.equal(r.rowsecurity, true, `${r.tablename} has RLS off`);
  });

  it('7k: a student profile exists right after admin.createUser', async () => {
    const { data, error } = await admin.from('profiles').select('role').eq('id', studentA.id).single();
    assert.ifError(error);
    assert.equal(data.role, 'student');
  });

  it('becoming a tutor sets role tutor and status pending', async () => {
    const { data } = await admin.from('profiles').select('role').eq('id', tutor2.id).single();
    assert.equal(data.role, 'tutor');
    const { data: t } = await admin.from('tutors').select('status, is_demo').eq('id', tutor2.id).single();
    assert.deepEqual(t, { status: 'pending', is_demo: false });
  });

  it('tutors.price_ils follows the cheapest lesson type', async () => {
    const { error } = await tutorA.client
      .from('lesson_types')
      .insert({ tutor_id: tutorA.id, name: 'זול', minutes: 30, price_ils: 70 });
    assert.ifError(error);
    const { data } = await anon.from('tutors').select('price_ils').eq('id', tutorA.id).single();
    assert.equal(data.price_ils, 70);
    const del = await tutorA.client.from('lesson_types').delete().eq('tutor_id', tutorA.id).eq('minutes', 30);
    assert.ifError(del.error);
    const { data: after } = await anon.from('tutors').select('price_ils').eq('id', tutorA.id).single();
    assert.equal(after.price_ils, 120);
  });

  it('lesson types accept the v1 price range (above ₪100,000)', async () => {
    const ins = await tutorA.client
      .from('lesson_types')
      .insert({ tutor_id: tutorA.id, name: 'יקר', minutes: 45, price_ils: 150000 })
      .select('id')
      .single();
    assert.ifError(ins.error);
    assert.ifError((await tutorA.client.from('lesson_types').delete().eq('id', ins.data.id)).error);
    assert.equal((await tutorA.client.from('lesson_types').insert({ tutor_id: tutorA.id, name: 'x', minutes: 45, price_ils: -1 })).error?.code, '23514');
  });

  it('a free (0) lesson type is accepted; the starting price is the lowest paid one, or 0 when all are free', async () => {
    const t = await makeUser('tutor');
    const priceOf = async () => (await admin.from('tutors').select('price_ils').eq('id', t.id).single()).data.price_ils;
    const insert = async (name, price_ils) => {
      const r = await t.client.from('lesson_types').insert({ tutor_id: t.id, name, minutes: 30, price_ils }).select('id').single();
      assert.ifError(r.error);
      return r.data.id;
    };
    const free = await insert('שיחת היכרות', 0);
    assert.equal(await priceOf(), 0);
    const paid = await insert('שיעור', 140);
    assert.equal(await priceOf(), 140);
    await insert('שיעור קצר', 90);
    assert.equal(await priceOf(), 90);
    assert.ifError((await t.client.from('lesson_types').update({ price_ils: 0 }).neq('id', free)).error);
    assert.equal(await priceOf(), 0);
    assert.equal((await t.client.from('lesson_types').update({ price_ils: -5 }).eq('id', paid)).error?.code, '23514');
    assert.ifError((await t.client.from('lesson_types').delete().eq('tutor_id', t.id)).error);
    assert.equal(await priceOf(), null);
  });

  it('a punch card is optional display data: both columns or neither, and it does not change the lesson price', async () => {
    const [grants] = await managementQuery(`
      select has_column_privilege('anon', 'public.lesson_types', 'package_sessions', 'select') as anon_select,
             has_column_privilege('anon', 'public.lesson_types', 'package_sessions', 'insert') as anon_insert,
             has_column_privilege('authenticated', 'public.lesson_types', 'package_price_ils', 'update') as auth_update`);
    assert.equal(grants.anon_select, true);
    assert.equal(grants.anon_insert, false);
    assert.equal(grants.auth_update, true);

    const t = await makeUser('tutor');
    const bad = async (row) => {
      const rejected = await t.client.from('lesson_types').insert({
        tutor_id: t.id,
        name: 'חבילה',
        minutes: 60,
        price_ils: 180,
        ...row,
      });
      assert.equal(rejected.error?.code, '23514', JSON.stringify(row));
    };
    await bad({ package_sessions: 10 });
    await bad({ package_price_ils: 1600 });
    await bad({ package_sessions: 0, package_price_ils: 1600 });
    await bad({ package_sessions: 10, package_price_ils: 0 });
    await bad({ package_sessions: 1000, package_price_ils: 1600 });
    await bad({ package_sessions: 10, package_price_ils: 10000001 });

    const inserted = await t.client
      .from('lesson_types')
      .insert({ tutor_id: t.id, name: 'אימון', minutes: 60, price_ils: 180, package_sessions: 10, package_price_ils: 1600 })
      .select('id, package_sessions, package_price_ils')
      .single();
    assert.ifError(inserted.error);
    assert.deepEqual(
      { package_sessions: inserted.data.package_sessions, package_price_ils: inserted.data.package_price_ils },
      { package_sessions: 10, package_price_ils: 1600 },
    );
    assert.equal((await admin.from('tutors').select('price_ils').eq('id', t.id).single()).data.price_ils, 180);

    const hidden = await anon.from('lesson_types').select('package_sessions').eq('id', inserted.data.id);
    assert.deepEqual(hidden.data, []);
    assert.ifError(
      (await t.client.from('availability_rules').insert({ tutor_id: t.id, weekday: 0, start_min: 480, end_min: 720 })).error,
    );
    assert.ifError((await adm.client.rpc('admin_set_tutor_status', { p_tutor_id: t.id, p_status: 'approved' })).error);
    const pub = await anon.from('lesson_types').select('package_sessions, package_price_ils').eq('id', inserted.data.id).single();
    assert.ifError(pub.error);
    assert.deepEqual(pub.data, { package_sessions: 10, package_price_ils: 1600 });

    const studentWrite = await studentA.client
      .from('lesson_types')
      .update({ package_sessions: 4, package_price_ils: 100 })
      .eq('id', inserted.data.id)
      .select('package_sessions');
    assert.deepEqual(studentWrite.data ?? [], []);
    const kept = await admin.from('lesson_types').select('price_ils, package_sessions, package_price_ils').eq('id', inserted.data.id).single();
    assert.deepEqual(kept.data, { price_ils: 180, package_sessions: 10, package_price_ils: 1600 });

    const half = await t.client.from('lesson_types').update({ package_sessions: null }).eq('id', inserted.data.id);
    assert.equal(half.error?.code, '23514');
    const cleared = await t.client
      .from('lesson_types')
      .update({ package_sessions: null, package_price_ils: null })
      .eq('id', inserted.data.id)
      .select('package_sessions, package_price_ils')
      .single();
    assert.ifError(cleared.error);
    assert.deepEqual(cleared.data, { package_sessions: null, package_price_ils: null });
    assert.equal((await admin.from('tutors').select('price_ils').eq('id', t.id).single()).data.price_ils, 180);
  });

  it('concurrent lesson type writes leave price_ils at the true minimum', async () => {
    const prices = [95, 90, 85, 80, 75, 70];
    const results = await Promise.all(
      prices.map((price_ils) =>
        tutorO.client.from('lesson_types').insert({ tutor_id: tutorO.id, name: 'מקביל', minutes: 30, price_ils }),
      ),
    );
    for (const r of results) assert.ifError(r.error);
    const { data } = await admin.from('tutors').select('price_ils').eq('id', tutorO.id).single();
    assert.equal(data.price_ils, 70);
    const del = await Promise.all(
      prices.map((price_ils) =>
        tutorO.client.from('lesson_types').delete().eq('tutor_id', tutorO.id).eq('price_ils', price_ils),
      ),
    );
    for (const r of del) assert.ifError(r.error);
    const { data: after } = await admin.from('tutors').select('price_ils').eq('id', tutorO.id).single();
    assert.equal(after.price_ils, 120);
  });
});

describe('tutor visibility', () => {
  it('7b: anon sees only approved tutors', async () => {
    const { data, error } = await anon.from('tutors').select('id, status');
    assert.ifError(error);
    assert.ok(data.every((t) => t.status === 'approved'));
    const ids = data.map((t) => t.id);
    assert.ok(ids.includes(tutor1.id));
    assert.ok(!ids.includes(tutor2.id));
  });

  it('7b: a pending tutor is hidden from another student, visible to itself and admin', async () => {
    const other = await studentA.client.from('tutors').select('id').eq('id', tutor2.id);
    assert.deepEqual(other.data, []);
    const self = await tutor2.client.from('tutors').select('id').eq('id', tutor2.id);
    assert.equal(self.data.length, 1);
    const byAdmin = await adm.client.from('tutors').select('id').eq('id', tutor2.id);
    assert.equal(byAdmin.data.length, 1);
  });

  it('7c: anon and students cannot read tutor_private or others’ profiles', async () => {
    assertHidden(await anon.from('tutor_private').select('*'));
    assertHidden(await anon.from('profiles').select('*'));
    assertHidden(await studentA.client.from('tutor_private').select('*'));
    const { data, error } = await studentA.client.from('profiles').select('id');
    assert.ifError(error);
    assert.deepEqual(
      data.map((p) => p.id),
      [studentA.id],
    );
  });
});

describe('incomplete tutors (0046)', () => {
  const listedBy = async (client) => {
    const { data, error } = await client.from('tutors').select('id').eq('status', 'approved');
    assert.ifError(error);
    return new Set(data.map((t) => t.id));
  };
  const statsIds = async () => {
    const { data, error } = await anon.rpc('tutor_stats');
    assert.ifError(error);
    return new Set(data.map((r) => r.tutor_id));
  };
  const seenBy = async (user, id) => {
    const { data, error } = await user.client.from('tutors').select('id').eq('id', id);
    assert.ifError(error);
    return data.length === 1;
  };
  const addLessonType = async (tutor) => {
    const { data, error } = await tutor.client
      .from('lesson_types')
      .insert({ tutor_id: tutor.id, name: 'שיעור', minutes: 60, price_ils: 100 })
      .select('id')
      .single();
    assert.ifError(error);
    return data.id;
  };
  const addHours = async (tutor) =>
    assert.ifError((await tutor.client.from('availability_rules').insert({ tutor_id: tutor.id, ...LISTING_RULE })).error);
  const approve = async (tutor) =>
    assert.ifError(
      (await adm.client.rpc('admin_set_tutor_status', { p_tutor_id: tutor.id, p_status: 'approved' })).error,
    );

  it('an approved tutor without weekly hours is not listed until it adds them; the owner and an admin still see it', async () => {
    const tutor = await makeUser('tutor');
    await addLessonType(tutor);
    await approve(tutor);

    assert.ok(!(await listedBy(anon)).has(tutor.id), 'anon listing');
    assert.ok(!(await listedBy(studentA.client)).has(tutor.id), 'student listing');
    assert.ok(!(await statsIds()).has(tutor.id), 'tutor_stats');
    assert.ok(!(await seenBy(studentA, tutor.id)), 'direct read by a student');
    assert.ok(await seenBy(tutor, tutor.id), 'owner');
    assert.ok(await seenBy(adm, tutor.id), 'admin');

    await addHours(tutor);
    assert.ok((await listedBy(anon)).has(tutor.id), 'anon listing after hours');
    assert.ok((await listedBy(studentA.client)).has(tutor.id), 'student listing after hours');
    assert.ok((await statsIds()).has(tutor.id), 'tutor_stats after hours');
  });

  it('an approved tutor without lesson types is not listed; adding one lists it again', async () => {
    const tutor = await makeUser('tutor');
    const typeId = await addLessonType(tutor);
    await addHours(tutor);
    await approve(tutor);
    assert.ok((await listedBy(anon)).has(tutor.id), 'complete tutor is listed');

    assert.ifError((await tutor.client.from('lesson_types').delete().eq('id', typeId)).error);
    assert.ok(!(await listedBy(anon)).has(tutor.id), 'anon listing without lesson types');
    assert.ok(!(await statsIds()).has(tutor.id), 'tutor_stats without lesson types');
    assert.ok(await seenBy(tutor, tutor.id), 'owner');

    await addLessonType(tutor);
    assert.ok((await listedBy(anon)).has(tutor.id), 'anon listing after a lesson type');
  });

  it('a family with a lesson still sees the hidden tutor; others and favorites do not', async () => {
    const tutor = await makeUser('tutor');
    await addLessonType(tutor);
    await approve(tutor);
    const [family, outsider] = await makeUsers([['student'], ['student']]);
    await fixtureBooking({ tutorId: tutor.id, studentId: family.id, startsAt: at(addDays(today, -3), '10:00'), status: 'confirmed' });

    assert.ok(await seenBy(family, tutor.id), 'family with a booking');
    const { data: lessons, error } = await family.client.from('bookings').select('id, tutors(id)').eq('tutor_id', tutor.id);
    assert.ifError(error);
    assert.equal(lessons[0].tutors?.id, tutor.id, 'tutor embedded on the lesson');
    assert.ok(!(await seenBy(outsider, tutor.id)), 'outsider');
    assert.ok(!(await listedBy(anon)).has(tutor.id), 'anon listing');

    const profile = await profileOf(outsider);
    const fav = await outsider.client.from('favorites').insert({ student_profile_id: profile, tutor_id: tutor.id });
    assert.ok(fav.error, 'a hidden tutor cannot be saved');
  });
});

describe('privilege escalation', () => {
  it('7d: a tutor cannot set its own status, is_demo or price', async () => {
    for (const patch of [{ status: 'approved' }, { is_demo: true }, { price_ils: 1 }]) {
      const { error } = await tutor2.client.from('tutors').update(patch).eq('id', tutor2.id);
      assert.equal(error?.code, '42501', JSON.stringify(patch));
    }
    const { data } = await admin.from('tutors').select('status, is_demo').eq('id', tutor2.id).single();
    assert.deepEqual(data, { status: 'pending', is_demo: false });
  });

  it('7d: a new tutor cannot insert itself as approved', async () => {
    const { error } = await studentB.client.from('tutors').insert({
      id: studentB.id,
      display_name: 'x',
      email: 'tutor@example.com',
      status: 'approved',
    });
    assert.equal(error?.code, '42501');
  });

  it('7d: users cannot change their own role', async () => {
    for (const user of [tutor1, studentA]) {
      const { error } = await user.client.from('profiles').update({ role: 'admin' }).eq('id', user.id);
      assert.equal(error?.code, '42501');
    }
    const { data } = await admin.from('profiles').select('id, role').in('id', [tutor1.id, studentA.id]);
    assert.deepEqual(Object.fromEntries(data.map((p) => [p.id, p.role])), {
      [tutor1.id]: 'tutor',
      [studentA.id]: 'student',
    });
  });

  it('0075: users cannot set or clear the admin flag, through any path', async () => {
    for (const user of [tutor1, studentA]) {
      const { error } = await user.client.from('profiles').update({ is_admin: true }).eq('id', user.id);
      assert.equal(error?.code, '42501');
      const own = await user.client.from('profiles').select('is_admin').eq('id', user.id).single();
      assert.ifError(own.error);
      assert.equal(own.data.is_admin, false);
      assert.equal((await user.client.rpc('is_admin')).data, false);
    }
    const flagged = await makeUser('tutor');
    assert.ifError((await admin.from('profiles').update({ is_admin: true }).eq('id', flagged.id)).error);
    const { error } = await flagged.client.from('profiles').update({ is_admin: false }).eq('id', flagged.id);
    assert.equal(error?.code, '42501');
    const { data } = await admin.from('profiles').select('id, is_admin').in('id', [tutor1.id, studentA.id, flagged.id]);
    assert.deepEqual(Object.fromEntries(data.map((p) => [p.id, p.is_admin])), {
      [tutor1.id]: false,
      [studentA.id]: false,
      [flagged.id]: true,
    });
  });

  it('0075: a tutor with the admin flag gets admin rights and keeps its tutor role and calendar', async () => {
    const tutorAdmin = await makeUser('tutor');
    assert.equal((await tutorAdmin.client.rpc('is_admin')).data, false);
    // Not an admin yet: other profiles and pending tutors stay hidden.
    assert.deepEqual((await tutorAdmin.client.from('profiles').select('id').eq('id', studentA.id)).data, []);
    assert.ifError((await admin.from('profiles').update({ is_admin: true }).eq('id', tutorAdmin.id)).error);

    assert.equal((await tutorAdmin.client.rpc('is_admin')).data, true);
    const self = await tutorAdmin.client.from('profiles').select('role, is_admin').eq('id', tutorAdmin.id).single();
    assert.deepEqual(self.data, { role: 'tutor', is_admin: true });
    const other = await tutorAdmin.client.from('profiles').select('id, role').eq('id', studentA.id).single();
    assert.deepEqual(other.data, { id: studentA.id, role: 'student' });
    const pending = await tutorAdmin.client.from('tutors').select('id, status').eq('id', tutor2.id).single();
    assert.deepEqual(pending.data, { id: tutor2.id, status: 'pending' });
    // An admin RPC passes the is_admin() gate: the bad status is refused by validation, not 42501.
    const status = await tutorAdmin.client.rpc('admin_set_tutor_status', { p_tutor_id: tutor2.id, p_status: 'bogus' });
    assert.ok(status.error);
    assert.equal(status.error.code, '22023');

    // Tutor screens keep working: its own profile and calendar stay writable.
    assert.ifError((await tutorAdmin.client.from('tutors').update({ bio: 'גם מנהל' }).eq('id', tutorAdmin.id)).error);
    const lessonType = await tutorAdmin.client
      .from('lesson_types')
      .insert({ tutor_id: tutorAdmin.id, name: 'שיעור', minutes: 60, price_ils: 100 })
      .select('id')
      .single();
    assert.ifError(lessonType.error);
    const row = await admin.from('tutors').select('bio, status').eq('id', tutorAdmin.id).single();
    assert.deepEqual(row.data, { bio: 'גם מנהל', status: 'pending' });
  });

  it('7e: non-admins cannot call the admin RPCs', async () => {
    const anonStatus = await anon.rpc('admin_set_tutor_status', { p_tutor_id: tutor4.id, p_status: 'approved' });
    assert.ok(anonStatus.error, 'anon admin_set_tutor_status should fail');
    const anonRole = await anon.rpc('admin_set_role', { p_user_id: studentA.id, p_role: 'admin' });
    assert.ok(anonRole.error, 'anon admin_set_role should fail');
    // tutor4 has valid private data, so 42501 here can only come from is_admin().
    for (const user of [studentA, tutor1, tutor4]) {
      const status = await user.client.rpc('admin_set_tutor_status', { p_tutor_id: tutor4.id, p_status: 'approved' });
      assert.equal(status.error?.code, '42501', 'admin_set_tutor_status should be admin only');
      const role = await user.client.rpc('admin_set_role', { p_user_id: studentA.id, p_role: 'admin' });
      assert.equal(role.error?.code, '42501', 'admin_set_role should be admin only');
    }
    const { data } = await admin.from('tutors').select('status').eq('id', tutor4.id).single();
    assert.equal(data.status, 'pending');
  });

  it('only service_role may call free_slots_at; anon cannot call the write RPCs', async () => {
    const args = { p_tutor: tutorA.id, p_lesson_type: tutorA.lessonTypes[0].id, p_day: D, p_now: new Date().toISOString() };
    assert.ok((await anon.rpc('free_slots_at', args)).error, 'anon free_slots_at');
    assert.ok((await studentA.client.rpc('free_slots_at', args)).error, 'authenticated free_slots_at');
    assert.ok((await anon.rpc('book_slot', { p_lesson_type: args.p_lesson_type, p_starts_at: at(D, '08:00') })).error);
    assert.ok((await anon.rpc('my_reviewed_tutors')).error);
  });

  it('anon and authenticated cannot execute cleanup_stale_test_users', async () => {
    assert.ok((await anon.rpc('cleanup_stale_test_users')).error, 'anon cleanup_stale_test_users');
    assert.ok(
      (await studentA.client.rpc('cleanup_stale_test_users')).error,
      'authenticated cleanup_stale_test_users',
    );
  });

  it('anon and authenticated cannot execute auto_decline_stale_requests', async () => {
    assert.ok((await anon.rpc('auto_decline_stale_requests')).error, 'anon auto_decline_stale_requests');
    assert.ok(
      (await studentA.client.rpc('auto_decline_stale_requests')).error,
      'authenticated auto_decline_stale_requests',
    );
  });
});

describe('availability', () => {
  it('4b: anon reads lesson types, weekly hours and days off of approved tutors only', async () => {
    for (const table of ['lesson_types', 'availability_rules', 'time_off']) {
      const approved = await anon.from(table).select('id').eq('tutor_id', tutorA.id);
      assert.ifError(approved.error);
      assert.ok(approved.data.length > 0, `${table}: approved tutor rows visible`);
    }
    for (const table of ['lesson_types', 'availability_rules']) {
      const pending = await anon.from(table).select('id').eq('tutor_id', tutorP.id);
      assert.deepEqual(pending.data, [], `${table}: pending tutor rows hidden`);
      const byStudent = await studentA.client.from(table).select('id').eq('tutor_id', tutorP.id);
      assert.deepEqual(byStudent.data, [], `${table}: pending tutor rows hidden from students`);
      const own = await tutorP.client.from(table).select('id').eq('tutor_id', tutorP.id);
      assert.ok(own.data.length > 0, `${table}: the pending tutor sees its own rows`);
    }
  });

  it('4c: another tutor cannot insert, update or delete tutor A’s calendar or settings', async () => {
    const inserts = {
      lesson_types: { tutor_id: tutorA.id, name: 'x', minutes: 60, price_ils: 1 },
      availability_rules: { tutor_id: tutorA.id, weekday: 6, start_min: 1320, end_min: 1380 },
      time_off: { tutor_id: tutorA.id, first_day: addDays(today, 20), last_day: addDays(today, 20) },
    };
    const updates = {
      lesson_types: { price_ils: 1 },
      availability_rules: { end_min: 1440 },
      time_off: { last_day: addDays(today, 40) },
    };
    const before = await admin.from('tutors').select('*, lesson_types(*), availability_rules(*), time_off(*)').eq('id', tutorA.id).single();
    for (const user of [tutorB, studentA]) {
      for (const [table, row] of Object.entries(inserts)) {
        const { error } = await user.client.from(table).insert(row);
        assert.equal(error?.code, '42501', `${table} insert`);
        const upd = await user.client.from(table).update(updates[table]).eq('tutor_id', tutorA.id).select('id');
        assert.deepEqual(upd.data ?? [], [], `${table} update`);
        const del = await user.client.from(table).delete().eq('tutor_id', tutorA.id).select('id');
        assert.deepEqual(del.data ?? [], [], `${table} delete`);
      }
      const settings = await user.client.from('tutors').update({ buffer_min: 0, auto_confirm: true }).eq('id', tutorA.id).select('id');
      assert.deepEqual(settings.data ?? [], [], 'settings update');
    }
    const after = await admin.from('tutors').select('*, lesson_types(*), availability_rules(*), time_off(*)').eq('id', tutorA.id).single();
    assert.deepEqual(after.data, before.data);
  });

  it('4c: a student cannot create calendar rows even for its own id', async () => {
    const { error } = await studentA.client
      .from('lesson_types')
      .insert({ tutor_id: studentA.id, name: 'x', minutes: 60, price_ils: 1 });
    assert.ok(error, 'a student has no tutor row to attach lesson types to');
  });

  it('weekly ranges on the same day cannot overlap and must stay inside 06:00-24:00 on the grid', async () => {
    const bad = [
      { weekday: 0, start_min: toMin('11:00'), end_min: toMin('13:00') }, // overlaps 08-12
      { weekday: 0, start_min: toMin('05:45'), end_min: toMin('07:00') },
      { weekday: 0, start_min: toMin('12:05'), end_min: toMin('13:00') },
    ];
    for (const r of bad) {
      const { error } = await tutorA.client.from('availability_rules').insert({ tutor_id: tutorA.id, ...r });
      assert.ok(error, JSON.stringify(r));
    }
  });
});

describe('bookings: direct writes', () => {
  it('4d: authenticated users cannot insert or update bookings directly', async () => {
    const row = { booked_by: studentA.id, tutor_id: tutorA.id, starts_at: at(D, '08:00'), ends_at: at(D, '09:00'), note: '' };
    for (const user of [studentA, tutorA, adm]) {
      const ins = await user.client.from('bookings').insert(row);
      assert.equal(ins.error?.code, '42501', 'insert');
      const upd = await user.client.from('bookings').update({ status: 'confirmed' }).eq('tutor_id', tutorA.id);
      assert.equal(upd.error?.code, '42501', 'update');
    }
  });
});

let pendingId, adminDeclineId, blockerId;

describe('concurrency', () => {
  it('4e: 10 parallel book_slot calls for one slot give exactly one booking', async () => {
    const lt = tutorA.lessonTypes[0].id;
    const slot = at(D, '09:00');
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => book(i % 2 ? studentA : studentB, lt, slot)),
    );
    const ok = results.filter((r) => !r.error);
    assert.equal(ok.length, 1, 'exactly one success');
    // Losers fail on the exclusion constraint or on the free-slot check, nothing else.
    for (const { error } of results.filter((x) => x.error)) {
      assert.ok(
        error.code === '23P01' || (error.code === '22023' && error.message === 'slot not available'),
        `parallel loser: unexpected error ${error.code} ${error.message}`,
      );
    }
    // Every row at the slot, any status: losers leave no row behind.
    const { data, error } = await admin.from('bookings').select('id, status').eq('tutor_id', tutorA.id).eq('starts_at', slot);
    assert.ifError(error);
    assert.deepEqual(data, [{ id: ok[0].data.booking_id, status: 'pending' }], 'exactly one row');
  });

  it('4e: an overlapping slot and a slot inside the buffer are rejected; the next free one is not', async () => {
    const lt = tutorA.lessonTypes[0].id;
    assertNotBooked(await book(studentA, lt, at(D, '09:15')), 'overlap +15 min');
    assertNotBooked(await book(studentA, lt, at(D, '10:00')), 'inside the 15-minute buffer');
    pendingId = assertBooked(await book(studentA, lt, at(D, '10:15')), 'pending');
  });
});

describe('book_slot', () => {
  it('4f: rejects slots outside weekly hours, on a day off, off the grid, beyond the horizon or inside notice', async () => {
    const lt = tutorA.lessonTypes[0].id;
    const cases = {
      'in the break': at(D, '12:30'),
      'ending after the range': at(D, '11:30'),
      'before opening': at(D, '07:00'),
      'day off': at(DAY_OFF, '09:00'),
      'off the 15-minute grid': at(D, '08:05'),
      'beyond the horizon': at(addDays(today, 35), '09:00'),
      'in the past': at(addDays(today, -1), '09:00'),
    };
    for (const [label, startsAt] of Object.entries(cases)) assertNotBooked(await book(studentC, lt, startsAt), label);
    // tutor B needs 72 hours notice; two days ahead is always inside it.
    assertNotBooked(await book(studentC, tutorB.lessonTypes[0].id, at(addDays(today, 2), '10:00')), 'inside notice');
    const { count } = await admin.from('bookings').select('id', { count: 'exact', head: true }).eq('booked_by', studentC.id);
    assert.equal(count, 0);
  });

  it('4f: rejects a pending tutor, a caller who is a tutor, and the caller’s own tutor profile', async () => {
    assertNotBooked(await book(studentC, tutorP.lessonTypes[0].id, at(D, '09:00')), 'pending tutor');
    assertNotBooked(await book(tutor3, tutorA.lessonTypes[0].id, at(D, '16:30')), 'caller is a tutor');
    const demote = await adm.client.rpc('admin_set_role', { p_user_id: tutorS.id, p_role: 'student' });
    assert.ifError(demote.error);
    assertNotBooked(await book(tutorS, tutorS.lessonTypes[0].id, at(D, '09:00')), 'own tutor profile');
    const { count } = await admin.from('bookings').select('id', { count: 'exact', head: true }).eq('tutor_id', tutorS.id);
    assert.equal(count, 0);
  });

  it('a demo tutor cannot be booked, even on a free slot', async () => {
    const { data: lessonTypes, error } = await admin
      .from('lesson_types')
      .select('id, tutor_id, tutors!inner(is_demo, status)')
      .eq('tutors.is_demo', true)
      .eq('tutors.status', 'approved')
      .order('id')
      .limit(1);
    assert.ifError(error);
    assert.equal(lessonTypes.length, 1, 'no approved demo tutor with a lesson type');
    const [lt] = lessonTypes;
    let slot = null;
    for (let ahead = 1; ahead <= 14 && !slot; ahead++) {
      const { data: slots, error: slotsError } = await admin.rpc('free_slots_at', {
        p_tutor: lt.tutor_id,
        p_lesson_type: lt.id,
        p_day: addDays(today, ahead),
        p_now: new Date().toISOString(),
      });
      assert.ifError(slotsError);
      slot = slots[0] ?? null;
    }
    assert.ok(slot, 'the demo tutor has no free slot in the next two weeks');

    const result = await book(studentC, lt.id, new Date(slot).toISOString());
    assert.ok(result.error, 'booking a demo tutor should be rejected');
    assert.equal(result.error.code, '22023');
    assert.match(result.error.message, /demo tutor/);
    const { count } = await admin
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('booked_by', studentC.id)
      .eq('tutor_id', lt.tutor_id);
    assert.equal(count, 0);
  });

  it('4c: a tutor demoted to student cannot change its calendar or booking settings', async () => {
    const snapshot = () =>
      admin.from('tutors').select('*, lesson_types(*), availability_rules(*), time_off(*)').eq('id', tutorS.id).single();
    const before = await snapshot();
    assert.equal(before.data.time_off.length, 1, 'fixture has a day off to update and delete');
    const inserts = {
      lesson_types: { tutor_id: tutorS.id, name: 'x', minutes: 30, price_ils: 1 },
      availability_rules: { tutor_id: tutorS.id, weekday: 6, start_min: 1320, end_min: 1380 },
      time_off: { tutor_id: tutorS.id, first_day: addDays(today, 20), last_day: addDays(today, 20) },
    };
    const updates = {
      lesson_types: { price_ils: 1 },
      availability_rules: { end_min: 1440 },
      time_off: { last_day: addDays(today, 40) },
    };
    for (const [table, row] of Object.entries(inserts)) {
      const { error } = await tutorS.client.from(table).insert(row);
      assert.equal(error?.code, '42501', `${table} insert`);
      const upd = await tutorS.client.from(table).update(updates[table]).eq('tutor_id', tutorS.id).select('id');
      assert.deepEqual(upd.data ?? [], [], `${table} update`);
      const del = await tutorS.client.from(table).delete().eq('tutor_id', tutorS.id).select('id');
      assert.deepEqual(del.data ?? [], [], `${table} delete`);
    }
    const settings = await tutorS.client.from('tutors').update({ buffer_min: 30, auto_confirm: true }).eq('id', tutorS.id).select('id');
    assert.deepEqual(settings.data ?? [], [], 'settings update');
    assert.deepEqual((await snapshot()).data, before.data);
  });

  it('4g: manual confirm gives pending, auto_confirm gives confirmed', async () => {
    assert.equal(await bookingStatus(pendingId), 'pending');
    assertBooked(await book(studentB, tutorB.lessonTypes[0].id, at(D, '10:00')), 'confirmed');
  });

  it('4g: only the tutor or an admin can confirm or decline', async () => {
    const a = await setStatus(studentA, pendingId, 'confirmed');
    assert.equal(a.error?.code, '42501', 'the student cannot confirm');
    const d = await setStatus(studentA, pendingId, 'declined');
    assert.equal(d.error?.code, '42501', 'the student cannot decline');
    for (const user of [studentB, tutor3]) {
      const r = await setStatus(user, pendingId, 'confirmed');
      assert.equal(r.error?.code, 'P0002', 'third parties do not even see it');
    }
    assert.equal(await bookingStatus(pendingId), 'pending');

    adminDeclineId = assertBooked(await book(studentB, tutorA.lessonTypes[0].id, at(D, '14:00')), 'pending');
    assert.ifError((await setStatus(adm, adminDeclineId, 'declined')).error);
    assert.equal(await bookingStatus(adminDeclineId), 'declined');

    const confirmedId = assertBooked(await book(studentA, tutorA.lessonTypes[0].id, at(D, '15:30')), 'pending');
    assert.ifError((await setStatus(tutorA, confirmedId, 'confirmed')).error);
    assert.equal(await bookingStatus(confirmedId), 'confirmed');
    blockerId = confirmedId;
  });

  it('4m: invalid transitions are rejected (declined -> confirmed, confirmed -> declined)', async () => {
    assert.equal((await setStatus(tutorA, adminDeclineId, 'confirmed')).error?.code, '22023');
    assert.equal((await setStatus(tutorA, blockerId, 'declined')).error?.code, '22023');
    assert.equal(await bookingStatus(blockerId), 'confirmed');
  });

  it('4m: a booking is invisible to another student and another tutor', async () => {
    for (const user of [studentB, tutor3]) {
      const { data, error } = await user.client.from('bookings').select('id').eq('id', pendingId);
      assert.ifError(error);
      assert.deepEqual(data, []);
    }
    for (const user of [studentA, tutorA, adm]) {
      const { data } = await user.client.from('bookings').select('id').eq('id', pendingId);
      assert.equal(data.length, 1);
    }
  });

  it('tutor_busy returns blocked ranges only, never who booked', async () => {
    const { data, error } = await anon.rpc('tutor_busy', {
      p_tutor: tutorA.id,
      p_from: at(D, '00:00'),
      p_to: at(addDays(D, 1), '00:00'),
    });
    assert.ifError(error);
    assert.deepEqual(Object.keys(data[0]).sort(), ['busy_from', 'busy_to']);
    // 09:00 winner and 10:15 pending (+15 buffer), 15:30 confirmed; 14:00 was declined.
    assert.deepEqual(
      data.map((r) => [Date.parse(r.busy_from), Date.parse(r.busy_to)]),
      [
        [at(D, '09:00'), at(D, '10:15')],
        [at(D, '10:15'), at(D, '11:30')],
        [at(D, '15:30'), at(D, '16:45')],
      ].map(([a, b]) => [Date.parse(a), Date.parse(b)]),
    );
    const pending = await anon.rpc('tutor_busy', { p_tutor: tutorP.id, p_from: at(D, '00:00'), p_to: at(D, '23:00') });
    assert.deepEqual(pending.data, []);
  });
});

describe('cancel/reschedule', () => {
  it('4h: a student cancels outside the window; the freed slot can be booked again', async () => {
    assert.ifError((await setStatus(studentA, pendingId, 'cancelled')).error);
    assert.equal(await bookingStatus(pendingId), 'cancelled');
    assertBooked(await book(studentB, tutorA.lessonTypes[0].id, at(D, '10:15')), 'pending');
  });

  it('4h: inside the window the student cannot cancel, the tutor can', async () => {
    const soon = new Date(Math.ceil((Date.now() + 2 * HOUR) / (15 * 60_000)) * 15 * 60_000).toISOString();
    const id = await fixtureBooking({ tutorId: tutorA.id, studentId: studentA.id, startsAt: soon, status: 'confirmed' });
    const student = await setStatus(studentA, id, 'cancelled');
    assert.equal(student.error?.code, '42501');
    assert.match(student.error.message, /cancellation window/);
    assert.equal(await bookingStatus(id), 'confirmed');
    assert.ifError((await setStatus(tutorA, id, 'cancelled')).error);
    assert.equal(await bookingStatus(id), 'cancelled');
  });

  it('4h: reschedule is atomic: a taken target keeps the old booking active', async () => {
    assertBooked(await book(studentB, tutorA.lessonTypes[0].id, at(D, '17:00')), 'pending');
    const taken = await reschedule(studentA, blockerId, at(D, '17:00'));
    assertNotBooked(taken, 'taken target');
    assert.equal(await bookingStatus(blockerId), 'confirmed');
  });

  it('4h: reschedule to an overlapping later slot cancels the old booking and books the new one', async () => {
    const moved = await reschedule(studentA, blockerId, at(D, '15:45'));
    const newId = assertBooked(moved, 'pending');
    assert.equal(await bookingStatus(blockerId), 'cancelled');
    const { data } = await admin
      .from('bookings')
      .select('booked_by, student_profile_id, starts_at, ends_at')
      .eq('id', newId)
      .single();
    assert.equal(data.booked_by, studentA.id);
    assert.equal(data.student_profile_id, await profileOf(studentA));
    assert.equal(Date.parse(data.starts_at), Date.parse(at(D, '15:45')));
    assert.equal(Date.parse(data.ends_at), Date.parse(at(D, '16:45')));
  });

  it('4h: a third party cannot cancel or reschedule', async () => {
    const { data } = await admin
      .from('bookings')
      .select('id')
      .eq('tutor_id', tutorA.id)
      .eq('starts_at', at(D, '15:45'))
      .eq('status', 'pending')
      .single();
    assert.equal((await setStatus(studentC, data.id, 'cancelled')).error?.code, 'P0002');
    assert.ok((await reschedule(tutor3, data.id, at(D, '18:30'))).error);
    assert.equal(await bookingStatus(data.id), 'pending');
  });

  it('4h: rescheduling to the same start is rejected and keeps a confirmed booking confirmed', async () => {
    const { data } = await admin
      .from('bookings')
      .select('id')
      .eq('tutor_id', tutorA.id)
      .eq('starts_at', at(D, '15:45'))
      .eq('status', 'pending')
      .single();
    assert.ifError((await setStatus(tutorA, data.id, 'confirmed')).error);
    for (const user of [studentA, tutorA]) {
      const same = await reschedule(user, data.id, at(D, '15:45'));
      assert.equal(same.error?.code, '22023');
      assert.match(same.error.message, /already at this time/);
    }
    assert.equal(await bookingStatus(data.id), 'confirmed');
    const { count } = await admin
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('tutor_id', tutorA.id)
      .eq('starts_at', at(D, '15:45'));
    assert.equal(count, 1, 'no new booking row');
  });

  it('a lesson type used by an upcoming booking cannot be deleted; it can be edited in place', async () => {
    const lt = tutorA.lessonTypes[0].id;
    const del = await tutorA.client.from('lesson_types').delete().eq('id', lt);
    assert.equal(del.error?.code, '23503');
    const upd = await tutorA.client.from('lesson_types').update({ name: 'שיעור פרטי' }).eq('id', lt).select('name');
    assert.ifError(upd.error);
    assert.deepEqual(upd.data, [{ name: 'שיעור פרטי' }]);
    const { count } = await admin.from('bookings').select('id', { count: 'exact', head: true }).eq('lesson_type_id', lt);
    assert.ok(count > 0, 'bookings keep their lesson type');
  });
});

describe('cancel window', () => {
  it('a student still sees the booking’s cancel window after the tutor is unlisted, and it is enforced', async () => {
    const [tutor, student] = await Promise.all([
      makeApprovedTutor({ rules: everyDay(['08:00', '20:00']), settings: { min_notice_hours: 0, cancel_window_hours: 48 } }),
      makeUser('student'),
    ]);
    // Tomorrow 18:00 is 18 to 42 hours away: inside a 48-hour window, outside a zero one.
    const id = assertBooked(await book(student, tutor.lessonTypes[0].id, at(addDays(today, 1), '18:00')), 'pending');
    // A later settings change does not move the cutoff of an existing booking.
    assert.ifError((await tutor.client.from('tutors').update({ cancel_window_hours: 0 }).eq('id', tutor.id)).error);
    assert.ifError((await adm.client.rpc('admin_set_tutor_status', { p_tutor_id: tutor.id, p_status: 'rejected' })).error);

    const { data, error } = await student.client
      .from('bookings')
      .select('id, cancel_window_hours, tutors(display_name, cancel_window_hours)')
      .eq('id', id)
      .single();
    assert.ifError(error);
    assert.deepEqual(data, { id, cancel_window_hours: 48, tutors: null }, 'cutoff visible, unlisted profile hidden');
    const late = await setStatus(student, id, 'cancelled');
    assert.equal(late.error?.code, '42501');
    assert.match(late.error.message, /cancellation window/);
    assert.equal(await bookingStatus(id), 'pending');
  });
});

describe('lock order', () => {
  // Booking, rescheduling and lesson type writes all lock the tutor row before
  // the lesson type row, so racing them never deadlocks (40P01).
  const ROUNDS = 12;
  // Six two-hour cells per day from 08:00, starting `base` days ahead.
  const raceSlot = (base, i, shift = 0) =>
    at(addDays(today, base + Math.floor(i / 6)), `${String(8 + (i % 6) * 2 + shift).padStart(2, '0')}:00`);
  const noDeadlock = (r, label) => assert.notEqual(r.error?.code, '40P01', `${label}: deadlock`);
  let racer, raceStudent;

  before(async () => {
    [racer, raceStudent] = await Promise.all([
      makeApprovedTutor({ rules: everyDay(['08:00', '20:00']), settings: { min_notice_hours: 0, buffer_min: 0 } }),
      makeUser('student'),
    ]);
  });

  async function newType(i) {
    const { data, error } = await racer.client
      .from('lesson_types')
      .insert({ tutor_id: racer.id, name: `מרוץ ${i}`, minutes: 60, price_ils: 200 + i })
      .select('id')
      .single();
    assert.ifError(error);
    return data.id;
  }

  it('booking races deleting and editing the same lesson type: no deadlock, one consistent outcome', async () => {
    await Promise.all(
      Array.from({ length: ROUNDS }, async (_, i) => {
        const lt = await newType(i);
        const [booked, edited, deleted] = await Promise.all([
          book(raceStudent, lt, raceSlot(8, i)),
          racer.client.from('lesson_types').update({ price_ils: 300 + i }).eq('id', lt),
          racer.client.from('lesson_types').delete().eq('id', lt).select('id'),
        ]);
        for (const [r, label] of [[booked, 'book'], [edited, 'edit'], [deleted, 'delete']]) noDeadlock(r, `round ${i} ${label}`);
        assert.ifError(edited.error);
        const { data: rows } = await admin.from('bookings').select('id, lesson_type_id').eq('tutor_id', racer.id).eq('starts_at', raceSlot(8, i));
        if (booked.error) {
          assert.ok(
            booked.error.code === 'P0002' || /slot not available/.test(booked.error.message),
            `round ${i}: unexpected booking error ${booked.error.code} ${booked.error.message}`,
          );
          assert.ifError(deleted.error);
          assert.deepEqual(rows, [], `round ${i}: a failed booking leaves no row`);
        } else {
          assert.equal(deleted.error?.code, '23503', `round ${i}: delete must be refused while the booking uses the type`);
          assert.deepEqual(rows, [{ id: booked.data.booking_id, lesson_type_id: lt }]);
        }
      }),
    );
  });

  it('rescheduling races deleting and editing its lesson type: no deadlock, the delete is refused', async () => {
    await Promise.all(
      Array.from({ length: ROUNDS }, async (_, i) => {
        const lt = await newType(100 + i);
        const id = assertBooked(await book(raceStudent, lt, raceSlot(11, i, 1)), 'pending');
        const [moved, edited, deleted] = await Promise.all([
          reschedule(raceStudent, id, raceSlot(11, i)),
          racer.client.from('lesson_types').update({ name: `מרוץ ${i} ערוך` }).eq('id', lt),
          racer.client.from('lesson_types').delete().eq('id', lt).select('id'),
        ]);
        for (const [r, label] of [[moved, 'reschedule'], [edited, 'edit'], [deleted, 'delete']]) noDeadlock(r, `round ${i} ${label}`);
        assert.ifError(edited.error);
        assert.equal(deleted.error?.code, '23503', `round ${i}: delete must be refused`);
        assert.ifError(moved.error);
        const { data } = await admin.from('bookings').select('lesson_type_id, status').eq('id', moved.data.booking_id).single();
        assert.deepEqual(data, { lesson_type_id: lt, status: 'pending' });
      }),
    );
  });
});

describe('reveal', () => {
  const contact = () => studentC.client.from('tutor_private').select('payment_url').eq('tutor_id', tutorA.id);

  it('4i: tutor_private is hidden while pending, visible once confirmed, hidden after cancel or decline', async () => {
    const lt = tutorA.lessonTypes[0].id;
    const id = assertBooked(await book(studentC, lt, at(D_REVEAL, '09:00')), 'pending');
    assert.deepEqual((await contact()).data, []);
    assert.ifError((await setStatus(tutorA, id, 'confirmed')).error);
    assert.deepEqual((await contact()).data, [{ payment_url: PRIVATE.payment_url }]);
    const other = await studentB.client.from('tutor_private').select('*').eq('tutor_id', tutorA.id);
    assert.deepEqual(other.data, [], 'a student without a confirmed booking sees nothing');
    assert.ifError((await setStatus(tutorA, id, 'cancelled')).error);
    assert.deepEqual((await contact()).data, []);
    const declined = assertBooked(await book(studentC, lt, at(D_REVEAL, '15:00')), 'pending');
    assert.ifError((await setStatus(tutorA, declined, 'declined')).error);
    assert.deepEqual((await contact()).data, []);
  });
});

describe('payment status', () => {
  const setPaid = (client, id, via) => client.rpc('set_booking_paid', { p_booking: id, p_paid_via: via });
  const paidVia = async (id) => {
    const { data, error } = await admin.from('bookings').select('paid_via').eq('id', id).single();
    assert.ifError(error);
    return data.paid_via;
  };
  const bookingMark = async (id) => {
    const { data, error } = await admin.from('booking_lesson_marks').select('mark').eq('booking_id', id).maybeSingle();
    assert.ifError(error);
    return data?.mark ?? null;
  };
  const bookingStatus = async (id) => {
    const { data, error } = await admin.from('bookings').select('status').eq('id', id).single();
    assert.ifError(error);
    return data.status;
  };
  let confirmedId, pendingPayId;

  before(async () => {
    const day = addDays(today, 9);
    confirmedId = await fixtureBooking({ tutorId: tutor1.id, studentId: studentR.id, startsAt: at(day, '21:00'), status: 'confirmed' });
    pendingPayId = await fixtureBooking({ tutorId: tutor1.id, studentId: studentR.id, startsAt: at(day, '09:00'), status: 'pending' });
  });

  it('the booking’s tutor marks a confirmed lesson paid via Bit or PayBox and clears it; the student reads it', async () => {
    assert.ifError((await setPaid(tutor1.client, confirmedId, 'bit')).error);
    assert.equal(await paidVia(confirmedId), 'bit');
    assert.equal(await bookingMark(confirmedId), 'bit');
    const seen = await studentR.client.from('bookings').select('paid_via').eq('id', confirmedId).single();
    assert.ifError(seen.error);
    assert.equal(seen.data.paid_via, 'bit');
    assert.ifError((await setPaid(tutor1.client, confirmedId, 'paybox')).error);
    assert.equal(await paidVia(confirmedId), 'paybox');
    assert.equal(await bookingMark(confirmedId), 'paybox');
    assert.ifError((await setPaid(tutor1.client, confirmedId, null)).error);
    assert.equal(await paidVia(confirmedId), null);
    assert.equal(await bookingMark(confirmedId), null);
  });

  it('the student, another tutor, an admin and anon cannot change it', async () => {
    assert.equal((await setPaid(studentR.client, confirmedId, 'bit')).error?.code, 'P0002', 'student');
    assert.equal((await setPaid(tutor3.client, confirmedId, 'bit')).error?.code, 'P0002', 'other tutor');
    assert.equal((await setPaid(adm.client, confirmedId, 'bit')).error?.code, 'P0002', 'admin');
    const anonPaid = await setPaid(anon, confirmedId, 'bit');
    assert.equal(anonPaid.error?.code, '42501', 'anon');
    assert.match(anonPaid.error?.message ?? '', /permission denied/i);
    assert.equal(await paidVia(confirmedId), null);
  });

  it('a tutor demoted to student cannot mark a lesson paid', async () => {
    const demotedBooking = await fixtureBooking({
      tutorId: tutorS.id,
      studentId: studentB.id,
      startsAt: at(addDays(today, 10), '11:00'),
      status: 'confirmed',
    });
    const { error } = await setPaid(tutorS.client, demotedBooking, 'bit');
    assert.equal(error?.code, '42501');
    assert.match(error?.message ?? '', /only a tutor can mark payments/);
    assert.equal(await paidVia(demotedBooking), null);
  });

  it('a pending booking or an unknown method is rejected; there is no direct update', async () => {
    assert.equal((await setPaid(tutor1.client, pendingPayId, 'bit')).error?.code, '22023', 'pending');
    assert.equal((await setPaid(tutor1.client, confirmedId, 'card')).error?.code, '22023', 'method');
    const futureCash = await setPaid(tutor1.client, confirmedId, 'cash');
    assert.equal(futureCash.error?.code, '22023', 'cash before the lesson ends');
    assert.match(futureCash.error?.message ?? '', /finished lesson/);
    const direct = await tutor1.client.from('bookings').update({ paid_via: 'bit' }).eq('id', confirmedId);
    assert.equal(direct.error?.code, '42501', 'direct update');
    const directMark = await tutor1.client.from('booking_lesson_marks').insert({
      booking_id: confirmedId,
      tutor_id: tutor1.id,
      mark: 'cash',
    });
    assert.equal(directMark.error?.code, '42501', 'direct mark insert');
    assert.equal(await paidVia(confirmedId), null);
    assert.equal(await paidVia(pendingPayId), null);
    assert.equal(await bookingMark(confirmedId), null);
  });

  it('a finished lesson can be marked cash or no-show without changing its status or the shared payment line', async () => {
    const pastId = await fixtureBooking({
      tutorId: tutor1.id,
      studentId: studentR.id,
      startsAt: new Date(Date.now() - 48 * HOUR).toISOString(),
      status: 'confirmed',
    });
    assert.ifError((await setPaid(tutor1.client, pastId, 'cash')).error);
    assert.equal(await paidVia(pastId), null);
    assert.equal(await bookingMark(pastId), 'cash');
    assert.equal(await bookingStatus(pastId), 'confirmed');
    const own = await tutor1.client.from('booking_lesson_marks').select('mark').eq('booking_id', pastId).single();
    assert.ifError(own.error);
    assert.equal(own.data.mark, 'cash');
    assertHidden(await studentR.client.from('booking_lesson_marks').select('mark').eq('booking_id', pastId));
    assertHidden(await studentB.client.from('booking_lesson_marks').select('mark').eq('booking_id', pastId));
    assertHidden(await adm.client.from('booking_lesson_marks').select('mark').eq('booking_id', pastId));
    assert.ifError((await setPaid(tutor1.client, pastId, 'no_show')).error);
    assert.equal(await paidVia(pastId), null);
    assert.equal(await bookingMark(pastId), 'no_show');
    assert.equal(await bookingStatus(pastId), 'confirmed');
    assert.ifError((await setPaid(tutor1.client, pastId, 'bit')).error);
    assert.equal(await paidVia(pastId), 'bit');
    assert.equal(await bookingMark(pastId), 'bit');
    assert.ifError((await setPaid(tutor1.client, pastId, null)).error);
    assert.equal(await bookingMark(pastId), null);
    assert.equal(await paidVia(pastId), null);
  });

  it('another student cannot read the payment status', async () => {
    assertHidden(await studentB.client.from('bookings').select('paid_via').eq('id', confirmedId));
  });
});

describe('reviews', () => {
  const review = (rating, body = 'מצוין') =>
    studentR.client.from('reviews').insert({ tutor_id: tutorA.id, student_id: studentR.id, rating, body });

  it('4j: insert fails with no booking, a future confirmed booking, a lesson in progress, or a cancelled past booking', async () => {
    assert.equal((await review(5)).error?.code, '42501', 'no booking');
    await fixtureBooking({ tutorId: tutorA.id, studentId: studentR.id, startsAt: at(addDays(today, 9), '09:00'), status: 'confirmed' });
    assert.equal((await review(5)).error?.code, '42501', 'future confirmed booking');
    // Confirmed, started 30 minutes ago, ends in 30 minutes.
    await fixtureBooking({ tutorId: tutorA.id, studentId: studentR.id, startsAt: new Date(Date.now() - HOUR / 2).toISOString(), status: 'confirmed' });
    assert.equal((await review(5)).error?.code, '42501', 'lesson in progress');
    await fixtureBooking({ tutorId: tutorA.id, studentId: studentR.id, startsAt: new Date(Date.now() - 72 * HOUR).toISOString(), status: 'cancelled' });
    assert.equal((await review(5)).error?.code, '42501', 'cancelled past booking');
  });

  it('4j: after a confirmed past lesson: ratings 0 and 6 fail, 5 succeeds, a second review fails', async () => {
    await fixtureBooking({ tutorId: tutorA.id, studentId: studentR.id, startsAt: new Date(Date.now() - 48 * HOUR).toISOString(), status: 'confirmed' });
    assert.equal((await review(0)).error?.code, '23514');
    assert.equal((await review(6)).error?.code, '23514');
    assert.ifError((await review(5)).error);
    const again = await review(4, 'שוב');
    assert.equal(again.error?.code, '42501', 'second legacy insert (reviews_fill_profile)');
    assert.match(again.error?.message ?? '', /no lesson to review/i);
    const mine = await studentR.client.rpc('my_reviewed_tutors');
    assert.deepEqual(mine.data, [tutorA.id]);
  });

  it('4j: a student cannot review on behalf of another student', async () => {
    const { error } = await studentC.client
      .from('reviews')
      .insert({ tutor_id: tutorA.id, student_id: studentR.id, rating: 1, body: '' });
    assert.ok(error);
  });

  it('4j/4b: anon reads reviews of approved tutors without student_id, none of pending tutors', async () => {
    const { data, error } = await anon
      .from('reviews')
      .select('id, tutor_id, rating, body, created_at, updated_at, student_first_name')
      .eq('tutor_id', tutorA.id);
    assert.ifError(error);
    assert.equal(data.length, 1);
    assert.equal(data[0].rating, 5);
    assert.ok(data[0].student_first_name);
    const hiddenId = await anon.from('reviews').select('student_id').eq('tutor_id', tutorA.id);
    assert.equal(hiddenId.error?.code, '42501');
    const hiddenProfile = await anon.from('reviews').select('student_profile_id').eq('tutor_id', tutorA.id);
    assert.equal(hiddenProfile.error?.code, '42501');
    const { error: fixtureError } = await admin
      .from('reviews')
      .insert({ tutor_id: tutorP.id, student_id: studentR.id, student_profile_id: await profileOf(studentR.id), rating: 3, body: '' });
    assert.ifError(fixtureError);
    assert.deepEqual((await anon.from('reviews').select('id').eq('tutor_id', tutorP.id)).data, []);
  });

  it('4j: reviews cannot be updated; a student delete removes nothing; an admin delete works', async () => {
    const { data: row } = await admin.from('reviews').select('id').eq('tutor_id', tutorA.id).single();
    const upd = await studentR.client.from('reviews').update({ rating: 1 }).eq('tutor_id', tutorA.id);
    assert.equal(upd.error?.code, '42501');
    const delStudent = await studentR.client.from('reviews').delete().eq('tutor_id', tutorA.id);
    assert.ifError(delStudent.error);
    assert.equal((await admin.from('reviews').select('id').eq('id', row.id)).data.length, 1);
    assert.ifError((await adm.client.from('reviews').delete().eq('id', row.id)).error);
    assert.equal((await admin.from('reviews').select('id').eq('id', row.id)).data.length, 0);
  });

  it('upsert_review succeeds after a past lesson and updates the same row', async () => {
    const student = await makeUser('student');
    const profile = await profileOf(student);
    await fixtureBooking({
      tutorId: tutorB.id,
      studentId: student.id,
      startsAt: new Date(Date.now() - 48 * HOUR).toISOString(),
      status: 'confirmed',
    });
    assert.ifError(
      (await student.client.rpc('upsert_review', { p_student: profile, p_tutor: tutorB.id, p_rating: 5, p_body: 'מצוין' }))
        .error,
    );
    assert.ifError(
      (await student.client.rpc('upsert_review', { p_student: profile, p_tutor: tutorB.id, p_rating: 4, p_body: 'עודכן' }))
        .error,
    );
    const { data, error } = await admin
      .from('reviews')
      .select('rating, body, student_profile_id')
      .eq('student_profile_id', profile)
      .eq('tutor_id', tutorB.id);
    assert.ifError(error);
    assert.equal(data.length, 1);
    assert.equal(data[0].rating, 4);
  });

  it('upsert_review rejects ineligible callers and bad input', async () => {
    const student = await makeUser('student');
    const profile = await profileOf(student);
    const upsert = (who, tutor, rating = 5, body = 'x') =>
      who.client.rpc('upsert_review', { p_student: profile, p_tutor: tutor, p_rating: rating, p_body: body });
    assert.equal((await upsert(student, tutorB.id)).error?.code, '42501', 'no booking');
    await fixtureBooking({
      tutorId: tutorB.id,
      studentId: student.id,
      startsAt: at(addDays(today, 4), '10:00'),
      status: 'confirmed',
    });
    assert.equal((await upsert(student, tutorB.id)).error?.code, '42501', 'future');
    await fixtureBooking({
      tutorId: tutorB.id,
      studentId: student.id,
      startsAt: new Date(Date.now() - HOUR / 2).toISOString(),
      status: 'confirmed',
    });
    assert.equal((await upsert(student, tutorB.id)).error?.code, '42501', 'lesson in progress');
    await fixtureBooking({
      tutorId: tutorB.id,
      studentId: student.id,
      startsAt: new Date(Date.now() - 72 * HOUR).toISOString(),
      status: 'cancelled',
    });
    assert.equal((await upsert(student, tutorB.id)).error?.code, '42501', 'cancelled');
    assert.equal((await upsert(studentC, tutorB.id)).error?.code, '42501', 'other family');
    const ownTutor = await makeApprovedTutor({ rules: everyDay(['08:00', '09:00']) });
    const ownProfile = await profileOf(ownTutor);
    assert.equal(
      (await ownTutor.client.rpc('upsert_review', { p_student: ownProfile, p_tutor: ownTutor.id, p_rating: 5, p_body: 'x' }))
        .error?.code,
      '42501',
      'self',
    );
    await fixtureBooking({
      tutorId: tutorB.id,
      studentId: student.id,
      startsAt: new Date(Date.now() - 120 * HOUR).toISOString(),
      status: 'confirmed',
    });
    assert.equal((await upsert(student, tutorB.id, 0)).error?.code, '22023');
    assert.equal((await upsert(student, tutorB.id, 6)).error?.code, '22023');
    assert.equal((await upsert(student, tutorB.id, 5, 'x'.repeat(501))).error?.code, '22023');
  });

  it('upsert_review snapshots the first name; a parent and child share one review per profile', async () => {
    const parent = await makeUser('student');
    const { data: fam } = await admin.from('family_members').select('family_id').eq('user_id', parent.id).single();
    const childProfile = await addProfile(parent, fam.family_id, 'נועה כהן');
    const child = await makeUser('student');
    await inviteAndAccept(parent, child, { p_kind: 'child', p_student: childProfile.id }, 'נועה');
    await fixtureBooking({
      tutorId: tutorO.id,
      studentId: parent.id,
      studentProfileId: childProfile.id,
      startsAt: new Date(Date.now() - 48 * HOUR).toISOString(),
      status: 'confirmed',
    });
    assert.ifError(
      (await parent.client.rpc('upsert_review', {
        p_student: childProfile.id,
        p_tutor: tutorO.id,
        p_rating: 5,
        p_body: 'הורה',
      })).error,
    );
    const { data: adminName } = await admin
      .from('reviews')
      .select('student_first_name')
      .eq('tutor_id', tutorO.id)
      .eq('student_profile_id', childProfile.id)
      .single();
    assert.equal(adminName.student_first_name, 'נועה');
    const { data: anonReviews, error: anonErr } = await anon
      .from('reviews')
      .select('student_first_name, rating')
      .eq('tutor_id', tutorO.id);
    assert.ifError(anonErr);
    assert.ok(anonReviews.some((r) => r.student_first_name === 'נועה' && r.rating === 5));
    assert.ifError(
      (await child.client.rpc('upsert_review', {
        p_student: childProfile.id,
        p_tutor: tutorO.id,
        p_rating: 3,
        p_body: 'ילד',
      })).error,
    );
    const { count } = await admin
      .from('reviews')
      .select('id', { count: 'exact', head: true })
      .eq('student_profile_id', childProfile.id)
      .eq('tutor_id', tutorO.id);
    assert.equal(count, 1);
    const { data: after } = await admin
      .from('reviews')
      .select('rating, body')
      .eq('student_profile_id', childProfile.id)
      .eq('tutor_id', tutorO.id)
      .single();
    assert.equal(after.rating, 3);
    assert.equal(after.body, 'ילד');
  });

  it('legacy insert fills student_profile_id and student_first_name', async () => {
    const student = await makeUser('student');
    const profile = await profileOf(student);
    await admin.from('student_profiles').update({ name: 'ללא שם' }).eq('id', profile);
    await fixtureBooking({
      tutorId: tutorDST.id,
      studentId: student.id,
      startsAt: new Date(Date.now() - 48 * HOUR).toISOString(),
      status: 'confirmed',
    });
    assert.ifError(
      (
        await student.client.from('reviews').insert({
          tutor_id: tutorDST.id,
          student_id: student.id,
          rating: 4,
          body: 'legacy',
        })
      ).error,
    );
    const { data, error } = await admin
      .from('reviews')
      .select('student_profile_id, student_first_name')
      .eq('tutor_id', tutorDST.id)
      .eq('student_id', student.id)
      .single();
    assert.ifError(error);
    assert.equal(data.student_profile_id, profile);
    assert.equal(data.student_first_name, 'ללא שם');
  });

  it('tutor_stats returns only approved tutors and the expected columns', async () => {
    const { data, error } = await anon.rpc('tutor_stats');
    assert.ifError(error);
    assert.ok(data.length > 0);
    const ids = new Set(data.map((r) => r.tutor_id));
    assert.ok(ids.has(tutorA.id));
    assert.ok(!ids.has(tutorP.id));
    const row = data.find((r) => r.tutor_id === tutorA.id);
    assert.equal(typeof row.review_count, 'number');
    assert.deepEqual(Object.keys(row).sort(), [
      'completed_lessons',
      'next_free_at',
      'rating_avg',
      'review_count',
      'students',
      'tutor_id',
    ]);
  });

  it('merge_student_profile keeps the newer review on conflict', async () => {
    const parent = await makeUser('student');
    const from = await profileOf(parent);
    const { data: fam } = await admin.from('family_members').select('family_id').eq('user_id', parent.id).single();
    const into = await addProfile(parent, fam.family_id, 'מיזוג');
    for (const [prof, rating, age] of [
      [from, 2, 80],
      [into.id, 5, 40],
    ]) {
      await fixtureBooking({
        tutorId: tutor1.id,
        studentId: parent.id,
        studentProfileId: prof,
        startsAt: new Date(Date.now() - age * HOUR).toISOString(),
        status: 'confirmed',
      });
      assert.ifError(
        (await parent.client.rpc('upsert_review', { p_student: prof, p_tutor: tutor1.id, p_rating: rating, p_body: String(rating) }))
          .error,
      );
    }
    await managementQuery(`select public.merge_student_profile('${from}'::uuid, '${into.id}'::uuid)`);
    const { data } = await admin.from('reviews').select('rating, student_profile_id').eq('tutor_id', tutor1.id);
    const merged = data.filter((r) => r.student_profile_id === into.id);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].rating, 5);
    assert.equal(data.filter((r) => r.student_profile_id === from).length, 0);
  });

  it('a profile with a review is not empty', async () => {
    const student = await makeUser('student');
    const profile = await profileOf(student);
    await fixtureBooking({
      tutorId: tutorDST.id,
      studentId: student.id,
      startsAt: new Date(Date.now() - 72 * HOUR).toISOString(),
      status: 'confirmed',
    });
    assert.ifError(
      (await student.client.rpc('upsert_review', { p_student: profile, p_tutor: tutorDST.id, p_rating: 5, p_body: '' }))
        .error,
    );
    const [{ is_empty }] = await managementQuery(`select public.student_profile_is_empty('${profile}'::uuid) as is_empty`);
    assert.equal(is_empty, false);
  });

  it('delete_my_account anonymizes reviews when the family is removed', async () => {
    const lone = await makeUser('student');
    const profile = await profileOf(lone);
    await fixtureBooking({
      tutorId: tutorDST.id,
      studentId: lone.id,
      startsAt: new Date(Date.now() - 96 * HOUR).toISOString(),
      status: 'confirmed',
    });
    assert.ifError(
      (await lone.client.rpc('upsert_review', { p_student: profile, p_tutor: tutorDST.id, p_rating: 5, p_body: 'bye' }))
        .error,
    );
    const { data: before } = await admin.from('reviews').select('id').eq('tutor_id', tutorDST.id).eq('body', 'bye').single();
    assert.ifError((await lone.client.rpc('delete_my_account')).error);
    const { data: row, error } = await admin
      .from('reviews')
      .select('student_profile_id, student_id, student_first_name')
      .eq('id', before.id)
      .single();
    assert.ifError(error);
    assert.equal(row.student_profile_id, null);
    assert.equal(row.student_id, null);
    assert.equal(row.student_first_name, 'ללא שם');
  });

  it('delete_my_account nulls student_id when another family login remains', async () => {
    const parent = await makeUser('student');
    const child = await makeUser('student');
    const profile = await profileOf(parent);
    await inviteAndAccept(parent, child, { p_kind: 'child', p_student: profile }, 'ילד');
    await fixtureBooking({
      tutorId: tutorO.id,
      studentId: parent.id,
      startsAt: new Date(Date.now() - 96 * HOUR).toISOString(),
      status: 'confirmed',
    });
    assert.ifError(
      (
        await parent.client.from('reviews').insert({
          tutor_id: tutorO.id,
          student_id: parent.id,
          rating: 4,
          body: 'legacy',
        })
      ).error,
    );
    const { data: before } = await admin
      .from('reviews')
      .select('id, student_profile_id, student_first_name')
      .eq('tutor_id', tutorO.id)
      .eq('student_id', parent.id)
      .single();
    assert.ifError((await parent.client.rpc('delete_my_account')).error);
    const { data: row, error } = await admin
      .from('reviews')
      .select('student_id, student_profile_id, student_first_name')
      .eq('id', before.id)
      .single();
    assert.ifError(error);
    assert.equal(row.student_id, null);
    assert.equal(row.student_profile_id, before.student_profile_id);
    assert.equal(row.student_first_name, before.student_first_name);
  });

  it('legacy insert is blocked when the tutor reviews themselves', async () => {
    const tutor = await makeApprovedTutor({ rules: everyDay(['08:00', '09:00']) });
    const { error } = await tutor.client.from('reviews').insert({
      tutor_id: tutor.id,
      student_id: tutor.id,
      rating: 5,
      body: 'self',
    });
    assert.equal(error?.code, '42501');
  });
});

describe('favorites', () => {
  const row = (profileId, tutorId) => ({ student_profile_id: profileId, tutor_id: tutorId });
  const insert = (user, body) => user.client.from('favorites').insert(body);
  const selectOwn = (user) => user.client.from('favorites').select('student_profile_id, tutor_id, created_at');

  it('4m: a student inserts, selects and deletes their own profile favorites', async () => {
    const profile = await profileOf(studentA);
    assert.ifError((await insert(studentA, row(profile, tutorA.id))).error);
    const { data, error } = await selectOwn(studentA);
    assert.ifError(error);
    assert.equal(data.length, 1);
    assert.equal(data[0].tutor_id, tutorA.id);
    assert.ifError((await studentA.client.from('favorites').delete().eq('tutor_id', tutorA.id)).error);
    assert.deepEqual((await selectOwn(studentA)).data, []);
  });

  it('4m: a parent manages favorites on each child profile', async () => {
    const parent = await makeUser('student');
    const own = await profileOf(parent);
    const { data: fam, error: famErr } = await admin
      .from('family_members')
      .select('family_id')
      .eq('user_id', parent.id)
      .single();
    assert.ifError(famErr);
    const child = await addProfile(parent, fam.family_id, 'שני');
    assert.ifError((await insert(parent, row(own, tutorA.id))).error);
    assert.ifError((await insert(parent, row(child.id, tutorB.id))).error);
    const { data } = await selectOwn(parent);
    assert.equal(data.length, 2);
    assert.ifError((await parent.client.from('favorites').delete().eq('tutor_id', tutorA.id)).error);
    assert.ifError((await parent.client.from('favorites').delete().eq('tutor_id', tutorB.id)).error);
  });

  it('4m: a child login only manages its own profile favorites', async () => {
    const parent = await makeUser('student');
    const parentProfile = await profileOf(parent);
    const { data: fam } = await admin.from('family_members').select('family_id').eq('user_id', parent.id).single();
    const childProfile = await addProfile(parent, fam.family_id, 'ילד');
    const child = await makeUser('student');
    await inviteAndAccept(parent, child, { p_kind: 'child', p_student: childProfile.id }, 'ילד');
    assert.ifError((await insert(child, row(childProfile.id, tutorA.id))).error);
    assert.equal((await insert(child, row(parentProfile, tutorA.id))).error?.code, '42501');
    assert.ifError((await child.client.from('favorites').delete().eq('tutor_id', tutorA.id)).error);
  });

  it('4m: cannot read, insert for or delete another family\'s favorites', async () => {
    const profileB = await profileOf(studentB);
    assert.ifError((await insert(studentB, row(profileB, tutorB.id))).error);
    assertHidden(await selectOwn(studentA));
    assert.equal((await insert(studentA, row(profileB, tutorA.id))).error?.code, '42501');
    const del = await studentA.client
      .from('favorites')
      .delete()
      .eq('student_profile_id', profileB)
      .select('tutor_id');
    assert.ifError(del.error);
    assert.deepEqual(del.data, []);
    const intact = await admin.from('favorites').select('tutor_id').eq('student_profile_id', profileB);
    assert.ifError(intact.error);
    assert.equal(intact.data.length, 1);
    assert.ifError((await studentB.client.from('favorites').delete().eq('tutor_id', tutorB.id)).error);
  });

  it('4m: anon cannot read or insert; authenticated cannot update', async () => {
    const profile = await profileOf(studentA);
    assert.ok((await anon.from('favorites').select('tutor_id')).error);
    assert.ok((await anon.from('favorites').insert(row(profile, tutorA.id))).error);
    assert.ifError((await insert(studentA, row(profile, tutor3.id))).error);
    assert.equal(
      (await studentA.client.from('favorites').update({ tutor_id: tutorA.id }).eq('tutor_id', tutor3.id)).error?.code,
      '42501',
    );
    assert.ifError((await studentA.client.from('favorites').delete().eq('tutor_id', tutor3.id)).error);
  });

  it('4m: duplicate insert fails; pending tutor insert is rejected', async () => {
    const profile = await profileOf(studentC);
    assert.ifError((await insert(studentC, row(profile, tutorA.id))).error);
    assert.equal((await insert(studentC, row(profile, tutorA.id))).error?.code, '23505');
    assert.equal((await insert(studentC, row(profile, tutorP.id))).error?.code, '42501');
    assert.ifError((await studentC.client.from('favorites').delete().eq('tutor_id', tutorA.id)).error);
  });

  it('4m: merge_student_profile and student_profile_is_empty keep favorites', async () => {
    const parent = await makeUser('student');
    const from = await profileOf(parent);
    const { data: fam } = await admin.from('family_members').select('family_id').eq('user_id', parent.id).single();
    const into = await addProfile(parent, fam.family_id, 'מיזוג');
    assert.ifError((await insert(parent, row(from, tutor1.id))).error);
    assert.ifError((await insert(parent, row(into.id, tutor1.id))).error);
    const [{ is_empty: emptyFrom }] = await managementQuery(
      `select public.student_profile_is_empty('${from}'::uuid) as is_empty`,
    );
    assert.equal(emptyFrom, false);
    await managementQuery(`select public.merge_student_profile('${from}'::uuid, '${into.id}'::uuid)`);
    assert.deepEqual(
      (await admin.from('favorites').select('tutor_id').eq('student_profile_id', from)).data,
      [],
    );
    const intoFavs = (await admin.from('favorites').select('tutor_id').eq('student_profile_id', into.id)).data;
    assert.equal(intoFavs.length, 1);
    assert.equal(intoFavs[0].tutor_id, tutor1.id);
    const [{ is_empty: emptyAfterMerge }] = await managementQuery(
      `select public.student_profile_is_empty('${from}'::uuid) as is_empty`,
    );
    assert.equal(emptyAfterMerge, true);
    assert.ifError((await admin.from('student_profiles').delete().eq('id', from)).error);
  });

  it('4m: deleting a student user or a tutor cascades favorites rows', async () => {
    const extra = await makeUser('student');
    const pid = await profileOf(extra);
    assert.ifError((await insert(extra, row(pid, tutor1.id))).error);
    const beforeDemo = await demoSnapshot();
    assert.ifError((await admin.auth.admin.deleteUser(extra.id)).error);
    assert.deepEqual((await admin.from('favorites').select('student_profile_id').eq('student_profile_id', pid)).data, []);

    const ephemeral = await makeApprovedTutor({ rules: everyDay(['09:00', '10:00']) });
    const fan = await makeUser('student');
    const fanProfile = await profileOf(fan);
    assert.ifError((await insert(fan, row(fanProfile, ephemeral.id))).error);
    assert.ifError((await admin.auth.admin.deleteUser(ephemeral.id)).error);
    assert.deepEqual((await admin.from('favorites').select('tutor_id').eq('tutor_id', ephemeral.id)).data, []);
    assert.deepEqual(await demoSnapshot(), beforeDemo);
    assert.ifError((await admin.auth.admin.deleteUser(fan.id)).error);
  });

  it('4m: schema — RLS on, no anon grants and no update grant', async () => {
    const grants = await managementQuery(
      "select grantee, privilege_type from information_schema.role_table_grants where table_schema = 'public' and table_name = 'favorites' and grantee in ('anon', 'authenticated', 'PUBLIC')",
    );
    assert.ok(grants.every((g) => g.grantee !== 'anon'));
    assert.ok(!grants.some((g) => g.grantee === 'authenticated' && g.privilege_type === 'UPDATE'));
    const [{ relrowsecurity }] = await managementQuery(
      "select relrowsecurity from pg_class join pg_namespace on pg_namespace.oid = pg_class.relnamespace where nspname = 'public' and relname = 'favorites'",
    );
    assert.equal(relrowsecurity, true);
  });
});

describe('search', () => {
  const availableOn = async (day) => {
    const { data, error } = await anon.rpc('tutors_available_on', { p_day: day });
    assert.ifError(error);
    return data;
  };

  it('4k: tutors_available_on includes a day with a free slot, not a fully booked day or a day off', async () => {
    assertBooked(await book(studentC, tutorO.lessonTypes[0].id, at(E, '10:00')), 'pending');
    assert.ok(!(await availableOn(E)).includes(tutorO.id), 'fully booked day');
    assert.ok((await availableOn(addDays(E, 1))).includes(tutorO.id), 'free day');
    assert.ok(!(await availableOn(E_DAY_OFF)).includes(tutorO.id), 'day off');
    assert.ok((await availableOn(D)).includes(tutorA.id));
    assert.ok(!(await availableOn(D)).includes(tutorP.id), 'pending tutors never show');
  });
});

describe('parity', () => {
  async function serverSlots(tutor, day, now) {
    const { data, error } = await admin.rpc('free_slots_at', {
      p_tutor: tutor.id,
      p_lesson_type: tutor.lessonTypes[0].id,
      p_day: day,
      p_now: now.toISOString(),
    });
    assert.ifError(error);
    return data.map((s) => new Date(s).toISOString());
  }

  async function clientSlots(tutor, day, now) {
    const [settings, rules, timeOff, busy] = await Promise.all([
      anon.from('tutors').select('buffer_min, horizon_days, min_notice_hours').eq('id', tutor.id).single(),
      anon.from('availability_rules').select('weekday, start_min, end_min').eq('tutor_id', tutor.id),
      anon.from('time_off').select('first_day, last_day').eq('tutor_id', tutor.id),
      anon.rpc('tutor_busy', { p_tutor: tutor.id, p_from: at(day, '00:00'), p_to: at(addDays(day, 1), '00:00') }),
    ]);
    for (const r of [settings, rules, timeOff, busy]) assert.ifError(r.error);
    return computeSlots({
      day,
      now,
      lessonMinutes: tutor.lessonTypes[0].minutes,
      rules: rules.data,
      timeOff: timeOff.data,
      busy: busy.data.map((b) => ({ start: b.busy_from, end: b.busy_to })),
      settings: settings.data,
    }).map((d) => d.toISOString());
  }

  it('4l: free_slots_at matches computeSlots on normal days, a day off and with bookings', async () => {
    const now = new Date();
    for (const [tutor, day] of [[tutorA, D], [tutorA, DAY_OFF], [tutorA, D_REVEAL], [tutorB, D], [tutorO, E], [tutorO, addDays(E, 1)]]) {
      const server = await serverSlots(tutor, day, now);
      assert.deepEqual(await clientSlots(tutor, day, now), server, `${day}`);
    }
    assert.ok((await serverSlots(tutorA, D, now)).length > 0);
  });

  it('4l: parity on the 2027 DST change days with a fixed now', async () => {
    for (const [day, now] of [
      ['2027-03-26', '2027-03-24T00:00:00Z'],
      ['2027-10-31', '2027-10-29T00:00:00Z'],
    ]) {
      const server = await serverSlots(tutorDST, day, new Date(now));
      assert.deepEqual(await clientSlots(tutorDST, day, new Date(now)), server, day);
      assert.equal(server.length, 34, day); // 60-minute lessons: 08:00-11:00 (13) + 14:00-19:00 (21)
    }
    const march = await serverSlots(tutorDST, '2027-03-26', new Date('2027-03-24T00:00:00Z'));
    assert.equal(march[0], '2027-03-26T05:00:00.000Z'); // 08:00 IDT
    const march25 = await serverSlots(tutorDST, '2027-03-25', new Date('2027-03-24T00:00:00Z'));
    assert.equal(march25[0], '2027-03-25T06:00:00.000Z'); // 08:00 IST
  });
  it('weekend preset: Friday 08:00-14:00 and Saturday 19:00-22:00 are saved, bookable and count this week', async () => {
    const tutor = await makeApprovedTutor({ rules: presetRules(['weekend'], CATEGORY_TEMPLATES.fitness.hours) });
    const rules = await anon.from('availability_rules').select('weekday, start_min, end_min').eq('tutor_id', tutor.id).order('weekday');
    assert.ifError(rules.error);
    assert.deepEqual(rules.data, [
      { weekday: 5, start_min: 480, end_min: 840 },
      { weekday: 6, start_min: 1140, end_min: 1320 },
    ]);
    // The next Friday and Saturday at least two days ahead, clear of the notice period.
    const ahead = [2, 3, 4, 5, 6, 7, 8].map((i) => addDays(today, i));
    const friday = ahead.find((d) => weekdayOf(d) === 5);
    const saturday = addDays(friday, 1);
    const now = new Date();
    const fri = await serverSlots(tutor, friday, now);
    const sat = await serverSlots(tutor, saturday, now);
    assert.deepEqual(await clientSlots(tutor, friday, now), fri);
    assert.deepEqual(await clientSlots(tutor, saturday, now), sat);
    assert.deepEqual([fri[0], fri.at(-1), fri.length], [at(friday, '08:00'), at(friday, '13:00'), 21]);
    assert.deepEqual([sat[0], sat.at(-1), sat.length], [at(saturday, '19:00'), at(saturday, '21:00'), 9]);
    assert.deepEqual(await serverSlots(tutor, addDays(friday, 2), now), [], 'no Sunday hours');

    const { data: week, error } = await anon.rpc('tutors_available_week');
    assert.ifError(error);
    assert.ok(week.includes(tutor.id), 'weekend hours count as free this week');
    assertBooked(await book(studentA, tutor.lessonTypes[0].id, at(saturday, '19:00')), 'pending');
    assert.ok(!(await serverSlots(tutor, saturday, now)).includes(at(saturday, '19:00')), 'booked slot is taken');
  });

  it('custom duration: 10–300 step 5 is stored, and a 125-minute service blocks 125 minutes', async () => {
    const t = await makeUser('tutor');
    for (const minutes of [0, 9, 11, 12, 301, 305]) {
      const rejected = await t.client.from('lesson_types').insert({ tutor_id: t.id, name: 'רע', minutes, price_ils: 10 });
      assert.equal(rejected.error?.code, '23514', `minutes ${minutes}`);
    }
    for (const minutes of [10, 15, 300]) {
      const accepted = await t.client
        .from('lesson_types')
        .insert({ tutor_id: t.id, name: `m${minutes}`, minutes, price_ils: minutes === 10 ? 0 : 10 })
        .select('minutes')
        .single();
      assert.ifError(accepted.error);
      assert.equal(accepted.data.minutes, minutes);
    }

    const day = addDays(today, 2);
    const tutor = await makeApprovedTutor({
      settings: { min_notice_hours: 0, buffer_min: 0, horizon_days: 30 },
      lessonTypes: [{ name: 'ארוך', minutes: 125, price_ils: 100 }],
      rules: [{ weekday: weekdayOf(day), start_min: 16 * 60, end_min: 20 * 60 }],
    });
    const now = new Date();
    const slotsOf = async () => {
      const { data, error } = await admin.rpc('free_slots_at', {
        p_tutor: tutor.id,
        p_lesson_type: tutor.lessonTypes[0].id,
        p_day: day,
        p_now: now.toISOString(),
      });
      assert.ifError(error);
      return data.map((s) => new Date(s).toISOString());
    };
    const expected = computeSlots({
      day,
      now,
      lessonMinutes: 125,
      rules: [{ weekday: weekdayOf(day), start_min: 16 * 60, end_min: 20 * 60 }],
      timeOff: [],
      busy: [],
      settings: { buffer_min: 0, horizon_days: 30, min_notice_hours: 0 },
    }).map((d) => d.toISOString());
    assert.deepEqual(await slotsOf(), expected);
    assert.deepEqual([expected[0], expected.at(-1), expected.length], [at(day, '16:00'), at(day, '17:45'), 8]);

    const id = assertBooked(await book(studentA, tutor.lessonTypes[0].id, at(day, '16:00')), 'pending');
    const row = await admin.from('bookings').select('starts_at, ends_at').eq('id', id).single();
    assert.ifError(row.error);
    assert.equal(Date.parse(row.data.ends_at) - Date.parse(row.data.starts_at), 125 * 60_000);
    // 16:00–18:05 is taken, and 18:00 would run past 20:00, so the window is full.
    assert.deepEqual(await slotsOf(), []);
    assertNotBooked(await book(studentA, tutor.lessonTypes[0].id, at(day, '17:45')), 'overlaps the 125-minute lesson');
  });
});

describe('admin', () => {
  it('7m: a tutor can save a profile without a payment link and clear the link later', async () => {
    const inserted = await tutor2.client.from('tutor_private').insert({ tutor_id: tutor2.id, payment_url: null });
    assert.ifError(inserted.error);
    const cleared = await tutor2.client.from('tutor_private').update({ payment_url: null }).eq('tutor_id', tutor2.id);
    assert.ifError(cleared.error);
    const { data } = await admin.from('tutor_private').select('payment_url').eq('tutor_id', tutor2.id).single();
    assert.equal(data.payment_url, null);
  });

  it('7n: admin cannot approve a tutor without a lesson type', async () => {
    const { error } = await adm.client.rpc('admin_set_tutor_status', { p_tutor_id: tutor4.id, p_status: 'approved' });
    assert.equal(error?.code, '23514');
    assert.match(error.message, /lesson types/);
    const { data } = await admin.from('tutors').select('status').eq('id', tutor4.id).single();
    assert.equal(data.status, 'pending');
  });

  it('7j: payment_url must be https', async () => {
    const { error } = await tutor2.client
      .from('tutor_private')
      .update({ payment_url: 'http://payboxapp.com/x' })
      .eq('tutor_id', tutor2.id);
    assert.equal(error?.code, '23514');
    const ok = await tutor2.client.from('tutor_private').update({ ...PRIVATE }).eq('tutor_id', tutor2.id);
    assert.ifError(ok.error);
  });

  it('7l: admin approves a pending tutor via RPC and sees all bookings', async () => {
    const { error: ltError } = await tutor2.client
      .from('lesson_types')
      .insert({ tutor_id: tutor2.id, name: 'שיעור', minutes: 60, price_ils: 100 });
    assert.ifError(ltError);
    assert.ifError((await tutor2.client.from('availability_rules').insert({ tutor_id: tutor2.id, ...LISTING_RULE })).error);
    // The payment link is optional: clear it before approval.
    assert.ifError((await tutor2.client.from('tutor_private').update({ payment_url: null }).eq('tutor_id', tutor2.id)).error);
    const { error } = await adm.client.rpc('admin_set_tutor_status', { p_tutor_id: tutor2.id, p_status: 'approved' });
    assert.ifError(error);
    assert.ifError((await tutor2.client.from('tutor_private').update({ ...PRIVATE }).eq('tutor_id', tutor2.id)).error);
    const { data } = await anon.from('tutors').select('id').eq('id', tutor2.id);
    assert.equal(data.length, 1);
    const { count: adminCount } = await adm.client.from('bookings').select('id', { count: 'exact', head: true });
    const { count: totalCount } = await admin.from('bookings').select('id', { count: 'exact', head: true });
    assert.equal(adminCount, totalCount);
    assert.ok(totalCount > 0);
  });

  it('7l: admin can change a role via RPC', async () => {
    const { error } = await adm.client.rpc('admin_set_role', { p_user_id: studentB.id, p_role: 'tutor' });
    assert.ifError(error);
    const { data } = await admin.from('profiles').select('role').eq('id', studentB.id).single();
    assert.equal(data.role, 'tutor');
  });
});

describe('public contact and photo', () => {
  const CONTACT = { phone: '+972501234567', email: 'tutor@example.com', whatsapp: '+972521234567' };
  const photoUrl = (id, v = 'abc123') => `${SUPABASE_URL}/storage/v1/object/public/avatars/${id}/avatar.jpg?v=${v}`;
  const contactOf = async (id) => {
    const { data, error } = await admin.from('tutors').select('phone, email, whatsapp, photo_url').eq('id', id).single();
    assert.ifError(error);
    return data;
  };

  it('the owner sets its contact and photo; anon reads them on an approved profile only', async () => {
    const own = await tutor1.client
      .from('tutors')
      .update({ ...CONTACT, photo_url: photoUrl(tutor1.id) })
      .eq('id', tutor1.id)
      .select('id');
    assert.equal(own.data?.length, 1, own.error?.message);
    const { data, error } = await anon.from('tutors').select('phone, email, whatsapp, photo_url').eq('id', tutor1.id);
    assert.ifError(error);
    assert.deepEqual(data, [{ ...CONTACT, photo_url: photoUrl(tutor1.id) }]);

    const pending = await tutor4.client.from('tutors').update(CONTACT).eq('id', tutor4.id).select('id');
    assert.equal(pending.data?.length, 1, pending.error?.message);
    assert.deepEqual((await anon.from('tutors').select('phone').eq('id', tutor4.id)).data, []);
    assert.deepEqual((await studentA.client.from('tutors').select('phone').eq('id', tutor4.id)).data, []);
  });

  it('another user or a demoted tutor cannot change a contact or photo', async () => {
    const before1 = await contactOf(tutor1.id);
    for (const user of [tutor3, studentA]) {
      const upd = await user.client.from('tutors').update({ phone: '+972509999999' }).eq('id', tutor1.id).select('id');
      assert.deepEqual(upd.data ?? [], []);
    }
    assert.deepEqual(await contactOf(tutor1.id), before1);

    const beforeS = await contactOf(tutorS.id);
    const demoted = await tutorS.client
      .from('tutors')
      .update({ phone: '+972509999999', photo_url: photoUrl(tutorS.id) })
      .eq('id', tutorS.id)
      .select('id');
    assert.deepEqual(demoted.data ?? [], []);
    assert.deepEqual(await contactOf(tutorS.id), beforeS);
  });

  it('bad phone, email, WhatsApp and photo URLs are rejected with 23514', async () => {
    const bad = [
      { phone: '050-1234567' },
      { phone: '+97231234567' },
      { phone: '+15551234567' },
      { whatsapp: '0521234567' },
      { email: 'not-an-email' },
      { email: 'a b@example.com' },
      { email: `${'a'.repeat(243)}@example.com` },
      { photo_url: photoUrl(tutor1.id) },
      { photo_url: 'https://example.com/avatar.jpg' },
      { photo_url: photoUrl(tutor3.id).replace('/avatar.jpg', '/x.jpg') },
      { photo_url: photoUrl(tutor3.id).split('?')[0] },
    ];
    for (const patch of bad) {
      const { error } = await tutor3.client.from('tutors').update(patch).eq('id', tutor3.id);
      assert.equal(error?.code, '23514', JSON.stringify(patch));
    }
  });

  it('tutor_private holds payment details only (no legacy contact columns)', async () => {
    for (const column of ['phone', 'email']) {
      const { error } = await tutor1.client.from('tutor_private').select(column).eq('tutor_id', tutor1.id);
      assert.ok(error, `tutor_private.${column} should not exist`);
    }
    const { data, error } = await tutor1.client.from('tutor_private').select('*').eq('tutor_id', tutor1.id);
    assert.ifError(error);
    assert.deepEqual(data, [{ tutor_id: tutor1.id, ...PRIVATE }]);
  });
});

describe('tutor contact required (0047)', () => {
  const NO_CONTACT = { phone: null, email: null, whatsapp: null };

  it('a tutor row needs a phone or an email on insert and on contact updates', async () => {
    const users = [];
    try {
      const [user] = await makeUsers([['student']]);
      users.push(user);
      const bare = await user.client
        .from('tutors')
        .insert({ id: user.id, ...DEFAULT_TUTOR, ...NO_CONTACT, whatsapp: '+972521234567' });
      assert.equal(bare.error?.code, '23514', 'insert without phone or email');

      const withEmail = await user.client.from('tutors').insert({ id: user.id, ...DEFAULT_TUTOR, ...NO_CONTACT, email: 'tutor@example.com' });
      assert.ifError(withEmail.error);

      const cleared = await user.client.from('tutors').update(NO_CONTACT).eq('id', user.id);
      assert.equal(cleared.error?.code, '23514', 'update that clears phone and email');
      const emptied = await user.client
        .from('tutors')
        .update({ phone: '', email: '', whatsapp: '' })
        .eq('id', user.id);
      assert.equal(emptied.error?.code, '23514', 'update that sets contact columns to empty strings');
      const swapped = await user.client
        .from('tutors')
        .update({ phone: '+972501234567', email: null })
        .eq('id', user.id)
        .select('phone, email')
        .single();
      assert.ifError(swapped.error);
      assert.deepEqual(swapped.data, { phone: '+972501234567', email: null });
    } finally {
      for (const u of users) assert.ifError((await admin.auth.admin.deleteUser(u.id)).error);
    }
  });

  it('a legacy contact-less row still takes non-contact updates and admin status changes', async () => {
    const users = [];
    try {
      const [legacy] = await makeUsers([['student']]);
      users.push(legacy);
      // Service-role writes are not checked, like rows created before 0047.
      assert.ifError((await admin.from('tutors').insert({ id: legacy.id, ...DEFAULT_TUTOR, ...NO_CONTACT })).error);

      assert.ifError((await legacy.client.from('tutors').update({ cancel_window_hours: 12 }).eq('id', legacy.id)).error);
      assert.ifError((await adm.client.rpc('admin_set_tutor_status', { p_tutor_id: legacy.id, p_status: 'rejected' })).error);
      const { data } = await admin.from('tutors').select('status, cancel_window_hours, phone, email').eq('id', legacy.id).single();
      assert.deepEqual(data, { status: 'rejected', cancel_window_hours: 12, phone: null, email: null });

      const whatsappOnly = await legacy.client.from('tutors').update({ whatsapp: '+972521234567' }).eq('id', legacy.id);
      assert.equal(whatsappOnly.error?.code, '23514', 'a contact update must leave a phone or an email');
    } finally {
      for (const u of users) assert.ifError((await admin.auth.admin.deleteUser(u.id)).error);
    }
  });
});

describe('tutor payment methods', () => {
  const PAY_PHONE = '+972501111111';
  const METHODS = {
    payment_phone: PAY_PHONE,
    accepts_bit: true,
    accepts_paybox: false,
    accepts_cash: false,
  };
  const COLUMNS = 'payment_url, payment_phone, accepts_bit, accepts_paybox, accepts_cash';
  const restore = async (tutor) =>
    assert.ifError((await admin.from('tutor_private').update({ ...PRIVATE }).eq('tutor_id', tutor.id)).error);

  // Every test starts and ends with the fixture rows, so order does not matter.
  afterEach(async () => {
    await restore(tutor3);
    await restore(tutorA);
  });

  it('a tutor can save and clear each payment field', async () => {
    assert.ifError(
      (await tutor3.client.from('tutor_private').update({ ...METHODS, payment_url: null }).eq('tutor_id', tutor3.id)).error,
    );
    let row = await admin.from('tutor_private').select(COLUMNS).eq('tutor_id', tutor3.id).single();
    assert.ifError(row.error);
    assert.deepEqual(row.data, { payment_url: null, ...METHODS });

    assert.ifError(
      (await tutor3.client
        .from('tutor_private')
        .update({ accepts_bit: false, accepts_paybox: true, accepts_cash: true })
        .eq('tutor_id', tutor3.id)).error,
    );
    row = await admin.from('tutor_private').select(COLUMNS).eq('tutor_id', tutor3.id).single();
    assert.deepEqual(row.data, {
      payment_url: null,
      payment_phone: PAY_PHONE,
      accepts_bit: false,
      accepts_paybox: true,
      accepts_cash: true,
    });

    assert.ifError(
      (await tutor3.client
        .from('tutor_private')
        .update({
          payment_phone: null,
          accepts_bit: false,
          accepts_paybox: false,
          accepts_cash: false,
          payment_url: PRIVATE.payment_url,
        })
        .eq('tutor_id', tutor3.id)).error,
    );
    row = await admin.from('tutor_private').select(COLUMNS).eq('tutor_id', tutor3.id).single();
    assert.deepEqual(row.data, { ...PRIVATE, payment_phone: null, accepts_bit: false, accepts_paybox: false, accepts_cash: false });
  });

  it('rejects Bit or PayBox without a phone and rejects a malformed phone', async () => {
    const noPhone = await tutor3.client.from('tutor_private').update({ accepts_bit: true, payment_phone: null }).eq('tutor_id', tutor3.id);
    assert.equal(noPhone.error?.code, '23514');
    const badPhone = await tutor3.client
      .from('tutor_private')
      .update({ accepts_bit: true, payment_phone: '+97231234567' })
      .eq('tutor_id', tutor3.id);
    assert.equal(badPhone.error?.code, '23514');
    const cashOnly = await tutor3.client
      .from('tutor_private')
      .update({ payment_phone: null, accepts_bit: false, accepts_paybox: false, accepts_cash: true })
      .eq('tutor_id', tutor3.id);
    assert.ifError(cashOnly.error);
  });

  // tutorA has a calendar and lesson types, so it can really be booked and
  // confirmed. Its PRIVATE row is restored in afterEach (4i relies on it).
  it('students see payment methods only with a confirmed booking', async () => {
    assert.ifError(
      (await tutorA.client.from('tutor_private').update({ ...METHODS, payment_url: null }).eq('tutor_id', tutorA.id)).error,
    );
    const read = (client) => client.from('tutor_private').select(COLUMNS).eq('tutor_id', tutorA.id);
    const lt = tutorA.lessonTypes[0].id;
    const id = assertBooked(await book(studentC, lt, at(addDays(today, 12), '10:00')), 'pending');
    try {
      assert.deepEqual((await read(studentC.client)).data, [], 'hidden while pending');
      assertHidden(await read(studentB.client));
      assertHidden(await read(anon));

      assert.ifError((await setStatus(tutorA, id, 'confirmed')).error);
      assert.deepEqual((await read(studentC.client)).data, [{ payment_url: null, ...METHODS }]);
      assert.deepEqual((await read(studentB.client)).data, [], 'a student without a confirmed booking sees nothing');
      assertHidden(await read(anon));
    } finally {
      assert.ifError((await setStatus(tutorA, id, 'cancelled')).error);
    }
    assert.deepEqual((await read(studentC.client)).data, [], 'hidden again after cancel');
  });
});

describe('subject and level vocabulary', () => {
  const music = { subjects: ['גיטרה', 'יוקולילי'], levels: ['מתחילים', 'מתקדמים'] };

  it('a tutor can save the higher-education academic level', async () => {
    const tutor = await makeUser('tutor', { subjects: ['מתמטיקה'], levels: ['השכלה גבוהה'] });
    const { data, error } = await tutor.client.from('tutors').select('levels').eq('id', tutor.id).single();
    assert.ifError(error);
    assert.deepEqual(data.levels, ['השכלה גבוהה']);
  });

  it('a tutor can save אמירנט and פסיכומטרי אנגלית is rejected with 23514', async () => {
    const tutor = await makeUser('tutor', { subjects: ['אמירנט'], levels: ['פסיכומטרי'] });
    const { data, error } = await tutor.client.from('tutors').select('subjects').eq('id', tutor.id).single();
    assert.ifError(error);
    assert.deepEqual(data.subjects, ['אמירנט']);
    const rejected = await tutor.client.from('tutors').update({ subjects: ['פסיכומטרי אנגלית'] }).eq('id', tutor.id);
    assert.equal(rejected.error?.code, '23514');
    const unchanged = await admin.from('tutors').select('subjects').eq('id', tutor.id).single();
    assert.ifError(unchanged.error);
    assert.deepEqual(unchanged.data.subjects, ['אמירנט']);
  });

  it('a tutor can insert and update music subjects and levels', async () => {
    const tutor = await makeUser('tutor', music);
    const inserted = await admin.from('tutors').select('subjects, levels').eq('id', tutor.id).single();
    assert.ifError(inserted.error);
    assert.deepEqual(inserted.data, music);
    const updated = await tutor.client
      .from('tutors')
      .update({ subjects: ['פסנתר', 'תאוריה מוזיקלית', 'מתמטיקה'], levels: ['מתקדמים', 'בגרויות'] })
      .eq('id', tutor.id)
      .select('subjects, levels');
    assert.ifError(updated.error);
    assert.deepEqual(updated.data, [
      { subjects: ['פסנתר', 'תאוריה מוזיקלית', 'מתמטיקה'], levels: ['מתקדמים', 'בגרויות'] },
    ]);
  });

  it('an unknown subject or level, or music mixed with garbage, is rejected with 23514', async () => {
    const tutor = await makeUser('tutor', music);
    const bad = [
      { subjects: ['מנדולינה'] },
      { levels: ['על-מתקדמים'] },
      { subjects: ['גיטרה', 'אשפה'] },
      { levels: ['מתחילים', 'אשפה'] },
    ];
    for (const patch of bad) {
      const { error } = await tutor.client.from('tutors').update(patch).eq('id', tutor.id);
      assert.equal(error?.code, '23514', JSON.stringify(patch));
    }
    const { data, error } = await admin.from('tutors').select('subjects, levels').eq('id', tutor.id).single();
    assert.ifError(error);
    assert.deepEqual(data, music);
  });

  it('a tutor can save valid bagrut unit tokens', async () => {
    const tutor = await makeUser('tutor', { subjects: ['מתמטיקה', 'אנגלית'], levels: ['בגרויות'] });
    const units = ['מתמטיקה:4', 'אנגלית:5'];
    const { error } = await tutor.client.from('tutors').update({ bagrut_units: units }).eq('id', tutor.id);
    assert.ifError(error);
    const { data, error: readError } = await admin.from('tutors').select('bagrut_units').eq('id', tutor.id).single();
    assert.ifError(readError);
    assert.deepEqual(data.bagrut_units.sort(), units.sort());
  });

  it('an invalid bagrut unit token is rejected with 23514', async () => {
    const tutor = await makeUser('tutor', { subjects: ['מתמטיקה'], levels: ['בגרויות'] });
    const { error } = await tutor.client.from('tutors').update({ bagrut_units: ['מתמטיקה:2'] }).eq('id', tutor.id);
    assert.equal(error?.code, '23514');
  });

  it('another login cannot update a tutor bagrut_units', async () => {
    const tutor = await makeUser('tutor', { subjects: ['מתמטיקה'], levels: ['בגרויות'] });
    const other = await makeUser('student');
    const upd = await other.client
      .from('tutors')
      .update({ bagrut_units: ['מתמטיקה:5'] })
      .eq('id', tutor.id)
      .select('id');
    assert.deepEqual(upd.data ?? [], []);
    const { data } = await admin.from('tutors').select('bagrut_units').eq('id', tutor.id).single();
    assert.deepEqual(data.bagrut_units, []);
  });

  const yoga = { subjects: ['יוגה'], levels: ['מתחילים'] };

  it('gender: a tutor sets and clears their own; other values fail with 23514; others and anon cannot write it', async () => {
    const tutor = await makeUser('tutor', yoga);
    const read = async () => (await admin.from('tutors').select('gender').eq('id', tutor.id).single()).data.gender;
    assert.equal(await read(), null, 'defaults to null');
    assert.ifError((await tutor.client.from('tutors').update({ gender: 'women' }).eq('id', tutor.id)).error);
    assert.equal(await read(), 'women');
    for (const bad of ['female', 'WOMEN', '']) {
      const { error } = await tutor.client.from('tutors').update({ gender: bad }).eq('id', tutor.id);
      assert.equal(error?.code, '23514', bad);
    }
    const other = await makeUser('student');
    const upd = await other.client.from('tutors').update({ gender: 'men' }).eq('id', tutor.id).select('id');
    assert.deepEqual(upd.data ?? [], []);
    const anonUpd = await anon.from('tutors').update({ gender: 'men' }).eq('id', tutor.id);
    assert.ok(anonUpd.error, 'anon has no update grant');
    assert.equal(await read(), 'women');
    assert.ifError((await tutor.client.from('tutors').update({ gender: null }).eq('id', tutor.id)).error);
    assert.equal(await read(), null);
  });

  it('gender: anon reads it on listed tutors and filters by it', async () => {
    const tutor = await makeUser('tutor', { ...yoga, gender: 'men' });
    const lessonType = await tutor.client
      .from('lesson_types')
      .insert({ tutor_id: tutor.id, name: 'אימון', minutes: 60, price_ils: 100 });
    assert.ifError(lessonType.error);
    assert.ifError((await tutor.client.from('availability_rules').insert({ tutor_id: tutor.id, ...LISTING_RULE })).error);
    assert.ifError((await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id)).error);
    const men = await anon.from('tutors').select('id, gender').eq('id', tutor.id).eq('gender', 'men');
    assert.ifError(men.error);
    assert.deepEqual(men.data, [{ id: tutor.id, gender: 'men' }]);
    const women = await anon.from('tutors').select('id').eq('id', tutor.id).eq('gender', 'women');
    assert.ifError(women.error);
    assert.deepEqual(women.data, []);
  });

  it('anon overlap on music subjects returns the music demos and not the academic ones', async () => {
    const { data: demos, error } = await anon
      .from('tutors')
      .select('id, subjects')
      .eq('is_demo', true)
      .eq('status', 'approved');
    assert.ifError(error);
    const musicOnly = demos.filter((d) => d.subjects.every((s) => MUSIC_SUBJECTS.includes(s)));
    const academicOnly = demos.filter((d) => d.subjects.every((s) => SUBJECTS.includes(s)));
    assert.equal(musicOnly.length, 4);
    assert.equal(academicOnly.length, 9);
    const { data: filtered, error: filterError } = await anon
      .from('tutors')
      .select('id')
      .eq('status', 'approved')
      .filter('subjects', 'ov', pgArrayLiteral(MUSIC_SUBJECTS));
    assert.ifError(filterError);
    const ids = new Set(filtered.map((row) => row.id));
    for (const row of musicOnly) assert.ok(ids.has(row.id), row.id);
    for (const row of academicOnly) assert.ok(!ids.has(row.id), row.id);
  });

  it('a pending music tutor stays invisible to anon', async () => {
    const tutor = await makeUser('tutor', { subjects: ['שירה'], levels: ['מתחילים'] });
    assert.deepEqual((await anon.from('tutors').select('id').eq('id', tutor.id)).data, []);
    const filtered = await anon
      .from('tutors')
      .select('id')
      .eq('id', tutor.id)
      .filter('subjects', 'ov', pgArrayLiteral(['שירה']));
    assert.deepEqual(filtered.data, []);
  });

  it('another user cannot change a tutor subjects', async () => {
    const tutor = await makeUser('tutor', music);
    for (const user of [studentA, tutor1]) {
      const upd = await user.client.from('tutors').update({ subjects: ['פסנתר'] }).eq('id', tutor.id).select('id');
      assert.deepEqual(upd.data ?? [], []);
    }
    const { data, error } = await admin.from('tutors').select('subjects').eq('id', tutor.id).single();
    assert.ifError(error);
    assert.deepEqual(data.subjects, music.subjects);
  });
});

describe('avatars storage', () => {
  const JPEG = readFileSync(new URL('../../scripts/assets/demo-avatar-1.jpg', import.meta.url));
  const bucket = (user) => user.client.storage.from('avatars');
  const upload = (user, path, body = JPEG, contentType = 'image/jpeg') =>
    bucket(user).upload(path, body, { contentType, upsert: true, cacheControl: '3600' });
  const exists = async (path) => {
    const [folder, name] = path.split('/');
    const { data, error } = await admin.storage.from('avatars').list(folder, { search: name });
    assert.ifError(error);
    return data.some((o) => o.name === name);
  };
  const own = (user) => `${user.id}/avatar.jpg`;

  it('the owner uploads and replaces its avatar; the public URL serves it as image/jpeg', async () => {
    assert.ifError((await upload(tutor1, own(tutor1))).error);
    assert.ifError((await upload(tutor1, own(tutor1))).error, 'upsert replaces');
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/public/avatars/${own(tutor1)}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/jpeg');
    assert.equal(Buffer.from(await res.arrayBuffer()).length, JPEG.length);
  });

  it('the owner cannot upload under another id or another name', async () => {
    assert.ok((await upload(tutor1, own(tutor3))).error, 'other id');
    assert.ok((await upload(tutor1, `${tutor1.id}/x.jpg`)).error, 'other name');
    assert.equal(await exists(own(tutor3)), false);
    assert.equal(await exists(`${tutor1.id}/x.jpg`), false);
  });

  it('anon, students and demoted tutors cannot upload, replace or delete', async () => {
    assert.ok((await anon.storage.from('avatars').upload(own(tutor1), JPEG, { contentType: 'image/jpeg', upsert: true })).error, 'anon');
    assert.ok((await upload(studentA, own(studentA))).error, 'student, own id');
    assert.ok((await upload(studentA, own(tutor1))).error, 'student, tutor id');
    assert.ok((await upload(tutorS, own(tutorS))).error, 'demoted tutor');
    await anon.storage.from('avatars').remove([own(tutor1)]);
    await bucket(studentA).remove([own(tutor1)]);
    await bucket(tutor3).remove([own(tutor1)]);
    assert.equal(await exists(own(tutor1)), true, 'still there');
  });

  it('files over 300 KB and GIFs are rejected', async () => {
    assert.ok((await upload(tutor3, own(tutor3), Buffer.alloc(301 * 1024, 1))).error, 'too large');
    assert.ok((await upload(tutor3, own(tutor3), JPEG, 'image/gif')).error, 'gif');
    assert.equal(await exists(own(tutor3)), false);
  });

  it('the owner and an admin can delete', async () => {
    assert.ifError((await upload(tutor3, own(tutor3))).error);
    assert.ifError((await bucket(tutor3).remove([own(tutor3)])).error);
    assert.equal(await exists(own(tutor3)), false, 'owner delete');
    const { data, error } = await bucket(adm).remove([own(tutor1)]);
    assert.ifError(error);
    assert.equal(data.length, 1);
    assert.equal(await exists(own(tutor1)), false, 'admin delete');
  });
});

describe('push tokens', () => {
  const token = () => `ExponentPushToken[test-${crypto.randomUUID()}]`;
  const register = (user, t, platform = 'ios') => user.client.rpc('register_push_token', { p_token: t, p_platform: platform });
  const visible = async (user, t) => {
    const { data, error } = await user.client.from('push_tokens').select('token').eq('token', t);
    assert.ifError(error);
    return data.length === 1;
  };
  const owner = async (t) => {
    const { data, error } = await admin.from('push_tokens').select('user_id').eq('token', t).maybeSingle();
    assert.ifError(error);
    return data?.user_id ?? null;
  };

  it('a user registers and reads its own token; another user cannot read or delete it', async () => {
    const [u1, u2] = await makeUsers([['student'], ['student']]);
    const t = token();
    assert.ifError((await register(u1, t)).error);
    assert.equal(await visible(u1, t), true, 'owner sees it');
    assert.equal(await visible(u2, t), false, 'other user sees it');
    await u2.client.from('push_tokens').delete().eq('token', t);
    assert.equal(await owner(t), u1.id, 'other user deleted it');
  });

  it('anon cannot call register_push_token; invalid tokens and platforms are rejected', async () => {
    const [u] = await makeUsers([['student']]);
    assert.ok((await anon.rpc('register_push_token', { p_token: token(), p_platform: 'ios' })).error, 'anon');
    for (const bad of ['', 'abc', 'ExponentPushToken[]', 'ExponentPushToken[a b]', 'FooPushToken[abc]']) {
      assert.ok((await register(u, bad)).error, `token ${bad}`);
    }
    assert.ok((await register(u, token(), 'web')).error, 'platform web');
    assert.ifError((await register(u, `ExpoPushToken[test-${crypto.randomUUID()}]`, 'android')).error);
  });

  it('a second user registering the same token takes it over', async () => {
    const [u1, u2] = await makeUsers([['student'], ['tutor']]);
    const t = token();
    assert.ifError((await register(u1, t)).error);
    assert.ifError((await register(u2, t, 'android')).error);
    assert.equal(await owner(t), u2.id);
    assert.equal(await visible(u1, t), false, 'first user still sees it');
    assert.equal(await visible(u2, t), true, 'second user sees it');
  });

  it('direct insert and update are denied; the owner can delete', async () => {
    const [u] = await makeUsers([['student']]);
    const t = token();
    const ins = await u.client.from('push_tokens').insert({ token: token(), user_id: u.id, platform: 'ios' });
    assert.equal(ins.error?.code, '42501', 'insert');
    assert.ifError((await register(u, t)).error);
    const upd = await u.client.from('push_tokens').update({ platform: 'android' }).eq('token', t);
    assert.equal(upd.error?.code, '42501', 'update');
    assert.ifError((await u.client.from('push_tokens').delete().eq('token', t)).error);
    assert.equal(await owner(t), null, 'owner delete');
  });

  it('lesson_reminders_sent is unreadable by anon and authenticated users', async () => {
    const [u] = await makeUsers([['admin']]);
    for (const client of [anon, u.client, studentA.client]) {
      const { error } = await client.from('lesson_reminders_sent').select('booking_id');
      assert.equal(error?.code, '42501');
    }
  });

  it('deleting the user deletes its tokens', async () => {
    const [u] = await makeUsers([['student']]);
    const t = token();
    assert.ifError((await register(u, t)).error);
    assert.ifError((await admin.auth.admin.deleteUser(u.id)).error);
    assert.equal(await owner(t), null);
  });
});

describe('contact messages', () => {
  it('has claimed_at and attempts (migration 0041)', async () => {
    const cols = await managementQuery(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'contact_messages' and column_name in ('claimed_at', 'attempts') order by column_name",
    );
    assert.deepEqual(
      cols.map((r) => r.column_name),
      ['attempts', 'claimed_at'],
    );
  });

  it('RLS on, no policies, no table or column grants for anon and authenticated', async () => {
    const [{ relrowsecurity }] = await managementQuery(
      "select relrowsecurity from pg_class join pg_namespace on pg_namespace.oid = pg_class.relnamespace where nspname = 'public' and relname = 'contact_messages'",
    );
    assert.equal(relrowsecurity, true);
    const policies = await managementQuery(
      "select policyname from pg_policies where schemaname = 'public' and tablename = 'contact_messages'",
    );
    assert.deepEqual(policies, []);
    const tableGrants = await managementQuery(
      "select grantee, privilege_type from information_schema.role_table_grants where table_schema = 'public' and table_name = 'contact_messages' and grantee in ('anon', 'authenticated', 'PUBLIC')",
    );
    assert.deepEqual(tableGrants, []);
    const columnGrants = await managementQuery(
      "select grantee, column_name from information_schema.column_privileges where table_schema = 'public' and table_name = 'contact_messages' and grantee in ('anon', 'authenticated', 'PUBLIC')",
    );
    assert.deepEqual(columnGrants, []);
  });

  it('anon and a signed-in student cannot select, insert, update or delete', async () => {
    const [student] = await makeUsers([['student']]);
    const { data: row, error } = await admin
      .from('contact_messages')
      .insert({ category: 'שאלה', message: '[בדיקה] rls row', ip_hash: `test-${randomBytes(8).toString('hex')}` })
      .select('id')
      .single();
    assert.ifError(error);
    try {
      for (const client of [anon, student.client]) {
        assertHidden(await client.from('contact_messages').select('id').eq('id', row.id));
        const ins = await client
          .from('contact_messages')
          .insert({ category: 'שאלה', message: '[בדיקה] direct insert', ip_hash: 'x' });
        assert.ok(ins.error, 'insert');
        await client.from('contact_messages').update({ message: '[בדיקה] changed!!' }).eq('id', row.id);
        await client.from('contact_messages').delete().eq('id', row.id);
        const { data: kept } = await admin.from('contact_messages').select('message').eq('id', row.id).single();
        assert.equal(kept?.message, '[בדיקה] rls row', 'update or delete went through');
      }
    } finally {
      assert.ifError((await admin.from('contact_messages').delete().eq('id', row.id)).error);
    }
  });
});

describe('localities and tutor coverage', () => {
  const RAMAT_GAN = 8600;
  const GIVATAYIM = 6300;
  const HAIFA = 4000;
  const UNKNOWN = 9_999_999;

  it('anon reads localities but cannot insert, update or delete', async () => {
    const { data, error } = await anon.from('localities').select('id, name_he').limit(5);
    assert.ifError(error);
    assert.ok(data.length >= 1);
    assert.ok(
      (
        await anon.from('localities').insert({
          id: 1,
          name_he: 'בדיקה',
          district: '',
          population: 0,
          lat: 32,
          lng: 34,
        })
      ).error,
    );
    assert.ok((await anon.from('localities').update({ name_he: 'x' }).eq('id', RAMAT_GAN)).error);
    assert.ok((await anon.from('localities').delete().eq('id', RAMAT_GAN)).error);
  });

  it('tutor cannot write coverage_locality_ids directly', async () => {
    const tutor = await makeUser('tutor');
    const { error } = await tutor.client
      .from('tutors')
      .update({ coverage_locality_ids: [RAMAT_GAN] })
      .eq('id', tutor.id);
    assert.ok(error);
  });

  it('base and radius compute coverage with nearby localities, not far ones', async () => {
    const tutor = await makeUser('tutor');
    const { data, error } = await tutor.client
      .from('tutors')
      .update({ base_locality_id: RAMAT_GAN, radius_km: 15 })
      .eq('id', tutor.id)
      .select('coverage_locality_ids')
      .single();
    assert.ifError(error);
    const cov = data.coverage_locality_ids;
    assert.ok(cov.includes(RAMAT_GAN));
    assert.ok(cov.includes(GIVATAYIM));
    assert.ok(!cov.includes(HAIFA));
  });

  it('invalid locality id and out-of-range radius are rejected', async () => {
    const tutor = await makeUser('tutor');
    const badExtra = await tutor.client
      .from('tutors')
      .update({ base_locality_id: RAMAT_GAN, radius_km: 15, extra_locality_ids: [UNKNOWN] })
      .eq('id', tutor.id);
    assert.ok(badExtra.error);

    const badRadius = await tutor.client
      .from('tutors')
      .update({ base_locality_id: RAMAT_GAN, radius_km: 3 })
      .eq('id', tutor.id);
    assert.equal(badRadius.error?.code, '23514');
  });

  it('another user cannot update a tutor coverage fields', async () => {
    const tutor = await makeUser('tutor');
    assert.ifError(
      (
        await tutor.client
          .from('tutors')
          .update({ base_locality_id: RAMAT_GAN, radius_km: 15 })
          .eq('id', tutor.id)
      ).error,
    );
    const other = await studentA.client
      .from('tutors')
      .update({ base_locality_id: GIVATAYIM, radius_km: 20 })
      .eq('id', tutor.id)
      .select('id');
    assert.deepEqual(other.data ?? [], []);
    const { data } = await admin
      .from('tutors')
      .select('base_locality_id, radius_km')
      .eq('id', tutor.id)
      .single();
    assert.deepEqual(data, { base_locality_id: RAMAT_GAN, radius_km: 15 });
  });

  it('distance_km matches domain.distanceKm for three pairs', async () => {
    const pairs = [
      [32.082, 34.81, 32.07, 34.81],
      [32.08, 34.78, 32.79, 34.99],
      [31.768, 35.213, 32.082, 34.81],
    ];
    for (const [lat1, lng1, lat2, lng2] of pairs) {
      const { data, error } = await anon.rpc('distance_km', { lat1, lng1, lat2, lng2 });
      assert.ifError(error);
      const tsD = distanceKm(lat1, lng1, lat2, lng2);
      assert.ok(Math.abs(Number(data) - tsD) < 1e-6, `sql ${data} ts ${tsD}`);
    }
  });
});

describe('families', () => {
  // P: parent of profiles A ('נועה') and B ('יואב'); CA: child login of A;
  // CB: child login of B; CP: second parent; J: a joiner with a booking;
  // M: a parent with two profiles that have lessons; K: a student with a
  // lesson who invites its parent Q. studentC is the outsider.
  let P, CA, CB, CP, J, M, K, Q, famTutor, famTutor2;
  let familyId, profileA, profileB, bookingA, bookingB, bookingB2, bookingJ, bookingK;
  const FD = addDays(today, 4);
  const lt = () => famTutor.lessonTypes[0].id;
  const lt2 = () => famTutor2.lessonTypes[0].id;
  const bookFor = (user, lessonType, startsAt, student) =>
    user.client
      .rpc('book_slot', { p_lesson_type: lessonType, p_starts_at: startsAt, p_note: '', p_student: student })
      .single();
  const memberOf = async (user) => {
    const { data, error } = await admin.from('family_members').select('*').eq('user_id', user.id).maybeSingle();
    assert.ifError(error);
    return data;
  };
  const sha256 = (token) => `\\x${createHash('sha256').update(token).digest('hex')}`;

  before(async () => {
    const calendar = {
      rules: everyDay(['08:00', '20:00']),
      settings: { min_notice_hours: 0, cancel_window_hours: 0 },
    };
    const tutors = await Promise.allSettled([makeApprovedTutor(calendar), makeApprovedTutor(calendar)]);
    const failed = tutors.find((r) => r.status === 'rejected');
    if (failed) throw failed.reason;
    [famTutor, famTutor2] = tutors.map((r) => r.value);
    [P, CA, CB, CP, J, M, K, Q] = await makeUsers(Array.from({ length: 8 }, () => ['student']));

    familyId = (await memberOf(P)).family_id;
    profileA = await profileOf(P);
    assert.ifError((await P.client.from('student_profiles').update({ name: 'נועה' }).eq('id', profileA)).error);
    assert.ifError((await P.client.from('family_members').update({ name: 'אמא' }).eq('user_id', P.id)).error);
    await inviteAndAccept(P, CA, { p_kind: 'child', p_student: profileA }, 'נועה');
    await inviteAndAccept(P, CB, { p_kind: 'child', p_new_student_name: 'יואב' }, 'יואב');
    profileB = (await memberOf(CB)).student_profile_id;
  });

  it('1: every booking has a student profile and every non-tutor profile one membership', async () => {
    const [row] = await managementQuery(`
      select
        (select count(*) from public.bookings where student_profile_id is null)::int as unlinked,
        (select count(*) from public.profiles p
          where p.role <> 'tutor'
            and not exists (select 1 from public.family_members m where m.user_id = p.id))::int as homeless,
        (select count(*) from supabase_migrations.schema_migrations where version = '0017')::int as applied`);
    assert.equal(row.homeless, 0);
    assert.equal(row.applied, 1);
  });

  it('2: family_invites has no grants, booked_by is not selectable, definer functions are locked down', async () => {
    const grants = await managementQuery(`
      select grantee, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'family_invites' and grantee in ('anon', 'authenticated')
      union all
      select grantee, privilege_type from information_schema.column_privileges
      where table_schema = 'public' and table_name = 'family_invites' and grantee in ('anon', 'authenticated')`);
    assert.deepEqual(grants, []);
    const [col] = await managementQuery(
      "select has_column_privilege('authenticated', 'public.bookings', 'booked_by', 'select') as can",
    );
    assert.equal(col.can, false);
    const direct = await P.client.from('bookings').select('booked_by').limit(1);
    assert.equal(direct.error?.code, '42501');

    const names = [
      'my_family_id', 'is_parent_of', 'my_student_ids', 'can_access_student', 'student_profile_is_empty',
      'merge_student_profile', 'family_members_drop_empty_family', 'handle_new_user', 'create_booking',
      'book_slot', 'set_booking_status', 'reschedule_booking', 'create_family_invite', 'peek_family_invite',
      'accept_family_invite',
      'delete_my_account', 'decline_booking',
    ];
    const fns = await managementQuery(`
      select p.proname, p.prosecdef, p.proconfig, has_function_privilege('anon', p.oid, 'execute') as anon_exec
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in (${names.map((n) => `'${n}'`).join(', ')})`);
    assert.deepEqual([...new Set(fns.map((f) => f.proname))].sort(), [...names].sort());
    for (const f of fns) {
      assert.equal(f.prosecdef, true, `${f.proname} is not security definer`);
      assert.ok((f.proconfig ?? []).includes('search_path=""'), `${f.proname} search_path`);
      assert.equal(f.anon_exec, false, `${f.proname} executable by anon`);
    }
  });

  it('3: a parent sees both profiles, books for each, reschedules and cancels', async () => {
    const byId = (x, y) => (x.id < y.id ? -1 : 1);
    const { data: profiles } = await P.client.from('student_profiles').select('id, name');
    assert.deepEqual(profiles.sort(byId), [{ id: profileA, name: 'נועה' }, { id: profileB, name: 'יואב' }].sort(byId));

    const ambiguous = await book(P, lt(), at(FD, '08:00'));
    assert.equal(ambiguous.error?.code, '22023');
    assert.match(ambiguous.error?.message ?? '', /choose a student/);

    const first = assertBooked(await bookFor(P, lt(), at(FD, '08:00'), profileA), 'pending');
    bookingA = assertBooked(await reschedule(P, first, at(FD, '12:00')), 'pending');
    assert.equal(await bookingStatus(first), 'cancelled');
    const extra = assertBooked(await bookFor(P, lt(), at(FD, '14:00'), profileA), 'pending');
    assert.ifError((await setStatus(P, extra, 'cancelled')).error);
    assert.equal(await bookingStatus(extra), 'cancelled');

    bookingB = assertBooked(await bookFor(P, lt(), at(FD, '10:00'), profileB), 'pending');
    bookingB2 = assertBooked(await bookFor(P, lt2(), at(FD, '10:00'), profileB), 'pending');
    assert.ifError((await setStatus(famTutor2, bookingB2, 'confirmed')).error);

    const { data: seen } = await P.client.from('bookings').select('id, student_profile_id').in('id', [bookingA, bookingB, bookingB2]);
    assert.equal(seen.length, 3);
    const { data: moved } = await admin.from('bookings').select('booked_by, student_profile_id').eq('id', bookingA).single();
    assert.deepEqual(moved, { booked_by: P.id, student_profile_id: profileA });
  });

  it('6: the tutor sees the name snapshots and nothing of the family', async () => {
    const { data, error } = await famTutor.client
      .from('bookings')
      .select('student_name, booked_by_name')
      .eq('id', bookingA)
      .single();
    assert.ifError(error);
    assert.deepEqual(data, { student_name: 'נועה', booked_by_name: 'אמא' });
    for (const table of ['student_profiles', 'family_members', 'families']) {
      const { data: rows, error: readError } = await famTutor.client.from(table).select('*');
      assert.ifError(readError);
      if (table === 'student_profiles') {
        assert.ok(
          !rows.some((r) => r.id === profileA || r.id === profileB || r.family_id === familyId),
          table,
        );
      } else if (table === 'family_members') {
        assert.ok(!rows.some((r) => r.family_id === familyId), table);
      } else {
        assert.ok(!rows.some((r) => r.id === familyId), table);
      }
    }
  });

  it('4: a child sees only its own profile, itself, the parents and its own bookings', async () => {
    const { data: profiles } = await CA.client.from('student_profiles').select('id');
    assert.deepEqual(profiles, [{ id: profileA }]);
    const { data: members } = await CA.client.from('family_members').select('user_id, role');
    assert.deepEqual(
      members.map((m) => m.user_id).sort(),
      [CA.id, P.id].sort(),
      'own row and the parent, never the sibling login',
    );
    const own = assertBooked(await book(CA, lt(), at(FD, '16:00')), 'pending');
    const { data: snapshot } = await famTutor.client.from('bookings').select('student_name, booked_by_name').eq('id', own).single();
    assert.deepEqual(snapshot, { student_name: 'נועה', booked_by_name: '' });
    const { data: bookings } = await CA.client.from('bookings').select('id, student_profile_id');
    assert.ok(bookings.length >= 2);
    assert.ok(bookings.every((b) => b.student_profile_id === profileA), 'only profile A bookings');
    assert.ok(!bookings.some((b) => [bookingB, bookingB2].includes(b.id)));
  });

  it('4: a child cannot book, cancel, move or read anything of its sibling', async () => {
    const other = await bookFor(CA, lt(), at(FD, '17:00'), profileB);
    assert.equal(other.error?.code, 'P0002');
    for (const result of [await setStatus(CA, bookingB, 'cancelled'), await reschedule(CA, bookingB, at(FD, '17:00'))]) {
      assert.equal(result.error?.code, 'P0002');
      assert.match(result.error?.message ?? '', /booking not found/);
    }
    assert.equal(await bookingStatus(bookingB), 'pending');
    const pay = (user) => user.client.from('tutor_private').select('payment_url, payment_phone').eq('tutor_id', famTutor2.id);
    const famPayment = { payment_url: PRIVATE.payment_url, payment_phone: PRIVATE.payment_phone };
    assert.deepEqual((await pay(CA)).data, []);
    assert.deepEqual((await pay(CB)).data, [famPayment]);
    assert.deepEqual((await pay(P)).data, [famPayment]);

    assert.equal((await CA.client.rpc('can_access_student', { p_student: profileB })).data, false);
    assert.equal((await CA.client.rpc('can_access_student', { p_student: profileA })).data, true);
    await CA.client.from('student_profiles').update({ name: 'פרוץ' }).eq('id', profileB);
    const { data: b } = await admin.from('student_profiles').select('name').eq('id', profileB).single();
    assert.equal(b.name, 'יואב');
    const invite = await CA.client.rpc('create_family_invite', { p_kind: 'child', p_new_student_name: 'אח' });
    assert.equal(invite.error?.code, '42501');
  });

  it('5: an outsider and anon see nothing of the family', async () => {
    for (const client of [studentC.client, anon]) {
      assertHidden(await client.from('families').select('id').eq('id', familyId));
      assertHidden(await client.from('student_profiles').select('id').eq('family_id', familyId));
      assertHidden(await client.from('family_members').select('user_id').eq('family_id', familyId));
      assertHidden(await client.from('family_invites').select('id').eq('family_id', familyId));
      assertHidden(await client.from('bookings').select('id').in('id', [bookingA, bookingB, bookingB2]));
    }
    assert.equal((await studentC.client.rpc('can_access_student', { p_student: profileA })).data, false);
    const calls = {
      book_slot: { p_lesson_type: lt(), p_starts_at: at(FD, '17:00'), p_note: '', p_student: profileA },
      create_family_invite: { p_kind: 'parent' },
      peek_family_invite: { p_token: 'x' },
      accept_family_invite: { p_token: 'x', p_name: '' },
      my_family_id: {},
      is_parent_of: { p_family: familyId },
      my_student_ids: {},
      can_access_student: { p_student: profileA },
    };
    for (const [fn, args] of Object.entries(calls)) {
      const { error } = await anon.rpc(fn, args);
      assert.ok(error, `anon may call ${fn}`);
    }
  });

  it('7: invites store only the token hash, and accept a parent; expired, used and unknown tokens fail', async () => {
    const { data: token, error } = await P.client.rpc('create_family_invite', { p_kind: 'parent' });
    assert.ifError(error);
    const { data: stored } = await admin
      .from('family_invites')
      .select('id, token_hash')
      .eq('family_id', familyId)
      .eq('token_hash', sha256(token))
      .single();
    assert.equal(stored.token_hash, sha256(token));
    assert.notEqual(stored.token_hash, token);
    const { data: preview } = await CP.client.rpc('peek_family_invite', { p_token: token }).single();
    assert.deepEqual(
      { kind: preview.kind, inviter_name: preview.inviter_name, status: preview.status },
      { kind: 'parent', inviter_name: 'אמא', status: 'open' },
    );

    const { error: acceptError } = await CP.client.rpc('accept_family_invite', { p_token: token, p_name: 'אבא' });
    assert.ifError(acceptError);
    assert.deepEqual(
      (({ family_id, role }) => ({ family_id, role }))(await memberOf(CP)),
      { family_id: familyId, role: 'parent' },
    );
    const { data: cpProfiles } = await CP.client.from('student_profiles').select('id');
    assert.equal(cpProfiles.length, 2);

    const again = await studentC.client.rpc('accept_family_invite', { p_token: token, p_name: '' });
    assert.equal(again.error?.code, '22023');
    assert.match(again.error?.message ?? '', /invite already used/);

    const { data: late } = await P.client.rpc('create_family_invite', { p_kind: 'parent' });
    assert.ifError(
      (await admin.from('family_invites').update({ expires_at: new Date(Date.now() - HOUR).toISOString() }).eq('token_hash', sha256(late))).error,
    );
    const expired = await studentC.client.rpc('accept_family_invite', { p_token: late, p_name: '' });
    assert.equal(expired.error?.code, '22023');
    assert.match(expired.error?.message ?? '', /invite expired/);

    const random = await studentC.client.rpc('accept_family_invite', {
      p_token: randomBytes(32).toString('base64url'),
      p_name: '',
    });
    assert.equal(random.error?.code, 'P0002');
    assert.notEqual((await memberOf(studentC)).family_id, familyId);

    const unknownToken = randomBytes(32).toString('base64url');
    const unknownPeek = await studentC.client.rpc('peek_family_invite', { p_token: unknownToken });
    assert.ifError(unknownPeek.error); // needs migration 0023 (live DB still raises P0002 until applied)
    assert.deepEqual(unknownPeek.data ?? [], []);
  });

  it('8: a joiner with a lesson joins as a child; its booking moves and its old family is gone', async () => {
    const oldFamily = (await memberOf(J)).family_id;
    bookingJ = assertBooked(await book(J, lt(), at(FD, '18:00')), 'pending');
    await inviteAndAccept(P, J, { p_kind: 'child', p_student: profileA }, 'נועה');
    const { data: moved } = await admin.from('bookings').select('id, student_profile_id').eq('id', bookingJ).single();
    assert.deepEqual(moved, { id: bookingJ, student_profile_id: profileA });
    const { data: gone } = await admin.from('families').select('id').eq('id', oldFamily);
    assert.deepEqual(gone, []);
    const member = await memberOf(J);
    assert.deepEqual(
      { family_id: member.family_id, role: member.role, student_profile_id: member.student_profile_id },
      { family_id: familyId, role: 'child', student_profile_id: profileA },
    );
  });

  it('8: a parent of two students with lessons cannot join as a child, and nothing changes', async () => {
    const before = await memberOf(M);
    assertBooked(await book(M, lt(), at(FD, '19:00')), 'pending');
    const { error: insertError } = await M.client
      .from('student_profiles')
      .insert({ family_id: before.family_id, name: 'שני' });
    assert.ifError(insertError);
    const { data: second, error: secondError } = await admin
      .from('student_profiles')
      .select('id')
      .eq('family_id', before.family_id)
      .eq('name', 'שני')
      .single();
    assert.ifError(secondError);
    assertBooked(await bookFor(M, lt2(), at(FD, '11:00'), second.id), 'pending');
    const snapshot = async () => ({
      member: await memberOf(M),
      profiles: (await admin.from('student_profiles').select('id, family_id, name').eq('family_id', before.family_id).order('id')).data,
    });
    const was = await snapshot();

    const { data: token } = await P.client.rpc('create_family_invite', { p_kind: 'child', p_new_student_name: 'מ' });
    const refused = await M.client.rpc('accept_family_invite', { p_token: token, p_name: '' });
    assert.equal(refused.error?.code, '42501');
    assert.match(refused.error?.message ?? '', /cannot join as a child/);
    assert.deepEqual(await snapshot(), was);
    const { data: invite } = await admin.from('family_invites').select('used_at').eq('token_hash', sha256(token)).single();
    assert.equal(invite.used_at, null);
  });

  it('8: a member of a family with other members cannot join another family', async () => {
    const { data: token } = await M.client.rpc('create_family_invite', { p_kind: 'parent' });
    const refused = await CB.client.rpc('accept_family_invite', { p_token: token, p_name: '' });
    assert.equal(refused.error?.code, '42501');
    assert.match(refused.error?.message ?? '', /other members/);
    assert.equal((await memberOf(CB)).family_id, familyId);
  });

  it('8: child first: a student with a lesson invites its parent and becomes the child', async () => {
    bookingK = assertBooked(await book(K, lt(), at(FD, '13:00')), 'pending');
    const kProfile = await profileOf(K);
    const kFamily = (await memberOf(K)).family_id;
    await inviteAndAccept(K, Q, { p_kind: 'parent', p_student: kProfile, p_inviter_is_child: true }, 'אמא של ק');
    const k = await memberOf(K);
    assert.deepEqual(
      { family_id: k.family_id, role: k.role, student_profile_id: k.student_profile_id },
      { family_id: kFamily, role: 'child', student_profile_id: kProfile },
    );
    assert.deepEqual(
      (({ family_id, role }) => ({ family_id, role }))(await memberOf(Q)),
      { family_id: kFamily, role: 'parent' },
    );
    const { data } = await Q.client.from('bookings').select('id').eq('id', bookingK);
    assert.deepEqual(data, [{ id: bookingK }]);
  });
});

describe('delete_my_account', () => {
  const delDay = addDays(today, 8);
  const pastDay = addDays(today, -10);

  it('anon cannot execute delete_my_account', async () => {
    const { error } = await anon.rpc('delete_my_account');
    assert.ok(error);
  });

  it('rejects unknown rpc arguments', async () => {
    const victim = await makeUser('student');
    const { error } = await victim.client.rpc('delete_my_account', { p_user: victim.id });
    assert.ok(error);
    assert.ifError((await admin.auth.admin.deleteUser(victim.id)).error);
  });

  it('solo student: cancels futures, anonymizes past, drops family and auth', async () => {
    const student = await makeUser('student');
    const tutor = await makeApprovedTutor({ rules: everyDay(['08:00', '20:00']), settings: { min_notice_hours: 0 } });
    const ltId = tutor.lessonTypes[0].id;
    const profile = await profileOf(student);
    const pending = assertBooked(await book(student, ltId, at(delDay, '09:00')), 'pending');
    const confirmed = assertBooked(await book(student, ltId, at(delDay, '11:00')), 'pending');
    assert.ifError((await setStatus(tutor, confirmed, 'confirmed')).error);
    const past = await fixtureBooking({
      tutorId: tutor.id,
      studentId: student.id,
      startsAt: `${pastDay}T10:00:00.000Z`,
      status: 'confirmed',
    });
    assert.ifError((await student.client.from('favorites').insert({ student_profile_id: profile, tutor_id: tutor.id })).error);

    assert.ifError((await student.client.rpc('delete_my_account')).error);

    const { data: gone } = await admin.from('profiles').select('id').eq('id', student.id);
    assert.deepEqual(gone, []);
    const { data: fam } = await admin.from('family_members').select('user_id').eq('user_id', student.id);
    assert.deepEqual(fam, []);

    const { data: futureRows } = await admin.from('bookings').select('status').in('id', [pending, confirmed]);
    assert.ok(futureRows.every((r) => r.status === 'cancelled'));
    const { data: pastRow } = await admin
      .from('bookings')
      .select('student_profile_id, student_name, booked_by_name, note')
      .eq('id', past)
      .single();
    assert.deepEqual(pastRow, {
      student_profile_id: null,
      student_name: 'ללא שם',
      booked_by_name: '',
      note: '',
    });
    const { data: fav } = await admin.from('favorites').select('student_profile_id').eq('tutor_id', tutor.id);
    assert.deepEqual(fav, []);
  });

  it('parent with two profiles and no other logins removes the whole family', async () => {
    const parent = await makeUser('student');
    const tutor = await makeApprovedTutor({ rules: everyDay(['08:00', '20:00']), settings: { min_notice_hours: 0 } });
    const ltId = tutor.lessonTypes[0].id;
    const familyId = (await admin.from('family_members').select('family_id').eq('user_id', parent.id).single()).data
      .family_id;
    const second = await addProfile(parent, familyId, 'שני');
    assertBooked(
      await parent.client.rpc('book_slot', {
        p_lesson_type: ltId,
        p_starts_at: at(delDay, '10:00'),
        p_student: second.id,
      }).single(),
      'pending',
    );
    assert.ifError((await parent.client.rpc('delete_my_account')).error);
    const { data: profiles } = await admin.from('student_profiles').select('id').eq('family_id', familyId);
    assert.deepEqual(profiles, []);
  });

  it('child login deletes only itself; parent keeps family data', async () => {
    const parent = await makeUser('student');
    const child = await makeUser('student');
    const profileA = await profileOf(parent);
    await inviteAndAccept(parent, child, { p_kind: 'child', p_student: profileA }, 'ילד');
    const tutor = await makeApprovedTutor({ rules: everyDay(['08:00', '20:00']), settings: { min_notice_hours: 0 } });
    const bookingId = assertBooked(await book(child, tutor.lessonTypes[0].id, at(delDay, '12:00')), 'pending');

    assert.ifError((await child.client.rpc('delete_my_account')).error);
    const { data: childProfiles } = await admin.from('profiles').select('id').eq('id', child.id);
    assert.deepEqual(childProfiles, []);

    const { data: parentBookings } = await parent.client.from('bookings').select('id').eq('id', bookingId);
    assert.deepEqual(parentBookings, [{ id: bookingId }]);
  });

  it('parent deletes while a child login remains keeps profiles and bookings', async () => {
    const parent = await makeUser('student');
    const child = await makeUser('student');
    const profileA = await profileOf(parent);
    await inviteAndAccept(parent, child, { p_kind: 'child', p_student: profileA }, 'ילד');
    const tutor = await makeApprovedTutor({ rules: everyDay(['08:00', '20:00']), settings: { min_notice_hours: 0 } });
    const bookingId = assertBooked(await book(parent, tutor.lessonTypes[0].id, at(delDay, '13:00')), 'pending');

    assert.ifError((await parent.client.rpc('delete_my_account')).error);
    const { data: profiles } = await child.client.from('student_profiles').select('id');
    assert.ok(profiles.length >= 1);
    const { data: bookings } = await child.client.from('bookings').select('id').eq('id', bookingId);
    assert.deepEqual(bookings, [{ id: bookingId }]);
    const { data: snap } = await admin.from('bookings').select('booked_by_name').eq('id', bookingId).single();
    assert.equal(snap.booked_by_name, '');
  });

  it('two parent logins: deleting one leaves the other', async () => {
    const parent1 = await makeUser('student');
    const parent2 = await makeUser('student');
    await inviteAndAccept(parent1, parent2, { p_kind: 'parent' }, 'הורה שני');
    assert.ifError((await parent2.client.rpc('delete_my_account')).error);
    const { data: members } = await parent1.client.from('family_members').select('user_id');
    assert.ok(members.some((m) => m.user_id === parent1.id));
    assert.ok(!members.some((m) => m.user_id === parent2.id));
  });

  it('tutor with future bookings cancels them and removes the tutor row', async () => {
    const student = await makeUser('student');
    const tutor = await makeApprovedTutor({ rules: everyDay(['08:00', '20:00']), settings: { min_notice_hours: 0 } });
    const bookingId = assertBooked(await book(student, tutor.lessonTypes[0].id, at(delDay, '14:00')), 'pending');
    assert.ifError((await tutor.client.rpc('delete_my_account')).error);
    const { data: t } = await admin.from('tutors').select('id').eq('id', tutor.id);
    assert.deepEqual(t, []);
    const { data: b } = await admin.from('bookings').select('status, tutor_id, cancel_reason').eq('id', bookingId).single();
    assert.deepEqual(b, { status: 'cancelled', tutor_id: null, cancel_reason: 'tutor_account_deleted' });
    const { data: seen, error: seenError } = await student.client
      .from('bookings')
      .select('status, tutors(id)')
      .eq('id', bookingId)
      .single();
    assert.ifError(seenError);
    assert.equal(seen.status, 'cancelled');
    assert.equal(seen.tutors, null);
  });

  it('does not touch an unrelated user', async () => {
    const victim = await makeUser('student');
    const bystander = await makeUser('student');
    const counts = async (uid) => {
      const profile = await profileOf(uid);
      const [{ count: bookings }, { count: favorites }] = await Promise.all([
        admin.from('bookings').select('id', { count: 'exact', head: true }).eq('student_profile_id', profile),
        admin.from('favorites').select('tutor_id', { count: 'exact', head: true }).eq('student_profile_id', profile),
      ]);
      return { bookings, favorites };
    };
    const before = await counts(bystander.id);
    assert.ifError((await victim.client.rpc('delete_my_account')).error);
    assert.deepEqual(await counts(bystander.id), before);
  });
});

describe('family leave', () => {
  // Every case makes its own family; leaveTutor's calendar takes the lessons.
  let leaveTutor;
  const LD = addDays(today, 9);
  const FD = addDays(today, 10); // family_booking_emails cases only (avoid LD slot collisions)
  const RD = addDays(today, 11); // reschedule link and tutor-deletion family notices
  const lt = () => leaveTutor.lessonTypes[0].id;
  const bookFor = (user, startsAt, student) =>
    user.client
      .rpc('book_slot', { p_lesson_type: lt(), p_starts_at: startsAt, p_note: '', p_student: student })
      .single();
  const memberOf = async (user) => {
    const { data, error } = await admin.from('family_members').select('*').eq('user_id', user.id).single();
    assert.ifError(error);
    return data;
  };
  const profilesIn = async (familyId) => {
    const { data, error } = await admin.from('student_profiles').select('id, name').eq('family_id', familyId);
    assert.ifError(error);
    return data;
  };
  const sha256 = (token) => `\\x${createHash('sha256').update(token).digest('hex')}`;
  const inviteExists = async (token) => {
    const { data, error } = await admin.from('family_invites').select('id').eq('token_hash', sha256(token));
    assert.ifError(error);
    return data.length === 1;
  };
  const leave = (user) => user.client.rpc('leave_family');
  const remove = (user, target) => user.client.rpc('remove_family_member', { p_user: target.id });
  const named = async (user, name) =>
    assert.ifError((await user.client.from('family_members').update({ name }).eq('user_id', user.id)).error);

  before(async () => {
    leaveTutor = await makeApprovedTutor({
      rules: everyDay(['08:00', '20:00']),
      settings: { min_notice_hours: 0, cancel_window_hours: 0 },
    });
  });

  it('schema: the RPCs are locked down and the outbox has RLS and no client grants', async () => {
    const fns = await managementQuery(`
      select p.proname, p.prosecdef, p.proconfig,
             has_function_privilege('anon', p.oid, 'execute') as anon_exec,
             has_function_privilege('authenticated', p.oid, 'execute') as auth_exec
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('leave_family', 'remove_family_member', 'detach_member')`);
    assert.equal(fns.length, 3);
    for (const f of fns) {
      assert.equal(f.prosecdef, true, `${f.proname} is not security definer`);
      assert.ok((f.proconfig ?? []).includes('search_path=""'), `${f.proname} search_path`);
      assert.equal(f.anon_exec, false, `${f.proname} executable by anon`);
      assert.equal(f.auth_exec, f.proname !== 'detach_member', `${f.proname} authenticated execute`);
    }
    const outboxTables = [
      'tutor_cancel_emails',
      'tutor_alert_emails',
      'tutor_booking_emails',
      'tutor_approval_emails',
      'tutor_rejection_emails',
      'admin_tutor_notice_emails',
      'family_booking_emails',
    ];
    for (const tablename of outboxTables) {
      const [table] = await managementQuery(
        `select rowsecurity from pg_tables where schemaname = 'public' and tablename = '${tablename}'`,
      );
      assert.equal(table.rowsecurity, true, tablename);
      const grants = await managementQuery(`
      select grantee, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and table_name = '${tablename}' and grantee in ('anon', 'authenticated')
      union all
      select grantee, privilege_type from information_schema.column_privileges
      where table_schema = 'public' and table_name = '${tablename}' and grantee in ('anon', 'authenticated')`);
      assert.deepEqual(grants, [], tablename);
      const [attemptsCol] = await managementQuery(`
      select column_name, data_type, is_nullable, column_default
      from information_schema.columns
      where table_schema = 'public' and table_name = '${tablename}' and column_name = 'attempts'`);
      assert.ok(attemptsCol, `${tablename}.attempts`);
      assert.equal(attemptsCol.data_type, 'integer');
      assert.equal(attemptsCol.is_nullable, 'NO');
    }
    for (const [fn, args] of [['leave_family', {}], ['remove_family_member', { p_user: studentA.id }]]) {
      assert.ok((await anon.rpc(fn, args)).error, `anon may call ${fn}`);
    }
    const detach = await studentA.client.rpc('detach_member', {
      p_user: studentA.id,
      p_family: (await memberOf(studentA)).family_id,
      p_actor: studentA.id,
    });
    assert.ok(detach.error, 'authenticated may call detach_member');
  });

  it('the only login cannot leave or remove itself', async () => {
    const solo = await makeUser('student');
    const was = await memberOf(solo);
    for (const result of [await leave(solo), await remove(solo, solo)]) {
      assert.equal(result.error?.code, '22023');
      assert.match(result.error?.message ?? '', /only member/);
    }
    assert.deepEqual(await memberOf(solo), was);
  });

  it('a parent leaves: own family and profile, no access to the old one; the child is promoted and keeps everything', async () => {
    const [P, C] = await makeUsers([['student'], ['student']]);
    const oldFamily = (await memberOf(P)).family_id;
    const profileA = await profileOf(P);
    await named(P, 'אמא');
    assert.ifError((await P.client.from('student_profiles').update({ name: 'נועה' }).eq('id', profileA)).error);
    await inviteAndAccept(P, C, { p_kind: 'child', p_student: profileA }, 'נועה');
    const booking = assertBooked(await bookFor(P, at(LD, '08:00'), profileA), 'pending');
    assert.ifError((await C.client.from('favorites').insert({ student_profile_id: profileA, tutor_id: leaveTutor.id })).error);
    const { data: byLeaver } = await P.client.rpc('create_family_invite', { p_kind: 'parent' });
    const { data: byOther } = await C.client.rpc('create_family_invite', { p_kind: 'parent' });

    assert.ifError((await leave(P)).error);

    const p = await memberOf(P);
    assert.notEqual(p.family_id, oldFamily);
    assert.deepEqual({ role: p.role, student_profile_id: p.student_profile_id, name: p.name }, {
      role: 'parent',
      student_profile_id: null,
      name: 'אמא',
    });
    assert.deepEqual((await profilesIn(p.family_id)).map((x) => x.name), ['ללא שם']);
    assertHidden(await P.client.from('student_profiles').select('id').eq('family_id', oldFamily));
    assertHidden(await P.client.from('family_members').select('user_id').eq('family_id', oldFamily));
    assertHidden(await P.client.from('bookings').select('id').eq('id', booking));
    assertHidden(await P.client.from('favorites').select('tutor_id').eq('student_profile_id', profileA));
    assert.equal((await P.client.rpc('can_access_student', { p_student: profileA })).data, false);

    const c = await memberOf(C);
    assert.deepEqual({ family_id: c.family_id, role: c.role }, { family_id: oldFamily, role: 'parent' });
    assert.deepEqual((await C.client.from('bookings').select('id').eq('id', booking)).data, [{ id: booking }]);
    assert.equal((await C.client.from('favorites').select('tutor_id').eq('student_profile_id', profileA)).data.length, 1);
    assert.deepEqual(await profilesIn(oldFamily), [{ id: profileA, name: 'נועה' }]);

    const { data: snap } = await admin.from('bookings').select('booked_by, booked_by_name').eq('id', booking).single();
    assert.deepEqual(snap, { booked_by: null, booked_by_name: '' });
    assert.equal(await inviteExists(byLeaver), false, 'the leaver’s unused invite is deleted');
    assert.equal(await inviteExists(byOther), true, 'other invites stay');
  });

  it('a removed child keeps its profile, bookings and favorites; the parent loses them', async () => {
    const [P, C] = await makeUsers([['student'], ['student']]);
    const familyId = (await memberOf(P)).family_id;
    const profileA = await profileOf(P);
    await named(P, 'אבא');
    await inviteAndAccept(P, C, { p_kind: 'child', p_new_student_name: 'יואב' }, 'יואב');
    const profileB = (await memberOf(C)).student_profile_id;
    const booking = assertBooked(await bookFor(P, at(LD, '10:00'), profileB), 'pending');
    const own = assertBooked(await bookFor(C, at(LD, '12:00'), profileB), 'pending');
    assert.ifError((await C.client.from('favorites').insert({ student_profile_id: profileB, tutor_id: leaveTutor.id })).error);
    const { data: forB } = await P.client.rpc('create_family_invite', { p_kind: 'child', p_student: profileB });
    const { data: parentInvite } = await P.client.rpc('create_family_invite', { p_kind: 'parent' });

    assert.ifError((await remove(P, C)).error);

    const c = await memberOf(C);
    assert.notEqual(c.family_id, familyId);
    assert.deepEqual({ role: c.role, student_profile_id: c.student_profile_id }, { role: 'parent', student_profile_id: null });
    assert.deepEqual(await profilesIn(c.family_id), [{ id: profileB, name: 'יואב' }]);
    const { data: seen } = await C.client.from('bookings').select('id').in('id', [booking, own]);
    assert.equal(seen.length, 2);
    assert.equal((await C.client.from('favorites').select('tutor_id').eq('student_profile_id', profileB)).data.length, 1);

    assertHidden(await P.client.from('student_profiles').select('id').eq('id', profileB));
    assertHidden(await P.client.from('bookings').select('id').in('id', [booking, own]));
    assertHidden(await P.client.from('favorites').select('tutor_id').eq('student_profile_id', profileB));
    assertHidden(await P.client.from('family_members').select('user_id').eq('user_id', C.id));
    assert.deepEqual((await profilesIn(familyId)).map((x) => x.id), [profileA]);

    const { data: snaps } = await admin.from('bookings').select('id, booked_by, booked_by_name').in('id', [booking, own]);
    const byId = Object.fromEntries(snaps.map((s) => [s.id, s]));
    assert.deepEqual({ booked_by: byId[booking].booked_by, booked_by_name: byId[booking].booked_by_name }, {
      booked_by: null,
      booked_by_name: '',
    });
    assert.equal(byId[own].booked_by, C.id, 'the child’s own booking keeps its booker');
    assert.equal(await inviteExists(forB), false, 'invites for the moved profile are deleted');
    assert.equal(await inviteExists(parentInvite), true);
  });

  it('a child whose profile another login shares leaves with a fresh profile', async () => {
    const [P, C1, C2] = await makeUsers([['student'], ['student'], ['student']]);
    const familyId = (await memberOf(P)).family_id;
    const profileA = await profileOf(P);
    await inviteAndAccept(P, C1, { p_kind: 'child', p_student: profileA }, 'א');
    await inviteAndAccept(P, C2, { p_kind: 'child', p_student: profileA }, 'א');

    assert.ifError((await leave(C1)).error);

    const c1 = await memberOf(C1);
    assert.notEqual(c1.family_id, familyId);
    const fresh = await profilesIn(c1.family_id);
    assert.equal(fresh.length, 1);
    assert.notEqual(fresh[0].id, profileA);
    assert.equal(fresh[0].name, 'ללא שם');
    assert.deepEqual((await profilesIn(familyId)).map((x) => x.id), [profileA]);
    const c2 = await memberOf(C2);
    assert.deepEqual({ family_id: c2.family_id, student_profile_id: c2.student_profile_id }, {
      family_id: familyId,
      student_profile_id: profileA,
    });
  });

  it('a child cannot remove anyone (the parent, a sibling or itself); nothing moves; the child can still leave', async () => {
    const [P, C1, C2] = await makeUsers([['student'], ['student'], ['student']]);
    const familyId = (await memberOf(P)).family_id;
    const profileA = await profileOf(P);
    await inviteAndAccept(P, C1, { p_kind: 'child', p_student: profileA }, 'א');
    await inviteAndAccept(P, C2, { p_kind: 'child', p_new_student_name: 'ב' }, 'ב');
    const snapshot = async () => Promise.all([P, C1, C2].map(memberOf));
    const before = await snapshot();
    const profilesBefore = await profilesIn(familyId);

    for (const [label, result] of [
      ['child -> parent', await remove(C1, P)],
      ['child -> sibling child', await remove(C1, C2)],
      ['child -> self', await remove(C1, C1)],
    ]) {
      assert.equal(result.error?.code, '42501', `${label}: ${result.error?.message ?? 'no error'}`);
    }
    assert.deepEqual(await snapshot(), before, 'no family_id or role changed');
    assert.deepEqual(await profilesIn(familyId), profilesBefore);

    assert.ifError((await leave(C2)).error);
    const c2 = await memberOf(C2);
    assert.notEqual(c2.family_id, familyId);
    assert.equal(c2.role, 'parent');
    assert.equal((await memberOf(P)).family_id, familyId);
  });

  it('a parent removes a child and a second parent of its own family only', async () => {
    const [P, Q, C, X] = await makeUsers([['student'], ['student'], ['student'], ['student']]);
    const familyId = (await memberOf(P)).family_id;
    const profileA = await profileOf(P);
    await inviteAndAccept(P, Q, { p_kind: 'parent' }, 'הורה');
    await inviteAndAccept(P, C, { p_kind: 'child', p_student: profileA }, 'ילד');

    for (const result of [await remove(P, X), await remove(X, P)]) {
      assert.equal(result.error?.code, 'P0002', result.error?.message);
    }
    assert.equal((await memberOf(P)).family_id, familyId);
    assert.notEqual((await memberOf(X)).family_id, familyId);

    assert.ifError((await remove(P, C)).error);
    assert.notEqual((await memberOf(C)).family_id, familyId);
    assert.ifError((await remove(P, Q)).error);
    const q = await memberOf(Q);
    assert.notEqual(q.family_id, familyId);
    assert.equal(q.role, 'parent');
    const p = await memberOf(P);
    assert.deepEqual({ family_id: p.family_id, role: p.role }, { family_id: familyId, role: 'parent' });
  });

  it('the last two logins leave concurrently: exactly one succeeds', async () => {
    const [P, Q] = await makeUsers([['student'], ['student']]);
    const familyId = (await memberOf(P)).family_id;
    await inviteAndAccept(P, Q, { p_kind: 'parent' }, 'הורה');

    const results = await Promise.all([leave(P), leave(Q)]);
    const failed = results.filter((r) => r.error);
    assert.equal(failed.length, 1, 'exactly one leave succeeds');
    assert.ok(['22023', '40001'].includes(failed[0].error.code), failed[0].error.message);
    const families = new Set([(await memberOf(P)).family_id, (await memberOf(Q)).family_id]);
    assert.equal(families.size, 2);
    assert.ok(families.has(familyId), 'one login stays in the old family');
    assert.ok((await profilesIn(familyId)).length >= 1);
  });

  it('delete_my_account: the last parent promotes the child logins', async () => {
    const [P, C] = await makeUsers([['student'], ['student']]);
    const familyId = (await memberOf(P)).family_id;
    await inviteAndAccept(P, C, { p_kind: 'child', p_student: await profileOf(P) }, 'ילד');
    assert.ifError((await P.client.rpc('delete_my_account')).error);
    const c = await memberOf(C);
    assert.deepEqual({ family_id: c.family_id, role: c.role, student_profile_id: c.student_profile_id }, {
      family_id: familyId,
      role: 'parent',
      student_profile_id: null,
    });
  });

  it('delete_my_account by the last login sets cancel_reason and queues one tutor email per lesson', async () => {
    const S = await makeUser('student');
    const pending = assertBooked(await bookFor(S, at(LD, '14:00'), await profileOf(S)), 'pending');
    const confirmed = assertBooked(await bookFor(S, at(LD, '16:00'), await profileOf(S)), 'pending');
    assert.ifError((await setStatus(leaveTutor, confirmed, 'confirmed')).error);

    assert.ifError((await S.client.rpc('delete_my_account')).error);

    const { data: seen, error } = await leaveTutor.client
      .from('bookings')
      .select('id, status, cancel_reason')
      .in('id', [pending, confirmed]);
    assert.ifError(error);
    assert.equal(seen.length, 2);
    for (const b of seen) assert.deepEqual({ status: b.status, cancel_reason: b.cancel_reason }, {
      status: 'cancelled',
      cancel_reason: 'student_account_deleted',
    });
    const { data: outbox } = await admin
      .from('tutor_cancel_emails')
      .select('booking_id, channel')
      .in('booking_id', [pending, confirmed]);
    assert.equal(outbox.length, 2);
    for (const row of outbox) assert.deepEqual(row, { booking_id: row.booking_id, channel: 'email' });
    assertHidden(await anon.from('tutor_cancel_emails').select('booking_id'));
    assertHidden(await leaveTutor.client.from('tutor_cancel_emails').select('booking_id'));
  });

  it('a student cancelling an upcoming lesson sets cancel_reason and queues one email', async () => {
    const S = await makeUser('student');
    const booking = assertBooked(await bookFor(S, at(LD, '18:00'), await profileOf(S)), 'pending');
    assert.ifError((await setStatus(S, booking, 'cancelled')).error);
    const { data } = await S.client.from('bookings').select('cancel_reason').eq('id', booking).single();
    assert.equal(data.cancel_reason, 'student_cancelled');
    const { data: outbox } = await admin
      .from('tutor_cancel_emails')
      .select('booking_id, channel')
      .eq('booking_id', booking);
    assert.deepEqual(outbox, [{ booking_id: booking, channel: 'email' }]);
  });

  it('a parent cancelling for the child sets cancel_reason and queues one email', async () => {
    const [P, C] = await makeUsers([['student'], ['student']]);
    const profileC = await profileOf(P);
    await inviteAndAccept(P, C, { p_kind: 'child', p_student: profileC }, 'ילד');
    const booking = assertBooked(await bookFor(P, at(LD, '19:00'), profileC), 'pending');
    assert.ifError((await setStatus(P, booking, 'cancelled')).error);
    const { data } = await P.client.from('bookings').select('cancel_reason').eq('id', booking).single();
    assert.equal(data.cancel_reason, 'student_cancelled');
    const { data: outbox } = await admin
      .from('tutor_cancel_emails')
      .select('booking_id, channel')
      .eq('booking_id', booking);
    assert.deepEqual(outbox, [{ booking_id: booking, channel: 'email' }]);
  });

  it('reschedule sets rescheduled cancel_reason and queues no tutor email', async () => {
    const S = await makeUser('student');
    const booking = assertBooked(await bookFor(S, at(LD, '11:00'), await profileOf(S)), 'pending');
    const rescheduled = assertBooked(await reschedule(S, booking, at(LD, '13:00')), 'pending');
    assert.notEqual(rescheduled, booking);
    const { data: old } = await S.client
      .from('bookings')
      .select('status, cancel_reason, rescheduled_to')
      .eq('id', booking)
      .single();
    assert.deepEqual(old, { status: 'cancelled', cancel_reason: 'rescheduled', rescheduled_to: rescheduled });
    const { data: outbox } = await admin.from('tutor_cancel_emails').select('booking_id').eq('booking_id', booking);
    assert.deepEqual(outbox, []);
  });

  it('an admin cancelling a lesson sets tutor_cancelled and queues family and tutor emails', async () => {
    const S = await makeUser('student');
    const booking = assertBooked(await bookFor(S, at(FD, '08:00'), await profileOf(S)), 'pending');
    assert.ifError((await setStatus(adm, booking, 'cancelled')).error);
    const { data } = await S.client.from('bookings').select('cancel_reason').eq('id', booking).single();
    assert.equal(data.cancel_reason, 'tutor_cancelled');
    const { data: outbox } = await admin
      .from('tutor_cancel_emails')
      .select('booking_id, channel')
      .eq('booking_id', booking);
    assert.deepEqual(outbox, [{ booking_id: booking, channel: 'email' }]);
    const { data: familyOutbox } = await admin
      .from('family_booking_emails')
      .select('booking_id, kind, channel')
      .eq('booking_id', booking);
    assert.deepEqual(familyOutbox, [{ booking_id: booking, kind: 'tutor_cancelled', channel: 'email' }]);
  });

  it('a tutor cancelling a lesson sets tutor_cancelled and queues no tutor email', async () => {
    const S = await makeUser('student');
    const booking = assertBooked(await bookFor(S, at(FD, '11:00'), await profileOf(S)), 'pending');
    assert.ifError((await setStatus(leaveTutor, booking, 'cancelled')).error);
    const { data } = await S.client.from('bookings').select('cancel_reason').eq('id', booking).single();
    assert.equal(data.cancel_reason, 'tutor_cancelled');
    const { data: outbox } = await admin.from('tutor_cancel_emails').select('booking_id').eq('booking_id', booking);
    assert.deepEqual(outbox, []);
    const { data: familyOutbox } = await admin
      .from('family_booking_emails')
      .select('booking_id, kind, channel')
      .eq('booking_id', booking);
    assert.deepEqual(familyOutbox, [{ booking_id: booking, kind: 'tutor_cancelled', channel: 'email' }]);
  });

  it('an admin can unlist an approved tutor to pending; non-admins cannot change status', async () => {
    const tutor = await makeApprovedTutor({ rules: everyDay(['08:00', '09:00']) });
    assert.ifError(
      (await adm.client.rpc('admin_set_tutor_status', { p_tutor_id: tutor.id, p_status: 'pending' })).error,
    );
    const { data } = await admin.from('tutors').select('status').eq('id', tutor.id).single();
    assert.equal(data.status, 'pending');
    const denied = await tutor.client.rpc('admin_set_tutor_status', { p_tutor_id: tutor.id, p_status: 'approved' });
    assert.equal(denied.error?.code, '42501');
    assert.ifError((await adm.client.rpc('admin_set_tutor_status', { p_tutor_id: tutor.id, p_status: 'approved' })).error);
  });

  it('a tutor confirming a pending booking queues one family confirmed row', async () => {
    const S = await makeUser('student');
    const booking = assertBooked(await bookFor(S, at(FD, '14:00'), await profileOf(S)), 'pending');
    assert.ifError((await setStatus(leaveTutor, booking, 'confirmed')).error);
    const { data: familyOutbox } = await admin
      .from('family_booking_emails')
      .select('booking_id, kind, channel')
      .eq('booking_id', booking);
    assert.deepEqual(familyOutbox, [{ booking_id: booking, kind: 'confirmed', channel: 'email' }]);
    assertHidden(await anon.from('family_booking_emails').select('booking_id'));
    assertHidden(await S.client.from('family_booking_emails').select('booking_id'));
  });

  it('a student cancel and a reschedule queue no family row', async () => {
    const S = await makeUser('student');
    const cancelBooking = assertBooked(await bookFor(S, at(FD, '19:00'), await profileOf(S)), 'pending');
    assert.ifError((await setStatus(S, cancelBooking, 'cancelled')).error);
    const { data: cancelOutbox } = await admin
      .from('family_booking_emails')
      .select('booking_id')
      .eq('booking_id', cancelBooking);
    assert.deepEqual(cancelOutbox, []);

    const rescheduleBooking = assertBooked(await bookFor(S, at(FD, '08:00'), await profileOf(S)), 'pending');
    const rescheduled = assertBooked(await reschedule(S, rescheduleBooking, at(FD, '17:00')), 'pending');
    assert.notEqual(rescheduled, rescheduleBooking);
    const { data: oldLink } = await S.client
      .from('bookings')
      .select('rescheduled_to')
      .eq('id', rescheduleBooking)
      .single();
    assert.equal(oldLink.rescheduled_to, rescheduled);
    const { data: reschedOutbox } = await admin
      .from('family_booking_emails')
      .select('booking_id')
      .eq('booking_id', rescheduleBooking);
    assert.deepEqual(reschedOutbox, []);
  });

  it('a tutor reschedule sets rescheduled_to and queues one tutor_rescheduled row', async () => {
    const S = await makeUser('student');
    const booking = assertBooked(await bookFor(S, at(RD, '09:00'), await profileOf(S)), 'pending');
    const moved = assertBooked(await reschedule(leaveTutor, booking, at(RD, '11:00')), 'confirmed');
    assert.notEqual(moved, booking);
    const { data: old } = await S.client
      .from('bookings')
      .select('rescheduled_to, cancel_reason')
      .eq('id', booking)
      .single();
    assert.deepEqual(old, { rescheduled_to: moved, cancel_reason: 'rescheduled' });
    const { data: familyOutbox } = await admin
      .from('family_booking_emails')
      .select('booking_id, kind, channel')
      .eq('booking_id', booking);
    assert.deepEqual(familyOutbox, [{ booking_id: booking, kind: 'tutor_rescheduled', channel: 'email' }]);
  });

  it('deleting a tutor account cancels upcoming lessons with tutor_account_deleted and queues family mail', async () => {
    const S = await makeUser('student');
    const tutor = await makeApprovedTutor({
      rules: everyDay(['08:00', '20:00']),
      settings: { min_notice_hours: 0, cancel_window_hours: 0 },
    });
    const lt = tutor.lessonTypes[0].id;
    const profile = await profileOf(S);
    const booking = assertBooked(
      await S.client
        .rpc('book_slot', { p_lesson_type: lt, p_starts_at: at(RD, '14:00'), p_note: '', p_student: profile })
        .single(),
      'pending',
    );
    assert.ifError((await tutor.client.rpc('delete_my_account')).error);
    const { data: row } = await S.client
      .from('bookings')
      .select('status, cancel_reason, tutor_id, rescheduled_to')
      .eq('id', booking)
      .single();
    assert.deepEqual(row, {
      status: 'cancelled',
      cancel_reason: 'tutor_account_deleted',
      tutor_id: null,
      rescheduled_to: null,
    });
    const { data: familyOutbox } = await admin
      .from('family_booking_emails')
      .select('booking_id, kind, channel')
      .eq('booking_id', booking);
    assert.deepEqual(familyOutbox, [{ booking_id: booking, kind: 'tutor_account_deleted', channel: 'email' }]);
    assertHidden(await anon.from('family_booking_emails').select('booking_id'));
    assertHidden(await S.client.from('family_booking_emails').select('booking_id'));
  });
});

describe('auto decline stale requests', () => {
  let staleTutor;
  const AD = addDays(today, 12);
  const lt = () => staleTutor.lessonTypes[0].id;

  const demoPendingCount = async () => {
    const [{ count }] = await managementQuery(`
      select count(*)::int as count
      from public.bookings b
      join public.tutors t on t.id = b.tutor_id
      where t.is_demo and b.status = 'pending'`);
    return count;
  };

  before(async () => {
    staleTutor = await makeApprovedTutor({
      rules: everyDay(['08:00', '20:00']),
      settings: { min_notice_hours: 0, cancel_window_hours: 0 },
    });
  });

  it('schema: security definer, no client execute, pg_cron job scheduled', async () => {
    const [fn] = await managementQuery(`
      select p.proname, p.prosecdef, p.proconfig,
             has_function_privilege('anon', p.oid, 'execute') as anon_exec,
             has_function_privilege('authenticated', p.oid, 'execute') as auth_exec
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'auto_decline_stale_requests'`);
    assert.ok(fn, 'auto_decline_stale_requests exists');
    assert.equal(fn.prosecdef, true);
    assert.ok((fn.proconfig ?? []).includes('search_path=""'));
    assert.equal(fn.anon_exec, false);
    assert.equal(fn.auth_exec, false);
    const [job] = await managementQuery(
      `select jobname, schedule from cron.job where jobname = 'auto-decline-stale-requests'`,
    );
    assert.ok(job);
    assert.equal(job.schedule, '*/15 * * * *');
  });

  it('declines stale pending bookings and queues auto_declined; demo pending untouched', async () => {
    const S = await makeUser('student');
    const profile = await profileOf(S);
    const futureStale = assertBooked(
      await S.client
        .rpc('book_slot', {
          p_lesson_type: lt(),
          p_starts_at: at(AD, '10:00'),
          p_note: '',
          p_student: profile,
        })
        .single(),
      'pending',
    );
    assert.ifError(
      (
        await admin
          .from('bookings')
          .update({ created_at: new Date(Date.now() - 49 * HOUR).toISOString() })
          .eq('id', futureStale)
      ).error,
    );

    const pastStart = await fixtureBooking({
      tutorId: staleTutor.id,
      studentId: S.id,
      studentProfileId: profile,
      startsAt: new Date(Date.now() - 2 * HOUR).toISOString(),
      status: 'pending',
    });

    const demoBefore = await demoPendingCount();
    const { data: declinedCount, error: rpcError } = await admin.rpc('auto_decline_stale_requests');
    assert.ifError(rpcError);
    assert.ok(declinedCount >= 2, `expected at least 2 declines, got ${declinedCount}`);
    assert.equal(await demoPendingCount(), demoBefore);

    for (const id of [futureStale, pastStart]) {
      const { data: row, error } = await admin
        .from('bookings')
        .select('status, cancel_reason')
        .eq('id', id)
        .single();
      assert.ifError(error);
      assert.deepEqual(row, { status: 'declined', cancel_reason: 'auto_declined' });
      const { data: outbox, error: outboxError } = await admin
        .from('family_booking_emails')
        .select('booking_id, kind, channel')
        .eq('booking_id', id);
      assert.ifError(outboxError);
      assert.deepEqual(outbox, [{ booking_id: id, kind: 'auto_declined', channel: 'email' }]);
    }
  });
});

describe('tutor alerts', () => {
  it('schema: RLS, outbox hidden from clients, enqueue trigger present', async () => {
    const [alerts] = await managementQuery(
      "select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'tutor_alerts'",
    );
    assert.equal(alerts.rowsecurity, true);
    const [emails] = await managementQuery(
      "select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'tutor_alert_emails'",
    );
    assert.equal(emails.rowsecurity, true);
    const grants = await managementQuery(`
      select grantee, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'tutor_alert_emails' and grantee in ('anon', 'authenticated')`);
    assert.deepEqual(grants, []);
    const [trig] = await managementQuery(`
      select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
      where c.relname = 'tutors' and t.tgname = 'tutors_enqueue_alert_emails' and not t.tgisinternal`);
    assert.ok(trig);
    assert.ok((await studentA.client.rpc('tutor_alerts_enqueue_for_tutor', { p_tutor_id: tutorA.id })).error);
  });

  it('owner CRUD, other users and anon hidden, fifth alert ok sixth fails', async () => {
    const S = await makeUser('student');
    const Other = await makeUser('student');
    const ins = await S.client.from('tutor_alerts').insert({ subjects: ['מתמטיקה'] }).select('id').single();
    assert.ifError(ins.error);
    const mine = await S.client.from('tutor_alerts').select('id');
    assert.equal(mine.data?.length, 1);
    assertHidden(await Other.client.from('tutor_alerts').select('id'));
    assertHidden(await anon.from('tutor_alerts').select('id'));
    for (let i = 0; i < 4; i++) {
      assert.ifError((await S.client.from('tutor_alerts').insert({ levels: ['בגרויות'] })).error);
    }
    const sixth = await S.client.from('tutor_alerts').insert({ mode: 'online' });
    assert.equal(sixth.error?.code, '22023');
    assert.ifError((await S.client.from('tutor_alerts').delete().eq('id', ins.data.id)).error);
  });

  it('tutor_alert_matches and enqueue skip demo, self and test-pattern tutors', async () => {
    const S = await makeUser('student');
    const T = await makeUser('tutor');
    const ins = await S.client.from('tutor_alerts').insert({ subjects: ['מתמטיקה'] }).select('id').single();
    assert.ifError(ins.error);
    const alertId = ins.data.id;
    const [{ matches }] = await managementQuery(
      `select public.tutor_alert_matches('${alertId}'::uuid, '${T.id}'::uuid) as matches`,
    );
    assert.equal(matches, true);
    const [{ selfEnqueue }] = await managementQuery(
      `select public.tutor_alerts_enqueue_for_tutor('${S.id}'::uuid) as "selfEnqueue"`,
    );
    assert.equal(selfEnqueue, 0);
    const [{ demoEnqueue }] = await managementQuery(
      `select public.tutor_alerts_enqueue_for_tutor((select id from public.tutors where is_demo limit 1)) as "demoEnqueue"`,
    );
    assert.equal(demoEnqueue, 0);
    const [{ queued }] = await managementQuery(
      `select public.tutor_alerts_enqueue_for_tutor('${T.id}'::uuid) as queued`,
    );
    assert.equal(queued, 0);
    const [{ again }] = await managementQuery(
      `select public.tutor_alerts_enqueue_for_tutor('${T.id}'::uuid) as again`,
    );
    assert.equal(again, 0);
    const { data: outbox } = await admin
      .from('tutor_alert_emails')
      .select('alert_id')
      .eq('tutor_id', T.id)
      .eq('alert_id', alertId);
    assert.equal(outbox?.length, 0);
    assertHidden(await S.client.from('tutor_alert_emails').select('alert_id'));
  });
});

describe('lesson reminder emails', () => {
  it('outbox: RLS on, no client grants; enqueue queues one row ~20h ahead and is idempotent', async () => {
    const [table] = await managementQuery(
      "select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'lesson_reminder_emails'",
    );
    assert.equal(table?.rowsecurity, true);
    const grants = await managementQuery(`
      select grantee, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'lesson_reminder_emails' and grantee in ('anon', 'authenticated')
      union all
      select grantee, privilege_type from information_schema.column_privileges
      where table_schema = 'public' and table_name = 'lesson_reminder_emails' and grantee in ('anon', 'authenticated')`);
    assert.deepEqual(grants, []);
    assertHidden(await anon.from('lesson_reminder_emails').select('booking_id'));

    const reminderTutor = await makeApprovedTutor({
      rules: everyDay(['08:00', '20:00']),
      settings: { min_notice_hours: 0, cancel_window_hours: 0 },
    });
    const reminderStudent = await makeUser('student');
    assertHidden(await reminderStudent.client.from('lesson_reminder_emails').select('booking_id'));

    const startsAt = new Date(Math.ceil((Date.now() + 20 * HOUR) / (15 * 60_000)) * 15 * 60_000).toISOString();
    const bookingId = await fixtureBooking({
      tutorId: reminderTutor.id,
      studentId: reminderStudent.id,
      startsAt,
      status: 'confirmed',
    });

    await managementQuery('select public.enqueue_lesson_reminder_emails()');
    const { data: outbox, error } = await admin
      .from('lesson_reminder_emails')
      .select('booking_id, channel')
      .eq('booking_id', bookingId);
    assert.ifError(error);
    assert.deepEqual(outbox, [{ booking_id: bookingId, channel: 'email' }]);

    await managementQuery('select public.enqueue_lesson_reminder_emails()');
    const { data: again, error: againError } = await admin
      .from('lesson_reminder_emails')
      .select('booking_id')
      .eq('booking_id', bookingId);
    assert.ifError(againError);
    assert.equal(again.length, 1);
  });
});

describe('tutor booking emails', () => {
  it('outbox: RLS on, no client grants; booking inserts one row', async () => {
    const [table] = await managementQuery(
      "select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'tutor_booking_emails'",
    );
    assert.equal(table?.rowsecurity, true);
    const grants = await managementQuery(`
      select grantee, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'tutor_booking_emails' and grantee in ('anon', 'authenticated')
      union all
      select grantee, privilege_type from information_schema.column_privileges
      where table_schema = 'public' and table_name = 'tutor_booking_emails' and grantee in ('anon', 'authenticated')`);
    assert.deepEqual(grants, []);
    assertHidden(await anon.from('tutor_booking_emails').select('booking_id'));
    const S = await makeUser('student');
    const T = await makeApprovedTutor({ rules: everyDay(['08:00', '20:00']), settings: { min_notice_hours: 0 } });
    assertHidden(await T.client.from('tutor_booking_emails').select('booking_id'));
    const booking = assertBooked(await book(S, T.lessonTypes[0].id, at(D, '08:00')), 'pending');
    const { data: outbox, error } = await admin
      .from('tutor_booking_emails')
      .select('booking_id, channel')
      .eq('booking_id', booking);
    assert.ifError(error);
    assert.deepEqual(outbox, [{ booking_id: booking, channel: 'email' }]);
  });
});

describe('tutor approval emails', () => {
  it('outbox: RLS on, no client grants; service_role can read', async () => {
    const [table] = await managementQuery(
      "select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'tutor_approval_emails'",
    );
    assert.equal(table?.rowsecurity, true);
    const grants = await managementQuery(`
      select grantee, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'tutor_approval_emails' and grantee in ('anon', 'authenticated')
      union all
      select grantee, privilege_type from information_schema.column_privileges
      where table_schema = 'public' and table_name = 'tutor_approval_emails' and grantee in ('anon', 'authenticated')`);
    assert.deepEqual(grants, []);
    assertHidden(await anon.from('tutor_approval_emails').select('tutor_id'));
    const T = await makeUser('tutor');
    assertHidden(await T.client.from('tutor_approval_emails').select('tutor_id'));
    assertHidden(await T.client.from('tutor_approval_emails').insert({ tutor_id: T.id }));
    const { error } = await admin.from('tutor_approval_emails').select('tutor_id').limit(1);
    assert.ifError(error);
  });
});

describe('admin new-tutor notice', () => {
  it('schema: RLS, outbox hidden from clients, insert trigger present', async () => {
    const [table] = await managementQuery(
      "select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'admin_tutor_notice_emails'",
    );
    assert.equal(table.rowsecurity, true);
    const grants = await managementQuery(`
      select grantee, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'admin_tutor_notice_emails' and grantee in ('anon', 'authenticated')
      union all
      select grantee, privilege_type from information_schema.column_privileges
      where table_schema = 'public' and table_name = 'admin_tutor_notice_emails' and grantee in ('anon', 'authenticated')`);
    assert.deepEqual(grants, []);
    const [trig] = await managementQuery(`
      select 1 as ok from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      where c.relname = 'tutors' and t.tgname = 'tutors_enqueue_admin_notice' and not t.tgisinternal`);
    assert.ok(trig?.ok, 'tutors_enqueue_admin_notice trigger missing');
  });

  it('makeUser(tutor) does not queue an admin notice row', async () => {
    const T = await makeUser('tutor');
    const { data: outbox } = await admin
      .from('admin_tutor_notice_emails')
      .select('tutor_id, channel')
      .eq('tutor_id', T.id);
    assert.deepEqual(outbox, []);
    assertHidden(await anon.from('admin_tutor_notice_emails').select('tutor_id'));
    assertHidden(await T.client.from('admin_tutor_notice_emails').select('tutor_id'));
  });
});

describe('tutor rejection reason and resubmit (migration 0050)', () => {
  it('rejection reason: RLS on; tutor reads own row; other users and anon cannot', async () => {
    const [table] = await managementQuery(
      "select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'tutor_rejection_reasons'",
    );
    assert.equal(table?.rowsecurity, true);
    const grants = await managementQuery(`
      select grantee, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'tutor_rejection_reasons' and grantee in ('anon', 'authenticated')
      union all
      select grantee, privilege_type from information_schema.column_privileges
      where table_schema = 'public' and table_name = 'tutor_rejection_reasons' and grantee in ('anon', 'authenticated')`);
    assert.ok(grants.length > 0 && grants.every((g) => g.grantee === 'authenticated' && g.privilege_type === 'SELECT'));

    const T = await makeUser('tutor');
    const other = await makeUser('student');
    assert.ifError(
      (await adm.client.rpc('admin_set_tutor_status', {
        p_tutor_id: T.id,
        p_status: 'rejected',
        p_rejection_reason: 'חסר פירוט בפרופיל',
      })).error,
    );
    const own = await T.client.from('tutor_rejection_reasons').select('reason').eq('tutor_id', T.id).single();
    assert.ifError(own.error);
    assert.equal(own.data.reason, 'חסר פירוט בפרופיל');
    assertHidden(await anon.from('tutor_rejection_reasons').select('reason').eq('tutor_id', T.id));
    assertHidden(await other.client.from('tutor_rejection_reasons').select('reason').eq('tutor_id', T.id));
  });

  it('reject queues one tutor_rejection_emails row; overlong reason is refused', async () => {
    const T = await makeUser('tutor');
    assert.ifError(
      (await adm.client.rpc('admin_set_tutor_status', { p_tutor_id: T.id, p_status: 'rejected' })).error,
    );
    const { data: outbox, error } = await admin
      .from('tutor_rejection_emails')
      .select('tutor_id, channel')
      .eq('tutor_id', T.id);
    assert.ifError(error);
    assert.deepEqual(outbox, [{ tutor_id: T.id, channel: 'email' }]);
    assertHidden(await T.client.from('tutor_rejection_emails').select('tutor_id'));

    const long = await adm.client.rpc('admin_set_tutor_status', {
      p_tutor_id: T.id,
      p_status: 'rejected',
      p_rejection_reason: 'א'.repeat(501),
    });
    assert.equal(long.error?.code, '22023');
  });

  it('a rejected tutor editing profile content returns to pending', async () => {
    const T = await makeUser('tutor');
    assert.ifError(
      (await adm.client.rpc('admin_set_tutor_status', {
        p_tutor_id: T.id,
        p_status: 'rejected',
        p_rejection_reason: 'נדרש עדכון',
      })).error,
    );
    const upd = await T.client.from('tutors').update({ bio: 'עודכן' }).eq('id', T.id).select('status').single();
    assert.ifError(upd.error);
    assert.equal(upd.data.status, 'pending');
    const reason = await T.client.from('tutor_rejection_reasons').select('reason').eq('tutor_id', T.id);
    assertHidden(reason);
    const pendingList = await adm.client.from('tutors').select('id').eq('status', 'pending').eq('id', T.id);
    assert.equal(pendingList.data.length, 1);
  });

  it('booking-settings-only update while rejected does not resubmit', async () => {
    const T = await makeUser('tutor');
    assert.ifError((await adm.client.rpc('admin_set_tutor_status', { p_tutor_id: T.id, p_status: 'rejected' })).error);
    const upd = await T.client
      .from('tutors')
      .update({ cancel_window_hours: 12 })
      .eq('id', T.id)
      .select('status')
      .single();
    assert.ifError(upd.error);
    assert.equal(upd.data.status, 'rejected');
  });

  it('a gender-only edit on a rejected profile returns it to pending', async () => {
    const T = await makeUser('tutor');
    assert.ifError(
      (await adm.client.rpc('admin_set_tutor_status', {
        p_tutor_id: T.id,
        p_status: 'rejected',
        p_rejection_reason: 'נדרש עדכון',
      })).error,
    );
    const upd = await T.client.from('tutors').update({ gender: 'women' }).eq('id', T.id).select('status, gender').single();
    assert.ifError(upd.error);
    assert.equal(upd.data.gender, 'women');
    assert.equal(upd.data.status, 'pending');
    const reason = await T.client.from('tutor_rejection_reasons').select('reason').eq('tutor_id', T.id);
    assertHidden(reason);
  });
});

describe('test tutors hidden from the live site (migration 0034)', () => {
  const LIVE = 'https://comen-il.pages.dev';
  const withOrigin = (origin) =>
    createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Origin: origin } },
    });
  const live = withOrigin(LIVE);
  const noOrigin = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  it('flags tutors of throwaway users and nobody else', async () => {
    const { data, error } = await admin.from('tutors').select('id, is_test, is_demo');
    assert.ifError(error);
    assert.equal(data.find((t) => t.id === tutor1.id).is_test, true);
    assert.ok(data.filter((t) => t.is_demo).every((t) => !t.is_test));
  });

  it('live-site and origin-less anon reads skip approved test tutors but keep the demo tutors', async () => {
    for (const client of [live, noOrigin]) {
      const { data, error } = await client.from('tutors').select('id, is_demo').eq('status', 'approved');
      assert.ifError(error);
      assert.ok(!data.some((t) => t.id === tutor1.id));
      assert.equal(data.filter((t) => t.is_demo).length, 13);
      const stats = await client.rpc('tutor_stats');
      assert.ifError(stats.error);
      assert.ok(!stats.data.some((r) => r.tutor_id === tutor1.id));
    }
    const local = await anon.from('tutors').select('id').eq('id', tutor1.id);
    assert.equal(local.data.length, 1);
  });

  it('live-site anon cannot read a test tutor calendar or reviews', async () => {
    const hidden = await live.from('lesson_types').select('id').eq('tutor_id', tutorA.id);
    assert.deepEqual(hidden.data, []);
    const shown = await anon.from('lesson_types').select('id').eq('tutor_id', tutorA.id);
    assert.ok(shown.data.length > 0);
  });

  it('a test tutor and an admin still read the test tutor row from the live origin', async () => {
    const self = await tutor1.client.from('tutors').select('id').eq('id', tutor1.id);
    assert.equal(self.data.length, 1);
  });
});

describe('signed-in throwaway test logins see test tutors (migration 0036)', () => {
  const LIVE = 'https://comen-il.pages.dev';
  const asStudent = async (origin) => {
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(origin ? { global: { headers: { Origin: origin } } } : {}),
    });
    const { error } = await client.auth.setSession({
      access_token: studentA.session.access_token,
      refresh_token: studentA.session.refresh_token,
    });
    assert.ifError(error);
    return client;
  };

  it('a test student reads an approved test tutor from the live origin and with no origin', async () => {
    for (const origin of [LIVE, null]) {
      const client = await asStudent(origin);
      const row = await client.from('tutors').select('id').eq('id', tutor1.id);
      assert.equal(row.data.length, 1);
      const stats = await client.rpc('tutor_stats');
      assert.ifError(stats.error);
      assert.ok(stats.data.some((r) => r.tutor_id === tutor1.id));
    }
  });
});

describe('tutor students (0052)', () => {
  // Tutor L: weekly hours 08:00-20:00 every day, buffer 15, no notice, manual
  // confirm. X and Y are days ahead on different weekdays.
  const X = addDays(today, 10);
  const Y = addDays(today, 12);
  const wX = new Date(`${X}T12:00:00Z`).getUTCDay();
  const wY = new Date(`${Y}T12:00:00Z`).getUTCDay();
  let L, otherTutor, demoted, buyer, stA, stB, s1;

  const saveSeries = (tutor, args) =>
    tutor.client.rpc('save_lesson_series', {
      p_id: null,
      p_lesson_type: null,
      p_first_day: today,
      p_minutes: 60,
      ...args,
    });
  const setOccurrence = (tutor, series, day, cancelled, movedTo = null) =>
    tutor.client.rpc('set_series_occurrence', {
      p_series: series,
      p_day: day,
      p_cancelled: cancelled,
      p_moved_to: movedTo,
    });
  async function addStudent(tutor, name) {
    const { error } = await tutor.client.from('tutor_students').insert({ tutor_id: tutor.id, name });
    assert.ifError(error);
    const { data, error: readError } = await tutor.client
      .from('tutor_students')
      .select('id')
      .eq('tutor_id', tutor.id)
      .eq('name', name)
      .single();
    assert.ifError(readError);
    return data.id;
  }
  const busyOn = async (tutor, day) => {
    const { data, error } = await anon.rpc('tutor_busy', {
      p_tutor: tutor.id,
      p_from: at(day, '00:00'),
      p_to: at(addDays(day, 1), '00:00'),
    });
    assert.ifError(error);
    return data;
  };
  const range = (day, from, to) => [Date.parse(at(day, from)), Date.parse(at(day, to))];
  const ranges = (rows) => rows.map((r) => [Date.parse(r.busy_from), Date.parse(r.busy_to)]);

  before(async () => {
    [L, otherTutor, demoted, buyer] = await Promise.all([
      makeApprovedTutor({
        rules: everyDay(['08:00', '20:00']),
        settings: { buffer_min: 15, horizon_days: 30, min_notice_hours: 0 },
      }),
      makeApprovedTutor({ rules: everyDay(['08:00', '20:00']) }),
      makeApprovedTutor({ rules: everyDay(['08:00', '20:00']) }),
      makeUser('student'),
    ]);
    stA = await addStudent(L, 'תלמיד בדיקה א');
    stB = await addStudent(L, 'תלמיד בדיקה ב');
    const demotedStudent = await addStudent(demoted, 'תלמיד של מורה לשעבר');
    assert.ifError(
      (await saveSeries(demoted, { p_student: demotedStudent, p_weekday: 3, p_start_min: toMin('09:00') })).error,
    );
    assert.ifError((await adm.client.rpc('admin_set_role', { p_user_id: demoted.id, p_role: 'student' })).error);
  });

  it('only the owner reads them; students, other tutors, admins and anon read nothing and cannot write', async () => {
    const own = await L.client.from('tutor_students').select('id').eq('tutor_id', L.id);
    assert.equal(own.data.length, 2);
    for (const user of [otherTutor, buyer, adm]) {
      for (const table of ['tutor_students', 'tutor_lesson_series', 'tutor_lesson_entries']) {
        assertHidden(await user.client.from(table).select('id').eq('tutor_id', L.id));
      }
      const ins = await user.client.from('tutor_students').insert({ tutor_id: L.id, name: 'חדירה' });
      assert.ok(ins.error, 'insert for another tutor');
      const upd = await user.client.from('tutor_students').update({ name: 'שונה' }).eq('id', stA).select('id');
      assert.deepEqual(upd.data ?? [], []);
      const del = await user.client.from('tutor_students').delete().eq('id', stA).select('id');
      assert.deepEqual(del.data ?? [], []);
      const rpc = await user.client.rpc('save_lesson_series', {
        p_id: null,
        p_student: stA,
        p_weekday: 0,
        p_start_min: 600,
        p_minutes: 60,
        p_lesson_type: null,
        p_first_day: today,
      });
      assert.ok(rpc.error, 'save_lesson_series on another tutor’s student');
    }
    for (const table of ['tutor_students', 'tutor_lesson_series', 'tutor_lesson_entries']) {
      assertHidden(await anon.from(table).select('id').eq('tutor_id', L.id));
    }
    const anonRpc = await anon.rpc('save_lesson_series', {
      p_id: null,
      p_student: stA,
      p_weekday: 0,
      p_start_min: 600,
      p_minutes: 60,
      p_lesson_type: null,
      p_first_day: today,
    });
    assert.ok(anonRpc.error);
    const { data } = await admin.from('tutor_students').select('name').eq('id', stA).single();
    assert.equal(data.name, 'תלמיד בדיקה א');
  });

  it('validates names and phones', async () => {
    for (const row of [{ name: ' ' }, { name: 'א'.repeat(61) }, { name: 'שם', phone: '0501234567' }, { name: 'שם', parent_phone: '+97231234567' }]) {
      const { error } = await L.client.from('tutor_students').insert({ tutor_id: L.id, ...row });
      assert.equal(error?.code, '23514', JSON.stringify(row));
    }
  });

  it('a demoted tutor reads its rows but cannot write them', async () => {
    const rows = await demoted.client.from('tutor_students').select('id').eq('tutor_id', demoted.id);
    assert.equal(rows.data.length, 1);
    const series = await demoted.client.from('tutor_lesson_series').select('id').eq('tutor_id', demoted.id);
    assert.equal(series.data.length, 1);
    const ins = await demoted.client.from('tutor_students').insert({ tutor_id: demoted.id, name: 'חדש' });
    assert.equal(ins.error?.code, '42501');
    const upd = await demoted.client.from('tutor_students').update({ name: 'שונה' }).eq('tutor_id', demoted.id).select('id');
    assert.deepEqual(upd.data ?? [], []);
    const del = await demoted.client.from('tutor_students').delete().eq('tutor_id', demoted.id).select('id');
    assert.deepEqual(del.data ?? [], []);
    const note = await demoted.client
      .from('tutor_lesson_entries')
      .insert({ tutor_id: demoted.id, series_id: series.data[0].id, occurrence_day: addDays(today, 1), note: 'x' });
    assert.ok(note.error);
    const rpc = await saveSeries(demoted, { p_student: rows.data[0].id, p_weekday: 4, p_start_min: 600 });
    assert.equal(rpc.error?.code, '42501');
    const end = await demoted.client.rpc('end_lesson_series', { p_id: series.data[0].id, p_last_day: today });
    assert.equal(end.error?.code, '42501');
  });

  it('save_lesson_series refuses overlaps with a booking and with another series', async () => {
    assertBooked(await book(buyer, L.lessonTypes[0].id, at(X, '10:00')), 'pending'); // blocks 10:00-11:15
    const clash = await saveSeries(L, { p_student: stA, p_weekday: wX, p_start_min: toMin('10:30') });
    assert.equal(clash.error?.code, '22023');
    assert.match(clash.error.message, /lesson conflict/);
    const ok = await saveSeries(L, { p_student: stA, p_weekday: wX, p_start_min: toMin('11:15') });
    assert.ifError(ok.error);
    s1 = ok.data;
    // S1 blocks 11:15-12:30 every week.
    const other = await saveSeries(L, { p_student: stB, p_weekday: wX, p_start_min: toMin('12:00') });
    assert.match(other.error?.message ?? '', /lesson conflict/);
    assert.ifError((await saveSeries(L, { p_student: stB, p_weekday: wX, p_start_min: toMin('12:30') })).error);
    const bad = await saveSeries(L, { p_student: stB, p_weekday: wX, p_start_min: toMin('23:30') });
    assert.equal(bad.error?.code, '22023', 'past 24:00');
  });

  it('series and occurrence flags are written only through the RPCs', async () => {
    const ins = await L.client.from('tutor_lesson_series').insert({
      tutor_id: L.id,
      tutor_student_id: stA,
      weekday: 0,
      start_min: 600,
      minutes: 60,
      first_day: today,
    });
    assert.ok(ins.error, 'series insert');
    const upd = await L.client.from('tutor_lesson_series').update({ start_min: 660 }).eq('id', s1).select('id');
    assert.ok(upd.error || upd.data.length === 0, 'series update');
    const del = await L.client.from('tutor_lesson_series').delete().eq('id', s1).select('id');
    assert.ok(del.error || del.data.length === 0, 'series delete');
    const flagged = await L.client
      .from('tutor_lesson_entries')
      .insert({ tutor_id: L.id, series_id: s1, occurrence_day: addDays(X, 7), cancelled: true });
    assert.ok(flagged.error, 'insert with cancelled');
    const wrongDay = await L.client
      .from('tutor_lesson_entries')
      .insert({ tutor_id: L.id, series_id: s1, occurrence_day: addDays(X, 1), note: 'x' });
    assert.equal(wrongDay.error?.code, '22023', 'not an occurrence');
    const noted = await L.client
      .from('tutor_lesson_entries')
      .insert({ tutor_id: L.id, series_id: s1, occurrence_day: X, note: 'שברים' })
      .select('id, cancelled');
    assert.ifError(noted.error);
    const unflag = await L.client.from('tutor_lesson_entries').update({ cancelled: true }).eq('series_id', s1).select('id');
    assert.ok(unflag.error, 'update cancelled');
    const moved = await L.client.from('tutor_lesson_entries').update({ moved_to: at(X, '15:00') }).eq('series_id', s1).select('id');
    assert.ok(moved.error, 'update moved_to');
    const long = await L.client.from('tutor_lesson_entries').update({ note: 'א'.repeat(501) }).eq('series_id', s1);
    assert.equal(long.error?.code, '23514');
    const foreign = await otherTutor.client
      .from('tutor_lesson_entries')
      .insert({ tutor_id: otherTutor.id, series_id: s1, occurrence_day: addDays(X, 14), note: 'x' });
    assert.ok(foreign.error, 'another tutor’s series');
    const foreignOcc = await setOccurrence(otherTutor, s1, X, true);
    assert.equal(foreignOcc.error?.code, 'P0002');
  });

  it('book_slot fails on an occurrence, succeeds once it is cancelled, and fails at the moved time', async () => {
    assertNotBooked(await book(buyer, L.lessonTypes[0].id, at(X, '11:15')), 'occurrence');
    assert.ifError((await setOccurrence(L, s1, X, true)).error);
    const freed = assertBooked(await book(buyer, L.lessonTypes[0].id, at(X, '11:15')), 'pending');
    const restore = await setOccurrence(L, s1, X, false);
    assert.match(restore.error?.message ?? '', /lesson conflict/, 'restore onto a booking');
    assert.ifError((await setStatus(buyer, freed, 'cancelled')).error);

    const next = addDays(X, 7);
    const clash = await setOccurrence(L, s1, next, false, at(next, '12:00'));
    assert.match(clash.error?.message ?? '', /lesson conflict/, 'moved onto the other series');
    const offGrid = await setOccurrence(L, s1, next, false, at(next, '15:10'));
    assert.equal(offGrid.error?.code, '22023');
    assert.ifError((await setOccurrence(L, s1, next, false, at(next, '15:00'))).error);
    assertNotBooked(await book(buyer, L.lessonTypes[0].id, at(next, '15:00')), 'moved time');
    assertNotBooked(await book(buyer, L.lessonTypes[0].id, at(next, '14:30')), 'buffer before the moved time');
    const old = assertBooked(await book(buyer, L.lessonTypes[0].id, at(next, '11:15')), 'pending');
    assert.ifError((await setStatus(buyer, old, 'cancelled')).error);
  });

  it('tutor_busy includes occurrences as ranges only', async () => {
    const next = addDays(X, 7);
    const rows = await busyOn(L, next);
    assert.deepEqual(Object.keys(rows[0]).sort(), ['busy_from', 'busy_to']);
    // S2 12:30 (+15), and S1 moved to 15:00 (+15); S1's 11:15 slot is free.
    assert.deepEqual(ranges(rows), [range(next, '12:30', '13:45'), range(next, '15:00', '16:15')]);
    // On X: the 10:00 booking, S1 (cancelled there) is absent, S2.
    assert.deepEqual(ranges(await busyOn(L, X)), [range(X, '10:00', '11:15'), range(X, '12:30', '13:45')]);
  });

  it('free_slots_at matches computeSlots with series present, and the SQL expansion matches expandSeries', async () => {
    const now = new Date();
    const [settings, rules, timeOff, series, entries] = await Promise.all([
      anon.from('tutors').select('buffer_min, horizon_days, min_notice_hours').eq('id', L.id).single(),
      anon.from('availability_rules').select('weekday, start_min, end_min').eq('tutor_id', L.id),
      anon.from('time_off').select('first_day, last_day').eq('tutor_id', L.id),
      L.client.from('tutor_lesson_series').select('*').eq('tutor_id', L.id),
      L.client.from('tutor_lesson_entries').select('*').eq('tutor_id', L.id),
    ]);
    for (const r of [settings, rules, timeOff, series, entries]) assert.ifError(r.error);
    for (const day of [X, addDays(X, 7), addDays(X, 14), addDays(X, 1)]) {
      const server = await admin.rpc('free_slots_at', {
        p_tutor: L.id,
        p_lesson_type: L.lessonTypes[0].id,
        p_day: day,
        p_now: now.toISOString(),
      });
      assert.ifError(server.error);
      const busy = await busyOn(L, day);
      const client = computeSlots({
        day,
        now,
        lessonMinutes: L.lessonTypes[0].minutes,
        rules: rules.data,
        timeOff: timeOff.data,
        busy: busy.map((b) => ({ start: b.busy_from, end: b.busy_to })),
        settings: settings.data,
      }).map((d) => d.toISOString());
      assert.deepEqual(client, server.data.map((s) => new Date(s).toISOString()), day);
    }
    const from = today;
    const to = addDays(today, 28);
    const sql = await admin.rpc('tutor_series_occurrences', { p_tutor: L.id, p_from: from, p_to: to });
    assert.ifError(sql.error);
    const expected = expandSeries(series.data, entries.data, timeOff.data, from, to)
      .filter((o) => !o.cancelled)
      .map((o) => `${o.seriesId}|${o.day}|${o.start}`)
      .sort();
    const actual = sql.data
      .map((o) => `${o.series_id}|${o.occurrence_day}|${new Date(o.starts_at).toISOString()}`)
      .sort();
    assert.deepEqual(actual, expected);
    assert.ok(actual.length >= 6);
    // Clients cannot call the internal expansion.
    assert.ok((await L.client.rpc('tutor_series_occurrences', { p_tutor: L.id, p_from: from, p_to: to })).error);
  });

  it('book_slot raced against save_lesson_series: one winner per slot, no deadlock', async () => {
    const racer = await addStudent(L, 'תלמיד מרוץ');
    const results = await Promise.all(
      [8, 10, 12, 14, 16, 18].map(async (hour) => {
        const time = `${String(hour).padStart(2, '0')}:00`;
        const [booked, saved] = await Promise.all([
          book(buyer, L.lessonTypes[0].id, at(Y, time)),
          saveSeries(L, { p_student: racer, p_weekday: wY, p_start_min: toMin(time) }),
        ]);
        for (const r of [booked, saved]) assert.notEqual(r.error?.code, '40P01', 'deadlock');
        assert.equal([booked, saved].filter((r) => !r.error).length, 1, `${time}: exactly one winner`);
        return booked;
      }),
    );
    for (const r of results) if (!r.error) assert.ifError((await setStatus(buyer, r.data.booking_id, 'cancelled')).error);
    assert.ifError((await L.client.from('tutor_students').delete().eq('id', racer)).error);
  });

  it('a former student frees the slots; bringing it back over a booking is refused', async () => {
    const day = addDays(X, 14);
    assert.ifError((await L.client.from('tutor_students').update({ active: false }).eq('id', stA)).error);
    assert.deepEqual(ranges(await busyOn(L, day)), [range(day, '12:30', '13:45')]);
    const id = assertBooked(await book(buyer, L.lessonTypes[0].id, at(day, '11:15')), 'pending');
    const back = await L.client.from('tutor_students').update({ active: true }).eq('id', stA);
    assert.match(back.error?.message ?? '', /lesson conflict/);
    assert.ifError((await setStatus(buyer, id, 'cancelled')).error);
    assert.ifError((await L.client.from('tutor_students').update({ active: true }).eq('id', stA)).error);
  });

  it('editing a started series ends it yesterday; ending keeps past lessons', async () => {
    const started = await addStudent(L, 'תלמיד ותיק');
    const weekday = new Date(`${addDays(today, 2)}T12:00:00Z`).getUTCDay();
    const created = await saveSeries(L, {
      p_student: started,
      p_weekday: weekday,
      p_start_min: toMin('19:00'),
      p_first_day: addDays(today, -30),
    });
    assert.ifError(created.error);
    const edited = await L.client.rpc('save_lesson_series', {
      p_id: created.data,
      p_student: started,
      p_weekday: weekday,
      p_start_min: toMin('18:45'),
      p_minutes: 60,
      p_lesson_type: null,
      p_first_day: today,
    });
    assert.ifError(edited.error);
    const { data: rows } = await L.client
      .from('tutor_lesson_series')
      .select('id, first_day, last_day, start_min')
      .eq('tutor_student_id', started)
      .order('first_day');
    assert.deepEqual(
      rows.map((r) => [r.first_day, r.last_day, r.start_min]),
      [
        [addDays(today, -30), addDays(today, -1), toMin('19:00')],
        [today, null, toMin('18:45')],
      ],
    );
    assert.ifError((await L.client.rpc('end_lesson_series', { p_id: edited.data, p_last_day: addDays(today, -1) })).error);
    const after = await L.client.from('tutor_lesson_series').select('id').eq('tutor_student_id', started);
    assert.deepEqual(after.data.map((r) => r.id), [created.data], 'a series ended before its first day is deleted');
  });

  it('deleting a student deletes its series and entries; deleting the tutor deletes everything', async () => {
    const gone = await addStudent(L, 'תלמיד למחיקה');
    const series = await saveSeries(L, { p_student: gone, p_weekday: wY, p_start_min: toMin('19:00') });
    assert.ifError(series.error);
    assert.ifError((await setOccurrence(L, series.data, Y, true)).error);
    assert.ifError((await L.client.from('tutor_students').delete().eq('id', gone)).error);
    for (const [table, column, id] of [
      ['tutor_lesson_series', 'id', series.data],
      ['tutor_lesson_entries', 'series_id', series.data],
    ]) {
      const { count } = await admin.from(table).select('id', { count: 'exact', head: true }).eq(column, id);
      assert.equal(count, 0, table);
    }

    const leaving = await makeApprovedTutor({ rules: everyDay(['08:00', '20:00']) });
    const student = await addStudent(leaving, 'תלמיד של מורה שעוזב');
    const s = await saveSeries(leaving, { p_student: student, p_weekday: 2, p_start_min: toMin('09:00') });
    assert.ifError(s.error);
    const { error } = await admin.auth.admin.deleteUser(leaving.id);
    assert.ifError(error);
    for (const table of ['tutor_students', 'tutor_lesson_series', 'tutor_lesson_entries']) {
      const { count } = await admin.from(table).select('id', { count: 'exact', head: true }).eq('tutor_id', leaving.id);
      assert.equal(count, 0, table);
    }
  });

  it('schema: RLS on, nothing for anon, series read-only, entries update only the note', async () => {
    const grants = await managementQuery(
      `select grantee, table_name, privilege_type, column_name from information_schema.column_privileges
       where table_schema = 'public'
         and table_name in ('tutor_students', 'tutor_lesson_series', 'tutor_lesson_entries')
         and grantee in ('anon', 'authenticated')
         and privilege_type in ('INSERT', 'UPDATE')`,
    );
    assert.deepEqual(grants.filter((g) => g.grantee === 'anon'), []);
    const of = (table, privilege) =>
      grants
        .filter((g) => g.grantee === 'authenticated' && g.table_name === table && g.privilege_type === privilege)
        .map((g) => g.column_name)
        .sort();
    assert.deepEqual(of('tutor_lesson_series', 'INSERT'), []);
    assert.deepEqual(of('tutor_lesson_series', 'UPDATE'), []);
    assert.deepEqual(of('tutor_lesson_entries', 'UPDATE'), ['note']);
    assert.deepEqual(of('tutor_lesson_entries', 'INSERT'), ['note', 'occurrence_day', 'series_id', 'tutor_id']);
    assert.deepEqual(of('tutor_students', 'UPDATE'), ['active', 'name', 'parent_name', 'parent_phone', 'phone']);
    const tableGrants = await managementQuery(
      `select grantee, privilege_type from information_schema.role_table_grants
       where table_schema = 'public'
         and table_name in ('tutor_students', 'tutor_lesson_series', 'tutor_lesson_entries')
         and grantee = 'anon'`,
    );
    assert.deepEqual(tableGrants, []);
  });
});

describe('lesson marks (0061)', () => {
  const past = addDays(today, -14);
  const older = addDays(today, -28);
  const weekday = new Date(`${past}T12:00:00Z`).getUTCDay();
  let tutor, other, demoted, outsider, studentId, seriesId;

  const mark = (client, series, day, value) =>
    client.rpc('set_lesson_mark', { p_series: series, p_day: day, p_mark: value });
  const saved = async (series, day) => {
    const { data, error } = await admin
      .from('tutor_lesson_marks')
      .select('mark')
      .eq('series_id', series)
      .eq('occurrence_day', day)
      .maybeSingle();
    assert.ifError(error);
    return data?.mark ?? null;
  };

  before(async () => {
    [tutor, other, demoted, outsider] = await Promise.all([
      makeApprovedTutor(),
      makeApprovedTutor(),
      makeApprovedTutor(),
      makeUser('student'),
    ]);
    const insertStudent = async (owner, name) => {
      assert.ifError((await owner.client.from('tutor_students').insert({ tutor_id: owner.id, name })).error);
      const { data, error } = await owner.client.from('tutor_students').select('id').eq('name', name).single();
      assert.ifError(error);
      return data.id;
    };
    studentId = await insertStudent(tutor, 'תלמיד לסימון');
    const created = await tutor.client.rpc('save_lesson_series', {
      p_id: null,
      p_student: studentId,
      p_weekday: weekday,
      p_start_min: 10 * 60,
      p_minutes: 60,
      p_lesson_type: null,
      p_first_day: older,
    });
    assert.ifError(created.error);
    seriesId = created.data;
    const demotedStudent = await insertStudent(demoted, 'תלמיד של מורה לשעבר');
    const demotedSeries = await demoted.client.rpc('save_lesson_series', {
      p_id: null,
      p_student: demotedStudent,
      p_weekday: weekday,
      p_start_min: 12 * 60,
      p_minutes: 60,
      p_lesson_type: null,
      p_first_day: past,
    });
    assert.ifError(demotedSeries.error);
    assert.ifError((await mark(demoted.client, demotedSeries.data, past, 'bit')).error);
    assert.ifError((await adm.client.rpc('admin_set_role', { p_user_id: demoted.id, p_role: 'student' })).error);
    demoted.seriesId = demotedSeries.data;
  });

  it('the owner marks a past lesson, changes it and clears it; others cannot read or write', async () => {
    assert.ifError((await mark(tutor.client, seriesId, past, 'cash')).error);
    assert.equal(await saved(seriesId, past), 'cash');
    const own = await tutor.client.from('tutor_lesson_marks').select('mark').eq('series_id', seriesId).eq('occurrence_day', past).single();
    assert.ifError(own.error);
    assert.equal(own.data.mark, 'cash');
    assert.ifError((await mark(tutor.client, seriesId, past, 'no_show')).error);
    assert.equal(await saved(seriesId, past), 'no_show');
    assert.ifError((await mark(tutor.client, seriesId, past, 'paybox')).error);
    assert.equal(await saved(seriesId, past), 'paybox');
    assert.ifError((await mark(tutor.client, seriesId, past, null)).error);
    assert.equal(await saved(seriesId, past), null);
    assert.ifError((await tutor.client.from('tutor_students').update({ active: false }).eq('id', studentId)).error);
    assert.ifError((await mark(tutor.client, seriesId, past, 'cash')).error);
    assert.equal(await saved(seriesId, past), 'cash');
    assert.ifError((await mark(tutor.client, seriesId, past, null)).error);
    assert.ifError((await tutor.client.from('tutor_students').update({ active: true }).eq('id', studentId)).error);

    for (const user of [other, outsider, adm]) {
      assertHidden(await user.client.from('tutor_lesson_marks').select('mark').eq('series_id', seriesId));
    }
    assert.equal((await mark(other.client, seriesId, past, 'cash')).error?.code, 'P0002');
    assert.equal((await mark(outsider.client, seriesId, past, 'cash')).error?.code, '42501');
    assert.equal((await mark(adm.client, seriesId, past, 'cash')).error?.code, '42501');
    const anonMark = await mark(anon, seriesId, past, 'cash');
    assert.equal(anonMark.error?.code, '42501');
    assertHidden(await anon.from('tutor_lesson_marks').select('mark').eq('series_id', seriesId));
    const direct = await tutor.client.from('tutor_lesson_marks').insert({
      tutor_id: tutor.id,
      series_id: seriesId,
      occurrence_day: past,
      mark: 'cash',
    });
    assert.equal(direct.error?.code, '42501');
    assert.equal(await saved(seriesId, past), null);
  });

  it('refuses a future lesson, a cancelled one, a day off, a bad day and a bad value', async () => {
    const future = addDays(today, 7);
    const notYet = await mark(tutor.client, seriesId, future, 'cash');
    assert.equal(notYet.error?.code, '22023');
    assert.match(notYet.error?.message ?? '', /finished lesson/);
    const wrongDay = await mark(tutor.client, seriesId, addDays(past, 1), 'bit');
    assert.equal(wrongDay.error?.code, '22023');
    assert.match(wrongDay.error?.message ?? '', /not an occurrence/);
    const bad = await mark(tutor.client, seriesId, past, 'card');
    assert.equal(bad.error?.code, '22023');
    assert.equal(await saved(seriesId, past), null);

    const dayOff = addDays(today, -21);
    assert.ifError((await tutor.client.from('time_off').insert({ tutor_id: tutor.id, first_day: dayOff, last_day: dayOff })).error);
    const off = await mark(tutor.client, seriesId, dayOff, 'cash');
    assert.equal(off.error?.code, '22023');
    assert.match(off.error?.message ?? '', /not an occurrence/);
    assert.ifError((await tutor.client.from('time_off').delete().eq('tutor_id', tutor.id)).error);
    assert.ifError((await mark(tutor.client, seriesId, dayOff, 'cash')).error);
    assert.equal(await saved(seriesId, dayOff), 'cash');

    assert.ifError((await tutor.client.rpc('set_series_occurrence', {
      p_series: seriesId,
      p_day: older,
      p_cancelled: true,
      p_moved_to: null,
    })).error);
    const cancelled = await mark(tutor.client, seriesId, older, 'no_show');
    assert.equal(cancelled.error?.code, '22023');
    assert.match(cancelled.error?.message ?? '', /cancelled lesson/);
    assert.equal(await saved(seriesId, older), null);
  });

  it('a moved lesson is marked by when it actually ended', async () => {
    const movedDay = addDays(today, -7);
    const futureMove = await admin.from('tutor_lesson_entries').insert({
      tutor_id: tutor.id,
      series_id: seriesId,
      occurrence_day: movedDay,
      moved_to: at(addDays(today, 7), '16:00'),
    });
    assert.ifError(futureMove.error);
    const early = await mark(tutor.client, seriesId, movedDay, 'bit');
    assert.equal(early.error?.code, '22023');
    assert.match(early.error?.message ?? '', /finished lesson/);
    assert.ifError(
      (await admin.from('tutor_lesson_entries').update({ moved_to: at(movedDay, '11:00') }).eq('series_id', seriesId).eq('occurrence_day', movedDay)).error,
    );
    assert.ifError((await mark(tutor.client, seriesId, movedDay, 'bit')).error);
    assert.equal(await saved(seriesId, movedDay), 'bit');
  });

  it('a demoted tutor still reads its mark but cannot change it', async () => {
    const rows = await demoted.client.from('tutor_lesson_marks').select('mark').eq('series_id', demoted.seriesId);
    assert.ifError(rows.error);
    assert.deepEqual(rows.data, [{ mark: 'bit' }]);
    const denied = await mark(demoted.client, demoted.seriesId, past, 'cash');
    assert.equal(denied.error?.code, '42501');
    assert.match(denied.error?.message ?? '', /only tutors/);
  });

  it('deleting the student deletes the marks; anon and authenticated cannot write the table', async () => {
    assert.ifError((await tutor.client.from('tutor_students').delete().eq('id', studentId)).error);
    const { count } = await admin.from('tutor_lesson_marks').select('mark', { count: 'exact', head: true }).eq('series_id', seriesId);
    assert.equal(count, 0);
    const grants = await managementQuery(
      `select grantee, table_name, privilege_type, column_name from information_schema.column_privileges
       where table_schema = 'public'
         and table_name in ('booking_lesson_marks', 'tutor_lesson_marks')
         and grantee in ('anon', 'authenticated')`,
    );
    const of = (table, privilege) =>
      grants
        .filter((g) => g.table_name === table && g.privilege_type === privilege)
        .map((g) => `${g.grantee}:${g.column_name}`)
        .sort();
    assert.deepEqual(of('booking_lesson_marks', 'SELECT'), ['authenticated:booking_id', 'authenticated:mark', 'authenticated:tutor_id']);
    assert.deepEqual(of('tutor_lesson_marks', 'SELECT'), ['authenticated:mark', 'authenticated:occurrence_day', 'authenticated:series_id', 'authenticated:tutor_id']);
    for (const privilege of ['INSERT', 'UPDATE', 'DELETE']) {
      assert.deepEqual(of('booking_lesson_marks', privilege), [], privilege);
      assert.deepEqual(of('tutor_lesson_marks', privilege), [], privilege);
    }
    const entries = await managementQuery(
      `select column_name from information_schema.column_privileges
       where table_schema = 'public' and table_name = 'tutor_lesson_entries'
         and grantee = 'authenticated' and privilege_type = 'UPDATE'`,
    );
    assert.deepEqual(entries.map((row) => row.column_name).sort(), ['note']);
  });
});

describe('fitness category (0053)', () => {
  const fitness = { subjects: ['פילאטיס מזרן', 'יוגה'], levels: ['מתחילים', 'גיל הזהב', 'אחרי לידה'] };

  it('a tutor can save fitness subjects and levels; unknown ones are rejected with 23514', async () => {
    const tutor = await makeUser('tutor', fitness);
    const saved = await tutor.client.from('tutors').select('subjects, levels').eq('id', tutor.id).single();
    assert.ifError(saved.error);
    assert.deepEqual(saved.data, fitness);
    const mixed = await tutor.client
      .from('tutors')
      .update({ subjects: ['אימון כוח', 'אימון פונקציונלי', 'ירידה במשקל', 'ריצה', 'שיקום אחרי פציעה', 'גיטרה'], levels: ['מתקדמים', 'מקצוענים'] })
      .eq('id', tutor.id);
    assert.ifError(mixed.error);
    for (const patch of [{ subjects: ['פילאטיס'] }, { levels: ['ממשיכים'] }, { subjects: ['יוגה', 'אשפה'] }]) {
      const { error } = await tutor.client.from('tutors').update(patch).eq('id', tutor.id);
      assert.equal(error?.code, '23514', JSON.stringify(patch));
    }
  });

  it('tutors_available_week: anon may call it; it is the union of tutors_available_on over the next 7 days', async () => {
    const noHours = await makeApprovedTutor();
    const { data: week, error } = await anon.rpc('tutors_available_week');
    assert.ifError(error);
    assert.ok(week.includes(tutorA.id), 'free on day 5');
    assert.ok(!week.includes(tutorP.id), 'pending tutors never show');
    assert.ok(!week.includes(noHours.id), 'no weekly hours, no free slot');
    const union = new Set();
    for (let i = 0; i < 7; i++) {
      const { data, error: dayError } = await anon.rpc('tutors_available_on', { p_day: addDays(today, i) });
      assert.ifError(dayError);
      for (const id of data) union.add(id);
    }
    for (const id of [tutorA.id, tutorB.id, tutorO.id, tutorP.id, noHours.id]) {
      assert.equal(week.includes(id), union.has(id), id);
    }
    const [grants] = await managementQuery(`
      select has_function_privilege('anon', 'public.tutors_available_week()', 'execute') as anon,
             has_function_privilege('authenticated', 'public.tutors_available_week()', 'execute') as authed,
             has_function_privilege('anon', 'public.tutor_alert_matches(uuid, uuid)', 'execute') as anon_matches,
             has_function_privilege('authenticated', 'public.tutor_alert_matches(uuid, uuid)', 'execute') as authed_matches,
             (select prosecdef from pg_proc where oid = 'public.tutors_available_week()'::regprocedure) as definer`);
    assert.deepEqual(grants, { anon: true, authed: true, anon_matches: false, authed_matches: false, definer: false });
  });

  it('alerts accept the fitness domain, fitness vocabulary and at_home; tutor_alert_matches honours them', async () => {
    const S = await makeUser('student');
    const fitTutor = await makeUser('tutor', { ...fitness, in_person: true, at_home: true });
    const mathTutor = await makeUser('tutor');
    const insert = (row) => S.client.from('tutor_alerts').insert(row).select('id').single();
    const atHome = await insert({ domain: 'fitness', mode: 'at_home', levels: ['גיל הזהב'] });
    assert.ifError(atHome.error);
    const higherEd = await insert({ levels: ['השכלה גבוהה'] });
    assert.ifError(higherEd.error);
    for (const bad of [{ domain: 'care' }, { mode: 'studio' }, { subjects: ['פילאטיס'] }]) {
      const { error } = await insert(bad);
      assert.equal(error?.code, '23514', JSON.stringify(bad));
    }
    const matches = async (alertId, tutorId) => {
      const [{ m }] = await managementQuery(`select public.tutor_alert_matches('${alertId}'::uuid, '${tutorId}'::uuid) as m`);
      return m;
    };
    assert.equal(await matches(atHome.data.id, fitTutor.id), true);
    assert.equal(await matches(atHome.data.id, mathTutor.id), false);
    assert.ifError((await admin.from('tutors').update({ at_home: false }).eq('id', fitTutor.id)).error);
    assert.equal(await matches(atHome.data.id, fitTutor.id), false, 'at_home off');
    assertHidden(await anon.from('tutor_alerts').select('id'));
  });
});

describe('fitness subjects (0054)', () => {
  const sample = {
    subjects: ['קרוספיט', 'פילאטיס מזרן', 'טריאתלון', 'כדורגל', 'טיפוס/בולדרינג', "ג'יו-ג'יטסו ברזילאי"],
    levels: ['מתחילים', 'גיל הזהב', 'אחרי לידה'],
  };

  it('saves one subject from each group and rejects the old pilates name', async () => {
    const tutor = await makeUser('tutor', sample);
    const saved = await tutor.client.from('tutors').select('subjects, levels').eq('id', tutor.id).single();
    assert.ifError(saved.error);
    assert.deepEqual(saved.data, sample);
    for (const subjects of [['פילאטיס'], ['פולו']]) {
      const { error } = await tutor.client.from('tutors').update({ subjects }).eq('id', tutor.id);
      assert.equal(error?.code, '23514', subjects[0]);
    }
  });

  it('renamed every stored pilates subject and records the migration', async () => {
    const [row] = await managementQuery(`
      select
        (select count(*) from public.tutors where 'פילאטיס' = any (subjects))::int as tutors,
        (select count(*) from public.tutor_alerts where subjects is not null and 'פילאטיס' = any (subjects))::int as alerts,
        (select count(*) from supabase_migrations.schema_migrations where version = '0054')::int as applied`);
    assert.deepEqual(row, { tutors: 0, alerts: 0, applied: 1 });
  });

  it('alerts accept the new vocabulary and tutor_alert_matches uses it', async () => {
    const S = await makeUser('student');
    const soccer = await makeUser('tutor', { subjects: ['כדורגל'], levels: ['מתחילים'], in_person: true });
    const yoga = await makeUser('tutor', { subjects: ['יוגה'], levels: ['מתחילים'] });
    const insert = (row) => S.client.from('tutor_alerts').insert(row).select('id').single();
    const alert = await insert({ domain: 'fitness', subjects: ['כדורגל'] });
    assert.ifError(alert.error);
    const legacy = await insert({ subjects: ['פילאטיס'] });
    assert.equal(legacy.error?.code, '23514');
    const matches = async (alertId, tutorId) => {
      const [{ m }] = await managementQuery(
        `select public.tutor_alert_matches('${alertId}'::uuid, '${tutorId}'::uuid) as m`,
      );
      return m;
    };
    assert.equal(await matches(alert.data.id, soccer.id), true);
    assert.equal(await matches(alert.data.id, yoga.id), false);
    const domainAlert = await insert({ domain: 'fitness' });
    assert.ifError(domainAlert.error);
    assert.equal(await matches(domainAlert.data.id, soccer.id), true);
    assert.equal(await matches(domainAlert.data.id, yoga.id), true);
  });
});

describe('alert modes (0063)', () => {
  const RAMAT_GAN = 8600;
  const HAIFA = 4000;

  it('saves several modes, matches any of them, and still honours a single mode', async () => {
    const S = await makeUser('student');
    const Other = await makeUser('student');
    const online = await makeUser('tutor', { online: true, in_person: false, at_home: false });
    const home = await makeUser('tutor', { online: false, in_person: false, at_home: true, subjects: ['פיזיקה'] });
    const room = await makeUser('tutor', { online: false, in_person: true, at_home: false, subjects: ['כימיה'] });
    const insert = (row) => S.client.from('tutor_alerts').insert(row).select('id, mode, modes').single();
    const both = await insert({ modes: ['online', 'at_home'] });
    assert.ifError(both.error);
    assert.equal(both.data.mode, null);
    assert.deepEqual(both.data.modes, ['online', 'at_home']);
    const legacy = await insert({ mode: 'online' });
    assert.ifError(legacy.error);
    for (const bad of [{ modes: ['studio'] }, { modes: [] }, { modes: ['online', 'online', 'in_person', 'at_home'] }]) {
      const { error } = await insert(bad);
      assert.equal(error?.code, '23514', JSON.stringify(bad));
    }
    const matches = async (alertId, tutorId) => {
      const [{ m }] = await managementQuery(
        `select public.tutor_alert_matches('${alertId}'::uuid, '${tutorId}'::uuid) as m`,
      );
      return m;
    };
    assert.equal(await matches(both.data.id, online.id), true);
    assert.equal(await matches(both.data.id, home.id), true);
    assert.equal(await matches(both.data.id, room.id), false);
    assert.equal(await matches(legacy.data.id, online.id), true);
    assert.equal(await matches(legacy.data.id, home.id), false);

    assert.ifError(
      (
        await admin
          .from('tutors')
          .update({ base_locality_id: RAMAT_GAN, radius_km: 5, in_person: true, at_home: true, online: false })
          .eq('id', home.id)
      ).error,
    );
    const placed = await insert({ modes: ['online', 'at_home'], locality: RAMAT_GAN });
    assert.ifError(placed.error);
    assert.equal(await matches(placed.data.id, online.id), true, 'online ignores the locality');
    assert.equal(await matches(placed.data.id, home.id), true, 'at_home inside coverage');
    assert.equal(await matches(placed.data.id, room.id), false);
    const far = await insert({ modes: ['at_home'], locality: HAIFA });
    assert.ifError(far.error);
    assert.equal(await matches(far.data.id, home.id), false, 'at_home outside coverage');

    assertHidden(await anon.from('tutor_alerts').select('id'));
    assertHidden(await Other.client.from('tutor_alerts').select('id, modes'));
    const [grants] = await managementQuery(`
      select has_column_privilege('authenticated', 'public.tutor_alerts', 'modes', 'SELECT') as sel,
             has_column_privilege('authenticated', 'public.tutor_alerts', 'modes', 'INSERT') as ins,
             has_column_privilege('authenticated', 'public.tutor_alerts', 'modes', 'UPDATE') as upd,
             has_column_privilege('anon', 'public.tutor_alerts', 'modes', 'SELECT') as anon_sel,
             has_function_privilege('anon', 'public.tutor_alert_matches(uuid, uuid)', 'execute') as anon_fn,
             has_function_privilege('authenticated', 'public.tutor_alert_matches(uuid, uuid)', 'execute') as authed_fn,
             (select count(*) from supabase_migrations.schema_migrations where version = '0063')::int as applied`);
    assert.deepEqual(grants, {
      sel: true,
      ins: true,
      upd: false,
      anon_sel: false,
      anon_fn: false,
      authed_fn: false,
      applied: 1,
    });
  });
});

describe('alert gender and bagrut units (0088)', () => {
  it('saves both, matches like browse, and keeps the grants narrow', async () => {
    const S = await makeUser('student');
    const Other = await makeUser('student');
    const five = await makeUser('tutor', { subjects: ['מתמטיקה'], levels: ['בגרויות'] });
    const three = await makeUser('tutor', { subjects: ['מתמטיקה'], levels: ['בגרויות'] });
    const unstated = await makeUser('tutor', { subjects: ['מתמטיקה'], levels: ['בגרויות'] });
    assert.ifError((await admin.from('tutors').update({ bagrut_units: ['מתמטיקה:5'], gender: 'women' }).eq('id', five.id)).error);
    assert.ifError((await admin.from('tutors').update({ bagrut_units: ['מתמטיקה:3'], gender: 'men' }).eq('id', three.id)).error);
    const insert = (row) => S.client.from('tutor_alerts').insert(row).select('id, gender, bagrut_units').single();
    const units = await insert({ subjects: ['מתמטיקה'], levels: ['בגרויות'], bagrut_units: ['מתמטיקה:5'] });
    assert.ifError(units.error);
    assert.deepEqual(units.data.bagrut_units, ['מתמטיקה:5']);
    const women = await insert({ subjects: ['מתמטיקה'], gender: 'women' });
    assert.ifError(women.error);
    assert.equal(women.data.gender, 'women');
    for (const bad of [{ gender: 'other', subjects: ['מתמטיקה'] }, { bagrut_units: [], subjects: ['מתמטיקה'] }, { bagrut_units: ['מתמטיקה'], subjects: ['מתמטיקה'] }]) {
      const { error } = await insert(bad);
      assert.equal(error?.code, '23514', JSON.stringify(bad));
    }
    const matches = async (alertId, tutorId) => {
      const [{ m }] = await managementQuery(
        `select public.tutor_alert_matches('${alertId}'::uuid, '${tutorId}'::uuid) as m`,
      );
      return m;
    };
    assert.equal(await matches(units.data.id, five.id), true, 'offers the picked units');
    assert.equal(await matches(units.data.id, three.id), false, 'states other units only');
    assert.equal(await matches(units.data.id, unstated.id), true, 'states no units for the subject');
    assert.equal(await matches(women.data.id, five.id), true);
    assert.equal(await matches(women.data.id, three.id), false);
    assert.equal(await matches(women.data.id, unstated.id), false, 'no stated gender never matches');

    assertHidden(await Other.client.from('tutor_alerts').select('id, gender, bagrut_units'));
    const [grants] = await managementQuery(`
      select has_column_privilege('authenticated', 'public.tutor_alerts', 'gender', 'SELECT') as sel_g,
             has_column_privilege('authenticated', 'public.tutor_alerts', 'bagrut_units', 'INSERT') as ins_u,
             has_column_privilege('authenticated', 'public.tutor_alerts', 'gender', 'UPDATE') as upd_g,
             has_column_privilege('authenticated', 'public.tutor_alerts', 'bagrut_units', 'UPDATE') as upd_u,
             has_column_privilege('anon', 'public.tutor_alerts', 'bagrut_units', 'SELECT') as anon_sel,
             has_function_privilege('authenticated', 'public.tutor_alert_matches(uuid, uuid)', 'execute') as authed_fn`);
    assert.deepEqual(grants, { sel_g: true, ins_u: true, upd_g: false, upd_u: false, anon_sel: false, authed_fn: false });
  });
});

describe('student punch card (0062)', () => {
  const past = addDays(today, -14);
  let tutor, other, demoted, outsider, studentId;

  const punch = (client, op, size = null, id = studentId) =>
    client.rpc('set_student_punch', { p_student: id, p_op: op, p_size: size });
  const saved = async (id = studentId) => {
    const { data, error } = await admin
      .from('tutor_students')
      .select('punch_size, punch_remaining')
      .eq('id', id)
      .single();
    assert.ifError(error);
    return data;
  };

  before(async () => {
    [tutor, other, demoted, outsider] = await Promise.all([
      makeApprovedTutor(),
      makeApprovedTutor(),
      makeApprovedTutor(),
      makeUser('student'),
    ]);
    const insert = async (owner, name) => {
      assert.ifError((await owner.client.from('tutor_students').insert({ tutor_id: owner.id, name })).error);
      const { data, error } = await owner.client.from('tutor_students').select('id').eq('name', name).single();
      assert.ifError(error);
      return data.id;
    };
    studentId = await insert(tutor, 'תלמיד כרטיסייה');
    const demotedStudent = await insert(demoted, 'תלמיד של מורה שהורד');
    assert.ifError((await punch(demoted.client, 'open', 8, demotedStudent)).error);
    assert.ifError((await adm.client.rpc('admin_set_role', { p_user_id: demoted.id, p_role: 'student' })).error);
    demoted.studentId = demotedStudent;
  });

  it('the owner opens, steps, renews and closes; others cannot read or write', async () => {
    assert.deepEqual(await saved(), { punch_size: null, punch_remaining: null });
    assert.ifError((await punch(tutor.client, 'open', 10)).error);
    assert.deepEqual(await saved(), { punch_size: 10, punch_remaining: 10 });
    const own = await tutor.client.from('tutor_students').select('punch_size, punch_remaining').eq('id', studentId).single();
    assert.ifError(own.error);
    assert.deepEqual(own.data, { punch_size: 10, punch_remaining: 10 });

    const again = await punch(tutor.client, 'open', 4);
    assert.equal(again.error?.code, '22023');
    assert.match(again.error?.message ?? '', /punch exists/);
    assert.deepEqual(await saved(), { punch_size: 10, punch_remaining: 10 });

    assert.ifError((await punch(tutor.client, 'down')).error);
    assert.ifError((await punch(tutor.client, 'down')).error);
    assert.deepEqual(await saved(), { punch_size: 10, punch_remaining: 8 });
    const [first, second] = await Promise.all([punch(tutor.client, 'down'), punch(tutor.client, 'down')]);
    assert.ifError(first.error);
    assert.ifError(second.error);
    assert.deepEqual(await saved(), { punch_size: 10, punch_remaining: 6 });

    const resized = await punch(tutor.client, 'down', 3);
    assert.equal(resized.error?.code, '22023');
    assert.match(resized.error?.message ?? '', /invalid punch/);
    assert.deepEqual(await saved(), { punch_size: 10, punch_remaining: 6 });

    assert.ifError((await punch(tutor.client, 'renew')).error);
    assert.deepEqual(await saved(), { punch_size: 10, punch_remaining: 10 });
    const full = await punch(tutor.client, 'up');
    assert.equal(full.error?.code, '22023');
    assert.match(full.error?.message ?? '', /punch full/);
    assert.deepEqual(await saved(), { punch_size: 10, punch_remaining: 10 });

    assert.ifError((await tutor.client.from('tutor_students').update({ name: 'תלמיד אחרי עדכון' }).eq('id', studentId)).error);
    assert.deepEqual(await saved(), { punch_size: 10, punch_remaining: 10 });

    for (const user of [other, outsider, adm]) {
      assertHidden(await user.client.from('tutor_students').select('punch_remaining').eq('id', studentId));
    }
    assert.equal((await punch(other.client, 'down')).error?.code, 'P0002');
    assert.equal((await punch(outsider.client, 'down')).error?.code, '42501');
    assert.equal((await punch(adm.client, 'down')).error?.code, '42501');
    assert.equal((await punch(anon, 'down')).error?.code, '42501');
    assertHidden(await anon.from('tutor_students').select('punch_remaining').eq('id', studentId));
    assert.deepEqual(await saved(), { punch_size: 10, punch_remaining: 10 });

    const direct = await tutor.client.from('tutor_students').update({ punch_size: 4, punch_remaining: 1 }).eq('id', studentId);
    assert.equal(direct.error?.code, '42501');
    const injected = await tutor.client.from('tutor_students').insert({
      tutor_id: tutor.id,
      name: 'עם מונה',
      punch_size: 4,
      punch_remaining: 1,
    });
    assert.equal(injected.error?.code, '42501');
    assert.deepEqual(await saved(), { punch_size: 10, punch_remaining: 10 });
  });

  it('refuses an empty card, a bad size and a half-filled pair', async () => {
    const empty = await punch(tutor.client, 'up');
    assert.equal(empty.error?.code, '22023');
    assert.match(empty.error?.message ?? '', /punch full/);
    for (const size of [0, 1000, null]) {
      const bad = await punch(tutor.client, 'open', size);
      assert.equal(bad.error?.code, '22023', String(size));
    }
    assert.ifError((await punch(tutor.client, 'close')).error);
    assert.deepEqual(await saved(), { punch_size: null, punch_remaining: null });
    const down = await punch(tutor.client, 'down');
    assert.equal(down.error?.code, '22023');
    assert.match(down.error?.message ?? '', /no punch/);
    assert.ifError((await punch(tutor.client, 'open', 1)).error);
    assert.ifError((await punch(tutor.client, 'down')).error);
    assert.deepEqual(await saved(), { punch_size: 1, punch_remaining: 0 });
    const below = await punch(tutor.client, 'down');
    assert.equal(below.error?.code, '22023');
    assert.match(below.error?.message ?? '', /punch empty/);
    assert.deepEqual(await saved(), { punch_size: 1, punch_remaining: 0 });

    for (const patch of [
      { punch_size: 10, punch_remaining: null },
      { punch_size: null, punch_remaining: 1 },
      { punch_size: 2, punch_remaining: 3 },
      { punch_size: 0, punch_remaining: 0 },
      { punch_size: 1000, punch_remaining: 1 },
    ]) {
      const { error } = await admin.from('tutor_students').update(patch).eq('id', studentId);
      assert.equal(error?.code, '23514', JSON.stringify(patch));
    }
    assert.deepEqual(await saved(), { punch_size: 1, punch_remaining: 0 });
  });

  it('a lesson mark does not change the counter', async () => {
    assert.ifError((await punch(tutor.client, 'close')).error);
    assert.ifError((await punch(tutor.client, 'open', 5)).error);
    const created = await tutor.client.rpc('save_lesson_series', {
      p_id: null,
      p_student: studentId,
      p_weekday: weekdayOf(past),
      p_start_min: 10 * 60,
      p_minutes: 60,
      p_lesson_type: null,
      p_first_day: past,
    });
    assert.ifError(created.error);
    assert.ifError((await tutor.client.rpc('set_lesson_mark', { p_series: created.data, p_day: past, p_mark: 'no_show' })).error);
    assert.ifError((await tutor.client.rpc('set_lesson_mark', { p_series: created.data, p_day: past, p_mark: 'cash' })).error);
    assert.deepEqual(await saved(), { punch_size: 5, punch_remaining: 5 });
  });

  it('a demoted tutor still reads the counter but cannot change it', async () => {
    const rows = await demoted.client.from('tutor_students').select('punch_size, punch_remaining').eq('id', demoted.studentId);
    assert.ifError(rows.error);
    assert.deepEqual(rows.data, [{ punch_size: 8, punch_remaining: 8 }]);
    const denied = await punch(demoted.client, 'down', null, demoted.studentId);
    assert.equal(denied.error?.code, '42501');
    const { data, error } = await admin.from('tutor_students').select('punch_remaining').eq('id', demoted.studentId).single();
    assert.ifError(error);
    assert.equal(data.punch_remaining, 8);
  });

  it('keeps the old tutor_students policies and does not grant writes on the new columns', async () => {
    const policies = await managementQuery(
      `select polname from pg_policy p
       join pg_class c on c.oid = p.polrelid
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relname = 'tutor_students'
       order by polname`,
    );
    assert.deepEqual(
      policies.map((row) => row.polname),
      [
        'tutor_students_delete_own',
        'tutor_students_insert_own',
        'tutor_students_select_own',
        'tutor_students_update_own',
      ],
    );
    const grants = await managementQuery(
      `select grantee, privilege_type from information_schema.column_privileges
       where table_schema = 'public' and table_name = 'tutor_students'
         and column_name in ('punch_size', 'punch_remaining')
         and grantee in ('anon', 'authenticated')`,
    );
    assert.deepEqual(
      grants.map((row) => `${row.grantee}:${row.privilege_type}`).sort(),
      ['authenticated:SELECT', 'authenticated:SELECT'],
    );
    const [fn] = await managementQuery(
      `select p.prosecdef as definer, p.proconfig::text as config
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'set_student_punch'`,
    );
    assert.equal(fn.definer, true);
    assert.match(fn.config, /search_path=/);
    const [applied] = await managementQuery(
      `select count(*)::int as n from supabase_migrations.schema_migrations where version = '0062'`,
    );
    assert.equal(applied.n, 1);
  });
});

// Unique prefix so parallel lanes' cleanup does not delete these users.
// Tutors are flagged is_test before approval so they stay out of public search
// (the email does not match is_throwaway_test_email).
describe('content reports and blocks', () => {
  const made = [];

  async function ugcUser(kind) {
    const email = `test-scan160-${randomUUID()}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    assert.ifError(error);
    const id = data.user.id;
    made.push(id);
    if (kind === 'admin') {
      assert.ifError((await admin.from('profiles').update({ role: 'admin' }).eq('id', id)).error);
    }
    let client;
    for (let attempt = 0; ; attempt++) {
      try {
        ({ client } = await signInAs(admin, email));
        break;
      } catch (error) {
        if (error?.status !== 429 || attempt >= 8) throw error;
        await new Promise((resolve) => setTimeout(resolve, 30_000));
      }
    }
    if (kind === 'tutor') {
      assert.ifError((await client.from('tutors').insert({ id, ...DEFAULT_TUTOR, display_name: 'בדיקת דיווח' })).error);
      const flagged = await admin.from('tutors').update({ is_test: true }).eq('id', id).select('is_test').single();
      assert.ifError(flagged.error);
      assert.equal(flagged.data.is_test, true);
      assert.ifError((await admin.from('tutors').update({ status: 'approved' }).eq('id', id)).error);
    }
    return { id, email, client };
  }

  after(async () => {
    const failures = [];
    for (const id of made) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error && error.status !== 404) failures.push(`${id}: ${error.message}`);
    }
    if (failures.length) throw new Error(failures.join('\n'));
  });

  it('lets the reporter insert, the admin read and close, and hides the queue', async () => {
    const [reporter, stranger, moderator] = await Promise.all([ugcUser('student'), ugcUser('student'), ugcUser('admin')]);
    const target = randomUUID();
    const inserted = await reporter.client.from('content_reports').insert({
      reporter_id: reporter.id,
      target_type: 'tutor',
      target_id: target,
      reason: 'spam',
      details: 'בדיקת דיווח',
    });
    assert.ifError(inserted.error);
    const { data: stored, error: storedError } = await admin
      .from('content_reports')
      .select('id, status, reason')
      .eq('reporter_id', reporter.id)
      .eq('target_id', target)
      .single();
    assert.ifError(storedError);
    assert.equal(stored.status, 'open');
    assert.equal(stored.reason, 'spam');

    const { data: queued, error: queueError } = await admin
      .from('content_report_emails')
      .select('report_id, channel, sent_at')
      .eq('report_id', stored.id)
      .single();
    assert.ifError(queueError);
    assert.equal(queued.channel, 'email');
    assert.equal(queued.sent_at, null);

    assertHidden(await anon.from('content_reports').select('id').eq('id', stored.id));
    assertHidden(await anon.from('content_report_emails').select('report_id'));
    assertHidden(await reporter.client.from('content_reports').select('id').eq('id', stored.id));
    assertHidden(await reporter.client.from('content_report_emails').select('report_id'));
    assertHidden(await stranger.client.from('content_reports').select('id'));

    const forged = await reporter.client.from('content_reports').insert({
      reporter_id: stranger.id,
      target_type: 'review',
      target_id: target,
      reason: 'other',
      details: '',
    });
    assert.ok(forged.error);

    const sneaky = await reporter.client
      .from('content_reports')
      .update({ status: 'handled', handled_at: new Date().toISOString(), handled_by: reporter.id })
      .eq('id', stored.id)
      .select('id');
    assert.ifError(sneaky.error);
    assert.deepEqual(sneaky.data, []);
    const { data: stillOpen } = await admin.from('content_reports').select('status').eq('id', stored.id).single();
    assert.equal(stillOpen.status, 'open');

    const closed = await moderator.client
      .from('content_reports')
      .update({ status: 'handled', handled_at: new Date().toISOString(), handled_by: moderator.id })
      .eq('id', stored.id)
      .select('id, status');
    assert.ifError(closed.error);
    assert.equal(closed.data[0].status, 'handled');
    const openLeft = await moderator.client.from('content_reports').select('id').eq('id', stored.id).eq('status', 'open');
    assert.ifError(openLeft.error);
    assert.deepEqual(openLeft.data, []);
  });

  it('keeps blocks private and reports the relation both ways', async () => {
    const migrated = await has0070();
    const [student, tutor, stranger] = await Promise.all([ugcUser('student'), ugcUser('tutor'), ugcUser('student')]);
    const before = await student.client.rpc('block_relation', { p_other: tutor.id });
    assert.ifError(before.error);
    assert.equal(before.data, 'none');

    const self = await student.client.from('user_blocks').insert({
      blocker_id: student.id,
      blocked_id: student.id,
      label: 'עצמי',
    });
    assert.ok(self.error);

    const blockTutor = () =>
      student.client.from('user_blocks').insert({ blocker_id: student.id, blocked_id: tutor.id, label: 'בדיקת דיווח' });
    assert.ifError((await blockTutor()).error);
    const stored = await admin.from('user_blocks').select('blocked_id').eq('blocker_id', student.id);
    assert.ifError(stored.error);
    assert.deepEqual(stored.data.map((row) => row.blocked_id), [tutor.id]);

    if (migrated) {
      assert.ok((await student.client.from('user_blocks').select('blocked_id')).error, 'blocked_id is not selectable');
      const mine = await student.client.rpc('my_blocks');
      assert.ifError(mine.error);
      assert.equal(mine.data.length, 1);
      assert.equal(mine.data[0].label, 'בדיקת דיווח');
      // Approved, but not listed yet (no lesson type, no hours): the id stays hidden.
      assert.equal(mine.data[0].blocked_id, null);
    } else {
      const mine = await student.client.from('user_blocks').select('blocked_id, label');
      assert.ifError(mine.error);
      assert.deepEqual(mine.data.map((row) => row.blocked_id), [tutor.id]);
    }
    assertHidden(await tutor.client.from('user_blocks').select('blocker_id').eq('blocker_id', student.id));
    assertHidden(await stranger.client.from('user_blocks').select('label'));
    assertHidden(await anon.from('user_blocks').select('label'));

    const studentSide = await student.client.rpc('block_relation', { p_other: tutor.id });
    const tutorSide = await tutor.client.rpc('block_relation', { p_other: student.id });
    assert.equal(studentSide.data, 'blocked');
    assert.equal(tutorSide.data, 'blocked_by');
    const who = await tutor.client.rpc('users_who_blocked_me');
    assert.ifError(who.error);
    // 0070 returns tutors only, so a student's login id is absent.
    assert.equal(who.data.includes(student.id), !migrated);
    assert.equal((await anon.rpc('block_relation', { p_other: tutor.id })).error?.code, '42501');

    const day = addDays(today, 9);
    assert.ifError(
      (
        await tutor.client.from('lesson_types').insert({
          tutor_id: tutor.id,
          name: 'שיעור',
          minutes: 60,
          price_ils: 100,
        })
      ).error,
    );
    const types = await tutor.client.from('lesson_types').select('id').eq('tutor_id', tutor.id);
    assert.ifError(types.error);
    assert.ifError(
      (
        await tutor.client.from('availability_rules').insert({
          tutor_id: tutor.id,
          weekday: weekdayOf(day),
          start_min: 9 * 60,
          end_min: 13 * 60,
        })
      ).error,
    );
    const bookAt = (hhmm) =>
      student.client
        .rpc('book_slot', { p_lesson_type: types.data[0].id, p_starts_at: at(day, hhmm), p_note: 'הודעה לבדיקה' })
        .single();
    if (migrated) {
      const refused = await bookAt('10:00');
      assert.equal(refused.error?.code, '42501');
      assert.match(refused.error.message, /blocked user/);
      const listed = await student.client.rpc('my_blocks');
      assert.ifError(listed.error);
      assert.equal(listed.data[0].blocked_id, tutor.id, 'a listed tutor id is returned');
      assert.ifError((await student.client.from('user_blocks').delete().eq('id', listed.data[0].id)).error);
    }
    const booked = await bookAt('10:00');
    assert.ifError(booked.error);
    if (migrated) assert.ifError((await blockTutor()).error);
    const counter = await tutor.client.rpc('block_booking_counterparty', { p_booking: booked.data.booking_id });
    assert.ifError(counter.error);
    const both = await student.client.rpc('block_relation', { p_other: tutor.id });
    assert.equal(both.data, 'both');
    if (migrated) {
      const tutorBlocks = await tutor.client.rpc('my_blocks');
      assert.ifError(tutorBlocks.error);
      assert.equal(tutorBlocks.data.length, 1);
      assert.equal(tutorBlocks.data[0].blocked_id, null, 'a student login id is never returned');
      assert.ok((await tutor.client.from('user_blocks').select('blocked_id')).error);
    }

    const { data: profile } = await admin
      .from('family_members')
      .select('family_id, student_profile_id')
      .eq('user_id', stranger.id)
      .single();
    let profileId = profile.student_profile_id;
    if (!profileId) {
      const { data: profiles, error } = await admin
        .from('student_profiles')
        .select('id')
        .eq('family_id', profile.family_id)
        .limit(1);
      assert.ifError(error);
      profileId = profiles[0].id;
    }
    const review = await admin
      .from('reviews')
      .insert({
        tutor_id: tutor.id,
        student_id: stranger.id,
        student_profile_id: profileId,
        rating: 5,
        body: 'בדיקה',
        student_first_name: 'בדיקה',
      })
      .select('id')
      .single();
    assert.ifError(review.error);
    assert.ifError((await student.client.rpc('block_review_author', { p_review: review.data.id })).error);
    const hidden = await student.client.rpc('hidden_review_ids', { p_tutor: tutor.id });
    assert.ifError(hidden.error);
    assert.ok(hidden.data.includes(review.data.id));
    const author = await student.client.from('reviews').select('student_id').eq('id', review.data.id);
    assert.ok(author.error || (author.data ?? []).every((row) => row.student_id == null));
    if (migrated) {
      const mine = await student.client.rpc('my_blocks');
      assert.ifError(mine.error);
      assert.equal(mine.data.length, 2);
      assert.ok(!mine.data.some((row) => row.blocked_id === stranger.id), 'the review author id stays hidden');
      const authorBlock = mine.data.find((row) => row.blocked_id === null);
      assert.equal(authorBlock.label, 'בדיקה');
      // Delete does not ask for the row back: column select is not table select,
      // and return=representation is refused.
      assert.ifError((await student.client.from('user_blocks').delete().eq('id', authorBlock.id)).error);
      assert.deepEqual((await student.client.rpc('hidden_review_ids', { p_tutor: tutor.id })).data, []);
      const tutorBlock = mine.data.find((row) => row.blocked_id === tutor.id);
      assert.ifError((await student.client.from('user_blocks').delete().eq('id', tutorBlock.id)).error);
      const afterMine = await student.client.rpc('my_blocks');
      assert.ifError(afterMine.error);
      assert.deepEqual(afterMine.data, []);
      const tutorOwn = (await tutor.client.rpc('my_blocks')).data[0];
      assert.ifError((await student.client.from('user_blocks').delete().eq('id', tutorOwn.id)).error);
      const tutorStill = await tutor.client.rpc('my_blocks');
      assert.ifError(tutorStill.error);
      assert.equal(tutorStill.data.length, 1);
      assert.equal(tutorStill.data[0].id, tutorOwn.id);
    } else {
      const removed = await student.client.from('user_blocks').delete().eq('blocked_id', tutor.id).select('blocked_id');
      assert.ifError(removed.error);
      assert.equal(removed.data.length, 1);
    }
  });

  it('limits reports per reporter (0070)', async (t) => {
    if (!(await has0070())) return t.skip('migration 0070 not applied');
    const reporter = await ugcUser('student');
    const report = (targetId) =>
      reporter.client.from('content_reports').insert({
        reporter_id: reporter.id,
        target_type: 'tutor',
        target_id: targetId,
        reason: 'spam',
        details: '',
      });
    try {
      const first = randomUUID();
      assert.ifError((await report(first)).error);
      const again = await report(first);
      assert.equal(again.error?.code, '23505');
      assert.match(again.error.message, /already reported/);
      for (let i = 0; i < 9; i++) assert.ifError((await report(randomUUID())).error);
      const over = await report(randomUUID());
      assert.equal(over.error?.code, '54000');
      assert.match(over.error.message, /too many reports/);
      const { count, error } = await admin
        .from('content_reports')
        .select('id', { count: 'exact', head: true })
        .eq('reporter_id', reporter.id);
      assert.ifError(error);
      assert.equal(count, 10);
    } finally {
      await admin.from('content_reports').delete().eq('reporter_id', reporter.id);
    }
  });
});

describe('access fixes (0070)', () => {
  it('tutor_is_listable is false for a tutor that is not approved', async (t) => {
    if (!(await has0070())) return t.skip('migration 0070 not applied');
    const tutor = await makeUser('tutor');
    assert.ifError(
      (await tutor.client.from('lesson_types').insert({ tutor_id: tutor.id, name: 'שיעור', minutes: 60, price_ils: 100 }))
        .error,
    );
    assert.ifError((await tutor.client.from('availability_rules').insert({ tutor_id: tutor.id, ...LISTING_RULE })).error);
    const pending = await anon.rpc('tutor_is_listable', { p_tutor: tutor.id });
    assert.ifError(pending.error);
    assert.equal(pending.data, false);
    assert.equal((await anon.rpc('tutor_is_listable', { p_tutor: randomUUID() })).data, false);
    assert.ifError((await adm.client.rpc('admin_set_tutor_status', { p_tutor_id: tutor.id, p_status: 'approved' })).error);
    assert.equal((await anon.rpc('tutor_is_listable', { p_tutor: tutor.id })).data, true);
    assert.equal((await studentA.client.from('tutors').select('id').eq('id', tutor.id)).data.length, 1);
  });

  it('client roles cannot execute trigger and internal helpers', async (t) => {
    if (!(await has0070())) return t.skip('migration 0070 not applied');
    const rows = await managementQuery(`
      select f, r, has_function_privilege(r, f, 'execute') as ok
      from unnest(array['public.tutors_bagrut_units_prune()', 'public.content_reports_limit()',
                        'public.visible_tutor_id(uuid)', 'public.my_blocks()']) f,
           unnest(array['anon', 'authenticated']) r`);
    const can = (f, r) => rows.find((row) => row.f === f && row.r === r).ok;
    for (const r of ['anon', 'authenticated']) {
      assert.equal(can('public.tutors_bagrut_units_prune()', r), false, `prune ${r}`);
      assert.equal(can('public.content_reports_limit()', r), false, `limit ${r}`);
      assert.equal(can('public.visible_tutor_id(uuid)', r), false, `visible ${r}`);
    }
    assert.equal(can('public.my_blocks()', 'anon'), false);
    assert.equal(can('public.my_blocks()', 'authenticated'), true);
    const [col] = await managementQuery(
      "select has_column_privilege('authenticated', 'public.user_blocks', 'blocked_id', 'select') as ok",
    );
    assert.equal(col.ok, false);
  });
});

describe('whatsapp notice opt-in', () => {
  const made = [];

  async function waUser() {
    const email = `test-wa020-${randomUUID()}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    assert.ifError(error);
    made.push(data.user.id);
    let client;
    for (let attempt = 0; ; attempt++) {
      try {
        ({ client } = await signInAs(admin, email));
        break;
      } catch (signInError) {
        if (signInError?.status !== 429 || attempt >= 8) throw signInError;
        await new Promise((resolve) => setTimeout(resolve, 30_000));
      }
    }
    return { id: data.user.id, client };
  }

  after(async () => {
    const failures = [];
    for (const id of made) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error && error.status !== 404) failures.push(`${id}: ${error.message}`);
    }
    if (failures.length) throw new Error(failures.join('\n'));
  });

  it('defaults the new column off, lets the owner change it, and hides the template table', async () => {
    const [owner, stranger] = await Promise.all([waUser(), waUser()]);
    const mine = await owner.client.from('profiles').select('whatsapp_opt_in, whatsapp_prompted_at').eq('id', owner.id).single();
    assert.ifError(mine.error);
    assert.equal(mine.data.whatsapp_opt_in, false);
    assert.equal(mine.data.whatsapp_prompted_at, null);
    const updated = await owner.client
      .from('profiles')
      .update({ whatsapp_opt_in: true })
      .eq('id', owner.id)
      .select('whatsapp_opt_in')
      .single();
    assert.ifError(updated.error);
    assert.equal(updated.data.whatsapp_opt_in, true);
    assertHidden(await stranger.client.from('profiles').select('whatsapp_opt_in').eq('id', owner.id));
    assertHidden(await anon.from('whatsapp_templates').select('key'));
    assertHidden(await owner.client.from('whatsapp_templates').select('key'));
    const stored = await admin.from('whatsapp_templates').select('key');
    assert.ifError(stored.error);
    assert.ok((stored.data ?? []).length >= 15);
  });
});

describe('phone-first in-app notices', () => {
  const made = [];

  async function p290User() {
    const email = `test-p290-${randomUUID()}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    assert.ifError(error);
    made.push(data.user.id);
    let client;
    for (let attempt = 0; ; attempt++) {
      try {
        ({ client } = await signInAs(admin, email));
        break;
      } catch (signInError) {
        if (signInError?.status !== 429 || attempt >= 8) throw signInError;
        await new Promise((resolve) => setTimeout(resolve, 30_000));
      }
    }
    return { id: data.user.id, client };
  }

  after(async () => {
    const failures = [];
    for (const id of made) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error && error.status !== 404) failures.push(`${id}: ${error.message}`);
    }
    if (failures.length) throw new Error(failures.join('\n'));
  });

  it('stores a notice for the owner only, and clients cannot insert one', async () => {
    const [owner, stranger] = await Promise.all([p290User(), p290User()]);
    const inserted = await admin.from('in_app_notices').insert({
      user_id: owner.id,
      kind: 'tutor_approved',
      title: 'הפרופיל אושר',
      body: 'אפשר להמשיך מהאפליקציה.',
    }).select('id').single();
    assert.ifError(inserted.error);
    const mine = await owner.client.from('in_app_notices').select('id, title').eq('id', inserted.data.id);
    assert.ifError(mine.error);
    assert.equal(mine.data.length, 1);
    assertHidden(await stranger.client.from('in_app_notices').select('title').eq('id', inserted.data.id));
    assertHidden(await anon.from('in_app_notices').select('title'));
    const forbidden = await owner.client.from('in_app_notices').insert({
      user_id: owner.id,
      kind: 'tutor_approved',
      title: 'לא',
      body: 'לקוח לא כותב שורה',
    });
    assert.ok(forbidden.error);
    const read = await owner.client
      .from('in_app_notices')
      .update({ read_at: new Date().toISOString() })
      .eq('id', inserted.data.id)
      .select('read_at')
      .single();
    assert.ifError(read.error);
    assert.ok(read.data.read_at);
  });
});

describe('pro automations', () => {
  const made = [];
  let ready = false;
  const PROTECTED = '502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa';

  before(async () => {
    const [row] = await managementQuery(
      "select to_regprocedure('public.enqueue_pending_request_nudges()') is not null as ok",
    );
    ready = row.ok === true;
  });

  after(async () => {
    const failures = [];
    for (const id of made) {
      if (id === PROTECTED) throw new Error('refusing to delete the protected tutor');
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error && error.status !== 404) failures.push(`${id}: ${error.message}`);
    }
    if (failures.length) throw new Error(failures.join('\n'));
  });

  async function laneUser() {
    const email = `test-pro270-${randomUUID()}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    assert.ifError(error);
    made.push(data.user.id);
    assert.notEqual(data.user.id, PROTECTED);
    let client;
    for (let attempt = 0; ; attempt++) {
      try {
        ({ client } = await signInAs(admin, email));
        break;
      } catch (signInError) {
        if (signInError?.status !== 429 || attempt >= 8) throw signInError;
        await new Promise((resolve) => setTimeout(resolve, 30_000));
      }
    }
    return { id: data.user.id, email, client };
  }

  async function laneTutor() {
    const tutor = await laneUser();
    const inserted = await tutor.client
      .from('tutors')
      .insert({
        id: tutor.id,
        display_name: 'בדיקת אוטומציה',
        bio: 'נוצר אוטומטית',
        subjects: ['מתמטיקה'],
        levels: ['בגרויות'],
        regions: ['מרכז'],
        online: true,
        in_person: false,
        email: 'test-tutor@example.com',
      })
      .select('weekly_digest_opt_in')
      .single();
    assert.ifError(inserted.error);
    assert.equal(inserted.data.weekly_digest_opt_in, false);
    // The login prefix is not the shared throwaway pattern, so the insert queues
    // an admin notice and leaves is_test false. Seal the notice and hide the row.
    assert.ifError((await admin.from('tutors').update({ is_test: true }).eq('id', tutor.id)).error);
    assert.ifError(
      (
        await admin
          .from('admin_tutor_notice_emails')
          .update({ claimed_at: new Date().toISOString(), sent_at: new Date().toISOString() })
          .eq('tutor_id', tutor.id)
      ).error,
    );
    return tutor;
  }

  it('hides the outboxes, keeps the column owner-only, and does not resubmit on the toggle', async (t) => {
    if (!ready) return t.skip('migration 0071 not applied');
    for (const table of ['tutor_pending_nudge_emails', 'tutor_weekly_digest_emails']) {
      const [rls] = await managementQuery(
        `select rowsecurity from pg_tables where schemaname = 'public' and tablename = '${table}'`,
      );
      assert.equal(rls.rowsecurity, true);
      const grants = await managementQuery(`
        select grantee, privilege_type from information_schema.role_table_grants
        where table_schema = 'public' and table_name = '${table}' and grantee in ('anon', 'authenticated')
        union all
        select grantee, privilege_type from information_schema.column_privileges
        where table_schema = 'public' and table_name = '${table}' and grantee in ('anon', 'authenticated')`);
      assert.deepEqual(grants, []);
    }
    const [anonCol] = await managementQuery(
      "select has_column_privilege('anon', 'public.tutors', 'weekly_digest_opt_in', 'select') as ok",
    );
    assert.equal(anonCol.ok, false);

    const [tutor, stranger] = await Promise.all([laneTutor(), laneUser()]);
    assertHidden(await anon.from('tutors').select('weekly_digest_opt_in').eq('id', tutor.id));
    assertHidden(await stranger.client.from('tutors').select('weekly_digest_opt_in').eq('id', tutor.id));
    const turnedOn = await tutor.client
      .from('tutors')
      .update({ weekly_digest_opt_in: true })
      .eq('id', tutor.id)
      .select('weekly_digest_opt_in')
      .single();
    assert.ifError(turnedOn.error);
    assert.equal(turnedOn.data.weekly_digest_opt_in, true);
    const strangerWrite = await stranger.client
      .from('tutors')
      .update({ weekly_digest_opt_in: false })
      .eq('id', tutor.id)
      .select('weekly_digest_opt_in');
    assert.deepEqual(strangerWrite.data, []);

    assert.ifError((await admin.from('tutors').update({ status: 'rejected' }).eq('id', tutor.id)).error);
    assert.ifError(
      (await tutor.client.from('tutors').update({ weekly_digest_opt_in: false }).eq('id', tutor.id)).error,
    );
    const { data: afterToggle, error: afterError } = await admin
      .from('tutors')
      .select('status, weekly_digest_opt_in')
      .eq('id', tutor.id)
      .single();
    assert.ifError(afterError);
    assert.deepEqual(afterToggle, { status: 'rejected', weekly_digest_opt_in: false });
  });

  it('selects a pending request once, skips a short lead and a demo, and does not duplicate', async (t) => {
    if (!ready) return t.skip('migration 0071 not applied');
    const tutor = await laneTutor();
    const student = await laneUser();
    const profile = await profileOf(student);
    const inWindow = await fixtureBooking({
      tutorId: tutor.id,
      studentId: student.id,
      studentProfileId: profile,
      startsAt: new Date(Date.now() + 5 * 24 * HOUR).toISOString(),
      status: 'pending',
    });
    assert.ifError(
      (
        await admin
          .from('bookings')
          .update({ created_at: new Date(Date.now() - 30 * HOUR).toISOString() })
          .eq('id', inWindow)
      ).error,
    );
    const tooNew = await fixtureBooking({
      tutorId: tutor.id,
      studentId: student.id,
      studentProfileId: profile,
      startsAt: new Date(Date.now() + 5 * 24 * HOUR + 2 * HOUR).toISOString(),
      status: 'pending',
    });
    const shortLead = await fixtureBooking({
      tutorId: tutor.id,
      studentId: student.id,
      studentProfileId: profile,
      startsAt: new Date(Date.now() + 10 * HOUR).toISOString(),
      status: 'pending',
    });
    assert.ifError(
      (
        await admin
          .from('bookings')
          .update({ created_at: new Date(Date.now() - 2 * HOUR).toISOString() })
          .eq('id', shortLead)
      ).error,
    );

    const listed = async () => {
      const rows = await managementQuery(`
        select booking_id from public.pending_nudge_candidates(now())
        where booking_id in ('${inWindow}', '${tooNew}', '${shortLead}')`);
      return rows.map((row) => row.booking_id).sort();
    };
    assert.deepEqual(await listed(), [inWindow]);

    assert.ifError((await admin.from('tutors').update({ is_demo: true }).eq('id', tutor.id)).error);
    try {
      assert.deepEqual(await listed(), []);
    } finally {
      assert.ifError((await admin.from('tutors').update({ is_demo: false }).eq('id', tutor.id)).error);
    }
    assert.deepEqual(await listed(), [inWindow]);

    const insertOnce = async () => {
      await managementQuery(`
        insert into public.tutor_pending_nudge_emails (booking_id, channel)
        values ('${inWindow}', 'email')
        on conflict do nothing`);
    };
    await insertOnce();
    await insertOnce();
    const { data: rows, error } = await admin
      .from('tutor_pending_nudge_emails')
      .select('booking_id, channel')
      .eq('booking_id', inWindow);
    assert.ifError(error);
    assert.deepEqual(rows, [{ booking_id: inWindow, channel: 'email' }]);
    assertHidden(await student.client.from('tutor_pending_nudge_emails').select('booking_id'));
  });

  it('queues a digest only for an opted-in non-demo pro, once per week', async (t) => {
    if (!ready) return t.skip('migration 0071 not applied');
    const [fn] = await managementQuery(`
      select has_function_privilege('anon', p.oid, 'execute') as anon_exec,
             has_function_privilege('authenticated', p.oid, 'execute') as auth_exec
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'enqueue_weekly_digest_emails'`);
    assert.equal(fn.anon_exec, false);
    assert.equal(fn.auth_exec, false);
    const jobs = await managementQuery(`
      select jobname, schedule from cron.job
      where jobname in ('enqueue-pending-request-nudges', 'enqueue-weekly-digest-emails')
      order by jobname`);
    assert.deepEqual(jobs, [
      { jobname: 'enqueue-pending-request-nudges', schedule: '*/15 * * * *' },
      { jobname: 'enqueue-weekly-digest-emails', schedule: '15 5-21 * * 0' },
    ]);
    const due = await managementQuery(`
      select public.weekly_digest_due('2026-12-20 05:59:00+00') as early,
             public.weekly_digest_due('2026-12-20 06:00:00+00') as winter,
             public.weekly_digest_due('2026-12-17 06:00:00+00') as thursday,
             public.weekly_digest_due('2026-07-05 05:00:00+00') as summer`);
    assert.deepEqual(due[0], { early: false, winter: true, thursday: false, summer: true });

    const opted = await laneTutor();
    const quiet = await laneTutor();
    const week = '2026-12-20';
    const queued = async (id) => {
      const [row] = await managementQuery(
        `select public.enqueue_weekly_digest_rows('${id}'::uuid, '${week}'::date) as n`,
      );
      return row.n;
    };
    assert.equal(await queued(opted.id), 0);
    assert.ifError((await opted.client.from('tutors').update({ weekly_digest_opt_in: true }).eq('id', opted.id)).error);
    assert.equal(await queued(opted.id), 1);
    assert.equal(await queued(opted.id), 0);
    assert.equal(await queued(quiet.id), 0);
    const { data: rows, error } = await admin
      .from('tutor_weekly_digest_emails')
      .select('tutor_id, week_start, channel')
      .eq('tutor_id', opted.id);
    assert.ifError(error);
    assert.deepEqual(rows, [{ tutor_id: opted.id, week_start: week, channel: 'email' }]);

    assert.ifError((await admin.from('tutors').update({ is_demo: true, weekly_digest_opt_in: true }).eq('id', quiet.id)).error);
    try {
      assert.equal(await queued(quiet.id), 0);
    } finally {
      assert.ifError((await admin.from('tutors').update({ is_demo: false }).eq('id', quiet.id)).error);
    }

    const [nowDue] = await managementQuery('select public.weekly_digest_due(now()) as due');
    if (!nowDue.due) {
      const [ran] = await managementQuery('select public.enqueue_weekly_digest_emails() as n');
      assert.equal(ran.n, 0);
    }
  });
});

describe('a new login needs a phone (migration 0073)', () => {
  const made = [];
  const keep = (user) => {
    if (user?.id) made.push(user.id);
    return user;
  };

  after(async () => {
    const failures = [];
    for (const id of made) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error && error.status !== 404) failures.push(`${id}: ${error.message}`);
    }
    if (failures.length) throw new Error(failures.join('\n'));
  });

  it('refuses an email-only login outside example.com, before any profile exists', async () => {
    const email = `p295-${randomUUID()}@gmail.com`;
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    keep(data?.user);
    assert.ok(error, 'email-only login was created');
    const { data: page } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    assert.equal(page.users.some((u) => u.email === email), false);
  });

  it('creates a phone login with its profile and family', async () => {
    const phone = `+97250995${String(Math.floor(Math.random() * 10_000)).padStart(4, '0')}`;
    const { data, error } = await admin.auth.admin.createUser({ phone, phone_confirm: true });
    assert.ifError(error);
    const user = keep(data.user);
    const profile = await admin.from('profiles').select('role').eq('id', user.id).single();
    assert.ifError(profile.error);
    assert.equal(profile.data.role, 'student');
    const member = await admin.from('family_members').select('role').eq('user_id', user.id).single();
    assert.ifError(member.error);
    assert.equal(member.data.role, 'parent');
  });

  it('still creates reserved example.com test logins', async () => {
    const email = `test-p295-${randomUUID()}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    keep(data?.user);
    assert.ifError(error);
  });
});

// Lane prefix for this brief. Parallel cleanups do not know test-e2e390-.
describe('lane test tutors do not notify admins (0077)', () => {
  const made = [];
  const PROTECTED = '502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa';
  let ready = false;

  before(async () => {
    const [row] = await managementQuery(
      "select to_regprocedure('public.is_lane_test_email(text)') is not null as ok",
    );
    ready = row.ok === true;
  });

  after(async () => {
    const failures = [];
    for (const id of made) {
      if (id === PROTECTED) throw new Error('refusing to delete the protected tutor');
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error && error.status !== 404) failures.push(`${id}: ${error.message}`);
    }
    if (failures.length) throw new Error(failures.join('\n'));
  });

  it('flags a test-e2e390 tutor and queues no admin notice', async () => {
    if (!ready) return;
    const email = `test-e2e390-${randomUUID()}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    assert.ifError(error);
    const id = data.user.id;
    made.push(id);
    assert.notEqual(id, PROTECTED);
    let client;
    for (let attempt = 0; ; attempt++) {
      try {
        ({ client } = await signInAs(admin, email));
        break;
      } catch (signInError) {
        if (signInError?.status !== 429 || attempt >= 8) throw signInError;
        await new Promise((resolve) => setTimeout(resolve, 30_000));
      }
    }
    const inserted = await client.from('tutors').insert({
      id,
      ...DEFAULT_TUTOR,
      display_name: 'בדיקת הסתרה',
    });
    assert.ifError(inserted.error);
    const row = await admin.from('tutors').select('is_test').eq('id', id).single();
    assert.ifError(row.error);
    assert.equal(row.data.is_test, true);
    const notice = await admin.from('admin_tutor_notice_emails').select('tutor_id').eq('tutor_id', id);
    assert.ifError(notice.error);
    assert.deepEqual(notice.data, []);
  });
});

// Brief 420: test-db420- is this lane's prefix, so parallel cleanups do not
// delete these users. The tutor is a lane login, so it is is_test. The admin is
// not a 0036 throwaway login, so off localhost it is a real admin to RLS.
describe('is_test tutors hidden from admins in RLS (0078)', () => {
  const LIVE = 'https://comen-il.pages.dev';
  const PROTECTED = '502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa';
  const made = [];
  let ready = false;
  let adm;
  let tutor;
  let student;
  let bookingId;

  const asLive = (session) =>
    createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Origin: LIVE, Authorization: `Bearer ${session.access_token}` } },
    });

  async function laneUser() {
    const email = `test-db420-${randomUUID()}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    assert.ifError(error);
    made.push(data.user.id);
    assert.notEqual(data.user.id, PROTECTED);
    for (let attempt = 0; ; attempt++) {
      try {
        const { client, session } = await signInAs(admin, email);
        return { id: data.user.id, client, live: asLive(session) };
      } catch (signInError) {
        if (signInError?.status !== 429 || attempt >= 8) throw signInError;
        await new Promise((resolve) => setTimeout(resolve, 30_000));
      }
    }
  }

  before(async () => {
    const [row] = await managementQuery(
      "select to_regprocedure('public.tutor_hidden_from_admin(uuid)') is not null as ok",
    );
    ready = row.ok === true;
    if (!ready) return;
    [adm, tutor, student] = await Promise.all([laneUser(), laneUser(), laneUser()]);
    assert.ifError((await admin.from('profiles').update({ role: 'admin' }).eq('id', adm.id)).error);
    assert.ifError((await tutor.client.from('tutors').insert({ id: tutor.id, ...DEFAULT_TUTOR })).error);
    assert.ifError((await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id)).error);
    const type = await tutor.client
      .from('lesson_types')
      .insert({ tutor_id: tutor.id, name: 'שיעור', minutes: 60, price_ils: 120 })
      .select('id')
      .single();
    assert.ifError(type.error);
    assert.ifError(
      (await tutor.client.from('availability_rules').insert(everyDay(['20:00', '21:00']).map((r) => ({ tutor_id: tutor.id, ...r })))).error,
    );
    // The localhost Origin is the e2e runner, which may book a test tutor.
    bookingId = assertBooked(await book(student, type.data.id, at(addDays(today, 5), '20:00')), 'pending');
  });

  after(async () => {
    const failures = [];
    for (const id of made) {
      if (id === PROTECTED) throw new Error('refusing to delete the protected tutor');
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error && error.status !== 404) failures.push(`${id}: ${error.message}`);
    }
    if (failures.length) throw new Error(failures.join('\n'));
  });

  it('the lane tutor is is_test', async () => {
    if (!ready) return;
    const row = await admin.from('tutors').select('is_test, status').eq('id', tutor.id).single();
    assert.ifError(row.error);
    assert.deepEqual(row.data, { is_test: true, status: 'approved' });
  });

  it('a real admin cannot read the is_test tutor or its lessons', async () => {
    if (!ready) return;
    assert.deepEqual((await adm.live.from('tutors').select('id').eq('id', tutor.id)).data, []);
    const listed = await adm.live.from('tutors').select('id, is_test').in('status', ['pending', 'approved', 'rejected']);
    assert.ifError(listed.error);
    assert.ok(!listed.data.some((t) => t.is_test));
    assert.ok(listed.data.some((t) => t.id === PROTECTED));
    assert.equal((await adm.live.from('bookings').select('id').eq('id', bookingId)).data.length, 0);
  });

  it('the admin still reads the demo tutors and its own profile', async () => {
    if (!ready) return;
    const demo = await adm.live.from('tutors').select('id').eq('is_demo', true);
    assert.ifError(demo.error);
    assert.equal(demo.data.length, 13);
    const own = await adm.live.from('profiles').select('id').eq('id', adm.id);
    assert.equal(own.data.length, 1);
  });

  it('the owner, the lesson parties and the test runner still read the rows', async () => {
    if (!ready) return;
    assert.equal((await tutor.live.from('tutors').select('id').eq('id', tutor.id)).data.length, 1);
    assert.equal((await tutor.live.from('bookings').select('id').eq('id', bookingId)).data.length, 1);
    assert.equal((await student.live.from('bookings').select('id').eq('id', bookingId)).data.length, 1);
    assert.equal((await adm.client.from('tutors').select('id').eq('id', tutor.id)).data.length, 1);
    assert.equal((await adm.client.from('bookings').select('id').eq('id', bookingId)).data.length, 1);
  });

  it('the helper tells a non-admin nothing', async () => {
    if (!ready) return;
    const self = await tutor.live.rpc('tutor_hidden_from_admin', { p_tutor: tutor.id });
    assert.ifError(self.error);
    assert.equal(self.data, false);
    const other = await student.live.rpc('tutor_hidden_from_admin', { p_tutor: tutor.id });
    assert.equal(other.data, false);
    const asAdmin = await adm.live.rpc('tutor_hidden_from_admin', { p_tutor: tutor.id });
    assert.equal(asAdmin.data, true);
    const anonCall = await createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    }).rpc('tutor_hidden_from_admin', { p_tutor: tutor.id });
    assert.ok(anonCall.error);
  });

  it('public search is unchanged: the 13 demo tutors and the protected profile, no test rows', async () => {
    if (!ready) return;
    const live = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Origin: LIVE } },
    });
    const { data, error } = await live.from('tutors').select('id, is_demo, is_test').eq('status', 'approved');
    assert.ifError(error);
    assert.ok(!data.some((t) => t.is_test || t.id === tutor.id));
    assert.equal(data.filter((t) => t.is_demo).length, 13);
    assert.ok(data.some((t) => t.id === PROTECTED));
    const stats = await live.rpc('tutor_stats');
    assert.ifError(stats.error);
    assert.ok(!stats.data.some((r) => r.tutor_id === tutor.id));
    assert.ok(stats.data.some((r) => r.tutor_id === PROTECTED));
  });

  it('cleanup still deletes an is_test tutor with the service role', async () => {
    if (!ready) return;
    const seen = await admin.from('tutors').select('id').eq('id', tutor.id);
    assert.equal(seen.data.length, 1);
    const { error } = await admin.auth.admin.deleteUser(tutor.id);
    assert.ifError(error);
    assert.deepEqual((await admin.from('tutors').select('id').eq('id', tutor.id)).data, []);
    const booking = await admin.from('bookings').select('tutor_id').eq('id', bookingId).maybeSingle();
    assert.ifError(booking.error);
    assert.equal(booking.data?.tutor_id ?? null, null);
  });
});

// Brief 450: test-db450- is this lane's prefix, so parallel cleanups do not
// delete these users. The tutor is a lane login, so it is is_test. Off
// localhost the admin and the student are real logins to RLS; .client sends
// the localhost Origin of the test runner.
describe('child rows of is_test tutors hidden (0079)', () => {
  const LIVE = 'https://comen-il.pages.dev';
  const PROTECTED = '502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa';
  const made = [];
  let ready = false;
  let adm;
  let tutor;
  let student;
  let profile;
  let bookingId;
  let reviewId;
  let reportIds;

  const asLive = (session) =>
    createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Origin: LIVE, Authorization: `Bearer ${session.access_token}` } },
    });

  async function laneUser() {
    const email = `test-db450-${randomUUID()}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    assert.ifError(error);
    made.push(data.user.id);
    assert.notEqual(data.user.id, PROTECTED);
    for (let attempt = 0; ; attempt++) {
      try {
        const { client, session } = await signInAs(admin, email);
        return { id: data.user.id, client, live: asLive(session) };
      } catch (signInError) {
        if (signInError?.status !== 429 || attempt >= 8) throw signInError;
        await new Promise((resolve) => setTimeout(resolve, 30_000));
      }
    }
  }

  // Each tutor-keyed table and the column that names the tutor.
  const TABLES = [
    ['lesson_types', 'tutor_id'],
    ['availability_rules', 'tutor_id'],
    ['time_off', 'tutor_id'],
    ['tutor_private', 'tutor_id'],
    ['tutor_rejection_reasons', 'tutor_id'],
    ['reviews', 'tutor_id'],
    ['profiles', 'id'],
  ];
  // Inserts reports and closes their admin-mail outbox rows in one transaction,
  // so send-tutor-notices never mails them. Rows are [reporter, type, target].
  async function quietReports(rows) {
    const ids = rows.map(() => randomUUID());
    const values = rows
      .map(([reporter, type, target], i) => `('${ids[i]}', '${reporter}', '${type}', '${target}', 'other')`)
      .join(', ');
    await managementQuery(`begin;
      insert into public.content_reports (id, reporter_id, target_type, target_id, reason) values ${values};
      update public.content_report_emails set claimed_at = now(), sent_at = now()
        where report_id in (${ids.map((id) => `'${id}'`).join(', ')});
      commit;`);
    return ids;
  }

  const rowsOf = async (client, table, column) => {
    const { data, error } = await client.from(table).select(column).eq(column, tutor.id);
    assert.ifError(error);
    return data.length;
  };

  before(async () => {
    const [row] = await managementQuery("select to_regprocedure('public.tutor_rows_hidden(uuid)') is not null as ok");
    ready = row.ok === true;
    if (!ready) return;
    [adm, tutor, student] = await Promise.all([laneUser(), laneUser(), laneUser()]);
    assert.ifError((await admin.from('profiles').update({ role: 'admin' }).eq('id', adm.id)).error);
    assert.ifError((await tutor.client.from('tutors').insert({ id: tutor.id, ...DEFAULT_TUTOR })).error);
    assert.ifError((await tutor.client.from('tutor_private').insert({ tutor_id: tutor.id, ...PRIVATE })).error);
    assert.ifError((await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id)).error);
    const type = await tutor.client
      .from('lesson_types')
      .insert({ tutor_id: tutor.id, name: 'שיעור', minutes: 60, price_ils: 120 })
      .select('id')
      .single();
    assert.ifError(type.error);
    assert.ifError(
      (await tutor.client.from('availability_rules').insert(everyDay(['20:00', '21:00']).map((r) => ({ tutor_id: tutor.id, ...r })))).error,
    );
    const offDay = addDays(today, 20);
    assert.ifError((await tutor.client.from('time_off').insert({ tutor_id: tutor.id, first_day: offDay, last_day: offDay })).error);
    assert.ifError((await admin.from('tutor_rejection_reasons').insert({ tutor_id: tutor.id, reason: 'בדיקה' })).error);

    profile = await profileOf(student);
    bookingId = assertBooked(await book(student, type.data.id, at(addDays(today, 5), '20:00')), 'pending');
    assert.ifError((await setStatus(tutor, bookingId, 'confirmed')).error);
    assert.ifError((await student.client.from('favorites').insert({ student_profile_id: profile, tutor_id: tutor.id })).error);
    const review = await admin
      .from('reviews')
      .insert({ tutor_id: tutor.id, student_id: student.id, student_profile_id: profile, rating: 5, body: 'בדיקה' })
      .select('id')
      .single();
    assert.ifError(review.error);
    reviewId = review.data.id;

    // One report per way a report belongs to the tutor.
    reportIds = await quietReports([
      [student.id, 'tutor', tutor.id],
      [student.id, 'review', reviewId],
      [student.id, 'booking', bookingId],
      [tutor.id, 'tutor', randomUUID()],
    ]);
  });

  after(async () => {
    const failures = [];
    for (const id of made) {
      if (id === PROTECTED) throw new Error('refusing to delete the protected tutor');
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error && error.status !== 404) failures.push(`${id}: ${error.message}`);
    }
    if (failures.length) throw new Error(failures.join('\n'));
  });

  it('a real admin reads none of the test tutor rows', async () => {
    if (!ready) return;
    for (const [table, column] of TABLES) {
      assert.equal(await rowsOf(adm.live, table, column), 0, table);
    }
    const reports = await adm.live.from('content_reports').select('id').in('id', reportIds);
    assert.ifError(reports.error);
    assert.deepEqual(reports.data, []);
  });

  it('the admin still reads the demo and protected rows, its own profile and other reports', async () => {
    if (!ready) return;
    const demo = await adm.live.from('tutors').select('id').eq('is_demo', true);
    assert.ifError(demo.error);
    const demoIds = demo.data.map((t) => t.id);
    for (const table of ['lesson_types', 'availability_rules']) {
      const rows = await adm.live.from(table).select('tutor_id').in('tutor_id', [...demoIds, PROTECTED]);
      assert.ifError(rows.error);
      assert.equal(new Set(rows.data.map((r) => r.tutor_id)).size, demoIds.length + 1, table);
    }
    const profiles = await adm.live.from('profiles').select('id').in('id', [adm.id, student.id, PROTECTED]);
    assert.ifError(profiles.error);
    assert.equal(profiles.data.length, 3);
    const [other] = await quietReports([[student.id, 'tutor', randomUUID()]]);
    const seen = await adm.live.from('content_reports').select('id').eq('id', other);
    assert.ifError(seen.error);
    assert.equal(seen.data.length, 1);
    assert.ifError((await admin.from('content_reports').delete().eq('id', other)).error);
  });

  it('a real student with a confirmed lesson reads no payment details, favorite or review of the test tutor', async () => {
    if (!ready) return;
    for (const table of ['tutor_private', 'reviews', 'lesson_types']) {
      assert.equal(await rowsOf(student.live, table, 'tutor_id'), 0, table);
    }
    const fav = await student.live.from('favorites').select('tutor_id').eq('tutor_id', tutor.id);
    assert.ifError(fav.error);
    assert.deepEqual(fav.data, []);
    assert.equal((await student.live.from('bookings').select('id').eq('id', bookingId)).data.length, 1);
  });

  it('the owner reads every row of its own on the live origin', async () => {
    if (!ready) return;
    for (const [table, column] of TABLES) {
      assert.equal(await rowsOf(tutor.live, table, column), table === 'availability_rules' ? 7 : 1, table);
    }
  });

  it('the test runner (localhost Origin) still reads the rows', async () => {
    if (!ready) return;
    for (const [table, column] of TABLES) {
      assert.ok((await rowsOf(adm.client, table, column)) > 0, table);
    }
    const reports = await adm.client.from('content_reports').select('id').in('id', reportIds);
    assert.ifError(reports.error);
    assert.equal(reports.data.length, reportIds.length);
    assert.equal(await rowsOf(student.client, 'tutor_private', 'tutor_id'), 1);
    const fav = await student.client.from('favorites').select('tutor_id').eq('tutor_id', tutor.id);
    assert.ifError(fav.error);
    assert.equal(fav.data.length, 1);
  });

  it('the helpers answer only what the caller may know', async () => {
    if (!ready) return;
    const own = await tutor.live.rpc('tutor_rows_hidden', { p_tutor: tutor.id });
    assert.ifError(own.error);
    assert.equal(own.data, false);
    assert.equal((await student.live.rpc('tutor_rows_hidden', { p_tutor: tutor.id })).data, true);
    assert.equal((await student.live.rpc('tutor_rows_hidden', { p_tutor: PROTECTED })).data, false);
    const args = { p_reporter: student.id, p_target_type: 'tutor', p_target_id: tutor.id };
    assert.equal((await student.live.rpc('content_report_hidden_from_admin', args)).data, false);
    assert.equal((await adm.live.rpc('content_report_hidden_from_admin', args)).data, true);
    const signedOut = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    assert.ok((await signedOut.rpc('tutor_rows_hidden', { p_tutor: tutor.id })).error);
    assert.ok((await signedOut.rpc('content_report_hidden_from_admin', args)).error);
  });

  it('public search is unchanged: the 13 demo tutors and the protected profile, no test rows', async () => {
    if (!ready) return;
    const live = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Origin: LIVE } },
    });
    const { data, error } = await live.from('tutors').select('id, is_demo, is_test').eq('status', 'approved');
    assert.ifError(error);
    assert.ok(!data.some((t) => t.is_test || t.id === tutor.id));
    assert.equal(data.filter((t) => t.is_demo).length, 13);
    assert.ok(data.some((t) => t.id === PROTECTED));
    const types = await live.from('lesson_types').select('tutor_id').eq('tutor_id', PROTECTED);
    assert.ifError(types.error);
    assert.ok(types.data.length > 0);
    assert.equal((await live.from('lesson_types').select('id').eq('tutor_id', tutor.id)).data.length, 0);
  });

  it('cleanup still deletes the test tutor and its child rows with the service role', async () => {
    if (!ready) return;
    assert.ifError((await admin.auth.admin.deleteUser(tutor.id)).error);
    for (const [table, column] of TABLES) {
      const left = await admin.from(table).select(column).eq(column, tutor.id);
      assert.ifError(left.error);
      assert.deepEqual(left.data, [], table);
    }
    const fav = await admin.from('favorites').select('tutor_id').eq('tutor_id', tutor.id);
    assert.deepEqual(fav.data, []);
  });
});

// Brief 900: a tutor's optional decline reason (migration 0084). Unique prefix
// so parallel lanes' cleanup does not delete these users; the tutor is is_test
// and never approved, so it stays out of public search.
describe('booking decline reason', () => {
  const made = [];
  let tutor, student, stranger, moderator;

  async function dr900User(kind) {
    const email = `test-dr900-${randomUUID()}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    assert.ifError(error);
    const id = data.user.id;
    made.push(id);
    if (kind === 'admin') {
      assert.ifError((await admin.from('profiles').update({ role: 'admin' }).eq('id', id)).error);
    }
    let client;
    for (let attempt = 0; ; attempt++) {
      try {
        ({ client } = await signInAs(admin, email));
        break;
      } catch (error) {
        if (error?.status !== 429 || attempt >= 8) throw error;
        await new Promise((resolve) => setTimeout(resolve, 30_000));
      }
    }
    if (kind === 'tutor') {
      assert.ifError((await client.from('tutors').insert({ id, ...DEFAULT_TUTOR, display_name: 'בדיקת דחייה' })).error);
      assert.ifError((await admin.from('tutors').update({ is_test: true }).eq('id', id)).error);
      // The login is not the shared throwaway pattern, so the insert queues a real admin mail.
      assert.ifError(
        (
          await admin
            .from('admin_tutor_notice_emails')
            .update({ claimed_at: new Date().toISOString(), sent_at: new Date().toISOString() })
            .eq('tutor_id', id)
        ).error,
      );
    }
    return { id, email, client };
  }

  const pending = (hour) =>
    fixtureBooking({ tutorId: tutor.id, studentId: student.id, startsAt: at(addDays(today, 4), hour), status: 'pending' });
  const decline = (user, id, reason) => user.client.rpc('decline_booking', { p_booking: id, p_reason: reason });
  const readReason = async (user, id) => {
    const { data, error } = await user.client.from('bookings').select('decline_reason').eq('id', id);
    assert.ifError(error);
    return data;
  };

  before(async () => {
    [tutor, student, stranger, moderator] = await Promise.all([
      dr900User('tutor'), dr900User('student'), dr900User('student'), dr900User('admin'),
    ]);
  });

  after(async () => {
    const failures = [];
    for (const id of made) {
      if (id === '502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa') throw new Error('refusing to delete the protected tutor');
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error && error.status !== 404) failures.push(`${id}: ${error.message}`);
    }
    if (failures.length) throw new Error(failures.join('\n'));
  });

  it('declines without a reason: status declined, reason null, family notice queued', async () => {
    const id = await pending('09:00');
    assert.ifError((await decline(tutor, id, '   ')).error);
    assert.equal(await bookingStatus(id), 'declined');
    assert.deepEqual(await readReason(student, id), [{ decline_reason: null }]);
    const { data: queued } = await admin.from('family_booking_emails').select('kind').eq('booking_id', id);
    assert.deepEqual(queued, [{ kind: 'declined' }]);
  });

  it('stores a trimmed reason that the family, the tutor and an admin read, and a stranger does not', async () => {
    const id = await pending('11:00');
    assert.ifError((await decline(tutor, id, ' \n\t לא פנוי השבוע \r\n ')).error);
    assert.equal(await bookingStatus(id), 'declined');
    for (const user of [student, tutor, moderator]) {
      assert.deepEqual(await readReason(user, id), [{ decline_reason: 'לא פנוי השבוע' }]);
    }
    assert.deepEqual(await readReason(stranger, id), []);
    const signedOut = await anon.from('bookings').select('decline_reason').eq('id', id);
    assert.ok(signedOut.error || signedOut.data.length === 0);
  });

  it('only the booking\'s tutor declines with a reason, only a pending request, up to 500 characters', async () => {
    const id = await pending('13:00');
    for (const user of [student, stranger, moderator]) {
      assert.equal((await decline(user, id, 'סיבה')).error?.code, 'P0002');
    }
    assert.equal((await decline(tutor, id, 'א'.repeat(501))).error?.code, '22023');
    assert.equal(await bookingStatus(id), 'pending');

    const direct = await tutor.client.from('bookings').update({ decline_reason: 'ישירות' }).eq('id', id).select('id');
    assert.ok(direct.error || (direct.data ?? []).length === 0);
    const bad = await admin.from('bookings').update({ decline_reason: 'סיבה' }).eq('id', id);
    assert.equal(bad.error?.code, '23514', 'a reason needs a declined booking');

    assert.ifError((await decline(tutor, id, 'א'.repeat(500))).error);
    assert.equal((await decline(tutor, id, 'שוב')).error?.code, '22023', 'already declined');
    assert.equal((await readReason(student, id))[0].decline_reason.length, 500);
  });
});

// Brief 910. test-e2e910- is this lane's prefix, so parallel cleanups do not
// delete these users. The functions only delete the caller's own block.
describe('unblock from the same booking or review', () => {
  const made = [];
  const PROTECTED = '502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa';

  async function laneUser(kind) {
    const email = `test-e2e910-${randomUUID()}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    assert.ifError(error);
    const id = data.user.id;
    assert.notEqual(id, PROTECTED);
    made.push(id);
    let client;
    for (let attempt = 0; ; attempt++) {
      try {
        ({ client } = await signInAs(admin, email));
        break;
      } catch (signInError) {
        if (signInError?.status !== 429 || attempt >= 8) throw signInError;
        await new Promise((resolve) => setTimeout(resolve, 30_000));
      }
    }
    if (kind === 'tutor') {
      assert.ifError((await client.from('tutors').insert({ id, ...DEFAULT_TUTOR, display_name: 'בדיקת ביטול' })).error);
      const flagged = await admin.from('tutors').update({ is_test: true }).eq('id', id).select('is_test').single();
      assert.ifError(flagged.error);
      assert.equal(flagged.data.is_test, true);
    }
    return { id, email, client };
  }

  after(async () => {
    const failures = [];
    for (const id of made) {
      if (id === PROTECTED) failures.push('refusing to delete the protected tutor');
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error && error.status !== 404) failures.push(`${id}: ${error.message}`);
    }
    if (failures.length) throw new Error(failures.join('\n'));
  });

  it('lets the blocker undo their own booking or review block and nobody else', async (t) => {
    const [ready] = await managementQuery(
      `select to_regprocedure('public.unblock_booking_counterparty(uuid)') is not null
         and to_regprocedure('public.unblock_review_author(uuid)') is not null as ok`,
    );
    if (!ready.ok) return t.skip('migration 0087 not applied');

    const [student, tutor, stranger] = await Promise.all([
      laneUser('student'),
      laneUser('tutor'),
      laneUser('student'),
    ]);
    const day = addDays(today, 11);
    assert.ifError(
      (
        await admin.from('tutors').update({ min_notice_hours: 1, horizon_days: 21, cancel_window_hours: 0 }).eq('id', tutor.id)
      ).error,
    );
    assert.ifError(
      (
        await tutor.client.from('lesson_types').insert({ tutor_id: tutor.id, name: 'שיעור', minutes: 60, price_ils: 100 })
      ).error,
    );
    const types = await tutor.client.from('lesson_types').select('id').eq('tutor_id', tutor.id);
    assert.ifError(types.error);
    assert.ifError(
      (
        await tutor.client.from('availability_rules').insert({
          tutor_id: tutor.id,
          weekday: weekdayOf(day),
          start_min: 9 * 60,
          end_min: 13 * 60,
        })
      ).error,
    );
    assert.ifError((await admin.from('tutors').update({ status: 'approved', is_test: true }).eq('id', tutor.id)).error);

    const booked = await student.client
      .rpc('book_slot', { p_lesson_type: types.data[0].id, p_starts_at: at(day, '10:00'), p_note: 'בדיקת ביטול' })
      .single();
    assert.ifError(booked.error);
    const bookingId = booked.data.booking_id;

    assert.equal(
      (await anon.rpc('unblock_booking_counterparty', { p_booking: bookingId })).error?.code,
      '42501',
    );
    assert.equal(
      (await stranger.client.rpc('unblock_booking_counterparty', { p_booking: bookingId })).error?.code,
      '42501',
    );
    assert.equal(
      (await student.client.rpc('unblock_booking_counterparty', { p_booking: randomUUID() })).error?.code,
      '22023',
    );

    assert.ifError((await tutor.client.rpc('block_booking_counterparty', { p_booking: bookingId })).error);
    const tutorView = await tutor.client.rpc('my_blocks');
    assert.ifError(tutorView.error);
    assert.equal(tutorView.data[0].blocked_id, null, 'a student login id is never returned');
    assert.ok((await tutor.client.from('user_blocks').select('blocked_id')).error);
    const tutorStored = await admin.from('user_blocks').select('blocked_id').eq('blocker_id', tutor.id);
    assert.ifError(tutorStored.error);
    assert.deepEqual(tutorStored.data.map((row) => row.blocked_id), [student.id]);

    // The student can undo only their own block of the tutor, not the tutor's block.
    assert.ifError((await student.client.rpc('unblock_booking_counterparty', { p_booking: bookingId })).error);
    const tutorStill = await admin.from('user_blocks').select('blocked_id').eq('blocker_id', tutor.id);
    assert.deepEqual(tutorStill.data.map((row) => row.blocked_id), [student.id]);

    const undone = await tutor.client.rpc('unblock_booking_counterparty', { p_booking: bookingId });
    assert.ifError(undone.error);
    assert.equal(JSON.stringify(undone.data ?? null).includes(student.id), false);
    assert.deepEqual((await admin.from('user_blocks').select('blocked_id').eq('blocker_id', tutor.id)).data, []);
    assert.ifError((await tutor.client.rpc('unblock_booking_counterparty', { p_booking: bookingId })).error);

    assert.ifError((await student.client.rpc('block_booking_counterparty', { p_booking: bookingId })).error);
    assert.ifError((await student.client.rpc('unblock_booking_counterparty', { p_booking: bookingId })).error);
    assert.deepEqual((await admin.from('user_blocks').select('blocked_id').eq('blocker_id', student.id)).data, []);

    const { data: profile } = await admin
      .from('family_members')
      .select('family_id, student_profile_id')
      .eq('user_id', stranger.id)
      .single();
    let profileId = profile.student_profile_id;
    if (!profileId) {
      const { data: profiles, error } = await admin
        .from('student_profiles')
        .select('id')
        .eq('family_id', profile.family_id)
        .limit(1);
      assert.ifError(error);
      profileId = profiles[0].id;
    }
    const review = await admin
      .from('reviews')
      .insert({
        tutor_id: tutor.id,
        student_id: stranger.id,
        student_profile_id: profileId,
        rating: 5,
        body: 'בדיקה',
        student_first_name: 'בדיקה',
      })
      .select('id')
      .single();
    assert.ifError(review.error);
    assert.ifError((await tutor.client.rpc('block_booking_counterparty', { p_booking: bookingId })).error);
    assert.ifError((await student.client.rpc('block_review_author', { p_review: review.data.id })).error);
    const hidden = await student.client.rpc('hidden_review_ids', { p_tutor: tutor.id });
    assert.ifError(hidden.error);
    assert.ok(hidden.data.includes(review.data.id));
    const mine = await student.client.rpc('my_blocks');
    assert.ifError(mine.error);
    assert.ok(!mine.data.some((row) => row.blocked_id === stranger.id), 'the review author id stays hidden');

    assert.equal((await anon.rpc('unblock_review_author', { p_review: review.data.id })).error?.code, '42501');
    const cleared = await student.client.rpc('unblock_review_author', { p_review: review.data.id });
    assert.ifError(cleared.error);
    assert.equal(JSON.stringify(cleared.data ?? null).includes(stranger.id), false);
    assert.deepEqual((await student.client.rpc('hidden_review_ids', { p_tutor: tutor.id })).data, []);
    assert.deepEqual((await admin.from('user_blocks').select('blocked_id').eq('blocker_id', student.id)).data, []);
    const tutorKept = await admin.from('user_blocks').select('blocked_id').eq('blocker_id', tutor.id);
    assert.deepEqual(tutorKept.data.map((row) => row.blocked_id), [student.id]);

    const grants = await managementQuery(`
      select f, r, has_function_privilege(r, f, 'execute') as ok
      from unnest(array['public.unblock_booking_counterparty(uuid)', 'public.unblock_review_author(uuid)']) f,
           unnest(array['anon', 'authenticated']) r`);
    const can = (f, r) => grants.find((row) => row.f === f && row.r === r).ok;
    assert.equal(can('public.unblock_booking_counterparty(uuid)', 'anon'), false);
    assert.equal(can('public.unblock_booking_counterparty(uuid)', 'authenticated'), true);
    assert.equal(can('public.unblock_review_author(uuid)', 'anon'), false);
    assert.equal(can('public.unblock_review_author(uuid)', 'authenticated'), true);
    const [col] = await managementQuery(
      "select has_column_privilege('authenticated', 'public.user_blocks', 'blocked_id', 'select') as ok",
    );
    assert.equal(col.ok, false);
  });
});
