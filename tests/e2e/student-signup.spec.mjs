// A new login becomes the parent of a family of one, with the default student
// profile. The code request is answered locally; the code comes from admin
// generateLink, so no email is sent.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, readState, withBackoff } from './lib.mjs';

test('a new student signs in with an email code and lands in a family of one', async ({ page }) => {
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

  await page.goto('login?next=/family');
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

  await expect(page).toHaveURL(/\/family$/);
  await expect(page.getByRole('heading', { name: 'המשפחה', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'התלמידים במשפחה', exact: true })).toBeVisible();
  await expect(page.getByText('הורה (אני)', { exact: true })).toBeVisible();
  // The stored default is the anonymous placeholder, so the field starts blank.
  await expect(page.getByLabel('שם התלמיד')).toHaveValue('');

  const member = await admin.from('family_members').select('role, family_id').eq('user_id', user.id).single();
  if (member.error) throw new Error(member.error.message);
  expect(member.data.role).toBe('parent');
  const profiles = await admin.from('student_profiles').select('name').eq('family_id', member.data.family_id);
  if (profiles.error) throw new Error(profiles.error.message);
  expect(profiles.data).toEqual([{ name: 'ללא שם' }]);
});
