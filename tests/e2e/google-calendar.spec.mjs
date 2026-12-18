// The profile Google Calendar card. Uses test-gcal680 so a parallel suite's
// cleanup does not delete the user. No demo tutors are touched. The OAuth
// redirect is not followed: the secrets are not in this environment.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, deleteUsers, readState, sessionFor, signedInContext, signInAsWithBackoff } from './lib.mjs';

function assertOk(result, what) {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
}

// Right edge of the glyphs, so horizontal padding on the element is visible.
function textRight(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect().right;
}

async function withPro(browser, run) {
  const admin = adminClient();
  const state = readState();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, 'gcal680');
  try {
    const { client } = await signInAsWithBackoff(admin, user.email);
    assertOk(
      await client.from('tutors').insert({
        id: user.id,
        display_name: 'בדיקת יומן',
        bio: 'פרופיל אוטומטי של בדיקת חיבור היומן.',
        subjects: ['מתמטיקה'],
        levels: ['בגרויות'],
        regions: ['מרכז'],
        online: true,
        in_person: false,
        email: 'e2e-gcal680@example.com',
      }),
      'tutor',
    );
    assertOk(await admin.from('tutors').update({ is_test: true }).eq('id', user.id), 'hide');
    assertOk(
      await admin
        .from('admin_tutor_notice_emails')
        .update({ claimed_at: new Date().toISOString(), sent_at: new Date().toISOString() })
        .eq('tutor_id', user.id),
      'seal admin notice',
    );
    const session = await sessionFor(admin, user.email);
    const context = await signedInContext(browser, session);
    try {
      await run(await context.newPage());
    } finally {
      await context.close();
    }
  } finally {
    await deleteUsers(admin, [user.id]);
  }
}

test('a pro sees the Google Calendar card and the return banner', async ({ browser }) => {
  await withPro(browser, async (page) => {
    await page.goto('profile');
    await expect(page.getByRole('heading', { name: 'יומן גוגל' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'חיבור ליומן גוגל' })).toBeVisible();
    await page.goto('profile?gcal=connected');
    const connected = page.getByRole('alert').filter({ hasText: 'היומן חובר. כל שיעור שתאשר יתווסף אליו.' });
    await expect(connected).toBeVisible();
    const title = page.getByRole('heading', { name: 'יומן גוגל' });
    const [titleRight, bannerRight] = await Promise.all([
      title.evaluate(textRight),
      connected.evaluate(textRight),
    ]);
    expect(Math.abs(titleRight - bannerRight)).toBeLessThan(1);
    await page.goto('profile?gcal=error');
    const failed = page.getByRole('alert').filter({ hasText: 'לא הצלחנו לחבר את היומן' });
    await expect(failed).toBeVisible();
    const errorRight = await failed.evaluate(textRight);
    const errorTitleRight = await page.getByRole('heading', { name: 'יומן גוגל' }).evaluate(textRight);
    expect(Math.abs(errorTitleRight - errorRight)).toBeLessThan(1);
    await page.goto('profile?gcal=unconfigured');
    await expect(page.getByRole('alert').filter({ hasText: 'חיבור היומן עדיין לא הוגדר' })).toBeVisible();
  });
});

test('a student sees the Google Calendar card and the student return banner', async ({ browser }) => {
  const { student } = readState().users;
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    await page.goto('profile');
    await expect(page.getByRole('heading', { name: 'יומן גוגל' })).toBeVisible();
    await page.goto('profile?gcal=connected');
    await expect(page.getByRole('alert').filter({ hasText: 'היומן חובר. כל שיעור שיאושר יתווסף אליו אוטומטית.' })).toBeVisible();
    await expect(page.getByText('שיעור שתאשר')).toHaveCount(0);
    await page.goto('profile?gcal=unconfigured');
    await expect(page.getByRole('alert').filter({ hasText: 'חיבור היומן עדיין לא הוגדר' })).toBeVisible();
  } finally {
    await context.close();
  }
});
