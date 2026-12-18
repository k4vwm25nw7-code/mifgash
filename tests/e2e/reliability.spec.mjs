// Return paths after sign-in, a taken slot, and a booking-screen retry.
// The OTP user is test-e2e700-* so a parallel suite does not delete it.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, failRequests, readState, sessionFor, signedInContext } from './lib.mjs';

const authPath = (path) => (url) => url.pathname === `/auth/v1/${path}`;
const SLOT_TAKEN = 'השעה הזו כבר נתפסה, בחרו שעה אחרת';

function json(route, status, body) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'x-supabase-api-version',
      'x-supabase-api-version': '2024-01-01',
    },
    body: JSON.stringify(body),
  });
}

test('a share link opens the pro, and signed-out screens keep their return path', async ({ page }) => {
  const state = readState();
  await page.goto(`t?id=${state.users.tutor.id}`);
  await expect(page).toHaveURL(new RegExp(`/tutor\\?id=${state.users.tutor.id}`));
  await expect(page.getByRole('heading', { name: state.tutorName })).toBeVisible();

  await page.goto('weekly-summary');
  await page.getByRole('button', { name: 'להתחברות' }).click();
  await expect(page).toHaveURL(/\/login\?/);
  expect(new URL(page.url()).searchParams.get('next')).toBe('/weekly-summary');

  await page.goto('dashboard');
  await page.getByRole('button', { name: 'להתחברות' }).click();
  await expect(page).toHaveURL(/\/login\?/);
  expect(new URL(page.url()).searchParams.get('next')).toBe('/dashboard');

  await page.goto('my-bookings');
  await page.getByRole('button', { name: 'להתחברות' }).click();
  await expect(page).toHaveURL(/\/login\?/);
  expect(new URL(page.url()).searchParams.get('next')).toBe('/my-bookings');

  const start = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
  await page.goto(`book?type=${state.lessonTypeId}&start=${encodeURIComponent(start)}`);
  await page.getByRole('button', { name: 'להתחברות' }).click();
  await expect(page).toHaveURL(/\/login\?/);
  const next = new URL(page.url()).searchParams.get('next') ?? '';
  expect(next.startsWith('/book?')).toBe(true);
  expect(decodeURIComponent(next)).toContain(state.lessonTypeId);
  expect(decodeURIComponent(next)).toContain(start);
});

test('OTP sign-in returns to the weekly summary, and an external next stays put', async ({ browser }) => {
  const state = readState();
  const admin = adminClient();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, 'e2e700');
  const session = await sessionFor(admin, user.email);

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route(authPath('otp'), (route) => json(route, 200, {}));
  await page.route(authPath('verify'), (route) => {
    const body = route.request().postDataJSON();
    if (body.token !== '222222') return json(route, 403, { code: 'otp_expired', msg: 'Token has expired or is invalid' });
    return json(route, 200, session);
  });

  await page.goto('login?next=/weekly-summary');
  await page.getByLabel('נייד').fill('050-1234567');
  await page.getByRole('button', { name: 'שליחת קוד התחברות' }).click();
  await page.getByLabel('קוד').fill('222222');
  await page.getByRole('button', { name: 'התחברות', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'איך קוראים לך?' })).toBeVisible();
  await page.getByLabel('שם', { exact: true }).fill('נועה בדיקה');
  await page.getByRole('button', { name: 'המשך' }).click();
  await expect(page).toHaveURL(/\/weekly-summary$/);
  await expect(page.getByText('הסיכום השבועי זמין לבעלי מקצוע.')).toBeVisible();

  await page.goto('login?next=//evil.example');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText(/התחברת עם/)).toBeVisible();
  await page.goto(`login?next=${encodeURIComponent('/%2F%2Fevil.example')}`);
  const stayed = new URL(page.url());
  expect(stayed.pathname).toMatch(/\/login\/?$/);
  expect(stayed.hostname).toBe('localhost');
  await context.close();
});

test('a taken hour is refused in Hebrew, and a failed booking load can be retried', async ({ browser }) => {
  const state = readState();
  const context = await signedInContext(browser, state.users.student.session);
  const page = await context.newPage();
  const start = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString();
  let booked = 0;
  await page.route('**/rest/v1/rpc/book_slot*', (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    booked += 1;
    return json(route, 409, {
      code: '23P01',
      message: 'conflicting key value violates exclusion constraint "bookings_no_overlap"',
    });
  });
  await page.goto(`book?type=${state.lessonTypeId}&start=${encodeURIComponent(start)}`);
  await page.getByRole('button', { name: 'הזמנת השיעור' }).click();
  await expect(page.getByText(SLOT_TAKEN)).toBeVisible();
  expect(booked).toBeGreaterThan(0);

  await page.unrouteAll();
  await failRequests(page, 'lesson_types');
  await page.goto(`book?type=${state.lessonTypeId}&start=${encodeURIComponent(start)}`);
  await expect(page.getByText('לא הצלחנו לטעון את פרטי השיעור')).toBeVisible();
  await page.unrouteAll();
  await page.getByRole('button', { name: 'נסו שוב' }).click();
  await expect(page.getByRole('button', { name: 'הזמנת השיעור' })).toBeVisible();
  await context.close();
});
