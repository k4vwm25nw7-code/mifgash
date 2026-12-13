// The approved throwaway tutor uploads a real (generated) photo and saves
// contact details; both show on the profile and the browse card.
import { expect, test } from '@playwright/test';

import {
  adminClient,
  createUser,
  deleteUsers,
  failRequests,
  readState,
  restTable,
  sessionFor,
  signedInContext,
} from './lib.mjs';

// Placeholder numbers and example.com only: never real personal data.
const PHONE = '+972500000000';
const EMAIL = 'e2e-tutor@example.com';

// A small JPEG drawn on a canvas in the page.
async function generatedJpeg(page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgb(37, 99, 235)';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgb(250, 204, 21)';
    ctx.fillRect(16, 16, 32, 32);
    return canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
  });
  return Buffer.from(base64, 'base64');
}

test('g. tutor uploads a photo and saves contacts; both show publicly', async ({ browser }) => {
  const { users } = readState();
  const { tutor } = users;
  const context = await signedInContext(browser, tutor.session);
  try {
    const page = await context.newPage();
    await page.goto('become-tutor');
    const upload = page.getByRole('button', { name: 'החלפת תמונה' });
    await expect(upload).toBeVisible();

    const chooser = page.waitForEvent('filechooser');
    await upload.click();
    await (await chooser).setFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: await generatedJpeg(page) });
    const photo = `img[src*="/avatars/${tutor.id}/avatar.jpg?v="]`;
    await expect(page.locator(photo)).toBeVisible();
    await expect(page.getByRole('button', { name: 'הסרה' })).toBeVisible();

    await page.getByLabel('טלפון נייד').fill('050-0000000');
    await page.getByLabel('מייל').fill(EMAIL);
    await page.getByRole('button', { name: 'שמירה' }).click();
    await expect(page.getByText('נשמר.', { exact: true })).toBeVisible();

    const { data, error } = await adminClient()
      .from('tutors')
      .select('phone, email, whatsapp, photo_url')
      .eq('id', tutor.id)
      .single();
    if (error) throw new Error(error.message);
    expect(data).toMatchObject({ phone: PHONE, email: EMAIL, whatsapp: PHONE });
    expect(data.photo_url).toContain(`/avatars/${tutor.id}/avatar.jpg?v=`);

    await page.goto(`tutor?id=${tutor.id}`);
    await expect(page.locator(photo).first()).toBeVisible();
    await expect(page.locator(`a[href="tel:${PHONE}"]`)).toBeVisible();
    await expect(page.locator(`a[href="mailto:${EMAIL}"]`)).toBeVisible();

    await page.goto('');
    const card = page.locator(`a[href*="tutor?id=${tutor.id}"]`);
    await card.scrollIntoViewIfNeeded();
    await expect(card.locator(photo)).toBeVisible();
  } finally {
    await context.close();
  }
});

test('the menu and tabs show placeholders, not student items, until the role is known', async ({ browser }) => {
  const { tutor } = readState().users;
  const context = await signedInContext(browser, tutor.session);
  try {
    const page = await context.newPage();
    let release;
    const held = new Promise((resolve) => (release = resolve));
    await page.route(restTable('profiles'), async (route) => {
      await held;
      await route.continue();
    });
    // Not search: a tutor landing there is sent on to the dashboard.
    await page.goto('my-bookings');
    const tabs = page.getByRole('tablist', { name: 'ניווט ראשי' });
    await expect(tabs).toHaveAttribute('aria-busy', 'true');
    await expect(tabs.getByRole('tab')).toHaveCount(1);
    await expect(tabs.getByRole('tab', { name: 'פרופיל' })).toBeVisible();
    await page.getByRole('button', { name: 'תפריט' }).click();
    const menu = page.getByRole('dialog', { name: 'תפריט' });
    await expect(menu.getByRole('progressbar', { name: 'טוענים את התפריט' })).toBeVisible();
    await expect(menu.getByText('הצטרפות כמורה')).toHaveCount(0);
    release();
    await expect(menu.getByText('פרופיל המורה שלי')).toBeVisible();
    await expect(menu.getByText('חיפוש מורים')).toBeVisible();
    await expect(menu.getByText('השיעורים שלי')).toBeVisible();
    await expect(menu.getByRole('progressbar')).toHaveCount(0);
    await expect(menu.getByText('הצטרפות כמורה')).toHaveCount(0);
    await expect(menu.getByText('לוח מורה')).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('a failed dashboard load offers a retry and the profile form', async ({ browser }) => {
  const { tutor } = readState().users;
  const context = await signedInContext(browser, tutor.session);
  try {
    const page = await context.newPage();
    await failRequests(page, 'tutors');
    await page.goto('dashboard');
    await expect(page.getByText('לא הצלחנו לטעון את היומן')).toBeVisible();
    await expect(page.getByRole('button', { name: 'לפרופיל המורה' })).toBeVisible();
    await page.unrouteAll();
    await page.getByRole('button', { name: 'נסו שוב' }).click();
    await expect(page.getByText('זמינות ויומן')).toBeVisible();
    await expect(page.getByText('לא הצלחנו לטעון את היומן')).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('numeric fields on availability accept only digits and block invalid saves', async ({ browser }) => {
  const { tutor } = readState().users;
  const context = await signedInContext(browser, tutor.session);
  try {
    const page = await context.newPage();
    await page.goto('availability');
    await expect(page.getByText('הוספת סוג שיעור')).toBeVisible();

    const price = page.getByLabel('מחיר (₪)', { exact: true });
    await price.fill('אבג12ט3');
    await expect(price).toHaveValue('123');

    const buffer = page.getByLabel('הפסקה בין שיעורים (דקות)', { exact: true });
    await buffer.fill('x5y');
    await expect(buffer).toHaveValue('5');

    await page.getByLabel('כמה ימים מראש אפשר להזמין', { exact: true }).fill('');
    await page.getByRole('button', { name: 'שמירת הכללים' }).click();
    await expect(page.getByText('יש להזין מספרים שלמים')).toBeVisible();

    await page.getByLabel('שם', { exact: true }).fill('שיעור בדיקה');
    await price.fill('');
    // Weekly hours, lesson types, then days off each have an "הוספה" button.
    await page.getByRole('button', { name: 'הוספה', exact: true }).nth(1).click();
    await expect(page.getByText('יש להזין מחיר בשקלים, במספר שלם')).toBeVisible();
  } finally {
    await context.close();
  }
});

test('the tutor adds a day off with the date inputs', async ({ browser }) => {
  const { tutor } = readState().users;
  const context = await signedInContext(browser, tutor.session);
  try {
    const page = await context.newPage();
    await page.goto('availability');
    await expect(page.getByText('הוספת ימי חופש')).toBeVisible();
    // Days off is the last section, so its add button is the last one.
    const panel = page.getByRole('button', { name: 'הוספה', exact: true }).last();
    await panel.click();
    await expect(page.getByText('יש להזין תאריך תקין')).toBeVisible();
    const box = await page.getByLabel('מתאריך', { exact: true }).boundingBox();
    expect(box.height).toBeLessThan(80);

    await page.getByLabel('מתאריך', { exact: true }).fill('2030-03-05');
    await page.getByLabel('עד תאריך (לא חובה)').fill('2030-03-04');
    await panel.click();
    await expect(page.getByText('תאריך הסיום לא יכול להיות לפני תאריך ההתחלה')).toBeVisible();

    await page.getByLabel('עד תאריך (לא חובה)').fill('2030-03-07');
    await panel.click();
    await expect(page.getByText('05/03/2030 – 07/03/2030')).toBeVisible();

    const { data, error } = await adminClient().from('time_off').select('first_day, last_day').eq('tutor_id', tutor.id);
    if (error) throw new Error(error.message);
    expect(data).toEqual([{ first_day: '2030-03-05', last_day: '2030-03-07' }]);
  } finally {
    await adminClient().from('time_off').delete().eq('tutor_id', tutor.id);
    await context.close();
  }
});

// A login without a tutor row fills the join form: collapsed subject groups,
// a photo chosen before the first save. Its own throwaway user, so the
// shared student never becomes a tutor.
async function fillJoinForm(page, run) {
  await expect(page.getByRole('heading', { name: 'הצטרפות כמורה' })).toBeVisible();
  const study = page.getByRole('button', { name: 'לימודים', exact: true });
  await expect(study).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('checkbox', { name: 'מתמטיקה' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'כלי נגינה', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await study.click();
  await page.getByRole('checkbox', { name: 'מתמטיקה' }).click();
  await page.getByRole('checkbox', { name: 'בגרויות' }).click();
  await expect(page.getByRole('button', { name: 'לימודים · נבחר 1' })).toHaveAttribute('aria-expanded', 'true');

  await page.getByLabel('שם לתצוגה').fill(`מורה חדש ${run}`);
  await page.getByRole('switch', { name: 'גם אונליין' }).click();
  await page.getByLabel('קישור תשלום PayBox או Bit').fill('https://payboxapp.com/e2e-join');

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'החלפת תמונה' }).click();
  await (await chooser).setFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: await generatedJpeg(page) });
  await expect(page.locator('img[src^="data:image/jpeg"]')).toBeVisible();
}

async function withNewUser(browser, body) {
  const state = readState();
  const admin = adminClient();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE);
  try {
    const context = await signedInContext(browser, await sessionFor(admin, user.email));
    try {
      await body({ page: await context.newPage(), admin, user, run: state.run });
    } finally {
      await context.close();
    }
  } finally {
    await deleteUsers(admin, [user.id]);
  }
}

test('a new tutor picks a photo before the first save and sees the next steps', async ({ browser }) => {
  await withNewUser(browser, async ({ page, admin, user, run }) => {
    await page.goto('become-tutor');
    await fillJoinForm(page, run);
    await page.getByRole('button', { name: 'שליחה לאישור' }).click();

    await expect(page.getByText('נשמר.', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'הצעדים הבאים' })).toBeVisible();
    await expect(page.getByLabel('תמונת פרופיל: הושלם')).toBeVisible();
    await expect(page.getByLabel('סוגי שיעורים ומחירים: חסר')).toBeVisible();
    await expect(page.getByLabel('שעות פעילות שבועיות: חסר')).toBeVisible();
    await expect(page.locator(`img[src*="/avatars/${user.id}/avatar.jpg?v="]`)).toBeVisible();

    const { data, error } = await admin.from('tutors').select('photo_url, status').eq('id', user.id).single();
    if (error) throw new Error(error.message);
    expect(data.status).toBe('pending');
    expect(data.photo_url).toContain(`/avatars/${user.id}/avatar.jpg?v=`);

    await page.getByRole('button', { name: 'להוספת סוגי שיעורים ושעות' }).click();
    await expect(page).toHaveURL(/\/availability/);
  });
});

test('a failed first photo upload keeps the saved profile and the picker', async ({ browser }) => {
  await withNewUser(browser, async ({ page, admin, user, run }) => {
    await page.goto('become-tutor');
    await fillJoinForm(page, run);
    await page.route(`**/storage/v1/object/avatars/${user.id}/avatar.jpg`, (route) => route.abort());
    await page.getByRole('button', { name: 'שליחה לאישור' }).click();

    await expect(page.getByText('הפרופיל נשמר, אבל התמונה לא הועלתה. אפשר לנסות שוב מכאן.')).toBeVisible();
    await expect(page.getByLabel('תמונת פרופיל: חסר')).toBeVisible();
    await expect(page.getByRole('button', { name: 'החלפת תמונה' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'שמירה' })).toBeVisible();

    const { data, error } = await admin.from('tutors').select('photo_url').eq('id', user.id).single();
    if (error) throw new Error(error.message);
    expect(data.photo_url).toBeNull();
    const files = await admin.storage.from('avatars').list(user.id);
    if (files.error) throw new Error(files.error.message);
    expect(files.data).toEqual([]);
  });
});

