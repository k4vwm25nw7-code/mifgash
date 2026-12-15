// Fitness category: /?c=fitness preselects the category in the search sheet,
// week and at-home filters live there too, plus the services list on the pro
// page and the become-pro wizard. Throwaway users are deleted by the global
// teardown; demo tutors are never written.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, readState, sessionFor, signedInContext } from './lib.mjs';

test.describe.configure({ mode: 'serial' });

function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

const ALL_WEEK = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start_min: 6 * 60, end_min: 24 * 60 }));
const cards = (page) => page.locator('a[href*="tutor?id="]');

let state;
let admin;

test.beforeAll(() => {
  state = readState();
  admin = adminClient();
});

test('a. /?c=fitness lists a trainer; week and at-home chips keep it; services book per service', async ({ page }) => {
  const name = `מאמנת כושר ${state.run}-FIT`;
  const trainer = await createUser(admin, state, process.env.E2E_STATE_FILE);
  assertOk(
    await admin.from('tutors').insert({
      id: trainer.id,
      display_name: name,
      bio: 'פרופיל אוטומטי של בדיקת קטגוריית כושר.',
      subjects: ['פילאטיס מזרן', 'יוגה'],
      levels: ['מתחילים', 'גיל הזהב'],
      regions: [],
      online: true,
      in_person: true,
      at_home: true,
      email: 'e2e-tutor-contact@example.com',
      min_notice_hours: 0,
    }),
    'tutor row',
  );
  assertOk(
    await admin.from('lesson_types').insert([
      { tutor_id: trainer.id, name: 'אימון אישי', minutes: 60, price_ils: 180 },
      { tutor_id: trainer.id, name: 'שיחת היכרות', minutes: 30, price_ils: 50 },
    ]),
    'lesson types',
  );
  assertOk(await admin.from('availability_rules').insert(ALL_WEEK.map((r) => ({ tutor_id: trainer.id, ...r }))), 'hours');
  assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', trainer.id), 'approve');

  await page.goto('?c=fitness');
  await expect(page.getByRole('heading', { name: 'קל לקבוע', exact: true })).toBeVisible();
  const search = page.getByRole('button', { name: /^חיפוש מאמנים: ספורט,/ });
  await expect(search).toBeVisible();
  const card = cards(page).filter({ hasText: name });
  await expect(card).toBeVisible();
  await expect(page.getByText(/^(נמצא מאמן אחד|נמצאו \d+ מאמנים)$/)).toBeVisible();

  await search.click();
  const filters = page.getByRole('dialog', { name: 'סינון' });
  await expect(filters).toBeVisible();
  await expect(filters.getByRole('button', { name: 'תחום: ספורט', exact: true })).toBeVisible();
  // The subject step opens with the category, so the group headers are already showing.
  await expect(filters.getByText('גוף ונפש', { exact: true })).toBeVisible();
  await expect(filters.getByRole('checkbox', { name: 'פילאטיס מזרן', exact: true })).toBeVisible();
  await filters.getByRole('button', { name: 'מתי: מתי שנוח', exact: true }).click();
  const week = filters.getByRole('radio', { name: 'פנוי השבוע', exact: true });
  await week.click();
  await expect(week).toBeChecked();
  await filters.getByRole('button', { name: 'איפה מתאמנים: הכול', exact: true }).click();
  await filters.getByRole('radio', { name: 'אצל המאמן', exact: true }).click();
  await filters.getByRole('button', { name: /^הצגת / }).click();
  await expect(filters).toBeHidden();
  await expect(card).toBeVisible();
  await expect(page.getByRole('button', { name: /^חיפוש מאמנים: ספורט, .*, פנוי השבוע, 3 מסננים פעילים$/ })).toBeVisible();

  // Music has no trainers: the fitness tutor leaves the list.
  await search.click();
  await expect(filters).toBeVisible();
  await filters.getByRole('button', { name: 'תחום: ספורט', exact: true }).click();
  await filters.getByRole('radio', { name: 'מוזיקה', exact: true }).click();
  await filters.getByRole('button', { name: /^(הצגת |אין מורים)/ }).click();
  await expect(filters).toBeHidden();
  await expect(card).toHaveCount(0);
  await page.getByRole('button', { name: /^חיפוש מורים:/ }).click();
  await expect(filters).toBeVisible();
  await filters.getByRole('button', { name: 'תחום: מוזיקה', exact: true }).click();
  await filters.getByRole('radio', { name: 'ספורט', exact: true }).click();
  await filters.getByRole('button', { name: /^הצגת / }).click();
  await expect(filters).toBeHidden();
  await card.click();

  await expect(page.getByRole('heading', { name: 'שירותים' })).toBeVisible();
  await expect(page.getByText('הזמנת אימון', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'לקביעה: שיחת היכרות' }).click();
  const sheet = page.getByRole('dialog', { name: 'בחירת מועד' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('checkbox', { name: 'שיחת היכרות · 30 דק׳ · ₪50' })).toBeChecked();
});

test('b. become-pro: four steps from the fitness template create the profile, services and hours', async ({ browser }) => {
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE);
  const context = await signedInContext(browser, await sessionFor(admin, user.email));
  try {
    const page = await context.newPage();
    await page.goto('become-pro?c=fitness');
    await expect(page.getByRole('radio', { name: 'ספורט', exact: true })).toBeChecked();
    await expect(page.getByText('גוף ונפש', { exact: true })).toBeVisible();
    await expect(page.getByText('לחימה', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'הבא' }).click();
    await expect(page.getByText('יש לבחור לפחות מקצוע אחד')).toBeVisible();
    await page.getByRole('checkbox', { name: 'פילאטיס מזרן', exact: true }).click();
    await page.getByRole('checkbox', { name: 'גיל הזהב', exact: true }).click();
    await page.getByRole('button', { name: 'הבא' }).click();

    await expect(page.getByText('צעד 2 מתוך 4: איפה')).toBeVisible();
    await page.getByRole('switch', { name: /גם אונליין/ }).click();
    await page.getByRole('button', { name: 'הבא' }).click();

    await expect(page.getByText('צעד 3 מתוך 4: שירותים ושעות')).toBeVisible();
    await page.getByLabel('מחיר בשקלים: אימון זוגי').fill('260');
    await page.getByRole('button', { name: 'הסרה: שיחת היכרות' }).click();
    await page.getByRole('checkbox', { name: 'ערבים א׳-ה׳ 17:00-21:00' }).click();
    await page.getByRole('button', { name: 'הבא' }).click();

    await expect(page.getByText('צעד 4 מתוך 4: תמונה וקשר')).toBeVisible();
    await expect(page.getByLabel('כמה מילים עליך')).toHaveValue(/מתמחים בפילאטיס מזרן/);
    await page.getByLabel('שם לתצוגה').fill(`מאמנת אשף ${state.run}`);
    await page.getByLabel('טלפון נייד').fill('050-1234567');
    const gender = page.getByRole('radiogroup', { name: 'מגדר (לא חובה)' });
    await expect(gender.getByRole('radio', { name: 'לא לציין' })).toBeChecked();
    await gender.getByRole('radio', { name: 'אישה' }).click();
    await expect(page.getByText('מ-₪180 ל-60 דק׳')).toBeVisible();
    await page.getByRole('button', { name: 'שליחה לאישור' }).click();

    await expect(page.getByText('הפרופיל נשלח לאישור.', { exact: false })).toBeVisible();
    await expect(page.getByText(/\/t\?id=[A-Za-z0-9_-]{22}$/)).toBeVisible();
    await expect(page.getByRole('img', { name: /^קוד QR לקישור / })).toBeVisible();

    const tutor = await admin.from('tutors').select('status, subjects, levels, online, phone, gender').eq('id', user.id).single();
    assertOk(tutor, 'tutor read');
    expect(tutor.data).toEqual({
      status: 'pending',
      subjects: ['פילאטיס מזרן'],
      levels: ['גיל הזהב'],
      online: true,
      phone: '+972501234567',
      gender: 'women',
    });
    const types = await admin.from('lesson_types').select('name, minutes, price_ils').eq('tutor_id', user.id).order('price_ils');
    assertOk(types, 'lesson types');
    expect(types.data).toEqual([
      { name: 'אימון אישי', minutes: 60, price_ils: 180 },
      { name: 'אימון זוגי', minutes: 60, price_ils: 260 },
    ]);
    const rules = await admin.from('availability_rules').select('weekday, start_min, end_min').eq('tutor_id', user.id);
    assertOk(rules, 'rules');
    expect(rules.data).toHaveLength(10);
    const priv = await admin.from('tutor_private').select('payment_url, accepts_bit, accepts_paybox, accepts_cash').eq('tutor_id', user.id).single();
    assertOk(priv, 'tutor_private');
    expect(priv.data).toEqual({ payment_url: null, accepts_bit: false, accepts_paybox: false, accepts_cash: false });

    // An existing profile is edited on become-tutor.
    await page.goto('become-pro');
    await expect(page).toHaveURL(/\/become-tutor$/);
    await expect(
      page.getByRole('radiogroup', { name: 'מגדר (לא חובה)' }).getByRole('radio', { name: 'אישה' }),
    ).toBeChecked();
  } finally {
    await context.close();
  }
});

test('c. the gender filter in fitness keeps or drops a trainer by gender, and leaves with the category', async ({ page }) => {
  const name = `מאמנת מגדר ${state.run}-GEN`;
  const trainer = await createUser(admin, state, process.env.E2E_STATE_FILE);
  assertOk(
    await admin.from('tutors').insert({
      id: trainer.id,
      display_name: name,
      bio: 'פרופיל אוטומטי של בדיקת פילטר מגדר.',
      subjects: ['יוגה'],
      levels: ['מתחילים'],
      regions: [],
      online: true,
      in_person: false,
      email: 'e2e-tutor-contact@example.com',
      gender: 'women',
    }),
    'tutor row',
  );
  assertOk(
    await admin.from('lesson_types').insert({ tutor_id: trainer.id, name: 'אימון אישי', minutes: 60, price_ils: 150 }),
    'lesson type',
  );
  assertOk(await admin.from('availability_rules').insert(ALL_WEEK.map((r) => ({ tutor_id: trainer.id, ...r }))), 'hours');
  assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', trainer.id), 'approve');

  await page.goto('?c=fitness');
  const card = cards(page).filter({ hasText: name });
  await expect(card).toBeVisible();
  const filters = page.getByRole('dialog', { name: 'סינון' });
  const pickGender = async (label) => {
    await page.getByRole('button', { name: /^חיפוש מאמנים:/ }).click();
    await expect(filters).toBeVisible();
    await filters.getByRole('button', { name: /^מגדר בעל המקצוע: / }).click();
    await filters.getByRole('radio', { name: label, exact: true }).click();
    await filters.getByRole('button', { name: /^(הצגת |אין מורים)/ }).click();
    await expect(filters).toBeHidden();
  };

  await pickGender('גבר');
  await expect(card).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^חיפוש מאמנים: .*, 2 מסננים פעילים$/ })).toBeVisible();
  await pickGender('אישה');
  await expect(card).toBeVisible();
  await expect(page.getByText('מגדר: אישה', { exact: true })).toBeVisible();

  // Music has no gender filter: the section is gone and the pick is dropped.
  await page.getByRole('button', { name: /^חיפוש מאמנים:/ }).click();
  await expect(filters).toBeVisible();
  await filters.getByRole('button', { name: 'תחום: ספורט', exact: true }).click();
  await filters.getByRole('radio', { name: 'מוזיקה', exact: true }).click();
  await expect(filters.getByRole('button', { name: /^מגדר בעל המקצוע/ })).toHaveCount(0);
  await filters.getByRole('button', { name: /^(הצגת |אין מורים)/ }).click();
  await expect(page.getByText('מגדר: אישה', { exact: true })).toHaveCount(0);
});
