// Signed-out contact form against the DEPLOYED `contact` function: sends one
// real "[בדיקה]" message and deletes its row afterwards. Creates no users.
// Do not run at the same time as `npm run test:contact` (same IP, same limit).
import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';

import { adminClient } from './lib.mjs';

const MESSAGE = `[בדיקה] e2e ${randomUUID().slice(0, 8)} הודעה מהטופס`;

test.afterAll(async () => {
  const { error } = await adminClient().from('contact_messages').delete().eq('message', MESSAGE);
  if (error) throw new Error(`contact cleanup: ${error.message}`);
});

test('a signed-out visitor sends a message', async ({ page }) => {
  await page.goto('contact');
  await expect(page.getByRole('heading', { name: 'יצירת קשר', exact: true })).toBeVisible();
  await expect(page.getByText('לא צריך להירשם')).toHaveCount(0);
  const field = page.getByLabel('ההודעה', { exact: true });
  await expect(field).toHaveAttribute('placeholder', 'במה אפשר לעזור?');
  // Empty, the field must lay out RTL so the question mark ends the sentence.
  await expect(field).toHaveCSS('direction', 'rtl');
  const opened = Date.now();
  await page.getByRole('checkbox', { name: 'בעיה טכנית' }).click();
  await expect(page.getByRole('checkbox', { name: 'בעיה טכנית' })).toBeChecked();
  await page.getByLabel('ההודעה', { exact: true }).fill(MESSAGE);
  await expect(page.getByText(`${MESSAGE.length}/2000`)).toBeVisible();
  // The function drops forms sent less than 3 seconds after opening.
  await page.waitForTimeout(Math.max(0, 3500 - (Date.now() - opened)));
  await page.getByRole('button', { name: 'שליחה', exact: true }).click();
  await expect(page.getByText('הפנייה נשלחה, תודה!')).toBeVisible();
  const { data } = await adminClient().from('contact_messages').select('category').eq('message', MESSAGE);
  expect(data).toEqual([{ category: 'בעיה טכנית' }]);
});
