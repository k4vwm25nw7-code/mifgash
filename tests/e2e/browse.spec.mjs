// Signed-out browsing: tutor list, filters with their live count, and a demo
// tutor's contact links (read only; demo tutors are never written).
import { expect, test } from '@playwright/test';

import { anonClient } from '../../scripts/lib/supabase-admin.mjs';

import { adminClient, createUser, readState } from './lib.mjs';

function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

const cards = (page) => page.locator('a[href*="tutor?id="]');

// "הצגת N מורים" / "הצגת מורה אחד" once counted.
async function shownCount(sheet) {
  const button = sheet.getByText(/^הצגת (\d+ מורים|מורה אחד)$/);
  await expect(button).toBeVisible();
  const label = await button.innerText();
  return { button, count: label === 'הצגת מורה אחד' ? 1 : Number(label.match(/\d+/)[0]) };
}

test('a. signed-out browse shows the hero and loads tutors', async ({ page }) => {
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'מוצאים מורה פרטי. בקליק.', exact: true })).toBeVisible();
  await expect(page.getByText('רואים מועדים פנויים וקובעים שיעור בכמה הקשות.')).toHaveCount(0);
  await expect(cards(page).first()).toBeVisible();
  await expect(page.getByText(/^נמצאו \d+ מורים$/)).toBeVisible();
});

test('b. filters: academic then music; the sheet count matches the list', async ({ page }) => {
  await page.goto('');
  await expect(cards(page).first()).toBeVisible();
  await page.getByRole('search').click();
  const sheet = page.getByRole('dialog', { name: 'סינון' });
  await expect(sheet).toBeVisible();

  // With "הכל" the levels are grouped by domain.
  await sheet.getByRole('button', { name: 'שלב או רמה: הכל' }).click();
  await expect(sheet.getByText('לימודים', { exact: true })).toBeVisible();
  await expect(sheet.getByText('מוזיקה', { exact: true })).toBeVisible();
  await expect(sheet.getByRole('checkbox', { name: 'בגרויות' })).toBeVisible();
  await expect(sheet.getByRole('checkbox', { name: 'מתקדמים' })).toBeVisible();

  for (const [from, domain] of [
    ['הכל', 'לימודים'],
    ['לימודים', 'מוזיקה'],
  ]) {
    await sheet.getByRole('button', { name: `תחום: ${from}` }).click();
    await sheet.getByRole('radio', { name: domain, exact: true }).click();
    const { button, count } = await shownCount(sheet);
    expect(count).toBeGreaterThan(0);
    await button.click();
    await expect(sheet).toBeHidden();
    await expect(cards(page)).toHaveCount(count);
    if (domain === 'לימודים') {
      await page.getByRole('search').click();
      await expect(sheet).toBeVisible();
    }
  }
});

test('c. higher-education level filter finds the throwaway tutor and shows it on the profile', async ({
  page,
}) => {
  const state = readState();
  const admin = adminClient();
  const file = process.env.E2E_STATE_FILE;
  const run = `${state.run}-HE`;
  const tutor = await createUser(admin, state, file);
  const displayName = `מורה השכלה גבוהה ${run}`;
  assertOk(
    await admin.from('tutors').insert({
      id: tutor.id,
      display_name: displayName,
      bio: 'פרופיל אוטומטי לבדיקת שלב השכלה גבוהה.',
      subjects: ['מתמטיקה'],
      levels: ['השכלה גבוהה'],
      regions: ['מרכז'],
      online: true,
      in_person: false,
    }),
    'tutor row',
  );
  assertOk(
    await admin.from('tutor_private').insert({ tutor_id: tutor.id, payment_url: 'https://payboxapp.com/e2e-he' }),
    'tutor private',
  );
  assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id), 'approve');

  await page.goto('');
  await expect(cards(page).first()).toBeVisible();
  await page.getByRole('search').click();
  const sheet = page.getByRole('dialog', { name: 'סינון' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'שלב או רמה: הכל' }).click();
  await sheet.getByRole('checkbox', { name: 'השכלה גבוהה' }).click();
  const { button, count } = await shownCount(sheet);
  expect(count).toBeGreaterThanOrEqual(1);
  await button.click();
  await expect(sheet).toBeHidden();
  await expect(cards(page).filter({ hasText: displayName })).toHaveCount(1);

  await cards(page).filter({ hasText: displayName }).click();
  await expect(page.getByText('השכלה גבוהה', { exact: true })).toBeVisible();
});

test('d. a tutor profile links to phone, mail and WhatsApp', async ({ page }) => {
  const { data, error } = await anonClient()
    .from('tutors')
    .select('id, phone, email, whatsapp')
    .eq('is_demo', true)
    .eq('status', 'approved')
    .not('phone', 'is', null)
    .not('email', 'is', null)
    .not('whatsapp', 'is', null)
    .limit(1)
    .single();
  if (error) throw new Error(`demo tutor lookup: ${error.message}`);
  await page.goto(`tutor?id=${data.id}`);
  await expect(page.locator(`a[href="tel:${data.phone}"]`)).toBeVisible();
  await expect(page.locator(`a[href="mailto:${data.email}"]`)).toBeVisible();
  const whatsapp = page.locator(`a[href="https://wa.me/${data.whatsapp.slice(1)}"]`);
  await expect(whatsapp).toBeVisible();
  await expect(whatsapp).toHaveAttribute('target', '_blank');
});
