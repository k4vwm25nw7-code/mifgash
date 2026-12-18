// Unread in-app notices (the fallback when WhatsApp was not sent and there is
// no deliverable email) show on the signed-in profile only. The login is
// test-e2e999-* so a parallel suite does not delete it. This spec deletes it.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, deleteUsers, readState, sessionFor, signedInContext } from './lib.mjs';

const TITLE = 'הבקשה לשיעור לא אושרה';
const OTHER_TITLE = 'השיעור אושר';
const READ_TITLE = 'הודעה שכבר נקראה';
const BODY = [
  'שלום,',
  '',
  'הבקשה לשיעור עם דנה עבור יובל לא אושרה.',
  'השיעור "מתמטיקה" ביום שלישי, 15 בדצמבר בשעה 17:30',
  '',
  'אפשר לנסות לקבוע שיעור במועד אחר.',
  '',
  'לצפייה בשיעורים: https://mifgash-il.pages.dev/my-bookings',
  '',
  'Comen',
].join('\n');
const LINE = 'הבקשה לשיעור לא אושרה · מתמטיקה · יום שלישי, 15 בדצמבר · 17:30';
const OTHER_BODY = [
  'שלום,',
  '',
  'השיעור עם דנה עבור יובל אושר.',
  'השיעור "אנגלית" ביום רביעי, 16 בדצמבר בשעה 18:00',
  '',
  'לצפייה בשיעורים: https://mifgash-il.pages.dev/my-bookings',
  '',
  'Comen',
].join('\n');
const OTHER_LINE = 'השיעור אושר · אנגלית · יום רביעי, 16 בדצמבר · 18:00';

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
    const other = await admin
      .from('in_app_notices')
      .insert({ user_id: user.id, kind: 'confirmed', title: OTHER_TITLE, body: OTHER_BODY })
      .select('id')
      .single();
    if (other.error) throw new Error(other.error.message);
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
    await expect(page.getByRole('heading', { name: 'הודעות' })).toHaveCount(0);
    const declined = page.getByText(LINE, { exact: true });
    const approved = page.getByText(OTHER_LINE, { exact: true });
    await expect(declined).toBeVisible();
    await expect(approved).toBeVisible();
    await expect(page.getByText('שלום,', { exact: true })).toHaveCount(0);
    await expect(page.getByText('לצפייה בשיעורים')).toHaveCount(0);
    await expect(page.getByText('אפשר לנסות לקבוע שיעור במועד אחר.')).toHaveCount(0);
    await expect(page.getByText('עם דנה')).toHaveCount(0);
    await expect(page.getByText(READ_TITLE)).toHaveCount(0);
    const noticeBox = await declined.boundingBox();
    const otherBox = await approved.boundingBox();
    const account = await page.getByText('התחברת עם').boundingBox();
    expect(noticeBox?.y ?? 0).toBeLessThan(account?.y ?? 0);
    expect(otherBox?.y ?? 0).toBeLessThan(account?.y ?? 0);
    const dismiss = page.getByRole('button', { name: `הבנתי: ${TITLE}` });
    const otherDismiss = page.getByRole('button', { name: `הבנתי: ${OTHER_TITLE}` });
    const dismissBox = await dismiss.boundingBox();
    const otherDismissBox = await otherDismiss.boundingBox();
    const upper = (dismissBox?.y ?? 0) <= (otherDismissBox?.y ?? 0) ? dismissBox : otherDismissBox;
    const lower = upper === dismissBox ? otherDismissBox : dismissBox;
    const gap = (lower?.y ?? 0) - ((upper?.y ?? 0) + (upper?.height ?? 0));
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(24);
    expect(dismissBox?.y ?? 0).toBeLessThan((noticeBox?.y ?? 0) + (noticeBox?.height ?? 0));
    expect((dismissBox?.y ?? 0) + (dismissBox?.height ?? 0)).toBeGreaterThan(noticeBox?.y ?? 0);

    await page.goto('become-pro');
    await expect(page.getByRole('heading', { name: 'הצטרפות בעלי מקצוע' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'הודעות' })).toHaveCount(0);
    await expect(page.getByText(LINE, { exact: true })).toHaveCount(0);

    await page.goto('my-bookings');
    await expect(page.getByRole('heading', { name: 'השיעורים שלי' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'הודעות' })).toHaveCount(0);
    await expect(page.getByText(LINE, { exact: true })).toHaveCount(0);

    await page.goto('profile');
    await page.getByRole('button', { name: `הבנתי: ${TITLE}` }).click();
    await expect(page.getByText(LINE, { exact: true })).toHaveCount(0);
    await expect(page.getByText(OTHER_LINE, { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'הודעות' })).toHaveCount(0);

    const stored = await admin.from('in_app_notices').select('read_at').eq('id', unread.data.id).single();
    if (stored.error) throw new Error(stored.error.message);
    expect(stored.data.read_at).toBeTruthy();
  } finally {
    await contextHolder.current?.close();
    await deleteUsers(admin, [user.id]);
  }
});
