// Queues every booking and tutor notice from the screens that produce it, then
// claims the outbox row so send-tutor-notices does not deliver it. Addresses are
// @example.com. The admin new-tutor notice (a real inbox) is claimed in the
// same step as the insert. auto_decline_stale_requests is not called: it would
// decline every stale request in the live project.
import { expect, test } from '@playwright/test';

import { addDays, jerusalemDay } from '../../src/lib/domain.ts';
import { formatDayLabel } from '../../src/lib/format.ts';

import {
  adminClient,
  clickFirstSlotButton,
  createUser,
  hideFromPublicSearch,
  readAndSealOutbox,
  readState,
  sessionFor,
  signedInContext,
  signInAsWithBackoff,
} from './lib.mjs';

test.describe.configure({ mode: 'serial', timeout: 180_000 });

const ALL_WEEK = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start_min: 6 * 60, end_min: 24 * 60 }));
const HOUR = 3600_000;

function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

let admin;
let state;
let student;
let tutor;
let tutorName;
let lessonTypeId;
let profileId;
let studentClient;
let studentContext;
let tutorContext;
let adminContext;
let browserHandle;

async function rows(table, filters) {
  let query = admin.from(table).select('*');
  for (const [key, value] of Object.entries(filters)) query = query.eq(key, value);
  const { data, error } = await query;
  if (error) throw new Error(`${table}: ${error.message}`);
  return data ?? [];
}

async function tutorBookings() {
  const { data, error } = await admin
    .from('bookings')
    .select('id, status, cancel_reason, decline_reason, starts_at, rescheduled_to')
    .eq('tutor_id', tutor.id)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

async function freeSlots() {
  const now = new Date();
  const today = jerusalemDay(now);
  const slots = [];
  for (let day = 0; day < 7; day++) {
    const { data, error } = await admin.rpc('free_slots_at', {
      p_tutor: tutor.id,
      p_lesson_type: lessonTypeId,
      p_day: addDays(today, day),
      p_now: now.toISOString(),
    });
    if (error) throw new Error(`free_slots_at: ${error.message}`);
    for (const slot of data ?? []) slots.push(new Date(slot).toISOString());
  }
  return slots.sort();
}

async function bookAt(startsAt, note) {
  const { error } = await studentClient.rpc('book_slot', {
    p_lesson_type: lessonTypeId,
    p_starts_at: startsAt,
    p_note: note,
    p_student: profileId,
  });
  if (error) throw new Error(`book_slot: ${error.message}`);
  // A cancelled lesson can free the same start, so take the newest row at that time.
  const found = (await tutorBookings())
    .filter((row) => Date.parse(row.starts_at) === Date.parse(startsAt))
    .at(-1);
  if (!found) throw new Error('booked row missing');
  return found;
}

async function sealBooking(id) {
  await readAndSealOutbox(admin, 'tutor_booking_emails', { booking_id: id });
  await readAndSealOutbox(admin, 'family_booking_emails', { booking_id: id });
  await readAndSealOutbox(admin, 'tutor_cancel_emails', { booking_id: id });
  await readAndSealOutbox(admin, 'lesson_reminder_emails', { booking_id: id });
}

test.beforeAll(async ({ browser }) => {
  browserHandle = browser;
  state = readState();
  admin = adminClient();
  const file = process.env.E2E_STATE_FILE;
  const run = `${state.run}-070`;
  tutorName = `מורה הודעות ${run}`;

  student = await createUser(admin, state, file, 'e2e070');
  tutor = await createUser(admin, state, file, 'e2e070');
  const adminUser = await createUser(admin, state, file, 'e2e070');
  assertOk(await admin.from('profiles').update({ role: 'admin' }).eq('id', adminUser.id), 'admin role');

  assertOk(
    await admin.from('tutors').insert({
      id: tutor.id,
      display_name: tutorName,
      bio: 'פרופיל אוטומטי של בדיקת הודעות.',
      subjects: ['מתמטיקה'],
      levels: ['בגרויות'],
      regions: ['מרכז'],
      online: true,
      in_person: false,
      email: 'e2e070-notice@example.com',
      min_notice_hours: 1,
      cancel_window_hours: 0,
      horizon_days: 7,
      auto_confirm: false,
    }),
    'tutor',
  );
  // Lane test logins queue no admin new-pro notice (migration 0077).
  expect(await readAndSealOutbox(admin, 'admin_tutor_notice_emails', { tutor_id: tutor.id })).toEqual([]);
  await hideFromPublicSearch(admin, tutor.id);

  assertOk(await admin.from('tutor_private').insert({ tutor_id: tutor.id }), 'private');
  const lesson = await admin
    .from('lesson_types')
    .insert({ tutor_id: tutor.id, name: 'שיעור הודעות', minutes: 60, price_ils: 110 })
    .select('id')
    .single();
  assertOk(lesson, 'lesson type');
  lessonTypeId = lesson.data.id;
  assertOk(
    await admin.from('availability_rules').insert(ALL_WEEK.map((row) => ({ tutor_id: tutor.id, ...row }))),
    'hours',
  );

  const signedIn = await signInAsWithBackoff(admin, student.email);
  studentClient = signedIn.client;
  student.session = signedIn.session;
  const alert = await studentClient.from('tutor_alerts').insert({ subjects: ['מתמטיקה'] }).select('id').single();
  assertOk(alert, 'alert');
  const member = await admin.from('family_members').select('family_id').eq('user_id', student.id).single();
  assertOk(member, 'family');
  const profile = await admin.from('student_profiles').select('id').eq('family_id', member.data.family_id).single();
  assertOk(profile, 'profile');
  profileId = profile.data.id;
  // A named student, so the pro can approve the request (canApproveStudent).
  assertOk(await admin.from('student_profiles').update({ name: 'יובל בדיקה' }).eq('id', profileId), 'student name');

  tutor.session = await sessionFor(admin, tutor.email);
  adminUser.session = await sessionFor(admin, adminUser.email);
  studentContext = await signedInContext(browser, student.session);
  tutorContext = await signedInContext(browser, tutor.session);
  adminContext = await signedInContext(browser, adminUser.session);
});

test.afterAll(async () => {
  await studentContext?.close();
  await tutorContext?.close();
  await adminContext?.close();
  if (tutor) await admin.from('tutors').update({ is_test: true }).eq('id', tutor.id);
});

test('admin approval queues the pro email and a matching new-pro alert', async () => {
  const page = await adminContext.newPage();
  await page.goto('admin');
  const card = page.locator(`a[href*="tutor?id=${tutor.id}"]`).first();
  await expect(card).toBeVisible();
  const entry = page
    .locator('div')
    .filter({ has: card })
    .filter({ has: page.getByRole('button', { name: 'אישור', exact: true }) })
    .last();
  await entry.getByRole('button', { name: 'אישור', exact: true }).click();
  await expect.poll(async () => {
    const { data } = await admin.from('tutors').select('status').eq('id', tutor.id).single();
    return data?.status;
  }).toBe('approved');

  const approval = await readAndSealOutbox(admin, 'tutor_approval_emails', { tutor_id: tutor.id });
  expect(approval).toEqual([expect.objectContaining({ tutor_id: tutor.id, channel: 'email', sent_at: null })]);
  const alerts = await readAndSealOutbox(admin, 'tutor_alert_emails', { tutor_id: tutor.id });
  expect(alerts).toEqual([expect.objectContaining({ tutor_id: tutor.id, channel: 'email', sent_at: null })]);
  await page.close();
});

test('a lesson request queues the pro email, and confirming queues the family email', async () => {
  const studentPage = await studentContext.newPage();
  await studentPage.goto(`tutor?id=${tutor.id}`);
  await expect(studentPage.getByRole('heading', { name: tutorName })).toBeVisible();
  await studentPage.getByRole('button', { name: /הזמנת שיעור/ }).click();
  const sheet = studentPage.getByRole('dialog', { name: 'בחירת מועד' });
  await expect(sheet).toBeVisible();
  await clickFirstSlotButton(sheet);
  await expect(studentPage).toHaveURL(/\/book\?/);
  await studentPage.getByRole('button', { name: 'הזמנת השיעור' }).click();
  await expect(studentPage.getByText('ההזמנה נשלחה וממתינה לאישור המורה.')).toBeVisible();
  await studentPage.close();

  const pending = (await tutorBookings()).find((row) => row.status === 'pending');
  expect(pending).toBeTruthy();
  const queued = await rows('tutor_booking_emails', { booking_id: pending.id });
  expect(queued).toEqual([expect.objectContaining({ channel: 'email', sent_at: null })]);

  const tutorPage = await tutorContext.newPage();
  await tutorPage.goto('dashboard');
  await expect(tutorPage.getByText('ממתינות לאישור (1)')).toBeVisible();
  await tutorPage.getByRole('button', { name: 'אישור', exact: true }).click();
  await expect.poll(async () => (await tutorBookings()).find((row) => row.id === pending.id)?.status).toBe('confirmed');
  await tutorPage.close();

  const family = await rows('family_booking_emails', { booking_id: pending.id });
  expect(family.map((row) => row.kind)).toEqual(['confirmed']);
  expect(family[0].sent_at).toBeNull();

  expect(Date.parse(pending.starts_at)).toBeLessThanOrEqual(Date.now() + 24 * HOUR);
  // Same predicate as enqueue_lesson_reminder_emails, limited to this booking.
  // Calling the function would also queue every other due lesson in the project.
  await enqueueReminderFor(pending.id);
  const reminders = await rows('lesson_reminder_emails', { booking_id: pending.id });
  expect(reminders).toEqual([expect.objectContaining({ channel: 'email', sent_at: null })]);
  await sealBooking(pending.id);
});

test('the student cancel queues the pro email and no second family email', async () => {
  const booking = (await tutorBookings()).find((row) => row.status === 'confirmed');
  expect(booking).toBeTruthy();
  const page = await studentContext.newPage();
  await page.goto('my-bookings');
  const card = page.getByRole('button', { name: /מאושר/ }).filter({ hasText: tutorName });
  await expect(card).toBeVisible();
  await card.click();
  await page.getByRole('button', { name: 'ביטול השיעור' }).click();
  await page.getByRole('dialog', { name: 'לבטל את השיעור?' }).getByRole('button', { name: 'כן, לבטל' }).click();
  await expect.poll(async () => (await tutorBookings()).find((row) => row.id === booking.id)?.status).toBe('cancelled');
  await page.close();

  const updated = (await tutorBookings()).find((row) => row.id === booking.id);
  expect(updated.cancel_reason).toBe('student_cancelled');
  const family = await readAndSealOutbox(admin, 'family_booking_emails', { booking_id: booking.id });
  expect(family.map((row) => row.kind)).toEqual(['confirmed']);
  const tutorMail = await readAndSealOutbox(admin, 'tutor_cancel_emails', { booking_id: booking.id });
  expect(tutorMail).toEqual([expect.objectContaining({ channel: 'email', sent_at: null })]);
});

test('declining a request queues the family declined email', async () => {
  const startsAt = (await freeSlots())[0];
  const booking = await bookAt(startsAt, '');
  // An unnamed request without a note: "דחייה" is full width, the size of "חסימה".
  assertOk(await admin.from('bookings').update({ student_name: '' }).eq('id', booking.id), 'unnamed request');
  const page = await tutorContext.newPage();
  await page.goto('dashboard');
  await expect(page.getByText('ממתינות לאישור (1)')).toBeVisible();
  const declineBox = await page.getByRole('button', { name: 'דחייה', exact: true }).boundingBox();
  const blockBox = await page.getByRole('button', { name: 'חסימה', exact: true }).boundingBox();
  expect(Math.abs(declineBox.width - blockBox.width)).toBeLessThan(1);
  expect(Math.abs(declineBox.x - blockBox.x)).toBeLessThan(1);
  expect(Math.abs(declineBox.height - blockBox.height)).toBeLessThan(1);
  // "דחייה" only opens the sheet; "ביטול" there leaves the request pending.
  await page.getByRole('button', { name: 'דחייה', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'לדחות את הבקשה?' });
  await expect(sheet.getByLabel('סיבת הדחייה (לא חובה)')).toBeVisible();
  await sheet.getByRole('button', { name: 'ביטול', exact: true }).click();
  await expect(sheet).toBeHidden();
  expect((await tutorBookings()).find((row) => row.id === booking.id)?.status).toBe('pending');
  // Declining without a reason still declines.
  await page.getByRole('button', { name: 'דחייה', exact: true }).click();
  await sheet.getByRole('button', { name: 'דחייה', exact: true }).click();
  await expect.poll(async () => (await tutorBookings()).find((row) => row.id === booking.id)?.status).toBe('declined');
  expect((await tutorBookings()).find((row) => row.id === booking.id)?.decline_reason).toBeNull();
  await page.close();
  const family = await readAndSealOutbox(admin, 'family_booking_emails', { booking_id: booking.id });
  expect(family.map((row) => row.kind)).toEqual(['declined']);
  expect(family[0].sent_at).toBeNull();
  expect(await rows('tutor_cancel_emails', { booking_id: booking.id })).toEqual([]);
  await readAndSealOutbox(admin, 'tutor_booking_emails', { booking_id: booking.id });
});

test('a decline reason is stored and shown to the student on the declined lesson', async () => {
  const startsAt = (await freeSlots())[0];
  const booking = await bookAt(startsAt, 'דחייה עם סיבה');
  const page = await tutorContext.newPage();
  await page.goto('dashboard');
  await page.getByRole('button', { name: 'דחייה', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'לדחות את הבקשה?' });
  await sheet.getByLabel('סיבת הדחייה (לא חובה)').fill('  אני לא פנוי בשבוע הזה  ');
  await sheet.getByRole('button', { name: 'דחייה', exact: true }).click();
  await expect.poll(async () => (await tutorBookings()).find((row) => row.id === booking.id)?.status).toBe('declined');
  expect((await tutorBookings()).find((row) => row.id === booking.id)?.decline_reason).toBe('אני לא פנוי בשבוע הזה');
  await page.close();
  await readAndSealOutbox(admin, 'family_booking_emails', { booking_id: booking.id });
  await readAndSealOutbox(admin, 'tutor_booking_emails', { booking_id: booking.id });

  const studentPage = await studentContext.newPage();
  await studentPage.goto('my-bookings');
  await studentPage.getByRole('radio', { name: /^עברו/ }).click();
  await expect(studentPage.getByText('סיבת הדחייה: אני לא פנוי בשבוע הזה')).toBeVisible();
  await studentPage.close();
});

test('the pro cancel queues the family email and not a mail back to the pro', async () => {
  const startsAt = (await freeSlots())[0];
  const booking = await bookAt(startsAt, 'ביטול מורה');
  const tutorPage = await tutorContext.newPage();
  await tutorPage.goto('dashboard');
  await tutorPage.getByRole('button', { name: 'אישור', exact: true }).click();
  await expect.poll(async () => (await tutorBookings()).find((row) => row.id === booking.id)?.status).toBe('confirmed');
  await showDay(tutorPage, booking.starts_at);
  await tutorPage.getByRole('button', { name: 'ביטול', exact: true }).click();
  await tutorPage.getByRole('dialog', { name: 'לבטל את השיעור?' }).getByRole('button', { name: 'כן, לבטל' }).click();
  await expect.poll(async () => (await tutorBookings()).find((row) => row.id === booking.id)?.cancel_reason).toBe(
    'tutor_cancelled',
  );
  await tutorPage.close();
  const family = await readAndSealOutbox(admin, 'family_booking_emails', { booking_id: booking.id });
  expect(family.map((row) => row.kind).sort()).toEqual(['confirmed', 'tutor_cancelled']);
  expect(await rows('tutor_cancel_emails', { booking_id: booking.id })).toEqual([]);
  await readAndSealOutbox(admin, 'tutor_booking_emails', { booking_id: booking.id });
});

test('an admin cancel queues both the family email and the pro email', async () => {
  const startsAt = (await freeSlots()).at(-1);
  const booking = await bookAt(startsAt, 'ביטול ניהול');
  const tutorPage = await tutorContext.newPage();
  await tutorPage.goto('dashboard');
  await tutorPage.getByRole('button', { name: 'אישור', exact: true }).click();
  await expect.poll(async () => (await tutorBookings()).find((row) => row.id === booking.id)?.status).toBe('confirmed');
  await tutorPage.close();

  const page = await adminContext.newPage();
  await page.goto('admin');
  const entry = page
    .locator('div')
    .filter({ hasText: tutorName })
    .filter({ has: page.getByRole('button', { name: 'ביטול השיעור' }) })
    .last();
  await expect(entry).toBeVisible();
  await entry.getByRole('button', { name: 'ביטול השיעור' }).click();
  await page.getByRole('dialog', { name: 'לבטל את השיעור?' }).getByRole('button', { name: 'כן, לבטל' }).click();
  await expect.poll(async () => (await tutorBookings()).find((row) => row.id === booking.id)?.cancel_reason).toBe(
    'tutor_cancelled',
  );
  await page.close();
  const family = await readAndSealOutbox(admin, 'family_booking_emails', { booking_id: booking.id });
  expect(family.map((row) => row.kind).sort()).toEqual(['confirmed', 'tutor_cancelled']);
  const tutorMail = await readAndSealOutbox(admin, 'tutor_cancel_emails', { booking_id: booking.id });
  expect(tutorMail).toEqual([expect.objectContaining({ channel: 'email', sent_at: null })]);
  await readAndSealOutbox(admin, 'tutor_booking_emails', { booking_id: booking.id });
});

test('moving a lesson queues the family reschedule email', async () => {
  const startsAt = (await freeSlots())[0];
  const booking = await bookAt(startsAt, 'העברה');
  const page = await tutorContext.newPage();
  await page.goto('dashboard');
  await page.getByRole('button', { name: 'אישור', exact: true }).click();
  await expect.poll(async () => (await tutorBookings()).find((row) => row.id === booking.id)?.status).toBe('confirmed');
  await showDay(page, booking.starts_at);
  await page.getByRole('button', { name: 'שינוי מועד', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'העברת השיעור' });
  await expect(sheet).toBeVisible();
  // The current start is excluded, so the first free slot is a different time.
  await clickFirstSlotButton(sheet);
  await sheet.getByRole('button', { name: 'העברה למועד הזה' }).click();
  await expect.poll(async () => (await tutorBookings()).find((row) => row.id === booking.id)?.cancel_reason).toBe(
    'rescheduled',
  );
  await page.close();
  const moved = (await tutorBookings()).find((row) => row.id === booking.id);
  expect(moved.rescheduled_to).toBeTruthy();
  const family = await readAndSealOutbox(admin, 'family_booking_emails', { booking_id: booking.id });
  expect(family.map((row) => row.kind).sort()).toEqual(['confirmed', 'tutor_rescheduled']);
  await sealBooking(booking.id);
  await sealBooking(moved.rescheduled_to);
});

test('rejecting a pro queues the rejection email', async () => {
  const file = process.env.E2E_STATE_FILE;
  const rejected = await createUser(admin, state, file, 'e2e070');
  const name = `מורה דחייה ${state.run}-070`;
  assertOk(
    await admin.from('tutors').insert({
      id: rejected.id,
      display_name: name,
      bio: 'פרופיל אוטומטי של בדיקת דחייה.',
      subjects: ['אנגלית'],
      levels: ['בגרויות'],
      regions: ['מרכז'],
      online: true,
      in_person: false,
      email: 'e2e070-reject@example.com',
    }),
    'rejected tutor',
  );
  // Lane test logins queue no admin new-pro notice (migration 0077).
  expect(await readAndSealOutbox(admin, 'admin_tutor_notice_emails', { tutor_id: rejected.id })).toEqual([]);
  await hideFromPublicSearch(admin, rejected.id);

  const page = await adminContext.newPage();
  await page.goto('admin');
  const card = page.locator(`a[href*="tutor?id=${rejected.id}"]`).first();
  await expect(card).toBeVisible();
  const entry = page
    .locator('div')
    .filter({ has: card })
    .filter({ has: page.getByRole('button', { name: 'דחייה', exact: true }) })
    .last();
  await entry.getByRole('button', { name: 'דחייה', exact: true }).click();
  await page.getByLabel('סיבת הדחייה (לא חובה)').fill('חסר ניסיון מוכח');
  await page.getByRole('button', { name: 'דחיית הפרופיל', exact: true }).click();
  await expect.poll(async () => {
    const { data } = await admin.from('tutors').select('status').eq('id', rejected.id).single();
    return data?.status;
  }).toBe('rejected');
  await page.close();

  const reason = await admin.from('tutor_rejection_reasons').select('reason').eq('tutor_id', rejected.id).single();
  assertOk(reason, 'reason');
  expect(reason.data.reason).toBe('חסר ניסיון מוכח');
  const mail = await readAndSealOutbox(admin, 'tutor_rejection_emails', { tutor_id: rejected.id });
  expect(mail).toEqual([expect.objectContaining({ channel: 'email', sent_at: null })]);
  await admin.from('tutors').update({ is_test: true }).eq('id', rejected.id);
});

test('deleting the student account queues the pro cancel email', async () => {
  const file = process.env.E2E_STATE_FILE;
  const leaver = await createUser(admin, state, file, 'e2e070');
  const signedIn = await signInAsWithBackoff(admin, leaver.email);
  const member = await admin.from('family_members').select('family_id').eq('user_id', leaver.id).single();
  assertOk(member, 'leaver family');
  const profile = await admin.from('student_profiles').select('id').eq('family_id', member.data.family_id).single();
  assertOk(profile, 'leaver profile');
  const startsAt = (await freeSlots())[0];
  const { error } = await signedIn.client.rpc('book_slot', {
    p_lesson_type: lessonTypeId,
    p_starts_at: startsAt,
    p_note: 'מחיקת חשבון',
    p_student: profile.data.id,
  });
  if (error) throw new Error(`leaver book: ${error.message}`);
  const booking = (await tutorBookings()).find((row) => row.status === 'pending' && Date.parse(row.starts_at) === Date.parse(startsAt));
  expect(booking).toBeTruthy();

  const context = await signedInContext(browserHandle, signedIn.session);
  try {
    const page = await context.newPage();
    await page.goto('delete-account');
    await page.getByLabel('אישור', { exact: true }).fill('מחק');
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'מחיקת החשבון לצמיתות' }).click();
    await expect(page.getByText('החשבון נמחק')).toBeVisible();
  } finally {
    await context.close();
  }
  state.userIds = state.userIds.filter((id) => id !== leaver.id);

  const { data: gone, error: goneError } = await admin.auth.admin.getUserById(leaver.id);
  expect(goneError?.status).toBe(404);
  expect(gone?.user).toBeFalsy();
  const updated = await admin.from('bookings').select('status, cancel_reason').eq('id', booking.id).single();
  assertOk(updated, 'cancelled booking');
  expect(updated.data).toMatchObject({ status: 'cancelled', cancel_reason: 'student_account_deleted' });
  const mail = await readAndSealOutbox(admin, 'tutor_cancel_emails', { booking_id: booking.id });
  expect(mail).toEqual([expect.objectContaining({ channel: 'email', sent_at: null })]);
  await readAndSealOutbox(admin, 'tutor_booking_emails', { booking_id: booking.id });
});

test('deleting the pro account queues the family email', async () => {
  const startsAt = (await freeSlots())[0];
  const booking = await bookAt(startsAt, 'מחיקת מורה');
  const tutorPage = await tutorContext.newPage();
  await tutorPage.goto('dashboard');
  await tutorPage.getByRole('button', { name: 'אישור', exact: true }).click();
  await expect.poll(async () => (await tutorBookings()).find((row) => row.id === booking.id)?.status).toBe('confirmed');
  await tutorPage.goto('profile');
  await tutorPage.getByRole('button', { name: 'מחיקת חשבון' }).click();
  await expect(tutorPage.getByRole('heading', { name: 'מחיקת חשבון' })).toBeVisible();
  await tutorPage.getByLabel('אישור', { exact: true }).fill('מחק');
  tutorPage.once('dialog', (dialog) => dialog.accept());
  await tutorPage.getByRole('button', { name: 'מחיקת החשבון לצמיתות' }).click();
  await expect(tutorPage.getByText('החשבון נמחק')).toBeVisible();
  await tutorPage.close();
  state.userIds = state.userIds.filter((id) => id !== tutor.id);

  const family = await readAndSealOutbox(admin, 'family_booking_emails', { booking_id: booking.id });
  expect(family.map((row) => row.kind)).toContain('tutor_account_deleted');
  const deleted = family.find((row) => row.kind === 'tutor_account_deleted');
  expect(deleted.sent_at).toBeNull();
  expect(deleted.channel).toBe('email');
});

async function showDay(page, startsAt) {
  await page.getByRole('radio', { name: 'יום', exact: true }).click();
  const target = jerusalemDay(new Date(startsAt));
  let day = jerusalemDay(new Date());
  for (let step = 0; step < 8 && day !== target; step++) {
    const forward = day < target;
    await page.getByRole('button', { name: forward ? 'הבא' : 'הקודם', exact: true }).click();
    day = addDays(day, forward ? 1 : -1);
  }
  await expect(page.getByText(formatDayLabel(target), { exact: true })).toBeVisible();
}

async function enqueueReminderFor(bookingId) {
  if (!/^[0-9a-f-]{36}$/i.test(bookingId)) throw new Error('bad booking id');
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) throw new Error('SUPABASE_ACCESS_TOKEN must be set');
  const ref = process.env.SUPABASE_PROJECT_REF ?? 'splafkvueovbfavyllfd';
  const query = `
    insert into public.lesson_reminder_emails (booking_id, channel)
    select b.id, 'email'
    from public.bookings b
    join public.tutors t on t.id = b.tutor_id
    where b.id = '${bookingId}'::uuid
      and b.status = 'confirmed'
      and b.tutor_id is not null
      and not t.is_demo
      and b.starts_at > now()
      and b.starts_at <= now() + interval '24 hours'
    on conflict do nothing
  `;
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  if (res.status !== 201) throw new Error(`enqueue reminder HTTP ${res.status}`);
}
