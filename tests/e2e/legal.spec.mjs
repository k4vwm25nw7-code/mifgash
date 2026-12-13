// Signed-out legal pages: direct static URLs and the login page's footer links.
// No users and no writes.
import { expect, test } from '@playwright/test';

test('privacy and terms open as direct URLs', async ({ page }) => {
  await page.goto('privacy');
  await expect(page.getByRole('heading', { name: 'מדיניות פרטיות', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'איזה מידע נשמר', exact: true })).toBeVisible();
  await page.goto('terms');
  await expect(page.getByRole('heading', { name: 'תנאי שימוש', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'מה השירות', exact: true })).toBeVisible();
});

test('privacy links to the contact form instead of an email address', async ({ page }) => {
  await page.goto('privacy');
  await expect(page.getByRole('heading', { name: 'יצירת קשר', exact: true })).toBeVisible();
  const contact = page.getByRole('link', { name: 'יצירת קשר', exact: true }).first();
  await expect(contact).toHaveAttribute('href', /\/mifgash\/contact$/);
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
});

test('the login page links to both legal pages', async ({ page }) => {
  await page.goto('login');
  await expect(page.getByRole('heading', { name: 'התחברות', exact: true })).toBeVisible();
  const privacy = page.getByRole('link', { name: 'מדיניות פרטיות', exact: true });
  await expect(privacy).toHaveAttribute('href', /\/mifgash\/privacy$/);
  await expect(page.getByRole('link', { name: 'תנאי שימוש', exact: true })).toHaveAttribute('href', /\/mifgash\/terms$/);
  await expect(page.getByRole('link', { name: 'יצירת קשר', exact: true })).toHaveAttribute('href', /\/mifgash\/contact$/);
  await privacy.click();
  await expect(page).toHaveURL(/\/mifgash\/privacy$/);
  await expect(page.getByRole('heading', { name: 'מדיניות פרטיות', exact: true })).toBeVisible();
});
