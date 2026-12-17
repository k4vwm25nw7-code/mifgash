// The weekly digest toggle and the in-app summary. Uses test-w640 so a parallel
// suite's cleanup does not delete the user. No demo tutors are touched.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, deleteUsers, readState, sessionFor, signedInContext, signInAsWithBackoff } from './lib.mjs';

function assertOk(result, what) {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
}

// A signed-in pro (hidden test profile) for one test; deleted afterwards.
async function withPro(browser, run) {
  const admin = adminClient();
  const state = readState();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, 'w640');
  try {
    const { client } = await signInAsWithBackoff(admin, user.email);
    assertOk(
      await client.from('tutors').insert({
        id: user.id,
        display_name: 'בדיקת סיכום',
        bio: 'פרופיל אוטומטי של בדיקת הסיכום השבועי.',
        subjects: ['מתמטיקה'],
        levels: ['בגרויות'],
        regions: ['מרכז'],
        online: true,
        in_person: false,
        email: 'e2e-tutor@example.com',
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
      await run({ admin, user, page: await context.newPage() });
    } finally {
      await context.close();
    }
  } finally {
    await deleteUsers(admin, [user.id]);
  }
}

test('a pro can turn the weekly digest on and off', async ({ browser }) => {
  await withPro(browser, async ({ admin, user, page }) => {
    await page.goto('profile');
    const toggle = page.getByRole('switch', { name: 'סיכום שבועי', exact: true });
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    const on = await admin.from('tutors').select('weekly_digest_opt_in').eq('id', user.id).single();
    assertOk(on, 'read on');
    expect(on.data.weekly_digest_opt_in).toBe(true);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    const off = await admin.from('tutors').select('weekly_digest_opt_in').eq('id', user.id).single();
    assertOk(off, 'read off');
    expect(off.data.weekly_digest_opt_in).toBe(false);
  });
});

test('every pro can open the in-app weekly summary from the dashboard', async ({ browser }) => {
  await withPro(browser, async ({ page }) => {
    await page.goto('dashboard');
    await page.getByRole('link', { name: /^הסיכום השבועי\. 7 הימים הקרובים: / }).click();
    await expect(page).toHaveURL(/\/weekly-summary$/);
    await expect(page.getByRole('heading', { name: 'השבוע שעבר' })).toBeVisible();
    await expect(page.getByText('צפי הכנסה:')).toBeVisible();
    await expect(page.getByRole('heading', { name: /^היום, יום / })).toBeVisible();
    await expect(page.getByText('אין שעות פעילות ביום הזה')).toHaveCount(7);
    await expect(page.getByRole('button', { name: 'להגדרה בפרופיל' })).toBeVisible();
  });
});

test('a student does not see the weekly digest toggle', async ({ browser }) => {
  const { student } = readState().users;
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    await page.goto('profile');
    await expect(page.getByRole('switch', { name: 'קבלת עדכונים בווטסאפ' })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'סיכום שבועי', exact: true })).toHaveCount(0);
    await page.goto('weekly-summary');
    await expect(page.getByText('הסיכום השבועי זמין לבעלי מקצוע.')).toBeVisible();
  } finally {
    await context.close();
  }
});
