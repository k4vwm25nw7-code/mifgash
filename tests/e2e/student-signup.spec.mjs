// A new login is a regular user with one default student profile (stored as
// the server's family of one; the app shows no family). Sign-in is by phone:
// the SMS code request and its check are answered locally (no SMS is sent and
// no code is real), and the check returns a session of a throwaway user.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, readState, sessionFor } from './lib.mjs';

const authPath = (path) => (url) => url.pathname === `/auth/v1/${path}`;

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

test('a new student signs in with a phone code, names itself and lands on its own lessons', async ({ page }) => {
  const state = readState();
  const admin = adminClient();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, 'e2e070');
  const session = await sessionFor(admin, user.email);

  const sent = [];
  await page.route(authPath('otp'), (route) => {
    sent.push(route.request().postDataJSON());
    return json(route, 200, {});
  });
  const verified = [];
  await page.route(authPath('verify'), (route) => {
    verified.push(route.request().postDataJSON());
    return json(route, 200, session);
  });

  await page.goto('login?next=/my-bookings');
  await expect(page.getByLabel('מייל')).toHaveCount(0);
  await page.getByLabel('נייד').fill('050-7654321');
  await page.getByRole('button', { name: 'שליחת קוד התחברות' }).click();
  await expect(page.getByLabel('קוד')).toBeVisible();
  expect(sent).toEqual([expect.objectContaining({ phone: '+972507654321', channel: 'sms' })]);

  await page.getByLabel('קוד').fill('123456');
  await page.getByRole('button', { name: 'התחברות', exact: true }).click();
  expect(verified.at(-1)).toMatchObject({ phone: '+972507654321', type: 'sms' });

  await expect(page.getByRole('heading', { name: 'איך קוראים לך?' })).toBeVisible();
  await page.getByLabel('שם', { exact: true }).fill('דנה בדיקה');
  await page.getByRole('button', { name: 'המשך' }).click();
  await expect(page.getByRole('heading', { name: 'איך קוראים לך?' })).toHaveCount(0);
  await expect(page).toHaveURL(/\/my-bookings$/);
  await expect(page.getByRole('heading', { name: 'השיעורים שלי', exact: true })).toBeVisible();
  // No per-profile title such as "השיעורים של נועה": the app shows no family.
  await expect(page.getByText(/השיעורים של(?!י)/)).toHaveCount(0);

  const member = await admin.from('family_members').select('role, family_id').eq('user_id', user.id).single();
  if (member.error) throw new Error(member.error.message);
  expect(member.data.role).toBe('parent');
  const profiles = await admin.from('student_profiles').select('name').eq('family_id', member.data.family_id);
  if (profiles.error) throw new Error(profiles.error.message);
  expect(profiles.data).toEqual([{ name: 'דנה בדיקה' }]);
});
