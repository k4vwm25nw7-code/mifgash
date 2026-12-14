// Student reschedules a confirmed lesson in the move sheet without leaving my-bookings.
import { expect, test } from '@playwright/test';

import { addDays, jerusalemDay } from '../../src/lib/domain.ts';
import { formatTime } from '../../src/lib/format.ts';
import { signInAs } from '../../scripts/lib/supabase-admin.mjs';

import { adminClient, createUser, readState, sessionFor, signedInContext, writeState } from './lib.mjs';

test.describe.configure({ mode: 'serial' });

const ALL_WEEK = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start_min: 6 * 60, end_min: 24 * 60 }));
function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

async function listFreeSlots(admin, tutorId, lessonTypeId) {
  const now = new Date();
  const today = jerusalemDay(now);
  const slots = [];
  for (let d = 0; d < 7; d++) {
    const day = addDays(today, d);
    const { data, error } = await admin.rpc('free_slots_at', {
      p_tutor: tutorId,
      p_lesson_type: lessonTypeId,
      p_day: day,
      p_now: now.toISOString(),
    });
    if (error) throw new Error(`free_slots_at: ${error.message}`);
    for (const s of data ?? []) slots.push(new Date(s).toISOString());
  }
  return slots;
}

let state;
let admin;
let studentContext;
let reschedule;

test.beforeAll(async ({ browser }) => {
  state = readState();
  admin = adminClient();
  const file = process.env.E2E_STATE_FILE;
  const run = `${state.run}-R`;

  const student = await createUser(admin, state, file);
  const tutor = await createUser(admin, state, file);
  const tutorName = `מורה העברה ${run}`;
  assertOk(
    await admin.from('tutors').insert({
      id: tutor.id,
      display_name: tutorName,
      bio: 'פרופיל אוטומטי של בדיקת העברה.',
      subjects: ['מתמטיקה'],
      levels: ['בגרויות'],
      regions: ['מרכז'],
      online: true,
      in_person: false,
      email: 'e2e-tutor-contact@example.com',
      min_notice_hours: 1,
      cancel_window_hours: 0,
      horizon_days: 7,
      auto_confirm: true,
    }),
    'tutor row',
  );
  assertOk(
    await admin.from('tutor_private').insert({ tutor_id: tutor.id, payment_url: 'https://payboxapp.com/e2e-reschedule' }),
    'tutor private',
  );
  const lt = await admin
    .from('lesson_types')
    .insert({ tutor_id: tutor.id, name: 'שיעור בדיקת העברה', minutes: 60, price_ils: 100 })
    .select('id')
    .single();
  assertOk(lt, 'lesson type');
  assertOk(
    await admin.from('availability_rules').insert(ALL_WEEK.map((r) => ({ tutor_id: tutor.id, ...r }))),
    'availability',
  );
  assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id), 'approve');

  const slots = await listFreeSlots(admin, tutor.id, lt.data.id);
  if (slots.length < 2) throw new Error('need two free slots for reschedule');
  const [first, second] = slots;

  const { client: studentRpc } = await signInAs(admin, student.email);
  const booked = await studentRpc
    .rpc('book_slot', { p_lesson_type: lt.data.id, p_starts_at: first, p_note: 'לפני העברה' })
    .single();
  assertOk(booked, 'book_slot');
  const bookingId = booked.data.booking_id;

  reschedule = {
    student: { ...student, session: await sessionFor(admin, student.email) },
    tutorId: tutor.id,
    tutorName,
    bookingId,
    first,
    second,
    newTimeLabel: formatTime(second),
  };

  writeState(file, state);
  studentContext = await signedInContext(browser, reschedule.student.session);
});

test.afterAll(async () => {
  await studentContext?.close();
});

test('student reschedules in the sheet and sees the new time on my-bookings', async () => {
  const page = await studentContext.newPage();
  await page.goto('my-bookings');
  const card = page.getByRole('button', { name: /מאושר/ }).filter({ hasText: reschedule.tutorName });
  await expect(card).toBeVisible();
  await card.click();
  await page.getByRole('button', { name: 'העברה למועד אחר' }).click();
  const sheet = page.getByRole('dialog', { name: 'העברת השיעור' });
  await expect(sheet).toBeVisible();

  await sheet.getByRole('button', { name: reschedule.newTimeLabel, exact: true }).click({ timeout: 15_000 });

  await page.getByRole('button', { name: 'העברה למועד הזה' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/my-bookings/);
  await expect(page.getByText('השיעור הועבר ל')).toHaveCount(1);
  await expect(card).toContainText(reschedule.newTimeLabel);

  await expect
    .poll(async () => {
      const { data, error } = await admin
        .from('bookings')
        .select('starts_at, status')
        .eq('tutor_id', reschedule.tutorId)
        .eq('status', 'confirmed');
      if (error) throw new Error(error.message);
      return data?.some((b) => Date.parse(b.starts_at) === Date.parse(reschedule.second)) ?? false;
    })
    .toBe(true);
});