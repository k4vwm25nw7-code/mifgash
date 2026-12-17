// A pro whose login also has the admin flag (profiles.is_admin, migration 0075)
// sees the admin page and keeps its pro tabs and dashboard. Uses test-adm310 so
// a parallel suite's cleanup does not delete the user. No demo tutors are touched.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, deleteUsers, readState, sessionFor, signedInContext, signInAsWithBackoff } from './lib.mjs';

function assertOk(result, what) {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
}

test('a pro with the admin flag sees the admin page and its own dashboard', async ({ browser }) => {
  const admin = adminClient();
  const state = readState();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, 'adm310');
  try {
    const { client } = await signInAsWithBackoff(admin, user.email);
    assertOk(
      await client.from('tutors').insert({
        id: user.id,
        display_name: 'בדיקת מנהל',
        bio: 'פרופיל אוטומטי של בדיקת הרשאת מנהל.',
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

    // The client cannot grant itself the flag.
    const self = await client.from('profiles').update({ is_admin: true }).eq('id', user.id);
    expect(self.error?.code).toBe('42501');

    const before = await signedInContext(browser, await sessionFor(admin, user.email));
    try {
      const page = await before.newPage();
      await page.goto('admin');
      await expect(page.getByText('אין לך הרשאה לעמוד זה.', { exact: true })).toBeVisible();
    } finally {
      await before.close();
    }

    assertOk(await admin.from('profiles').update({ is_admin: true }).eq('id', user.id), 'flag');
    const context = await signedInContext(browser, await sessionFor(admin, user.email));
    try {
      const page = await context.newPage();
      await page.goto('dashboard');
      await expect(page.getByRole('tab', { name: 'לוח ניהול', exact: true })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'זמינות', exact: true })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'חיפוש', exact: true })).toHaveCount(0);
      await expect(page.getByText('עדיין אין לך פרופיל מקצועי.', { exact: true })).toHaveCount(0);

      await page.goto('profile');
      await expect(page.getByText('הפרופיל המקצועי שלי', { exact: true })).toBeVisible();
      await page.getByText('ניהול', { exact: true }).click();
      await expect(page).toHaveURL(/\/admin$/);
      await expect(page.getByRole('heading', { name: /מורים ממתינים לאישור/ })).toBeVisible();
      await expect(page.getByText('אין לך הרשאה לעמוד זה.', { exact: true })).toHaveCount(0);

      const row = await admin.from('profiles').select('role, is_admin').eq('id', user.id).single();
      assertOk(row, 'read profile');
      expect(row.data).toEqual({ role: 'tutor', is_admin: true });
    } finally {
      await context.close();
    }
  } finally {
    await deleteUsers(admin, [user.id]);
  }
});
