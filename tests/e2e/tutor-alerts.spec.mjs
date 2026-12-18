// New-tutor alerts: save from filtered search, list on profile, delete. Demo
// tutors only for filtering; throwaway student deleted below.
import { expect, test } from '@playwright/test';

import { ALERT_SAVED_MESSAGE } from '../../src/lib/tutorAlerts.ts';

import { adminClient, createUser, deleteUsers, readState, sessionFor, signedInContext } from './lib.mjs';

const roleLoaded = (page) => page.waitForResponse((r) => r.url().includes('/rest/v1/profiles'));

async function applyMathFilter(page) {
  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  const sheet = page.getByRole('dialog', { name: 'סינון' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'מקצוע או תחום: הכול' }).click();
  const chip = sheet.getByRole('checkbox', { name: 'מתמטיקה', exact: true });
  await chip.click();
  await expect(chip).toBeChecked();
  const show = sheet.getByText(/^הצגת (\d+ בעלי מקצוע|בעל מקצוע אחד)$/);
  await expect(show).toBeVisible();
  await show.click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('button', { name: /^חיפוש בעלי מקצוע: מתמטיקה/ })).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

let admin;
let stateFile;
let student;

test.beforeAll(async () => {
  admin = adminClient();
  stateFile = process.env.E2E_STATE_FILE;
  student = await createUser(admin, readState(), stateFile);
  student.session = await sessionFor(admin, student.email);
});

test.afterAll(async () => {
  await deleteUsers(admin, [student.id]);
});

test('signed-out: the sheet alert button closes the sheet and reveals login', async ({ page }) => {
  await page.goto('');
  await expect(page.getByText(/^נמצאו \d+ בעלי מקצוע$/)).toBeVisible();
  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  const sheet = page.getByRole('dialog', { name: 'סינון' });
  await sheet.getByRole('button', { name: 'מקצוע או תחום: הכול' }).click();
  await sheet.getByRole('checkbox', { name: 'מתמטיקה', exact: true }).click();
  await sheet.getByRole('button', { name: 'התראה על בעלי מקצוע חדשים', exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('button', { name: 'שליחת קוד התחברות' })).toBeVisible();
});

test('signed-out: filtered search shows the alert CTA and opens login', async ({ page }) => {
  await page.goto('');
  await expect(page.getByText(/^נמצאו \d+ בעלי מקצוע$/)).toBeVisible();
  await applyMathFilter(page);
  const saveAlert = page.getByRole('button', { name: 'התראה על בעלי מקצוע חדשים', exact: true });
  await expect(saveAlert).toBeVisible();
  await saveAlert.click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('button', { name: 'שליחת קוד התחברות' })).toBeVisible();
});

test('signed-in: save alert shows success banner', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    const loaded = roleLoaded(page);
    await page.goto('');
    await loaded;
    await expect(page.getByText(/^נמצאו \d+ בעלי מקצוע$/)).toBeVisible();
    await applyMathFilter(page);
    await page.getByRole('button', { name: 'התראה על בעלי מקצוע חדשים', exact: true }).click();
    await expect(page.getByText(ALERT_SAVED_MESSAGE)).toBeVisible();
  } finally {
    await context.close();
  }
});

test('profile: a failed alerts load shows an error with retry, not the empty text', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    const failGet = (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' })
        : route.fallback();
    await page.route('**/rest/v1/tutor_alerts*', failGet);
    await page.goto('profile');
    await roleLoaded(page);
    await expect(page.getByRole('alert').filter({ hasText: 'לא ניתן לטעון את ההתראות.' })).toBeVisible();
    await expect(page.getByText('אין התראות שמורות.')).toHaveCount(0);
    await page.unroute('**/rest/v1/tutor_alerts*', failGet);
    await page.getByRole('button', { name: 'נסו שוב', exact: true }).click();
    await expect(page.getByText('מתמטיקה', { exact: true })).toBeVisible();
  } finally {
    await context.close();
  }
});

test('profile: a failed alert delete shows an inline error and keeps the alert', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    const alertsLoaded = page.waitForResponse((r) => r.url().includes('/rest/v1/tutor_alerts'));
    await page.route('**/rest/v1/tutor_alerts*', (route) =>
      route.request().method() === 'DELETE'
        ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' })
        : route.fallback(),
    );
    await page.goto('profile');
    await roleLoaded(page);
    await alertsLoaded;
    await expect(page.getByText('מתמטיקה', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'מחיקת התראה: מתמטיקה', exact: true }).click();
    await expect(page.getByText('לא ניתן למחוק את ההתראה. נסו שוב.')).toBeVisible();
    await expect(page.getByText('מתמטיקה', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'מחיקת התראה: מתמטיקה', exact: true })).toBeEnabled();
  } finally {
    await context.close();
  }
});

test('profile: צור opens the filter sheet without a stuck result spinner', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    await page.goto('profile');
    await roleLoaded(page);
    await page.getByRole('button', { name: 'צור התראה', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'סינון' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('progressbar')).toHaveCount(0);
    await expect(sheet.getByText('הצגת תוצאות', { exact: true })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'התראה על בעלי מקצוע חדשים', exact: true })).toHaveCount(0);
    await sheet.getByRole('button', { name: 'מקצוע או תחום: הכול' }).click();
    await sheet.getByRole('checkbox', { name: 'פיזיקה', exact: true }).click();
    await expect(sheet.getByRole('button', { name: 'התראה על בעלי מקצוע חדשים', exact: true })).toBeVisible();
  } finally {
    await context.close();
  }
});

test('profile lists the alert, delete shows empty state', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    const alertsLoaded = page.waitForResponse((r) => r.url().includes('/rest/v1/tutor_alerts'));
    await page.goto('profile');
    await roleLoaded(page);
    await alertsLoaded;
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole('heading', { name: 'ההתראות שלי', exact: true })).toBeVisible();
    await expect(page.getByText('מתמטיקה', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'מחיקת התראה: מתמטיקה', exact: true }).click();
    await expect(page.getByText('אין התראות שמורות.')).toBeVisible();
  } finally {
    await context.close();
  }
});