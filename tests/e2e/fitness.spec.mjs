// Fitness category: /?c=fitness preselects the category in the search sheet,
// week and at-home filters live there too, plus the services list on the pro
// page and the become-pro wizard. Throwaway users are deleted by the global
// teardown; demo tutors are never written.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, hideFromPublicSearch, readState, sessionFor, signedInContext } from './lib.mjs';

test.describe.configure({ mode: 'serial' });

function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

const ALL_WEEK = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start_min: 6 * 60, end_min: 24 * 60 }));
const LANE = 'e2e210';
const cards = (page) => page.locator('a[href*="tutor?id="]');

let state;
let admin;

test.beforeAll(() => {
  state = readState();
  admin = adminClient();
});

test('a. /?c=fitness lists a trainer; week and at-home chips keep it; services book per service', async ({ page }) => {
  const name = `מאמנת כושר ${state.run}-FIT`;
  const trainer = await createUser(admin, state, process.env.E2E_STATE_FILE, LANE);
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
      { tutor_id: trainer.id, name: 'אימון אישי', minutes: 60, price_ils: 180, package_sessions: 10, package_price_ils: 1600 },
      { tutor_id: trainer.id, name: 'שיחת היכרות', minutes: 30, price_ils: 50 },
    ]),
    'lesson types',
  );
  assertOk(await admin.from('availability_rules').insert(ALL_WEEK.map((r) => ({ tutor_id: trainer.id, ...r }))), 'hours');
  await hideFromPublicSearch(admin, trainer.id);
  assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', trainer.id), 'approve');
  const priced = await admin.from('tutors').select('price_ils').eq('id', trainer.id).single();
  assertOk(priced, 'starting price');
  expect(priced.data.price_ils).toBe(50);

  await page.goto('?c=fitness');
  await expect(page.getByRole('heading', { name: 'קל לקבוע', exact: true })).toHaveCount(0);
  await expect(page.getByTestId('hero-illustration')).toHaveCount(0);
  const search = page.getByRole('button', { name: /^חיפוש בעלי מקצוע: ספורט,/ });
  await expect(search).toBeVisible();
  const card = cards(page).filter({ hasText: name });
  await expect(card).toBeVisible();
  await expect(card.getByText('פנוי השבוע', { exact: true })).toHaveCount(0);
  await expect(card.getByText('היברידי', { exact: true })).toHaveCount(0);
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
  const everywhere = filters.getByRole('checkbox', { name: 'הכול', exact: true });
  const online = filters.getByRole('checkbox', { name: 'אונליין', exact: true });
  const atHome = filters.getByRole('checkbox', { name: 'אצל המאמן', exact: true });
  await expect(everywhere).toBeChecked();
  await online.click();
  await expect(everywhere).not.toBeChecked();
  await expect(online).toBeChecked();
  await atHome.click();
  await expect(atHome).toBeChecked();
  await expect(online).toBeChecked();
  await expect(filters.getByRole('button', { name: 'איפה מתאמנים: אונליין, אצל המאמן', exact: true })).toBeVisible();
  // הכול clears the specific picks; picking the last one off returns to הכול.
  await everywhere.click();
  await expect(everywhere).toBeChecked();
  await expect(online).not.toBeChecked();
  await atHome.click();
  await expect(everywhere).not.toBeChecked();
  await atHome.click();
  await expect(everywhere).toBeChecked();
  await atHome.click();
  await expect(everywhere).not.toBeChecked();
  await filters.getByRole('button', { name: /^הצגת / }).click();
  await expect(filters).toBeHidden();
  await expect(card).toBeVisible();
  await expect(page.getByRole('button', { name: /^חיפוש בעלי מקצוע: ספורט, .*, פנוי השבוע, 3 מסננים פעילים$/ })).toBeVisible();

  // Music has no trainers: the fitness tutor leaves the list.
  await search.click();
  await expect(filters).toBeVisible();
  await filters.getByRole('button', { name: 'תחום: ספורט', exact: true }).click();
  await filters.getByRole('radio', { name: 'מוזיקה', exact: true }).click();
  await filters.getByRole('button', { name: /^(הצגת |אין מורים)/ }).click();
  await expect(filters).toBeHidden();
  await expect(card).toHaveCount(0);
  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  await expect(filters).toBeVisible();
  await filters.getByRole('button', { name: 'תחום: מוזיקה', exact: true }).click();
  await filters.getByRole('radio', { name: 'ספורט', exact: true }).click();
  await filters.getByRole('button', { name: /^הצגת / }).click();
  await expect(filters).toBeHidden();
  await card.click();

  await expect(page.getByText('פנוי השבוע', { exact: true })).toBeVisible();
  await expect(page.getByText('היברידי', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'שירותים' })).toBeVisible();
  await expect(page.getByText(/כרטיסייה של 10 ב-/)).toBeVisible();
  await expect(page.getByText('₪1,600')).toBeVisible();
  await expect(page.getByText('התשלום נעשה ישירות בין הלקוח לבעל המקצוע.')).toBeVisible();
  await expect(page.getByText('60 דק׳ · ₪180', { exact: true })).toBeVisible();
  await expect(page.getByText('הזמנת אימון', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'לקביעה: שיחת היכרות' }).click();
  const sheet = page.getByRole('dialog', { name: 'בחירת מועד' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('radio', { name: 'שיחת היכרות · 30 דק׳ · ₪50' })).toBeChecked();
});

test('b. become-pro: four steps from the fitness template create the profile, services and hours', async ({ browser }) => {
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, LANE);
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
    // Without in-person sessions it is "אונליין", not "גם אונליין".
    await page.getByRole('switch', { name: 'אונליין', exact: true }).click();
    await page.getByRole('button', { name: 'הבא' }).click();

    await expect(page.getByText('צעד 3 מתוך 4: שירותים ושעות')).toBeVisible();
    // The add-service form stays closed until asked for.
    await expect(page.getByLabel('שם השירות')).toHaveCount(0);
    await page.getByRole('button', { name: 'הוספת סוג אימון' }).click();
    await expect(page.getByText('הוספת סוג אימון', { exact: true })).toBeVisible();
    // The service name starts empty, with no placeholder, and is required.
    await expect(page.getByLabel('שם השירות')).toHaveValue('');
    await expect(page.getByLabel('שם השירות')).not.toHaveAttribute('placeholder', /./);
    await page.getByLabel('מחיר (₪)').fill('200');
    await page.getByRole('button', { name: 'הוספת סוג אימון' }).click();
    await expect(page.getByText('יש לתת שם לשירות').first()).toBeVisible();
    await page.getByLabel('שם השירות').fill('אימון בוקר');
    await page.getByLabel('משך בדקות').fill('125');
    await page.getByLabel('מחיר (₪)').fill('200');
    await page.getByRole('button', { name: 'הוספת סוג אימון' }).click();
    await expect(page.getByText('אימון בוקר · 125 דק׳')).toBeVisible();
    await page.getByRole('button', { name: 'הוספת כרטיסייה: אימון אישי' }).click();
    await page.getByLabel('מפגשים בכרטיסייה: אימון אישי').fill('10');
    await page.getByLabel('מחיר כרטיסייה: אימון אישי').fill('1600');
    await expect(page.getByText(/כרטיסייה של 10 ב-/)).toBeVisible();
    await page.getByRole('button', { name: 'הוספת כרטיסייה: אימון זוגי' }).click();
    await page.getByLabel('מפגשים בכרטיסייה: אימון זוגי').fill('8');
    await page.getByRole('button', { name: 'הבא' }).click();
    await expect(page.getByText('כרטיסייה צריכה מספר מפגשים ומחיר')).toBeVisible();
    await page.getByLabel('מפגשים בכרטיסייה: אימון זוגי').fill('');
    await page.getByLabel('מחיר בשקלים: אימון זוגי').fill('260');
    // A free service: 0 is a valid price.
    await page.getByLabel('מחיר בשקלים: שיחת היכרות').fill('0');
    await page.getByRole('checkbox', { name: /^ערבים / }).click();
    await page.getByRole('checkbox', { name: /^סופ״ש / }).click();
    await page.getByRole('button', { name: 'הבא' }).click();

    await expect(page.getByText('צעד 4 מתוך 4: תמונה וקשר')).toBeVisible();
    // No empty bio box: it opens on request, still without a drafted text.
    await expect(page.getByLabel('כמה מילים עליך', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'הוספת כמה מילים עליך (לא חובה)' }).click();
    await expect(page.getByLabel('כמה מילים עליך', { exact: true })).toHaveValue('');
    await expect(page.getByText('טיוטה לפי הקטגוריה')).toHaveCount(0);
    await page.getByLabel('כמה מילים עליך', { exact: true }).fill('מאמנת כבר עשר שנים, עובדת לפי מטרה.');
    await page.getByLabel('שם לתצוגה').fill(`מאמנת אשף ${state.run}`);
    await page.getByLabel('טלפון נייד').fill('050-1234567');
    const gender = page.getByRole('radiogroup', { name: 'מגדר (לא חובה)' });
    await expect(gender.getByRole('radio', { name: 'לא לציין' })).toBeChecked();
    await gender.getByRole('radio', { name: 'אישה' }).click();
    // The preview leads with the main service; the free intro call is not "the price".
    await expect(page.getByText('₪180 ל-60 דק׳', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'שליחה לאישור' }).click();

    await expect(page.getByText('הפרופיל נשלח לאישור.', { exact: false })).toBeVisible();
    await expect(page.getByText(/\/t\?id=[A-Za-z0-9_-]{22}$/)).toBeVisible();
    await expect(page.getByRole('img', { name: /^קוד QR לקישור / })).toBeVisible();
    await expect(page.getByText('היומן והשעות')).toHaveCount(0);
    await expect(page.getByText('עריכת הפרופיל')).toHaveCount(0);

    const tutor = await admin.from('tutors').select('status, subjects, levels, online, phone, bio, gender').eq('id', user.id).single();
    assertOk(tutor, 'tutor read');
    expect(tutor.data).toEqual({
      status: 'pending',
      subjects: ['פילאטיס מזרן'],
      levels: ['גיל הזהב'],
      online: true,
      phone: '+972501234567',
      bio: 'מאמנת כבר עשר שנים, עובדת לפי מטרה.',
      gender: 'women',
    });
    const types = await admin.from('lesson_types').select('name, minutes, price_ils, package_sessions, package_price_ils').eq('tutor_id', user.id).order('price_ils');
    assertOk(types, 'lesson types');
    expect(types.data).toEqual([
      { name: 'שיחת היכרות', minutes: 30, price_ils: 0, package_sessions: null, package_price_ils: null },
      { name: 'אימון אישי', minutes: 60, price_ils: 180, package_sessions: 10, package_price_ils: 1600 },
      { name: 'אימון בוקר', minutes: 125, price_ils: 200, package_sessions: null, package_price_ils: null },
      { name: 'אימון זוגי', minutes: 60, price_ils: 260, package_sessions: null, package_price_ils: null },
    ]);
    const rules = await admin.from('availability_rules').select('weekday, start_min, end_min').eq('tutor_id', user.id);
    assertOk(rules, 'rules');
    expect(rules.data).toHaveLength(12);
    expect(rules.data.filter((r) => r.weekday >= 5)).toEqual(
      expect.arrayContaining([
        { weekday: 5, start_min: 480, end_min: 840 },
        { weekday: 6, start_min: 1140, end_min: 1320 },
      ]),
    );
    const priv = await admin.from('tutor_private').select('payment_url, accepts_bit, accepts_paybox, accepts_cash').eq('tutor_id', user.id).single();
    assertOk(priv, 'tutor_private');
    expect(priv.data).toEqual({ payment_url: null, accepts_bit: false, accepts_paybox: false, accepts_cash: false });

    // The finish button leads to the dashboard.
    await page.getByRole('button', { name: 'סיום', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // The weekend hours show in the pro's calendar and can be edited there.
    await page.goto('availability');
    await page.getByRole('button', { name: /^שעות פעילות שבועיות, / }).click();
    await page.getByRole('button', { name: /^סוגי שיעורים ומחירים, 4 סוגים · ₪180 ל-60 דק׳$/ }).click();
    await expect(page.getByText('08:00–14:00', { exact: true })).toBeVisible();
    await expect(page.getByText('19:00–22:00', { exact: true })).toBeVisible();
    await expect(page.getByText('30 דקות · חינם', { exact: true })).toBeVisible();
    await expect(page.getByText('הוספת סוג אימון', { exact: true })).toBeVisible();
    await expect(page.getByLabel('שם', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('שם', { exact: true })).not.toHaveAttribute('placeholder', /./);
    // Ranges, lesson types, days off: the second "הוספה" adds a service.
    await page.getByRole('button', { name: 'הוספה', exact: true }).nth(1).click();
    await expect(page.getByText('יש לתת שם לשירות').first()).toBeVisible();
    await expect(page.getByText('125 דקות · ₪200', { exact: true })).toBeVisible();
    await expect(page.getByText(/60 דקות · ₪180 · כרטיסייה של 10 ב-/)).toBeVisible();
    await expect(page.getByText('כרטיסייה היא לתצוגה בלבד. התשלום נעשה ישירות בין הלקוח לבעל המקצוע.')).toBeVisible();
    await page.getByRole('button', { name: 'עריכת אימון אישי' }).click();
    await expect(page.getByLabel('מפגשים בכרטיסייה (לא חובה)')).toHaveValue('10');
    await page.getByLabel('מפגשים בכרטיסייה (לא חובה)').fill('');
    await page.getByLabel('מחיר כרטיסייה (₪, לא חובה)').fill('');
    await page.getByRole('button', { name: 'שמירה', exact: true }).click();
    await expect(page.getByText(/כרטיסייה של 10 ב-/)).toHaveCount(0);
    const cleared = await admin.from('lesson_types').select('package_sessions, package_price_ils').eq('tutor_id', user.id).eq('name', 'אימון אישי').single();
    assertOk(cleared, 'cleared package');
    expect(cleared.data).toEqual({ package_sessions: null, package_price_ils: null });
    const starting = await admin.from('tutors').select('price_ils').eq('id', user.id).single();
    assertOk(starting, 'starting price');
    expect(starting.data.price_ils).toBe(180);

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
  const trainer = await createUser(admin, state, process.env.E2E_STATE_FILE, LANE);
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
  await hideFromPublicSearch(admin, trainer.id);
  assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', trainer.id), 'approve');

  await page.goto('?c=fitness');
  const card = cards(page).filter({ hasText: name });
  await expect(card).toBeVisible();
  const filters = page.getByRole('dialog', { name: 'סינון' });
  const pickGender = async (label) => {
    await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
    await expect(filters).toBeVisible();
    await filters.getByRole('button', { name: /^מגדר בעל המקצוע: / }).click();
    await filters.getByRole('radio', { name: label, exact: true }).click();
    await filters.getByRole('button', { name: /^(הצגת |אין מורים)/ }).click();
    await expect(filters).toBeHidden();
  };

  await pickGender('גבר');
  await expect(card).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^חיפוש בעלי מקצוע: .*, 2 מסננים פעילים$/ })).toBeVisible();
  await pickGender('אישה');
  await expect(card).toBeVisible();
  await expect(page.getByText('מגדר: אישה', { exact: true })).toBeVisible();

  // Music has no gender filter: the section is gone and the pick is dropped.
  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  await expect(filters).toBeVisible();
  await filters.getByRole('button', { name: 'תחום: ספורט', exact: true }).click();
  await filters.getByRole('radio', { name: 'מוזיקה', exact: true }).click();
  await expect(filters.getByRole('button', { name: /^מגדר בעל המקצוע/ })).toHaveCount(0);
  await filters.getByRole('button', { name: /^(הצגת |אין מורים)/ }).click();
  await expect(page.getByText('מגדר: אישה', { exact: true })).toHaveCount(0);
});
