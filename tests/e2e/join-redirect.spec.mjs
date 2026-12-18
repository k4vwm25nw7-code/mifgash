// Old family invite links: the family feature is gone, so /join sends the
// visitor to the home screen. No users and no writes.
import { expect, test } from '@playwright/test';

test('an old invite link opens the home screen', async ({ page }) => {
  await page.goto('join?token=old-invite');
  await expect(page).toHaveURL(/\/(\?.*)?$/);
  await expect(page.getByText('הצטרפות למשפחה')).toHaveCount(0);
});

test('the old family screen is gone', async ({ page }) => {
  await page.goto('family');
  await expect(page.getByRole('heading', { name: 'המשפחה', exact: true })).toHaveCount(0);
});
