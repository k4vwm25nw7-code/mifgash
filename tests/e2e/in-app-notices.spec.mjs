// Unread in-app notices (the fallback when WhatsApp was not sent and there is
// no deliverable email) show on the signed-in profile only. The login is
// test-e2e999-* so a parallel suite does not delete it. This spec deletes it.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, deleteUsers, readState, sessionFor, signedInContext } from './lib.mjs';

const TITLE = 'הבקשה לשיעור לא אושרה';
const READ_TITLE = 'הודעה שכבר נקראה';
const BODY = 'אין מייל ואין וואטסאפ, אז ההודעה נשמרת כאן.';

test('signed out, the profile and the join wizard have no notice block', async ({ page }) => {
  await page.goto('profile');
  await expect(page.getByLabel('נייד')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'הודעות' })).toHaveCount(0);

  await page.goto('become-pro');
  await expect(page.getByRole('heading', { name: 'הודעות' })).toHaveCount(0);
});

test('an unread notice is on the profile, not other screens, and הבנתי dismisses it', async ({ browser }) => {
  const state = readState();
  const admin = adminClient();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, 'e2e999');
  const contextHolder = { current: null };
  try {
    const unread = await admin
      .from('in_app_notices')
      .insert({ user_id: user.id, kind: 'declined', title: TITLE, body: BODY })
      .select('id')
      .single();
    if (unread.error) throw new Error(unread.error.message);
    const read = await admin
      .from('in_app_notices')
      .insert({
        user_id: user.id,
        kind: 'declined',
        title: READ_TITLE,
        body: 'שורה שכבר סומנה.',
        read_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    if (read.error) throw new Error(read.error.message);

    const session = await sessionFor(admin, user.email);
    const context = await signedInContext(browser, session);
    contextHolder.current = context;
    const page = await context.newPage();
    await page.goto('profile');
    await expect(page.getByRole('heading', { name: 'הודעות' })).toBeVisible();
    await expect(page.getByText(TITLE)).toBeVisible();
    await expect(page.getByText(BODY)).toBeVisible();
    await expect(page.getByText(READ_TITLE)).toHaveCount(0);
    const notice = await page.getByRole('heading', { name: 'הודעות' }).boundingBox();
    const account = await page.getByText('התחברת עם').boundingBox();
    expect(notice?.y ?? 0).toBeLessThan(account?.y ?? 0);

    await page.goto('become-pro');
    await expect(page.getByRole('heading', { name: 'הצטרפות בעלי מקצוע' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'הודעות' })).toHaveCount(0);
    await expect(page.getByText(TITLE)).toHaveCount(0);

    await page.goto('my-bookings');
    await expect(page.getByRole('heading', { name: 'השיעורים שלי' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'הודעות' })).toHaveCount(0);
    await expect(page.getByText(TITLE)).toHaveCount(0);

    await page.goto('profile');
    await page.getByRole('button', { name: `הבנתי: ${TITLE}` }).click();
    await expect(page.getByText(TITLE)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'הודעות' })).toHaveCount(0);

    const stored = await admin.from('in_app_notices').select('read_at').eq('id', unread.data.id).single();
    if (stored.error) throw new Error(stored.error.message);
    expect(stored.data.read_at).toBeTruthy();
  } finally {
    await contextHolder.current?.close();
    await deleteUsers(admin, [user.id]);
  }
});
