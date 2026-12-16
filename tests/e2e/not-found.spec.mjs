// Unknown URLs: Hebrew in-app not-found and no client hydration errors.
import { expect, test } from '@playwright/test';

test('unknown URL shows Hebrew not-found without page errors', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err));
  await page.goto('no-such-page');
  await expect(page.getByRole('heading', { name: 'הדף לא נמצא', exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('a malformed tutor id is "not found", not a load error with retry', async ({ page }) => {
  await page.goto('tutor?id=not-a-uuid');
  await expect(page.getByText('לא מצאנו את המורה.', { exact: true })).toBeVisible();
  await expect(page.getByText('לא הצלחנו לטעון את פרופיל המורה', { exact: false })).toHaveCount(0);
});
