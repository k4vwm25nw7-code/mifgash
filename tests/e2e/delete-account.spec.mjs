// In-app account deletion: profile entry, confirm word, final dialog, sign-out banner.
import { expect, test } from '@playwright/test';

import { addDays, jerusalemDay, zonedToUtc } from '../../src/lib/domain.ts';

import { adminClient, createUser, readState, sessionFor, signedInContext , signInAsWithBackoff } from './lib.mjs';

function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

test('the last login sees its profile names and the lesson count', async ({ browser }) => {
  const state = readState();
  const admin = adminClient();
  const file = process.env.E2E_STATE_FILE;
  const tutor = await createUser(admin, state, file);
  const user = await createUser(admin, state, file);

  assertOk(
    await admin.from('tutors').insert({
      id: tutor.id,
      display_name: `מורה מחיקה ${state.run}`,
      bio: 'פרופיל אוטומטי של בדיקות קצה.',
      subjects: ['מתמטיקה'],
      levels: ['בגרויות'],
      regions: ['מרכז'],
      online: true,
      in_person: false,
      email: 'e2e-tutor-contact@example.com',
      min_notice_hours: 1,
    }),
    'tutor',
  );
  assertOk(
    await admin.from('tutor_private').insert({ tutor_id: tutor.id, payment_url: 'https://payboxapp.com/e2e-delete' }),
    'tutor_private',
  );
  const lt = await admin
    .from('lesson_types')
    .insert({ tutor_id: tutor.id, name: 'שיעור מחיקה', minutes: 60, price_ils: 100 })
    .select('id')
    .single();
  assertOk(lt, 'lesson type');
  assertOk(
    await admin
      .from('availability_rules')
      .insert(Array.from({ length: 7 }, (_, weekday) => ({ tutor_id: tutor.id, weekday, start_min: 360, end_min: 1440 }))),
    'rules',
  );
  assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id), 'approve');

  const { client } = await signInAsWithBackoff(admin, user.email);
  const { data: member } = await admin.from('family_members').select('family_id').eq('user_id', user.id).single();
  const { data: own } = await admin.from('student_profiles').select('id').eq('family_id', member.family_id).single();
  assertOk(await client.from('student_profiles').update({ name: 'מיכל' }).eq('id', own.id), 'rename');
  assertOk(await client.from('student_profiles').insert({ family_id: member.family_id, name: 'דן' }), 'add profile');
  const startsAt = zonedToUtc(addDays(jerusalemDay(new Date()), 4), 10 * 60).toISOString();
  assertOk(
    await client
      .rpc('book_slot', { p_lesson_type: lt.data.id, p_starts_at: startsAt, p_note: '', p_student: own.id })
      .single(),
    'book_slot',
  );

  const context = await signedInContext(browser, await sessionFor(admin, user.email));
  try {
    const page = await context.newPage();
    await page.goto('delete-account');
    await expect(page.getByText('פרופילי התלמידים שיימחקו')).toBeVisible();
    await expect(page.getByText('• מיכל', { exact: true })).toBeVisible();
    await expect(page.getByText('• דן', { exact: true })).toBeVisible();
    await expect(page.getByText('שיעור עתידי אחד יבוטל')).toBeVisible();
    await expect(page.getByText(/המשפחה נשארת/)).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('profile delete-account flow removes the auth user', async ({ browser }) => {
  const state = readState();
  const admin = adminClient();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE);
  const context = await signedInContext(browser, await sessionFor(admin, user.email));
  try {
    const page = await context.newPage();
    await page.goto('profile');
    await expect(page.getByRole('button', { name: 'מחיקת חשבון' })).toBeVisible();
    await page.getByRole('button', { name: 'מחיקת חשבון' }).click();
    await expect(page.getByRole('heading', { name: 'מחיקת חשבון' })).toBeVisible();
    await page.getByLabel('אישור').fill('מחק');
    await expect(page.getByRole('button', { name: 'מחיקת החשבון לצמיתות' })).toBeEnabled();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'מחיקת החשבון לצמיתות' }).click();
    // The home screen shows the notice once, then drops ?deleted=1 from the URL (#126).
    await expect(page).toHaveURL(/\/(\?.*)?$/);
    await expect(page.getByText('החשבון נמחק')).toBeVisible();
    const { data, error } = await admin.auth.admin.getUserById(user.id);
    expect(error?.status).toBe(404);
    expect(data?.user).toBeFalsy();
    state.userIds = state.userIds.filter((id) => id !== user.id);
  } finally {
    await context.close();
  }
});

test('signed out, the page explains how to delete an account and how to ask without signing in', async ({ page }) => {
  await page.goto('delete-account');
  await expect(page.getByRole('heading', { name: 'איך מוחקים חשבון', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'מה נמחק', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'מה נשמר', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'יצירת קשר', exact: true }).first()).toHaveAttribute('href', /\/contact$/);
});
