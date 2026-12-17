// Signed-out browsing: tutor list, filters with their live count, and a demo
// tutor's contact links (read only; demo tutors are never written).
import assert from 'node:assert/strict';
import { expect, test } from '@playwright/test';

import { anonClient } from '../../scripts/lib/supabase-admin.mjs';

import { adminClient, createUser, readState, shieldTestTutor } from './lib.mjs';

function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

const cards = (page) => page.locator('a[href*="tutor?id="]');

// "הצגת N בעלי מקצוע" / "הצגת בעל מקצוע אחד" once counted.
async function shownCount(sheet) {
  const button = sheet.getByText(/^הצגת (\d+ בעלי מקצוע|בעל מקצוע אחד)$/);
  await expect(button).toBeVisible();
  const label = await button.innerText();
  return { button, count: label === 'הצגת בעל מקצוע אחד' ? 1 : Number(label.match(/\d+/)[0]) };
}

test('a. signed-out browse shows the hero and loads tutors', async ({ page }) => {
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'קל לקבוע', exact: true })).toHaveCount(0);
  await expect(page.getByTestId('hero-illustration')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ })).toBeVisible();
  await expect(page.getByText('רואים מועדים פנויים וקובעים שיעור בכמה הקשות.')).toHaveCount(0);
  await expect(cards(page).first()).toBeVisible();
  await expect(page.getByText(/^נמצאו \d+ בעלי מקצוע$/)).toBeVisible();
  // Ratings stay on the full profile. Preview cards show none, even when the tutor has reviews.
  await expect(cards(page).filter({ hasText: '★' })).toHaveCount(0);
  await expect(cards(page).getByText('פנוי השבוע', { exact: true })).toHaveCount(0);
});

test('b. filters: academic then music; the sheet count matches the list', async ({ page }) => {
  await page.goto('');
  await expect(cards(page).first()).toBeVisible();
  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  const sheet = page.getByRole('dialog', { name: 'סינון' });
  await expect(sheet).toBeVisible();

  // With "הכול" the levels are grouped by domain.
  await sheet.getByRole('button', { name: 'שלב או רמה: הכול' }).click();
  await expect(sheet.getByText('לימודים', { exact: true })).toBeVisible();
  await expect(sheet.getByText('מוזיקה', { exact: true })).toBeVisible();
  await expect(sheet.getByRole('checkbox', { name: 'בגרויות' })).toBeVisible();
  await expect(sheet.getByRole('checkbox', { name: 'מתקדמים' })).toBeVisible();

  for (const [from, domain] of [
    ['הכול', 'לימודים'],
    ['לימודים', 'מוזיקה'],
  ]) {
    await sheet.getByRole('button', { name: `תחום: ${from}`, exact: true }).click();
    await sheet.getByRole('radio', { name: domain, exact: true }).click();
    const { button, count } = await shownCount(sheet);
    expect(count).toBeGreaterThan(0);
    await button.click();
    await expect(sheet).toBeHidden();
    await expect(cards(page)).toHaveCount(count);
    if (domain === 'לימודים') {
      await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
      await expect(sheet).toBeVisible();
    }
  }
});

test('b2. search remembers the category on this device; a ?c= link wins', async ({ page }) => {
  const filterButton = () => page.getByRole('button', { name: /^חיפוש [^:]+:/ });
  const sheet = page.getByRole('dialog', { name: 'סינון' });
  await page.goto('');
  await expect(cards(page).first()).toBeVisible();
  await filterButton().click();
  await sheet.getByRole('radio', { name: 'מוזיקה', exact: true }).click();
  const { button } = await shownCount(sheet);
  await button.click();
  await expect(sheet).toBeHidden();

  await page.reload();
  await expect(cards(page).first()).toBeVisible();
  await filterButton().click();
  await expect(sheet.getByRole('button', { name: 'תחום: מוזיקה', exact: true })).toBeVisible();

  await page.goto('?c=fitness');
  await filterButton().click();
  await expect(sheet.getByRole('button', { name: 'תחום: ספורט', exact: true })).toBeVisible();
});

// An approved tutor is listed only with a lesson type and weekly hours (migration 0046).
async function makeListable(admin, tutorId, price = 100) {
  assertOk(
    await admin.from('lesson_types').insert({ tutor_id: tutorId, name: 'שיעור', minutes: 60, price_ils: price }),
    'lesson type',
  );
  assertOk(
    await admin.from('availability_rules').insert({ tutor_id: tutorId, weekday: 6, start_min: 1320, end_min: 1380 }),
    'weekly hours',
  );
}

// A throwaway approved tutor (deleted by the global teardown).
async function approvedTutor(admin, state, displayName, subjects, levels, flags = {}) {
  const tutor = await createUser(admin, state, process.env.E2E_STATE_FILE);
  assertOk(
    await admin.from('tutors').insert({
      id: tutor.id,
      display_name: displayName,
      bio: 'פרופיל אוטומטי לבדיקת הסינון.',
      subjects,
      levels,
      regions: ['מרכז'],
      online: flags.online ?? true,
      in_person: flags.in_person ?? false,
      at_home: flags.at_home ?? false,
      email: 'e2e-tutor-contact@example.com',
    }),
    'tutor row',
  );
  await shieldTestTutor(admin, tutor.id);
  assertOk(
    await admin.from('tutor_private').insert({ tutor_id: tutor.id, payment_url: 'https://payboxapp.com/e2e-filter' }),
    'tutor private',
  );
  await makeListable(admin, tutor.id);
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
  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  const sheet = page.getByRole('dialog', { name: 'סינון' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'שלב או רמה: הכול' }).click();
  await sheet.getByRole('checkbox', { name: 'השכלה גבוהה' }).click();
  const { button, count } = await shownCount(sheet);
  expect(count).toBeGreaterThanOrEqual(1);
  await button.click();
  await expect(sheet).toBeHidden();
  await expect(cards(page).filter({ hasText: displayName })).toHaveCount(1);

  await cards(page).filter({ hasText: displayName }).click();
  await expect(page.getByText('השכלה גבוהה', { exact: true }).filter({ visible: true })).toBeVisible();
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
    await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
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
  await pickAndShow('מקצוע או תחום: הכול', subjects);
  const pill = page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ });
  const bothPicked = /^חיפוש בעלי מקצוע: מתמטיקה \u2066?\+1\u2069?, /;
  await expect(pill).toHaveAccessibleName(bothPicked);
  await expectUnion(page, subjectsBefore, 'subjects', subjects);
  await expect(throwaways).toHaveCount(2);
  await expect(throwaways.filter({ hasText: name('כימיה') })).toHaveCount(0);

  await expect(page.getByRole('button', { name: 'הסרת הסינון מתמטיקה' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'הסרת הסינון פיזיקה' })).toBeVisible();
  await page.getByRole('button', { name: 'הסרת הסינון מתמטיקה' }).click();
  await expect(page.getByRole('button', { name: 'הסרת הסינון מתמטיקה' })).toHaveCount(0);
  await expect(pill).toHaveAccessibleName(/^חיפוש בעלי מקצוע: פיזיקה, /);

  // ניקוי הכול empties the chip row.
  await page.getByRole('button', { name: 'ניקוי הכול' }).click();
  await expect(page.getByRole('button', { name: 'ניקוי הכול' })).toHaveCount(0);
  await expect(pill).toHaveAccessibleName(/^חיפוש בעלי מקצוע: כל המקצועות, /);

  await pickAndShow('מקצוע או תחום: הכול', subjects);

  // The sheet's clear drops both subject picks.
  await pill.click();
  await sheet.getByRole('button', { name: 'ניקוי', exact: true }).click();
  await expect(sheet.getByRole('button', { name: 'מקצוע או תחום: הכול' })).toBeVisible();
  await (await shownCount(sheet)).button.click();
  await expect(sheet).toBeHidden();
  await expect(pill).toHaveAccessibleName(/^חיפוש בעלי מקצוע: כל המקצועות, /);

  // Two levels, one of them השכלה גבוהה; each shows as its own removable chip.
  const levels = ['בגרויות', 'השכלה גבוהה'];
  const levelsBefore = await unionIds('levels', levels);
  await pickAndShow('שלב או רמה: הכול', levels);
  for (const l of levels) await expect(page.getByRole('button', { name: `הסרת הסינון ${l}` })).toBeVisible();
  await expectUnion(page, levelsBefore, 'levels', levels);
  await expect(throwaways).toHaveCount(2);
  await expect(throwaways.filter({ hasText: name('כימיה') })).toHaveCount(0);
});

test('e. session location is multi-select and matches any chosen mode', async ({ page }) => {
  const state = readState();
  const admin = adminClient();
  const name = (tag) => `מורה מיקום ${tag} ${state.run}-WH`;
  await approvedTutor(admin, state, name('אונליין'), ['מתמטיקה'], ['בגרויות'], { online: true });
  await approvedTutor(admin, state, name('בית'), ['פיזיקה'], ['בגרויות'], { online: false, at_home: true });
  await approvedTutor(admin, state, name('אצלי'), ['כימיה'], ['בגרויות'], { online: false, in_person: true });

  await page.goto('');
  await expect(cards(page).first()).toBeVisible();
  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  const sheet = page.getByRole('dialog', { name: 'סינון' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'אופן הלימוד: הכול', exact: true }).click();
  const all = sheet.getByRole('checkbox', { name: 'הכול', exact: true });
  const online = sheet.getByRole('checkbox', { name: 'אונליין', exact: true });
  const atHome = sheet.getByRole('checkbox', { name: 'אצל בעל המקצוע', exact: true });
  await expect(all).toBeChecked();
  await online.click();
  await expect(all).not.toBeChecked();
  await atHome.click();
  await expect(online).toBeChecked();
  await expect(atHome).toBeChecked();
  await expect(sheet.getByRole('button', { name: 'אופן הלימוד: אונליין, אצל בעל המקצוע', exact: true })).toBeVisible();
  await all.click();
  await expect(all).toBeChecked();
  await expect(online).not.toBeChecked();
  await expect(atHome).not.toBeChecked();
  await online.click();
  await atHome.click();
  await (await shownCount(sheet)).button.click();
  await expect(sheet).toBeHidden();
  await expect(cards(page).filter({ hasText: name('אונליין') })).toHaveCount(1);
  await expect(cards(page).filter({ hasText: name('בית') })).toHaveCount(1);
  await expect(cards(page).filter({ hasText: name('אצלי') })).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).searchParams.get('mode')).toBe('online,at_home');

  // A single legacy value still filters, and the reversed list is the same OR.
  await page.goto('?mode=online');
  await expect(cards(page).filter({ hasText: name('אונליין') })).toHaveCount(1);
  await expect(cards(page).filter({ hasText: name('בית') })).toHaveCount(0);
  await expect(cards(page).filter({ hasText: name('אצלי') })).toHaveCount(0);
  await page.goto('?mode=at_home,online');
  await expect(cards(page).filter({ hasText: name('אונליין') })).toHaveCount(1);
  await expect(cards(page).filter({ hasText: name('בית') })).toHaveCount(1);
  await expect(cards(page).filter({ hasText: name('אצלי') })).toHaveCount(0);
});

test('f. sort sheet: default chip, price order and nearest only with a locality', async ({ page }) => {
  const state = readState();
  const admin = adminClient();
  const cheap = `מורה זול ${state.run}-SORT`;
  const mid = `מורה אמצע ${state.run}-SORT`;
  const dear = `מורה יקר ${state.run}-SORT`;
  for (const [name, price] of [
    [cheap, 80],
    [mid, 120],
    [dear, 200],
  ]) {
    const tutor = await createUser(admin, state, process.env.E2E_STATE_FILE);
    assertOk(
      await admin.from('tutors').insert({
        id: tutor.id,
        display_name: name,
        bio: 'מיון',
        subjects: ['מתמטיקה'],
        levels: ['בגרויות'],
        regions: ['מרכז'],
        online: true,
        in_person: false,
        email: 'e2e-tutor-contact@example.com',
        price_ils: price,
      }),
      'tutor row',
    );
    await shieldTestTutor(admin, tutor.id);
    assertOk(
      await admin.from('tutor_private').insert({ tutor_id: tutor.id, payment_url: 'https://payboxapp.com/e2e-sort' }),
      'tutor private',
    );
    await makeListable(admin, tutor.id, price);
    assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id), 'approve');
  }

  await page.goto('');
  await expect(cards(page).first()).toBeVisible();
  await expect(page.getByText('מיון: מומלצים')).toBeVisible();

  await page.getByRole('button', { name: 'מיון', exact: true }).filter({ visible: true }).first().click();
  const sortSheet = page.getByRole('dialog', { name: 'מיון' });
  await expect(sortSheet).toBeVisible();
  await expect(sortSheet.getByRole('radio', { name: 'הכי קרוב', exact: true })).toHaveCount(0);
  await sortSheet.getByRole('radio', { name: 'מחיר: זול ליקר', exact: true }).click();
  await expect(sortSheet).toBeHidden();
  await expect(page.getByText('מיון: מחיר: זול ליקר')).toBeVisible();

  const throwaway = cards(page).filter({ hasText: `${state.run}-SORT` });
  await expect(throwaway).toHaveCount(3);
  const prices = await throwaway.evaluateAll((nodes) =>
    nodes.map((card) => {
      const m = card.textContent?.match(/₪(\d+)/);
      return m ? Number(m[1]) : null;
    }),
  );
  assert.deepEqual(
    prices,
    [...prices].sort((a, b) => (a ?? 0) - (b ?? 0)),
  );

  await page.reload();
  await expect(page.getByText('מיון: מחיר: זול ליקר')).toBeVisible();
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
  await expect(page.getByText('מורה לדוגמה').first()).toBeVisible();
  await expect(page.locator(`a[href="tel:${data.phone}"]`)).toHaveCount(0);
  await expect(page.locator(`a[href="mailto:${data.email}"]`)).toHaveCount(0);
  await expect(page.locator(`a[href="https://wa.me/${data.whatsapp.slice(1)}"]`)).toHaveCount(0);
});

test('price filter: no limit by default, a typed maximum, then cleared', async ({ page }) => {
  await page.goto('');
  await expect(cards(page).first()).toBeVisible();
  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  const header = page.getByRole('button', { name: /^מחיר לשיעור/ });
  await header.click();
  await expect(page.getByRole('radio', { name: 'ללא הגבלה' })).toBeVisible();
  await expect(page.getByLabel('מחיר מרבי בשקלים')).toHaveCount(0);
  await page.getByRole('radio', { name: 'עד סכום' }).click();
  const input = page.getByLabel('מחיר מרבי בשקלים');
  await expect(input).toBeVisible();
  await input.fill('150');
  await expect(page.getByText('עד ₪150').first()).toBeVisible();
  await page.getByRole('radio', { name: 'ללא הגבלה' }).click();
  await expect(input).toHaveCount(0);
  await expect(page.getByText('עד ₪150')).toHaveCount(0);
});
