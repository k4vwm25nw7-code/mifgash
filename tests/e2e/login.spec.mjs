// An existing email login uses the small link, then the profile asks for a phone
// on the same account. The code request is answered locally, so no email is sent.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, readState, withBackoff } from './lib.mjs';

test('d. a legacy email code signs in and asks to add a phone', async ({ page }) => {
  const state = readState();
  const admin = adminClient();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, 'p290');

  let requested = null;
  await page.route(
    (url) => url.pathname === '/auth/v1/otp',
    (route) => {
      requested = route.request().postDataJSON();
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    },
  );

  await page.goto('login?next=/profile');
  await expect(page.getByRole('heading', { name: 'כניסה עם מספר טלפון' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'קבלת עדכונים בווטסאפ' })).toHaveCount(0);
  await expect(page.getByLabel('מייל')).toHaveCount(0);
  await page.getByRole('link', { name: 'יש לי חשבון ישן עם מייל' }).click();
  await page.getByLabel('מייל').fill(user.email);
  await page.getByRole('button', { name: 'שליחת קוד התחברות' }).click();
  const code = page.getByLabel('קוד');
  await expect(code).toBeVisible();
  expect(requested?.email).toBe(user.email);
  await expect(page.getByRole('button', { name: /שליחה חוזרת בעוד \d+ שניות/ })).toBeDisabled();

  const { data, error } = await withBackoff(async () => {
    const result = await admin.auth.admin.generateLink({ type: 'magiclink', email: user.email });
    if (result.error?.status === 429) throw result.error;
    return result;
  });
  if (error) throw error;
  await code.fill(data.properties.email_otp);
  await page.getByRole('button', { name: 'התחברות', exact: true }).click();

  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole('heading', { name: 'הוספת מספר טלפון' })).toBeVisible();
  await expect(page.getByText(user.email)).toBeVisible();
});
