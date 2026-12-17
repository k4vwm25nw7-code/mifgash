// Bagrut unit levels: tutor profile save and student filter count parity.
import { expect, test } from '@playwright/test';

import { adminClient, readState, signedInContext } from './lib.mjs';

async function shownCount(sheet) {
  const button = sheet.getByText(/^הצגת (\d+ בעלי מקצוע|בעל מקצוע אחד)$/);
  await expect(button).toBeVisible();
  const label = await button.innerText();
  return { button, count: label === 'הצגת בעל מקצוע אחד' ? 1 : Number(label.match(/\d+/)[0]) };
}

// An existing tutor's study group starts open (groupStartsOpen), so open it only when collapsed.
async function openStudyGroup(page) {
  const study = page.getByRole('button', { name: /^לימודים/ });
  if ((await study.getAttribute('aria-expanded')) !== 'true') await study.click();
}

const cards = (page) => page.locator('a[href*="tutor?id="]');

test('h. tutor saves bagrut units on become-tutor and they persist', async ({ browser }) => {
  const { tutor } = readState().users;
  const context = await signedInContext(browser, tutor.session);
  try {
    const page = await context.newPage();
    await page.goto('become-tutor');
    await openStudyGroup(page);
    await page.getByRole('checkbox', { name: '4', exact: true }).click();
    await page.getByRole('checkbox', { name: '5', exact: true }).click();
    await page.getByRole('button', { name: 'שמירה' }).click();
    await expect(page.getByText('נשמר.', { exact: true })).toBeVisible();

    const { data, error } = await adminClient()
      .from('tutors')
      .select('bagrut_units')
      .eq('id', tutor.id)
      .single();
    if (error) throw new Error(error.message);
    expect(data.bagrut_units.sort()).toEqual(['מתמטיקה:4', 'מתמטיקה:5']);

    await page.reload();
    await openStudyGroup(page);
    await expect(page.getByRole('checkbox', { name: '4', exact: true })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: '5', exact: true })).toBeChecked();
  } finally {
    await adminClient().from('tutors').update({ bagrut_units: [] }).eq('id', tutor.id);
    await context.close();
  }
});

test('i. bagrut unit filter count matches the tutor list', async ({ page }) => {
  await page.goto('');
  await expect(cards(page).first()).toBeVisible();
  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  const sheet = page.getByRole('dialog', { name: 'סינון' });
  await sheet.getByRole('button', { name: 'מקצוע או תחום: הכול' }).click();
  await sheet.getByRole('checkbox', { name: 'מתמטיקה', exact: true }).click();
  await sheet.getByRole('button', { name: /^שלב או רמה:/ }).click();
  await sheet.getByRole('checkbox', { name: 'בגרויות', exact: true }).click();
  await sheet.getByRole('checkbox', { name: '4', exact: true }).click();
  const { button, count } = await shownCount(sheet);
  await button.click();
  await expect(sheet).toBeHidden();
  await expect(cards(page)).toHaveCount(count);
  await expect(page.getByRole('button', { name: 'הסרת הסינון מתמטיקה 4 יח׳' })).toBeVisible();
});