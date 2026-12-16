// A pending music tutor saves instruments and music levels, then a throwaway
// admin approves it. In order: the admin approves what the tutor saved.
import { expect, test } from '@playwright/test';

import { adminClient, readState, signedInContext } from './lib.mjs';

test.describe.configure({ mode: 'serial' });

async function musicianRow(id) {
  const { data, error } = await adminClient().from('tutors').select('subjects, levels, status').eq('id', id).single();
  if (error) throw new Error(error.message);
  return data;
}

test('h. a music tutor saves instruments and music levels', async ({ browser }) => {
  const { musician } = readState().users;
  const context = await signedInContext(browser, musician.session);
  try {
    const page = await context.newPage();
    await page.goto('become-tutor');
    await expect(page.getByText('הפרופיל ממתין לאישור מנהל. לאחר האישור יישלח עדכון.', { exact: true })).toBeVisible();
    const piano = page.getByRole('checkbox', { name: 'פסנתר' });
    await expect(piano).toBeVisible();
    await piano.click();
    await page.getByRole('checkbox', { name: 'מתקדמים' }).click();
    await page.getByRole('button', { name: 'שמירה' }).click();
    await expect(page.getByText('נשמר.', { exact: true })).toBeVisible();

    const row = await musicianRow(musician.id);
    expect([...row.subjects].sort()).toEqual(['גיטרה', 'פסנתר'].sort());
    expect([...row.levels].sort()).toEqual(['מתחילים', 'מתקדמים'].sort());
    expect(row.status).toBe('pending');
  } finally {
    await context.close();
  }
});

test('h2. an approval the server refuses shows its reason', async ({ browser }) => {
  const { musician, admin } = readState().users;
  const context = await signedInContext(browser, admin.session);
  try {
    const page = await context.newPage();
    await page.route(/\/rpc\/admin_set_tutor_status/, (route) =>
      route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ code: '23514', message: 'tutor has no lesson types' }),
      }),
    );
    await page.goto('admin');
    const card = page.locator('a[href*="tutor?id=' + musician.id + '"]').first();
    await expect(card).toBeVisible();
    const entry = page
      .locator('div')
      .filter({ has: card })
      .filter({ has: page.getByRole('button', { name: 'אישור', exact: true }) })
      .last();
    await entry.getByRole('button', { name: 'אישור', exact: true }).click();
    await expect(page.getByText('אי אפשר לאשר מורה בלי סוג שיעור', { exact: false })).toBeVisible();
    expect((await musicianRow(musician.id)).status).toBe('pending');
  } finally {
    await context.close();
  }
});

test('i. an admin approves the pending tutor', async ({ browser }) => {
  const state = readState();
  const { musician, admin } = state.users;
  const context = await signedInContext(browser, admin.session);
  try {
    const page = await context.newPage();
    await page.goto('admin');
    const card = page.locator(`a[href*="tutor?id=${musician.id}"]`).first();
    await expect(card).toBeVisible();
    // The innermost block holding this tutor's card and its decision buttons.
    const entry = page
      .locator('div')
      .filter({ has: card })
      .filter({ has: page.getByRole('button', { name: 'אישור', exact: true }) })
      .last();
    await entry.getByRole('button', { name: 'אישור', exact: true }).click();
    // Since #132 an approved tutor stays listed under "מורים מאושרים בחיפוש" with "הסרה מהחיפוש".
    await expect(card).toHaveCount(1);
    const listedEntry = card.locator('xpath=ancestor::div[.//*[@role="button" and @aria-label="הסרה מהחיפוש"]][1]');
    await expect(listedEntry.getByRole('button', { name: 'הסרה מהחיפוש', exact: true })).toHaveCount(1);
    await expect.poll(async () => (await musicianRow(musician.id)).status).toBe('approved');
  } finally {
    await context.close();
  }
});
