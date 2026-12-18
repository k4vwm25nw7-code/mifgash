// Lesson extras: reminders, payment status, add-to-calendar, tutor share/stats,
// history and the short profile link. Uses its own throwaway tutor and student.

import { readFile } from 'node:fs/promises';

import { expect, test } from '@playwright/test';

import { addDays, jerusalemDay, shortTutorId, weekdayOf } from '../../src/lib/domain.ts';

import { adminClient, createUser, readState, shieldTestTutor, signedInContext, writeState , signInAsWithBackoff } from './lib.mjs';

test.describe.configure({ mode: 'serial' });

const ALL_WEEK = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start_min: 6 * 60, end_min: 24 * 60 }));

function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

// A free slot between 1h and 24h ahead (for the in-app reminder banner).
async function listFreeSlots(admin, tutorId, lessonTypeId) {
  const now = new Date();
  const today = jerusalemDay(now);
  const slots = [];
  for (let d = 0; d < 14; d++) {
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

async function pickReminderSlot(admin, tutorId, lessonTypeId) {
  const now = Date.now();
  for (const iso of await listFreeSlots(admin, tutorId, lessonTypeId)) {
    const lead = Date.parse(iso) - now;
    if (lead >= 3_600_000 && lead <= 24 * 3_600_000) return iso;
  }
  throw new Error('no free slot within 24h');
}

let state;
let admin;
let lessons;
let studentContext;
let tutorContext;

test.beforeAll(async ({ browser }) => {
  state = readState();
  admin = adminClient();
  const file = process.env.E2E_STATE_FILE;
  const run = `${state.run}-L`;

  const student = await createUser(admin, state, file);
  const tutor = await createUser(admin, state, file);
  const tutorName = `מורה שיעורים ${run}`;
  assertOk(
    await admin.from('tutors').insert({
      id: tutor.id,
      display_name: tutorName,
      bio: 'פרופיל אוטומטי של בדיקות שיעורים.',
      subjects: ['מתמטיקה'],
      levels: ['בגרויות'],
      regions: ['מרכז'],
      online: true,
      in_person: false,
      email: 'e2e-tutor-contact@example.com',
      min_notice_hours: 1,
      cancel_window_hours: 0,
      horizon_days: 14,
      auto_confirm: false,
    }),
    'tutor row',
  );
  await shieldTestTutor(admin, tutor.id);
  assertOk(
    await admin.from('tutor_private').insert({ tutor_id: tutor.id, payment_url: 'https://payboxapp.com/e2e-lessons' }),
    'tutor private',
  );
  const lt = await admin
    .from('lesson_types')
    .insert({ tutor_id: tutor.id, name: 'שיעור בדיקת שיעורים', minutes: 60, price_ils: 100 })
    .select('id')
    .single();
  assertOk(lt, 'lesson type');
  assertOk(
    await admin.from('availability_rules').insert(ALL_WEEK.map((r) => ({ tutor_id: tutor.id, ...r }))),
    'availability',
  );
  assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id), 'approve');

  const startsAt = await pickReminderSlot(admin, tutor.id, lt.data.id);
  const { client: studentRpc } = await signInAsWithBackoff(admin, student.email);
  const booked = await studentRpc
    .rpc('book_slot', { p_lesson_type: lt.data.id, p_starts_at: startsAt, p_note: 'בדיקת שיעורים' })
    .single();
  assertOk(booked, 'book_slot');
  const bookingId = booked.data.booking_id;

  const { client: tutorRpc } = await signInAsWithBackoff(admin, tutor.email);
  assertOk(await tutorRpc.rpc('set_booking_status', { p_booking: bookingId, p_status: 'confirmed' }), 'confirm');

  const historyNote = 'שיעור עבר בדיקה';
  const otherSlot = (await listFreeSlots(admin, tutor.id, lt.data.id)).find((iso) => iso !== startsAt);
  if (!otherSlot) throw new Error('no second free slot for history');
  const bookedHistory = await studentRpc
    .rpc('book_slot', { p_lesson_type: lt.data.id, p_starts_at: otherSlot, p_note: historyNote })
    .single();
  assertOk(bookedHistory, 'history book_slot');
  assertOk(
    await tutorRpc.rpc('set_booking_status', { p_booking: bookedHistory.data.booking_id, p_status: 'confirmed' }),
    'confirm history',
  );
  assertOk(
    await studentRpc.rpc('set_booking_status', { p_booking: bookedHistory.data.booking_id, p_status: 'cancelled' }),
    'cancel history',
  );

  const studentSession = (await signInAsWithBackoff(admin, student.email)).session;
  const tutorSession = (await signInAsWithBackoff(admin, tutor.email)).session;
  lessons = { student, tutor, tutorName, bookingId, startsAt, lessonTypeId: lt.data.id };
  writeState(file, state);

  studentContext = await signedInContext(browser, studentSession);
  tutorContext = await signedInContext(browser, tutorSession);
});

test.afterAll(async () => {
  await studentContext?.close();
  await tutorContext?.close();
});

test('reminder banner shows for tutor and student', async () => {
  const tutorPage = await tutorContext.newPage();
  await tutorPage.goto('dashboard');
  await expect(tutorPage.getByLabel(/^תזכורת: /)).toBeVisible();

  const studentPage = await studentContext.newPage();
  await studentPage.goto('my-bookings');
  const reminder = studentPage.getByLabel(/^תזכורת: /);
  await expect(reminder).toBeVisible();
  // The "with <tutor> · <lesson type>" line wraps instead of being cut off.
  const withLine = reminder.getByText(lessons.tutorName);
  await expect(withLine).toContainText('שיעור בדיקת שיעורים');
  expect(await withLine.evaluate((el) => getComputedStyle(el).textOverflow)).not.toBe('ellipsis');
});

test('tutor monthly stats on the dashboard and share link on the profile', async () => {
  const page = await tutorContext.newPage();
  await page.goto('dashboard');
  const summary = page.getByRole('group', { name: 'סיכום החודש' });
  await expect(summary).toContainText('1');
  await expect(summary.getByText('מחיר השיעורים')).toBeVisible();
  await expect(summary.getByText('סומן כשולם')).toBeVisible();
  await expect(summary.getByText('עדיין לא סומן')).toBeVisible();
  await expect(summary.getByRole('button', { name: 'חודש שאחרי' })).toBeDisabled();
  await summary.getByRole('button', { name: 'חודש שלפני' }).click();
  await expect(summary.getByRole('button', { name: 'חודש שאחרי' })).toBeEnabled();
  await summary.getByRole('button', { name: 'חודש שאחרי' }).click();
  await expect(summary.getByRole('button', { name: 'חודש שאחרי' })).toBeDisabled();
  await expect(page.getByRole('heading', { name: 'הקישור לפרופיל שלי' })).toHaveCount(0);
  const place = await page.evaluate(() => {
    const top = (el) => (el ? el.getBoundingClientRect().top + window.scrollY : null);
    const month = document.querySelector('[aria-label="סיכום החודש"]');
    const calendar = [...document.querySelectorAll('[role="button"]')].find((el) =>
      (el.getAttribute('aria-label') ?? '').endsWith(', היום'),
    );
    const weekly = [...document.querySelectorAll('[role="link"]')].find((el) =>
      (el.getAttribute('aria-label') ?? '').startsWith('הסיכום השבועי'),
    );
    return { month: top(month), calendar: top(calendar), weekly: top(weekly) };
  });
  expect(place.month).not.toBeNull();
  expect(place.calendar).not.toBeNull();
  expect(place.weekly).not.toBeNull();
  expect(place.month).toBeLessThan(place.calendar);
  expect(place.calendar).toBeLessThan(place.weekly);

  await page.goto('profile');
  await expect(page.getByRole('link', { name: 'הקבועים שלי', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'הקישור לפרופיל שלי' })).toBeVisible();
  await expect(page.getByText('תלמידים שמקבלים את הקישור יכולים לקבוע שיעור איתך')).toHaveCount(0);
  const copyLink = page.getByRole('button', { name: /העתקת קישור/ });
  await expect(copyLink).toBeVisible();
  await expect(copyLink).toHaveAttribute('aria-label', /\/t\?id=/);

  const studentPage = await studentContext.newPage();
  await studentPage.goto('profile');
  await expect(studentPage.getByText('הקבועים שלי')).toHaveCount(0);
  await expect(studentPage.getByRole('heading', { name: 'הקישור לפרופיל שלי' })).toHaveCount(0);
});

test('short profile link opens the tutor page', async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto(`t?id=${shortTutorId(lessons.tutor.id)}`);
  await expect(page.getByRole('heading', { name: lessons.tutorName })).toBeVisible({ timeout: 20_000 });
});

test('student sees the tutor payment panel on a confirmed lesson', async () => {
  const page = await studentContext.newPage();
  await page.goto('my-bookings');
  await page.getByRole('button', { name: /מאושר/ }).first().click();
  await expect(page.getByText('תשלום', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'לקישור התשלום של המורה' })).toBeVisible();
});

test('tutor marks paid and the student sees it', async () => {
  const tutorPage = await tutorContext.newPage();
  await tutorPage.goto('dashboard');
  await tutorPage.getByRole('radio', { name: 'יום' }).click();
  const lessonDay = jerusalemDay(new Date(lessons.startsAt));
  if (lessonDay !== jerusalemDay(new Date())) {
    await tutorPage.getByRole('button', { name: 'הבא' }).click();
  }
  await expect(tutorPage.getByRole('radio', { name: 'לא הגיע' })).toHaveCount(0);
  await expect(tutorPage.getByRole('radio', { name: 'שולם במזומן' })).toHaveCount(0);
  await tutorPage.getByRole('radiogroup', { name: 'סטטוס תשלום' }).getByRole('radio', { name: 'שולם ב-Bit' }).click();
  await expect(tutorPage.getByText('שולם ב-Bit', { exact: true }).first()).toBeVisible();

  const studentPage = await studentContext.newPage();
  await studentPage.goto('my-bookings');
  await expect(studentPage.getByText('שולם ב-Bit', { exact: true }).first()).toBeVisible();
});

test('add-to-calendar file includes lesson details', async () => {
  const page = await studentContext.newPage();
  await page.goto('my-bookings');
  const button = page.getByRole('button', { name: 'הוספה ליומן' }).first();
  await expect(button).toBeVisible();
  expect((await button.boundingBox()).height).toBeLessThan(60);

  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  expect(download.suggestedFilename()).toBe('mifgash.ics');
  const text = await readFile(await download.path(), 'utf8');
  expect(text).toContain('BEGIN:VCALENDAR');
  expect(text).toContain(lessons.tutorName);
  expect(text).not.toContain('calendar.google.com');
});

test('book again opens next week at the same hour when it is free', async () => {
  const page = await studentContext.newPage();
  await page.goto('my-bookings');
  await page.getByRole('radio', { name: /עברו/ }).click();
  await page.getByRole('button', { name: /בוטל/ }).click();
  await page.getByRole('button', { name: 'לקבוע שוב' }).click();
  await expect(page.getByRole('heading', { name: lessons.tutorName })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('dialog', { name: 'בחירת מועד' })).toBeVisible();
  await expect(page.getByText('אותה שעה בשבוע הבא')).toBeVisible();
});

test('hiding a weekly hour can be undone', async () => {
  const page = await tutorContext.newPage();
  await page.goto('availability');
  await page.getByRole('button', { name: /^שעות פעילות שבועיות, / }).click();
  const remove = page.getByRole('button', { name: 'מחיקת טווח' });
  const before = await remove.count();
  await remove.first().click();
  await expect(page.getByRole('button', { name: 'ביטול', exact: true })).toBeVisible();
  await expect(remove).toHaveCount(before - 1);
  await page.getByRole('button', { name: 'ביטול', exact: true }).click();
  await expect(remove).toHaveCount(before);
});

test('tutor reaches add-to-calendar from the week view', async () => {
  const page = await tutorContext.newPage();
  await page.goto('dashboard');
  const lessonDay = jerusalemDay(new Date(lessons.startsAt));
  const today = jerusalemDay(new Date());
  if (addDays(lessonDay, -weekdayOf(lessonDay)) !== addDays(today, -weekdayOf(today))) {
    await page.getByRole('button', { name: 'הבא' }).click();
  }
  const time = new Intl.DateTimeFormat('he-IL', {
    timeZone: 'Asia/Jerusalem',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(lessons.startsAt));
  await page.getByRole('button', { name: `${time} שיעור בדיקת שיעורים` }).click();

  // The week grid has no calendar button: seeing it means the day view opened.
  const button = page.getByRole('button', { name: 'הוספה ליומן' }).first();
  await expect(button).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const details = await readFile(await download.path(), 'utf8');
  expect(details).toContain('שיעור בדיקת שיעורים');
  expect(details).not.toContain('ללא שם');
  // The tutor cannot read the student's profile: no student contact in the event.
  expect(details).not.toContain(lessons.student.email);
  expect(details).not.toContain(lessons.student.id);
  expect(details).not.toMatch(/טלפון|מייל|וואטסאפ|mailto:/);
});

test('tutor marks a finished lesson and the student does not see the mark', async () => {
  const profileRow = await admin
    .from('family_members')
    .select('student_profile_id, family_id')
    .eq('user_id', lessons.student.id)
    .single();
  assertOk(profileRow, 'family member');
  let profileId = profileRow.data.student_profile_id;
  if (!profileId) {
    const prof = await admin
      .from('student_profiles')
      .select('id')
      .eq('family_id', profileRow.data.family_id)
      .order('created_at')
      .limit(1)
      .single();
    assertOk(prof, 'profile');
    profileId = prof.data.id;
  }
  // Older than the review spec's lesson, so that one stays the latest review target.
  const startsAt = new Date(Date.now() - 10 * 24 * 3_600_000).toISOString();
  const endsAt = new Date(Date.parse(startsAt) + 60 * 60_000).toISOString();
  assertOk(
    await admin.from('bookings').insert({
      tutor_id: lessons.tutor.id,
      booked_by: lessons.student.id,
      student_profile_id: profileId,
      starts_at: startsAt,
      ends_at: endsAt,
      blocked: `[${startsAt},${endsAt})`,
      note: 'סימון שיעור שעבר',
      status: 'confirmed',
    }),
    'past mark booking',
  );

  const tutorPage = await tutorContext.newPage();
  await tutorPage.goto('dashboard');
  await tutorPage.getByRole('radio', { name: 'היסטוריה' }).click();
  const group = tutorPage.getByRole('radiogroup', { name: 'סימון השיעור' });
  await expect(group.getByRole('radio', { name: 'לא סומן' })).toBeChecked();
  await group.getByRole('radio', { name: 'שולם במזומן' }).click();
  await expect(group.getByRole('radio', { name: 'שולם במזומן' })).toBeChecked();

  const studentPage = await studentContext.newPage();
  await studentPage.goto('my-bookings');
  await studentPage.getByRole('radio', { name: /עברו/ }).click();
  await expect(studentPage.getByText('סימון שיעור שעבר')).toBeVisible();
  await expect(studentPage.getByText('שולם במזומן')).toHaveCount(0);
  await expect(studentPage.getByText('לא הגיע')).toHaveCount(0);

  await group.getByRole('radio', { name: 'לא הגיע' }).click();
  await expect(group.getByRole('radio', { name: 'לא הגיע' })).toBeChecked();
  await studentPage.reload();
  await studentPage.getByRole('radio', { name: /עברו/ }).click();
  await expect(studentPage.getByText('לא הגיע')).toHaveCount(0);
  await expect(studentPage.getByText('שולם במזומן')).toHaveCount(0);
});

test('tutor history lists a past lesson', async () => {
  const page = await tutorContext.newPage();
  await page.goto('dashboard');
  await page.getByRole('radio', { name: 'היסטוריה' }).click();
  await expect(page.getByText('שיעור עבר בדיקה')).toBeVisible();
  await expect(page.getByText('בוטל', { exact: true })).toBeVisible();
});

test('student reviews a past lesson and can edit it on the tutor profile', async () => {
  const profileRow = await admin
    .from('family_members')
    .select('student_profile_id, family_id')
    .eq('user_id', lessons.student.id)
    .single();
  assertOk(profileRow, 'family member');
  let profileId = profileRow.data.student_profile_id;
  if (!profileId) {
    const prof = await admin
      .from('student_profiles')
      .select('id')
      .eq('family_id', profileRow.data.family_id)
      .order('created_at')
      .limit(1)
      .single();
    assertOk(prof, 'profile');
    profileId = prof.data.id;
  }
  assertOk(
    await admin.from('student_profiles').update({ name: 'נועה כהן' }).eq('id', profileId),
    'profile name',
  );
  const startsAt = new Date(Date.now() - 72 * 3_600_000).toISOString();
  const endsAt = new Date(Date.parse(startsAt) + 60 * 60_000).toISOString();
  assertOk(
    await admin.from('bookings').insert({
      tutor_id: lessons.tutor.id,
      booked_by: lessons.student.id,
      student_profile_id: profileId,
      starts_at: startsAt,
      ends_at: endsAt,
      blocked: `[${startsAt},${endsAt})`,
      note: 'בדיקת ביקורת',
      status: 'confirmed',
    }),
    'past booking',
  );

  const page = await studentContext.newPage();
  await page.goto('my-bookings');
  await page.getByRole('radio', { name: /עברו/ }).click();
  await page.getByRole('button').filter({ hasText: 'אפשר לדרג' }).first().click();
  await expect(page.getByText('איך היה השיעור?')).toBeVisible();
  await page.getByRole('radio', { name: '5 ★' }).click();
  await page.getByRole('button', { name: 'שליחת ביקורת' }).click();
  await expect(page.getByText('הביקורת נשמרה.')).toBeVisible();

  await page.goto(`tutor?id=${lessons.tutor.id}`);
  await expect(page.getByText(/^נועה · /)).toBeVisible();

  await page.goto('my-bookings');
  await page.getByRole('radio', { name: /עברו/ }).click();
  await page.getByRole('button').filter({ hasText: 'בדיקת ביקורת' }).first().click();
  await expect(page.getByText('עדכון הביקורת')).toBeVisible();
  await page.getByRole('radio', { name: '3 ★' }).click();
  await page.getByRole('button', { name: 'שמירת השינויים' }).click();
  await expect(page.getByText('הביקורת נשמרה.')).toBeVisible();

  await page.goto(`tutor?id=${lessons.tutor.id}`);
  await expect(page.getByText('★★★☆☆')).toBeVisible();
});