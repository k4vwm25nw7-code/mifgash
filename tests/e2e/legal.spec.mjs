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

test('privacy has no family section and shows how reviews are shown', async ({ page }) => {
  await page.goto('privacy');
  await expect(page.getByRole('heading', { name: 'ילדים ובני משפחה', exact: true })).toHaveCount(0);
  await expect(page.getByText('פרופילי התלמידים במשפחה', { exact: false })).toHaveCount(0);
  await expect(page.getByText('ביקורות מוצגות עם השם הפרטי של הכותב בלבד', { exact: false })).toBeVisible();
  await expect(page.getByText('מספר להודעות', { exact: false })).toBeVisible();
  // Legal pages name no vendors, including the messaging service.
  await expect(page.getByText(/ווא?טסאפ/)).toHaveCount(0);
  await expect(page.getByText(/whatsapp/i)).toHaveCount(0);
  await expect(page.getByText('בלי לציין מי כתב אותן', { exact: false })).toHaveCount(0);
});

test('privacy explains message notices with the email fallback', async ({ page }) => {
  await page.goto('privacy');
  const notices = page.getByText(/^עדכונים: /);
  await expect(notices).toContainText('נשלחים בהודעה למספר הטלפון המאומת רק אחרי אישור בפרופיל');
  await expect(notices).toContainText('אפשר לכבות את זה בפרופיל');
  await expect(notices).toContainText('אם יש לחשבון מייל, העדכון נשלח לכתובת המייל של החשבון');
  await expect(notices).toContainText('אם אין מייל, העדכון נשמר באפליקציה');
  await expect(page.getByText('הבחירה אם לקבל עדכונים בהודעה למספר הטלפון המאומת נשאלת אחרי ההרשמה ומתחילה כבויה', { exact: false })).toBeVisible();
});

test('privacy links to the contact form instead of an email address', async ({ page }) => {
  await page.goto('privacy');
  await expect(page.getByRole('heading', { name: 'יצירת קשר', exact: true })).toBeVisible();
  const contact = page.getByRole('link', { name: 'יצירת קשר', exact: true }).first();
  await expect(contact).toHaveAttribute('href', /\/contact$/);
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
});

test('the login page links to both legal pages', async ({ page }) => {
  await page.goto('login');
  await expect(page.getByRole('heading', { name: 'התחברות', exact: true })).toBeVisible();
  const privacy = page.getByRole('link', { name: 'מדיניות פרטיות', exact: true });
  await expect(privacy).toHaveAttribute('href', /\/privacy$/);
  await expect(page.getByRole('link', { name: 'תנאי שימוש', exact: true })).toHaveAttribute('href', /\/terms$/);
  await expect(page.getByRole('link', { name: 'יצירת קשר', exact: true })).toHaveAttribute('href', /\/contact$/);
  await privacy.click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole('heading', { name: 'מדיניות פרטיות', exact: true })).toBeVisible();
});
