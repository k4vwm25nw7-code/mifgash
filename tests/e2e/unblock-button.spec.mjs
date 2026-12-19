// Students cannot block from their lesson cards; the tutor's block button on a
// lesson undoes that block when pressed again.
// Users are test-e2e910- so a parallel lane's cleanup does not delete them.
import { expect, test } from '@playwright/test';

import { addDays, jerusalemDay } from '../../src/lib/domain.ts';

import {
  adminClient,
  createUser,
  readAndSealOutbox,
  readState,
  shieldTestTutor,
  signedInContext,
  signInAsWithBackoff,
} from './lib.mjs';

test.describe.configure({ mode: 'serial', timeout: 120_000 });

const ALL_WEEK = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start_min: 6 * 60, end_min: 24 * 60 }));
const HINT = 'המשתמש נחסם. אפשר לבטל את החסימה בלחיצה נוספת על הכפתור או בפרופיל.';

function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

let admin;
let student;
let tutor;
let tutorName;

test.beforeAll(async () => {
  const state = readState();
  admin = adminClient();
  const file = process.env.E2E_STATE_FILE;
  tutorName = `מורה ביטול ${state.run}`;
  student = await createUser(admin, state, file, 'e2e910');
  tutor = await createUser(admin, state, file, 'e2e910');
  assertOk(
    await admin.from('tutors').insert({
      id: tutor.id,
      display_name: tutorName,
      bio: 'פרופיל אוטומטי של בדיקת ביטול חסימה.',
      subjects: ['מתמטיקה'],
      levels: ['בגרויות'],
      regions: ['מרכז'],
      online: true,
      in_person: false,
      email: 'e2e910-unblock@example.com',
      min_notice_hours: 1,
      cancel_window_hours: 0,
      horizon_days: 14,
    }),
    'tutor',
  );
  await shieldTestTutor(admin, tutor.id);
  assertOk(await admin.from('tutor_private').insert({ tutor_id: tutor.id }), 'private');
  const lessonType = await admin
    .from('lesson_types')
    .insert({ tutor_id: tutor.id, name: 'שיעור ביטול', minutes: 60, price_ils: 90 })
    .select('id')
    .single();
  assertOk(lessonType, 'lesson type');
  assertOk(
    await admin.from('availability_rules').insert(ALL_WEEK.map((row) => ({ tutor_id: tutor.id, ...row }))),
    'hours',
  );
  assertOk(await admin.from('tutors').update({ status: 'approved', is_test: true }).eq('id', tutor.id), 'approve');

  const now = new Date();
  const today = jerusalemDay(now);
  let startsAt = null;
  for (let day = 0; day < 14 && !startsAt; day++) {
    const { data, error } = await admin.rpc('free_slots_at', {
      p_tutor: tutor.id,
      p_lesson_type: lessonType.data.id,
      p_day: addDays(today, day),
      p_now: now.toISOString(),
    });
    if (error) throw new Error(`free_slots_at: ${error.message}`);
    startsAt = (data ?? []).find((slot) => Date.parse(slot) - now.getTime() >= 3_600_000) ?? null;
  }
  if (!startsAt) throw new Error('no free slot');
  const { client } = await signInAsWithBackoff(admin, student.email);
  const booked = await client
    .rpc('book_slot', { p_lesson_type: lessonType.data.id, p_starts_at: startsAt, p_note: 'בדיקת ביטול' })
    .single();
  assertOk(booked, 'book_slot');
  await readAndSealOutbox(admin, 'tutor_booking_emails', { booking_id: booked.data.booking_id });
  student.session = (await signInAsWithBackoff(admin, student.email)).session;
  tutor.session = (await signInAsWithBackoff(admin, tutor.email)).session;
});

test.afterAll(async () => {
  if (!tutor) return;
  await admin.from('tutors').update({ is_test: true }).eq('id', tutor.id);
});

test('a student lesson card has no block button', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    await page.goto('my-bookings');
    await page.getByRole('button', { name: /בדיקת ביטול/ }).click();
    await expect(page.getByRole('button', { name: 'ביטול השיעור' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'חסימה', exact: true })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('pressing the blocked button on a lesson removes the block', async ({ browser }) => {
  const context = await signedInContext(browser, tutor.session);
  try {
    const page = await context.newPage();
    await page.goto('dashboard');
    await expect(page.getByText('ממתינות לאישור (1)')).toBeVisible();
    await page.getByRole('button', { name: 'חסימה', exact: true }).click();
    const unblock = page.getByRole('button', { name: 'ביטול חסימה' });
    await expect(unblock).toBeEnabled();
    await expect(page.getByText(HINT)).toBeVisible();
    const blocked = await admin.from('user_blocks').select('blocked_id').eq('blocker_id', tutor.id);
    assertOk(blocked, 'block row');
    expect(blocked.data).toEqual([{ blocked_id: student.id }]);

    await unblock.click();
    await expect(page.getByRole('button', { name: 'חסימה', exact: true })).toBeEnabled();
    await expect(page.getByText(HINT)).toHaveCount(0);
    const left = await admin.from('user_blocks').select('blocked_id').eq('blocker_id', tutor.id);
    assertOk(left, 'blocks after undo');
    expect(left.data).toEqual([]);
  } finally {
    await context.close();
  }
});
