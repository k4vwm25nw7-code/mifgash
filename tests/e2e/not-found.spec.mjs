// Unknown URLs: Hebrew in-app not-found and no client hydration errors.
import { expect, test } from '@playwright/test';

test('unknown URL shows Hebrew not-found without page errors', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err));
  await page.goto('no-such-page');
  await expect(page.getByRole('heading', { name: 'הדף לא נמצא', exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});