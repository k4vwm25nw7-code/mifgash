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
  shieldTestTutor,
  signedInContext,
} from './lib.mjs';

const ALL_WEEK = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start_min: 6 * 60, end_min: 24 * 60 }));

function assertOk(result, what) {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
}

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
    const upload = page.getByRole('button', { name: /^(בחירת|החלפת) תמונה$/ });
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

test('the profile rows and tabs show placeholders, not student items, until the role is known', async ({ browser }) => {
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
    await page.goto('profile');
    const tabs = page.getByRole('tablist', { name: 'ניווט ראשי' });
    await expect(tabs).toHaveAttribute('aria-busy', 'true');
    await expect(tabs.getByRole('tab')).toHaveCount(1);
    await expect(tabs.getByRole('tab', { name: 'פרופיל' })).toBeVisible();
    const rows = page.getByRole('progressbar', { name: 'טוענים את התפריט' });
    await expect(rows).toBeVisible();
    await expect(page.getByText('הצטרפות כבעלי מקצוע')).toHaveCount(0);
    release();
    await expect(page.getByText('הפרופיל המקצועי שלי')).toBeVisible();
    await expect(page.getByRole('link', { name: 'חיפוש בעלי מקצוע', exact: true })).toBeVisible();
    await expect(page.getByText('השיעורים שלי')).toBeVisible();
    await expect(rows).toHaveCount(0);
    await expect(page.getByText('הצטרפות כבעלי מקצוע')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'תפריט' })).toHaveCount(0);
  } finally {
    await context.close();
  }
});


test('back on the pro profile returns to the previous screen, never to search', async ({ browser }) => {
  const { tutor } = readState().users;
  const context = await signedInContext(browser, tutor.session);
  try {
    const page = await context.newPage();
    await page.goto('profile');
    await page.getByText('הפרופיל המקצועי שלי').click();
    await expect(page).toHaveURL(/\/become-tutor$/);
    await page.getByRole('button', { name: 'חזרה', exact: true }).click();
    await expect(page).toHaveURL(/\/profile$/);

    // Opened directly, with no history: the profile tab, not the search home.
    await page.goto('become-tutor');
    await expect(page.getByRole('button', { name: 'שמירה', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'חזרה', exact: true }).click();
    await expect(page).toHaveURL(/\/profile$/);
  } finally {
    await context.close();
  }
});

test('a failed dashboard load offers a retry', async ({ browser }) => {
  const { tutor } = readState().users;
  const context = await signedInContext(browser, tutor.session);
  try {
    const page = await context.newPage();
    await failRequests(page, 'tutors');
    await page.goto('dashboard');
    await expect(page.getByText('לא הצלחנו לטעון את היומן')).toBeVisible();
    await expect(page.getByRole('button', { name: 'לפרופיל בעל המקצוע' })).toHaveCount(0);
    await page.unrouteAll();
    await page.getByRole('button', { name: 'נסו שוב' }).click();
    await expect(page.getByText('הסיכום השבועי')).toBeVisible();
    await expect(page.getByText('הקבועים שלי')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'הקישור לפרופיל שלי' })).toHaveCount(0);
    // A set-up tutor reaches availability from its tab only.
    await expect(page.getByText(/^עוד לא הגדרת/)).toHaveCount(0);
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
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('availability');
    // At 375px the collapsed booking rules summary shows in full, not clipped.
    const rulesSummary = page.getByText(/ימים מראש · ביטול עד/);
    await expect(rulesSummary).toBeVisible();
    const clipped = await rulesSummary.evaluate((el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1);
    expect(clipped).toBe(false);
    // Sections start collapsed once the tutor has hours and lesson types.
    const types = page.getByRole('button', { name: /^סוגי שיעורים ומחירים, / });
    await expect(types).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText('הוספת סוג שיעור')).toHaveCount(0);
    await types.click();
    await expect(types).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('הוספת סוג שיעור')).toBeVisible();
    await page.getByRole('button', { name: /^כללי הזמנה, / }).click();

    const price = page.getByLabel('מחיר (₪)', { exact: true });
    await price.fill('אבג12ט3');
    await expect(price).toHaveValue('123');

    const buffer = page.getByLabel('הפסקה בין שיעורים (דקות)', { exact: true });
    await buffer.fill('x5y');
    await expect(buffer).toHaveValue('5');

    await page.getByLabel('כמה ימים קדימה היומן פתוח להזמנה, כולל היום', { exact: true }).fill('');
    await page.getByRole('button', { name: 'שמירת הכללים' }).click();
    await expect(page.getByText('יש להזין מספרים שלמים')).toBeVisible();

    await page.getByLabel('שם', { exact: true }).fill('שיעור בדיקה');
    await price.fill('');
    // Only lesson types is open, so its "הוספה" is the only one.
    await page.getByRole('button', { name: 'הוספה', exact: true }).click();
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
    const daysOff = page.getByRole('button', { name: 'ימי חופש, אין ימי חופש' });
    await daysOff.click();
    await expect(page.getByText('הוספת ימי חופש')).toBeVisible();
    // Only days off is open, so its add button is the only one.
    const panel = page.getByRole('button', { name: 'הוספה', exact: true });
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
    await expect(page.getByRole('button', { name: 'ימי חופש, 3 ימי חופש' })).toHaveAttribute('aria-expanded', 'true');

    const { data, error } = await adminClient().from('time_off').select('first_day, last_day').eq('tutor_id', tutor.id);
    if (error) throw new Error(error.message);
    expect(data).toEqual([{ first_day: '2030-03-05', last_day: '2030-03-07' }]);
  } finally {
    await adminClient().from('time_off').delete().eq('tutor_id', tutor.id);
    await context.close();
  }
});

// A login without a tutor row joins through the four-step wizard, the same
// path from every entry. Its own throwaway user, so the shared student never
// becomes a tutor.
async function joinThroughWizard(page, run, { photo = false } = {}) {
  await expect(page).toHaveURL(/\/become-pro$/);
  await page.getByRole('checkbox', { name: 'לימודים', exact: true }).click();
  await page.getByRole('checkbox', { name: 'מתמטיקה' }).click();
  await page.getByRole('checkbox', { name: 'בגרויות' }).click();
  await page.getByRole('button', { name: 'הבא' }).click();
  // Without in-person lessons the switch says "אונליין", not "גם אונליין".
  await page.getByRole('switch', { name: 'אונליין', exact: true }).click();
  await page.getByRole('button', { name: 'הבא' }).click();
  await page.getByRole('button', { name: 'הבא' }).click();
  await page.getByLabel('שם לתצוגה').fill(`מורה חדש ${run}`);
  await page.getByLabel('מייל').fill('e2e-join@example.com');
  if (photo) {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'בחירת תמונה' }).click();
    await (await chooser).setFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: await generatedJpeg(page) });
    await expect(page.locator('img[src^="data:image/jpeg"]').first()).toBeVisible();
  }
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

test('a login without a profile is sent to the wizard, which saves the photo with the profile', async ({ browser }) => {
  await withNewUser(browser, async ({ page, admin, user, run }) => {
    await page.goto('become-tutor');
    await joinThroughWizard(page, run, { photo: true });
    await page.getByRole('button', { name: 'שליחה לאישור' }).click();
    await expect(page.getByText('הפרופיל נשלח לאישור.', { exact: false })).toBeVisible();
    // The QR code sits above "סיום", which no longer floats over it.
    const qr = await page.getByRole('img', { name: /^קוד QR לקישור / }).boundingBox();
    const done = await page.getByRole('button', { name: 'סיום', exact: true }).boundingBox();
    expect(qr.y + qr.height).toBeLessThanOrEqual(done.y);

    const { data, error } = await admin.from('tutors').select('photo_url, status').eq('id', user.id).single();
    if (error) throw new Error(error.message);
    expect(data.status).toBe('pending');
    expect(data.photo_url).toContain(`/avatars/${user.id}/avatar.jpg?v=`);

    // Services and hours came from the template, so the dashboard asks for nothing more.
    // The share card lives on the profile, with the pending-status hint.
    await page.getByRole('button', { name: 'סיום', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(/^עוד לא הגדרת/)).toHaveCount(0);
    await page.goto('profile');
    await expect(page.getByRole('heading', { name: 'הקישור לפרופיל שלי' })).toBeVisible();
    await expect(page.getByText('הקישור יעבוד אחרי שהפרופיל יאושר.')).toBeVisible();
    await expect(page.getByText('תלמידים שמקבלים את הקישור יכולים לקבוע שיעור איתך')).toHaveCount(0);
  });
});

test('Bit-only payment and empty payment both work for students', async ({ browser }) => {
  test.setTimeout(150_000);
  await withNewUser(browser, async ({ page, admin, user, run }) => {
    const phone = '050-2222222';
    // A fresh profile with no payment details, as the wizard leaves it.
    assertOk(
      await admin.from('tutors').insert({
        id: user.id,
        display_name: `מורה תשלום ${run}`,
        subjects: ['מתמטיקה'],
        levels: ['בגרויות'],
        online: true,
        in_person: false,
        email: `test-bit-${run}@example.com`,
      }),
      'tutor row',
    );
    await shieldTestTutor(admin, user.id);
    await page.goto('become-tutor');
    await page.getByRole('checkbox', { name: 'Bit', exact: true }).click();
    await page.getByLabel('מספר נייד לקבלת תשלום').fill(phone);
    await page.getByRole('button', { name: 'שמירה' }).click();
    await expect(page.getByText('נשמר.', { exact: true })).toBeVisible();

    const lt = await admin.from('lesson_types').insert({ tutor_id: user.id, name: 'שיעור', minutes: 60, price_ils: 100 }).select('id').single();
    assertOk(lt, 'lesson type');
    assertOk(await admin.from('availability_rules').insert(ALL_WEEK.map((r) => ({ tutor_id: user.id, ...r }))), 'hours');
    assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', user.id), 'approve');

    const student = await createUser(admin, readState(), process.env.E2E_STATE_FILE);
    try {
      const profileRow = await admin.from('family_members').select('student_profile_id, family_id').eq('user_id', student.id).single();
      assertOk(profileRow, 'family member');
      let profileId = profileRow.data.student_profile_id;
      if (!profileId) {
        const prof = await admin
          .from('student_profiles')
          .select('id')
          .eq('family_id', profileRow.data.family_id)
          .order('created_at')
          .limit(1)
          .single();
        assertOk(prof, 'profile');
        profileId = prof.data.id;
      }
      const startsAt = new Date(Date.now() + 48 * 3_600_000).toISOString();
      const endsAt = new Date(Date.parse(startsAt) + 60 * 60_000).toISOString();
      assertOk(
        await admin.from('bookings').insert({
          tutor_id: user.id,
          booked_by: student.id,
          student_profile_id: profileId,
          lesson_type_id: lt.data.id,
          starts_at: startsAt,
          ends_at: endsAt,
          blocked: `[${startsAt},${endsAt})`,
          note: '',
          status: 'confirmed',
        }),
        'booking',
      );

      const studentCtx = await signedInContext(browser, await sessionFor(admin, student.email));
      try {
        const studentPage = await studentCtx.newPage();
        await studentPage.goto('my-bookings');
        await studentPage.getByRole('button', { name: /מאושר/ }).first().click();
        await expect(studentPage.getByText(/^Bit למספר \u{2066}?050-2222222\u{2069}?$/u)).toBeVisible();
        await expect(studentPage.getByText('PayBox', { exact: true })).toHaveCount(0);
        await expect(studentPage.getByText('אפשר לשלם גם במזומן')).toHaveCount(0);
      } finally {
        await studentCtx.close();
      }

      const tutorCtx = await signedInContext(browser, await sessionFor(admin, user.email));
      try {
        const tutorPage = await tutorCtx.newPage();
        await tutorPage.goto('become-tutor');
        await tutorPage.getByRole('checkbox', { name: /Bit$/ }).click();
        await tutorPage.getByRole('button', { name: 'שמירה' }).click();
        await expect(tutorPage.getByText('נשמר.', { exact: true })).toBeVisible();
      } finally {
        await tutorCtx.close();
      }

      const studentCtx2 = await signedInContext(browser, await sessionFor(admin, student.email));
      try {
        const studentPage2 = await studentCtx2.newPage();
        await studentPage2.goto('my-bookings');
        await studentPage2.getByRole('button', { name: /מאושר/ }).first().click();
        await expect(studentPage2.getByText('הוספה ליומן')).toHaveCount(0);
        await expect(studentPage2.getByText('תשלום', { exact: true })).toHaveCount(0);
      } finally {
        await studentCtx2.close();
      }
    } finally {
      await deleteUsers(admin, [student.id]);
    }
  });
});

test('a failed photo upload in the wizard still sends the profile, without a photo', async ({ browser }) => {
  await withNewUser(browser, async ({ page, admin, user, run }) => {
    await page.goto('become-pro');
    await joinThroughWizard(page, run, { photo: true });
    await page.route(`**/storage/v1/object/avatars/${user.id}/avatar.jpg`, (route) => route.abort());
    await page.getByRole('button', { name: 'שליחה לאישור' }).click();

    await expect(page.getByText('התמונה לא הועלתה. אפשר להוסיף אותה מעריכת הפרופיל.')).toBeVisible();

    const { data, error } = await admin.from('tutors').select('photo_url, status').eq('id', user.id).single();
    if (error) throw new Error(error.message);
    expect(data).toEqual({ photo_url: null, status: 'pending' });
    const files = await admin.storage.from('avatars').list(user.id);
    if (files.error) throw new Error(files.error.message);
    expect(files.data).toEqual([]);

    // The profile editor offers a first photo, not a replacement.
    await page.goto('become-tutor');
    await expect(page.getByRole('button', { name: 'בחירת תמונה' })).toBeVisible();
  });
});
