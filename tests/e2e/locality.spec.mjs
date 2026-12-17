// Locality search: a signed-out student picks their locality and sees the
// tutors who travel there plus online tutors; a throwaway tutor sets a base
// locality and radius and sees the coverage preview. Demo tutors are only read.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, deleteUsers, hideFromPublicSearch, readState, sessionFor, signedInContext } from './lib.mjs';

const RAMAT_GAN = 8600;
const cards = (page) => page.locator('a[href*="tutor?id="]');
const card = (page, name) => cards(page).filter({ hasText: name });

// Set E2E_SHOTS=<dir> to also save 390px screenshots of the key states.
async function shot(page, name) {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: process.env.E2E_SHOTS + '/' + name + '.png' });
}

function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

// Opens the picker from `opener`, types a prefix and chooses רמת גן.
async function pickRamatGan(page, opener, title) {
  await opener.click();
  const picker = page.getByRole('dialog', { name: title });
  await expect(picker).toBeVisible();
  await picker.getByLabel('חיפוש יישוב').fill('רמת ג');
  await shot(page, 'locality-picker-' + (title === 'היישוב שלי' ? 'student' : 'tutor'));
  await picker.getByRole('button', { name: 'רמת גן', exact: true }).click();
  await expect(picker).toBeHidden();
}

test('k. a student picks their locality: in-range tutors, online tutors labelled, out-of-range hidden', async ({
  page,
}) => {
  await page.goto('');
  await expect(cards(page).first()).toBeVisible();
  // Without a locality every approved tutor is listed.
  await expect(card(page, 'שירה פרץ (דמו)')).toHaveCount(1);

  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  let sheet = page.getByRole('dialog', { name: 'סינון' });
  await pickRamatGan(page, sheet.getByRole('button', { name: 'בחירת יישוב', exact: true }), 'היישוב שלי');
  await sheet.getByText(/^הצגת (\d+ בעלי מקצוע|בעל מקצוע אחד)$/).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('button', { name: 'הסרת הסינון רמת גן' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^חיפוש בעלי מקצוע: [^,]+, רמת גן, / })).toBeVisible();

  // Based in רמת גן (10 km): travels here, distance under a km.
  const gal = card(page, 'גל עדן (דמו)');
  await expect(gal).toHaveCount(1);
  await expect(gal.getByText('פחות מ-1 ק״מ ממך', { exact: true })).toBeVisible();
  await shot(page, 'locality-results');
  // ירושלים, 15 km, in person only: out of range.
  await expect(card(page, 'שירה פרץ (דמו)')).toHaveCount(0);
  // Online only, and hybrid from חיפה: both still listed. The mode is on the profile.
  for (const name of ['מיכל ארד (דמו)', 'יואב לוי (דמו)']) {
    const c = card(page, name);
    await expect(c).toHaveCount(1);
    await expect(c.getByText('אונליין', { exact: true })).toHaveCount(0);
  }
  await card(page, 'מיכל ארד (דמו)').click();
  await expect(page.getByText('אופן לימוד', { exact: true })).toBeVisible();
  await expect(page.getByText('אונליין', { exact: true })).toBeVisible();
  await page.goBack();
  await expect(card(page, 'גל עדן (דמו)')).toHaveCount(1);
  // Based in תל אביב - יפו (10 km): travels here, a few km away.
  const itai = card(page, 'איתי מזרחי (דמו)');
  await expect(itai.getByText(/^~\d+ ק״מ ממך$/)).toBeVisible();

  // Remembered across visits.
  await page.reload();
  await expect(page.getByRole('button', { name: 'הסרת הסינון רמת גן' })).toBeVisible();
  await expect(card(page, 'גל עדן (דמו)')).toHaveCount(1);
  await expect(card(page, 'שירה פרץ (דמו)')).toHaveCount(0);

  // The filter sheet shows the same locality; clearing it lists everyone again.
  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  sheet = page.getByRole('dialog', { name: 'סינון' });
  await expect(sheet.getByRole('button', { name: 'היישוב שלי: רמת גן. החלפה', exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'ניקוי היישוב' }).click();
  await expect(sheet.getByRole('button', { name: 'בחירת יישוב', exact: true })).toBeVisible();
  await sheet.getByText(/^הצגת (\d+ בעלי מקצוע|בעל מקצוע אחד)$/).click();
  await expect(sheet).toBeHidden();
  await expect(card(page, 'שירה פרץ (דמו)')).toHaveCount(1);
  await page.reload();
  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  await expect(page.getByRole('dialog', { name: 'סינון' }).getByRole('button', { name: 'בחירת יישוב', exact: true })).toBeVisible();
});

test('l. a tutor sets a base locality and radius and sees how many localities they reach', async ({ browser }) => {
  const state = readState();
  const admin = adminClient();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, 'e2e210');
  try {
    assertOk(
      await admin.from('tutors').insert({
        id: user.id,
        display_name: `מורה יישובים ${state.run}`,
        bio: 'פרופיל אוטומטי של בדיקות קצה.',
        subjects: ['מתמטיקה'],
        levels: ['בגרויות'],
        regions: [],
        online: true,
        in_person: false,
        email: 'e2e-tutor-contact@example.com',
      }),
      'tutor row',
    );
    await hideFromPublicSearch(admin, user.id);
    assertOk(
      await admin.from('tutor_private').insert({ tutor_id: user.id, payment_url: 'https://payboxapp.com/e2e-locality' }),
      'tutor private',
    );
    const context = await signedInContext(browser, await sessionFor(admin, user.email));
    try {
      const page = await context.newPage();
      await page.goto('become-tutor');
      // The form fills from the saved row after load; toggling earlier would be overwritten.
      await expect(page.getByLabel('שם לתצוגה')).toHaveValue(/מורה יישובים/);
      const inPerson = page.getByRole('switch', { name: 'שיעורים פרונטליים' });
      await inPerson.click();
      await expect(inPerson).toBeChecked();

      await pickRamatGan(page, page.getByRole('button', { name: 'בחירת יישוב בסיס' }), 'יישוב הבסיס');
      await expect(page.getByRole('button', { name: 'יישוב הבסיס: רמת גן. החלפה' })).toBeVisible();

      const headline = page.getByText(/^מגיע ל-\d+ יישובים$/);
      await expect(headline).toBeVisible();
      const reach = async () => Number((await headline.innerText()).match(/\d+/)[0]);
      const at15 = await reach();
      expect(at15).toBeGreaterThan(1);
      await page.getByRole('button', { name: 'הגדלת הטווח' }).click();
      await expect.poll(reach).toBeGreaterThan(at15);
      const at20 = await reach();

      await page.getByText(/^מגיע ל-\d+ יישובים$/).scrollIntoViewIfNeeded();
      await shot(page, 'locality-tutor-editor');
      await page.getByRole('button', { name: 'שמירה' }).click();
      await expect(page.getByText('נשמר.', { exact: true })).toBeVisible();
      const { data, error } = await admin
        .from('tutors')
        .select('base_locality_id, radius_km, coverage_locality_ids')
        .eq('id', user.id)
        .single();
      if (error) throw new Error(error.message);
      expect(data.base_locality_id).toBe(RAMAT_GAN);
      expect(data.radius_km).toBe(20);
      expect(data.coverage_locality_ids).toContain(RAMAT_GAN);
      // The preview counts the same set the server stores.
      expect(data.coverage_locality_ids).toHaveLength(at20);
    } finally {
      await context.close();
    }
  } finally {
    await deleteUsers(admin, [user.id]);
  }
});
