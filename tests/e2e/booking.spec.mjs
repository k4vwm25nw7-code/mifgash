// Student books the throwaway tutor, the tutor approves on the dashboard, the
// student sees it approved and cancels it. One booking, flows in order.
import { readFile } from 'node:fs/promises';

import { expect, test } from '@playwright/test';

import { adminClient, clickFirstSlotButton, failRequests, readState, signedInContext } from './lib.mjs';

test.describe.configure({ mode: 'serial' });

// Read once setup has run (test files are also loaded to list the tests).
let state;
let student;
let tutor;
let admin;

async function bookingStatus() {
  const { data, error } = await admin.from('bookings').select('status').eq('tutor_id', tutor.id);
  if (error) throw new Error(error.message);
  return data.map((b) => b.status);
}

let studentContext;
let tutorContext;

test.beforeAll(async ({ browser }) => {
  state = readState();
  ({ student, tutor } = state.users);
  admin = adminClient();
  studentContext = await signedInContext(browser, student.session);
  tutorContext = await signedInContext(browser, tutor.session);
});

test.afterAll(async () => {
  await studentContext?.close();
  await tutorContext?.close();
});

test('d. a student requests a lesson from the booking sheet', async () => {
  const page = await studentContext.newPage();
  await page.goto(`tutor?id=${tutor.id}`);
  await expect(page.getByRole('heading', { name: state.tutorName })).toBeVisible();
  await page.getByRole('button', { name: /הזמנת שיעור/ }).click();
  const sheet = page.getByRole('dialog', { name: 'בחירת מועד' });
  await expect(sheet).toBeVisible();
  const periodHeader = /^(בוקר|צהריים|ערב) · (\d+ מועדים|מועד אחד)$/;
  const headers = sheet.getByRole('button', { name: periodHeader });
  const groupCount = await headers.count();
  for (let i = 0; i < groupCount; i++) {
    await expect(headers.nth(i)).toHaveAttribute('aria-expanded', 'true');
  }
  if (groupCount > 0) {
    const firstHeader = headers.first();
    const slotTime = /^\d{1,2}:\d{2}$/;
    const slotsBefore = await sheet.getByRole('button', { name: slotTime }).count();
    await firstHeader.click();
    await expect(firstHeader).toHaveAttribute('aria-expanded', 'false');
    expect(await sheet.getByRole('button', { name: slotTime }).count()).toBeLessThan(slotsBefore);
    await firstHeader.click();
  }
  await clickFirstSlotButton(sheet);
  await expect(page).toHaveURL(/\/book\?/);
  await page.getByRole('button', { name: 'הזמנת השיעור' }).click();
  await expect(page.getByText('ההזמנה נשלחה וממתינה לאישור המורה.')).toBeVisible();
  const calendarBox = await page.getByRole('button', { name: 'הוספה ליומן' }).boundingBox();
  const myLessonsBox = await page.getByRole('button', { name: 'לשיעורים שלי' }).boundingBox();
  expect(Math.abs(calendarBox.width - myLessonsBox.width)).toBeLessThan(1);
  expect(Math.abs(calendarBox.x - myLessonsBox.x)).toBeLessThan(1);
  expect(Math.abs(calendarBox.height - myLessonsBox.height)).toBeLessThan(1);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'הוספה ליומן' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('mifgash.ics');
  expect(await readFile(await download.path(), 'utf8')).toContain('BEGIN:VCALENDAR');
  expect(await bookingStatus()).toEqual(['pending']);
});

test('a student without a tutor profile gets the join CTA on the dashboard', async () => {
  const page = await studentContext.newPage();
  await page.goto('dashboard');
  await expect(page.getByText('עדיין אין לך פרופיל מקצועי.')).toBeVisible();
  await page.getByRole('button', { name: 'הצטרפות כבעלי מקצוע' }).click();
  await expect(page).toHaveURL(/become-pro/);
});

test('e. the tutor sees the request on the dashboard and approves it', async () => {
  const page = await tutorContext.newPage();
  await page.goto('dashboard');
  await expect(page.getByText('ממתינות לאישור (1)')).toBeVisible();
  // A request without a name says why it has no approve button.
  const setName = async (name) => {
    const { error } = await admin.from('bookings').update({ student_name: name }).eq('tutor_id', tutor.id);
    if (error) throw new Error(error.message);
    await page.reload();
    await expect(page.getByText('ממתינות לאישור (1)')).toBeVisible();
  };
  await setName('ללא שם');
  await expect(page.getByText(/^אי אפשר לאשר בקשה בלי שם/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'אישור', exact: true })).toHaveCount(0);
  await setName('נועה בדיקה');
  await expect(page.getByText(/^אי אפשר לאשר בקשה בלי שם/)).toHaveCount(0);
  // The reload after approving fails (supabase-js retries GETs, so every
  // attempt fails): the approval is saved, so the screen must say the
  // refresh failed, not the update.
  await failRequests(page, 'tutors');
  await page.getByRole('button', { name: 'אישור', exact: true }).click();
  await expect(page.getByText('העדכון נשמר, אבל רענון היומן נכשל.')).toBeVisible();
  await expect(page.getByText('העדכון נכשל. נסו שוב.')).toHaveCount(0);
  await expect.poll(bookingStatus).toEqual(['confirmed']);
  await page.unrouteAll();
  await page.getByRole('button', { name: 'נסו שוב' }).click();
  await expect(page.getByText(/^ממתינות לאישור/)).toHaveCount(0);
  await expect(page.getByText('העדכון נשמר, אבל רענון היומן נכשל.')).toHaveCount(0);
});

test('f. the student sees it approved, cancels it and sees it cancelled', async () => {
  const page = await studentContext.newPage();
  await page.goto('my-bookings');
  const card = page.getByRole('button', { name: /מאושר/ }).filter({ hasText: state.tutorName });
  await expect(card).toBeVisible();
  await card.click();
  await page.getByRole('button', { name: 'ביטול השיעור' }).click();
  const cancelSheet = page.getByRole('dialog', { name: 'לבטל את השיעור?' });
  await expect(cancelSheet).toBeVisible();
  expect(await bookingStatus()).toEqual(['confirmed']);
  await cancelSheet.getByRole('button', { name: 'חזרה' }).click();
  await expect(cancelSheet).toHaveCount(0);
  expect(await bookingStatus()).toEqual(['confirmed']);
  await page.getByRole('button', { name: 'ביטול השיעור' }).click();
  await expect(page.getByRole('dialog', { name: 'לבטל את השיעור?' })).toBeVisible();
  await page.getByRole('button', { name: 'כן, לבטל' }).click();
  await expect.poll(bookingStatus).toEqual(['cancelled']);
  await expect(page.getByText('השיעור בוטל')).toHaveCount(1);
  await page.getByRole('radio', { name: /^עברו/ }).click();
  await expect(page.getByText('בוטל', { exact: true })).toBeVisible();
  await expect(page.getByText(state.tutorName)).toBeVisible();
});
