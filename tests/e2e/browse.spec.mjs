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

// A throwaway approved tutor (deleted by the global teardown).
async function approvedTutor(admin, state, displayName, subjects, levels) {
  const tutor = await createUser(admin, state, process.env.E2E_STATE_FILE);
  assertOk(
    await admin.from('tutors').insert({
      id: tutor.id,
      display_name: displayName,
      bio: 'פרופיל אוטומטי לבדיקת הסינון.',
      subjects,
      levels,
      regions: ['מרכז'],
      online: true,
      in_person: false,
    }),
    'tutor row',
  );
  assertOk(
    await admin.from('tutor_private').insert({ tutor_id: tutor.id, payment_url: 'https://payboxapp.com/e2e-filter' }),
    'tutor private',
  );
  assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id), 'approve');
  return tutor;
}

// Ids of approved tutors whose `column` contains at least one of `values`,
// built as a union of one containment query per value (not the app's overlap).
async function unionIds(column, values) {
  const ids = new Set();
  for (const v of values) {
    const { data, error } = await anonClient().from('tutors').select('id').eq('status', 'approved').contains(column, [v]);
    if (error) throw new Error(`union lookup: ${error.message}`);
    for (const row of data) ids.add(row.id);
  }
  return ids;
}

const shownIds = async (page) =>
  new Set(
    (await cards(page).evaluateAll((links) => links.map((a) => a.getAttribute('href')))).map(
      (href) => new URLSearchParams(href.split('?')[1]).get('id'),
    ),
  );

// Other spec files run in parallel and may add or remove tutors meanwhile, so
// the list must hold every tutor in the union both before the filter was
// applied and after, and nothing outside either.
async function expectUnion(page, before, column, values) {
  const shown = await shownIds(page);
  const after = await unionIds(column, values);
  for (const id of shown) expect(before.has(id) || after.has(id), `${id} is outside the union`).toBe(true);
  for (const id of before) if (after.has(id)) expect(shown.has(id), `${id} is missing`).toBe(true);
}

test('c. higher-education level filter finds the throwaway tutor and shows it on the profile', async ({
  page,
}) => {
  const state = readState();
  const admin = adminClient();
  const displayName = `מורה השכלה גבוהה ${state.run}-HE`;
  await approvedTutor(admin, state, displayName, ['מתמטיקה'], ['השכלה גבוהה']);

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

test('d. several subjects or several levels show the union of their tutors', async ({ page }) => {
  const state = readState();
  const admin = adminClient();
  const name = (tag) => `מורה סינון ${tag} ${state.run}-MS`;
  await approvedTutor(admin, state, name('מתמטיקה'), ['מתמטיקה'], ['בגרויות']);
  await approvedTutor(admin, state, name('פיזיקה'), ['פיזיקה'], ['השכלה גבוהה']);
  await approvedTutor(admin, state, name('כימיה'), ['כימיה'], ['יסודי']);
  const throwaways = cards(page).filter({ hasText: `${state.run}-MS` });

  await page.goto('');
  await expect(cards(page).first()).toBeVisible();
  const sheet = page.getByRole('dialog', { name: 'סינון' });
  const pickAndShow = async (header, values) => {
    await page.getByRole('search').click();
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: header }).click();
    for (const v of values) {
      const chip = sheet.getByRole('checkbox', { name: v, exact: true });
      await chip.click();
      await expect(chip).toBeChecked();
    }
    // Picking one did not uncheck another.
    for (const v of values) await expect(sheet.getByRole('checkbox', { name: v, exact: true })).toBeChecked();
    const { button, count } = await shownCount(sheet);
    await button.click();
    await expect(sheet).toBeHidden();
    await expect(cards(page)).toHaveCount(count);
  };

  // Two subjects: either one matches (OR).
  const subjects = ['מתמטיקה', 'פיזיקה'];
  const subjectsBefore = await unionIds('subjects', subjects);
  await pickAndShow('מקצוע או כלי: הכל', subjects);
  const pill = page.getByRole('search');
  const bothPicked = /^חיפוש: מתמטיקה \u2066?\+1\u2069?, /;
  await expect(pill).toHaveAccessibleName(bothPicked);
  await expectUnion(page, subjectsBefore, 'subjects', subjects);
  await expect(throwaways).toHaveCount(2);
  await expect(throwaways.filter({ hasText: name('כימיה') })).toHaveCount(0);

  // The quick row shows both picks checked; each toggles on its own. A deselected
  // pick that is not one of the quick subjects leaves the row, so toggle מתמטיקה, which stays.
  const quickMath = page.getByRole('checkbox', { name: 'מתמטיקה', exact: true });
  const quickPhysics = page.getByRole('checkbox', { name: 'פיזיקה', exact: true });
  await expect(quickMath).toBeChecked();
  await expect(quickPhysics).toBeChecked();
  await quickMath.click();
  await expect(quickMath).not.toBeChecked();
  await expect(quickPhysics).toBeChecked();
  await expect(pill).toHaveAccessibleName(/^חיפוש: פיזיקה, /);
  await quickMath.click();
  await expect(quickMath).toBeChecked();
  await expect(pill).toHaveAccessibleName(/^חיפוש: פיזיקה \u2066?\+1\u2069?, /);

  // The sheet's clear-all drops both picks.
  await pill.click();
  await sheet.getByRole('button', { name: 'ניקוי', exact: true }).click();
  await expect(sheet.getByRole('button', { name: 'מקצוע או כלי: הכל' })).toBeVisible();
  await (await shownCount(sheet)).button.click();
  await expect(sheet).toBeHidden();
  await expect(pill).toHaveAccessibleName(/^חיפוש: כל המקצועות, /);

  // Two levels, one of them השכלה גבוהה; each shows as its own removable chip.
  const levels = ['בגרויות', 'השכלה גבוהה'];
  const levelsBefore = await unionIds('levels', levels);
  await pickAndShow('שלב או רמה: הכל', levels);
  for (const l of levels) await expect(page.getByRole('button', { name: `הסרת הסינון ${l}` })).toBeVisible();
  await expectUnion(page, levelsBefore, 'levels', levels);
  await expect(throwaways).toHaveCount(2);
  await expect(throwaways.filter({ hasText: name('כימיה') })).toHaveCount(0);
});

test('e. a tutor profile links to phone, mail and WhatsApp', async ({ page }) => {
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
