// A new login is a regular user with one default student profile (stored as
// the server's family of one; the app shows no family). The code request is answered locally; the code comes from admin
// generateLink, so no email is sent.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, readState, withBackoff } from './lib.mjs';

test('a new student signs in with an email code and lands on its own lessons', async ({ page }) => {
  const state = readState();
  const admin = adminClient();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, 'e2e070');

  let requested = null;
  await page.route(
    (url) => url.pathname === '/auth/v1/otp',
    (route) => {
      requested = route.request().postDataJSON();
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    },
  );

  await page.goto('login?next=/my-bookings');
  await page.getByLabel('מייל').fill(user.email);
  await page.getByRole('button', { name: 'שליחת קוד התחברות' }).click();
  await expect(page.getByLabel('קוד')).toBeVisible();
  expect(requested?.email).toBe(user.email);

  const { data, error } = await withBackoff(async () => {
    const result = await admin.auth.admin.generateLink({ type: 'magiclink', email: user.email });
    if (result.error?.status === 429) throw result.error;
    return result;
  });
  if (error) throw error;
  await page.getByLabel('קוד').fill(data.properties.email_otp);
  await page.getByRole('button', { name: 'התחברות', exact: true }).click();

  await expect(page).toHaveURL(/\/my-bookings$/);
  await expect(page.getByText('השיעורים של')).toHaveCount(0);

  const member = await admin.from('family_members').select('role, family_id').eq('user_id', user.id).single();
  if (member.error) throw new Error(member.error.message);
  expect(member.data.role).toBe('parent');
  const profiles = await admin.from('student_profiles').select('name').eq('family_id', member.data.family_id);
  if (profiles.error) throw new Error(profiles.error.message);
  expect(profiles.data).toEqual([{ name: 'ללא שם' }]);
});
