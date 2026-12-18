// The contour tile sits on the light sheet of every route, under the hero,
// and never takes touches or a place in the accessibility tree.
import { expect, test } from '@playwright/test';

async function expectContours(page) {
  // A modal leaves the screen under it mounted, so more than one tile can be in the DOM.
  const bg = page.getByTestId('ambient-background').last();
  await expect(bg).toBeVisible();
  await expect(bg).toHaveAttribute('aria-hidden', 'true');
  const box = await bg.boundingBox();
  expect(box).toBeTruthy();
  expect(box.height).toBeGreaterThan(200);
  expect(box.width).toBeGreaterThan(300);
  const pointer = await bg.evaluate((node) => getComputedStyle(node).pointerEvents);
  expect(pointer).toBe('none');
}

test('home keeps the contours inside the sheet', async ({ page }) => {
  await page.goto('');
  const sheet = page.getByTestId('home-sheet');
  await expect(sheet.getByTestId('ambient-background')).toBeVisible();
  await expectContours(page);
  await expect(page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ })).toBeVisible();
});

test('availability shows the contours under the header and keeps the sign-in control', async ({ page }) => {
  await page.goto('availability');
  await expect(page.getByRole('heading', { name: 'זמינות ויומן', exact: true })).toBeVisible();
  await expectContours(page);
  const signIn = page.getByRole('button', { name: 'להתחברות', exact: true });
  await expect(signIn).toBeVisible();
  await signIn.click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('heading', { name: 'התחברות', exact: true })).toBeVisible();
  await expectContours(page);
});

test('a student page shows the contours and its actions stay clickable', async ({ page }) => {
  await page.goto('my-bookings');
  await expect(page.getByRole('heading', { name: 'השיעורים שלי', exact: true })).toBeVisible();
  await expectContours(page);
  await page.getByRole('button', { name: 'להתחברות', exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
});
