// In-app account deletion: profile entry, confirm word, final dialog, sign-out banner.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, readState, sessionFor, signedInContext } from './lib.mjs';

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
    await expect(page).toHaveURL(/\?deleted=1/);
    await expect(page.getByText('החשבון נמחק')).toBeVisible();
    const { data, error } = await admin.auth.admin.getUserById(user.id);
    expect(error?.status).toBe(404);
    expect(data?.user).toBeFalsy();
    state.userIds = state.userIds.filter((id) => id !== user.id);
  } finally {
    await context.close();
  }
});