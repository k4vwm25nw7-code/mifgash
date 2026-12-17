// The bottom tab bar: role-aware tabs, RTL order, URLs, and the stack screens
// that open above it. Uses the run's throwaway users (deleted in teardown);
// demo tutors are only read.
import { expect, test } from '@playwright/test';

import { shortTutorId } from '../../src/lib/domain.ts';

import { readState, restTable, signedInContext } from './lib.mjs';

const tabBar = (page) => page.getByRole('tablist', { name: 'ניווט ראשי' });
const tab = (page, name) => tabBar(page).getByRole('tab', { name, exact: true });
// The tabs' accessible names in DOM order (their text also holds the icon glyphs).
async function expectTabs(page, names) {
  await expect(tabBar(page)).toHaveAttribute('aria-busy', 'false');
  await expect
    .poll(() => tabBar(page).getByRole('tab').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label'))))
    .toEqual(names);
}
// The static HTML shows the signed-out tabs; wait until the role is known.
const roleLoaded = (page) => page.waitForResponse((response) => restTable('profiles')(new URL(response.url())));

async function expectSelected(page, name) {
  await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true');
  await expect(tabBar(page).locator('[aria-selected="true"]')).toHaveCount(1);
}

test('a student switches tabs from right to left', async ({ browser }) => {
  const { student } = readState().users;
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    const loaded = roleLoaded(page);
    await page.goto('');
    await loaded;
    await expectTabs(page, ['חיפוש', 'מועדפים', 'השיעורים שלי', 'פרופיל']);
    await expectSelected(page, 'חיפוש');
    const first = await tabBar(page).getByRole('tab').first().boundingBox();
    const last = await tabBar(page).getByRole('tab').last().boundingBox();
    expect(first.x).toBeGreaterThan(last.x);

    await tab(page, 'מועדפים').click();
    await expect(page).toHaveURL(/\/favorites$/);
    await expectSelected(page, 'מועדפים');
    await expect(page.getByRole('heading', { name: 'מועדפים' })).toBeVisible();

    await tab(page, 'השיעורים שלי').click();
    await expect(page).toHaveURL(/\/my-bookings$/);
    await expectSelected(page, 'השיעורים שלי');
    await expect(page.getByRole('heading', { name: 'השיעורים שלי' })).toBeVisible();

    await tab(page, 'פרופיל').click();
    await expect(page).toHaveURL(/\/profile$/);
    await expectSelected(page, 'פרופיל');
    await expect(page.getByText(student.email)).toBeVisible();
    await expect(page.getByRole('link', { name: 'מלמדים או מאמנים? הצטרפות כבעלי מקצוע' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'התנתקות' })).toBeVisible();

    await tab(page, 'חיפוש').click();
    await expect(page).toHaveURL(/\/$/);
    await expectSelected(page, 'חיפוש');
  } finally {
    await context.close();
  }
});

test('screens above the tabs hide the bar, and back returns to the tab', async ({ browser }) => {
  const { users } = readState();
  const context = await signedInContext(browser, users.student.session);
  try {
    const page = await context.newPage();
    await page.goto('');
    await expect(tabBar(page)).toBeVisible();
    const card = page.locator(`a[href*="tutor?id=${users.tutor.id}"]`);
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await expect(page).toHaveURL(/\/tutor\?id=/);
    await expect(tabBar(page)).toBeHidden();
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expectSelected(page, 'חיפוש');

    await tab(page, 'פרופיל').click();
    await page.getByRole('link', { name: 'מלמדים או מאמנים? הצטרפות כבעלי מקצוע' }).click();
    await expect(page).toHaveURL(/\/become-tutor$/);
    await expect(tabBar(page)).toBeHidden();
    await page.goBack();
    await expect(page).toHaveURL(/\/profile$/);
    await expectSelected(page, 'פרופיל');

    await page.goto(`t?id=${shortTutorId(users.tutor.id)}`);
    await expect(page).toHaveURL(new RegExp(`/tutor\\?id=${users.tutor.id}$`));
    await expect(page.getByRole('button', { name: 'הזמנת שיעור' })).toBeVisible();
    await expect(tabBar(page)).toBeHidden();

    await page.goto('book');
    await expect(page.getByRole('heading').first()).toBeVisible();
    await expect(tabBar(page)).toBeHidden();
  } finally {
    await context.close();
  }
});

test('a tutor gets the tutor tabs and lands on the dashboard', async ({ browser }) => {
  const { tutor } = readState().users;
  const context = await signedInContext(browser, tutor.session);
  try {
    const page = await context.newPage();
    await page.goto('');
    await expect(page).toHaveURL(/\/dashboard$/);
    await expectTabs(page, ['לוח ניהול', 'זמינות', 'פרופיל']);
    await expect(tab(page, 'חיפוש')).toHaveCount(0);
    await expectSelected(page, 'לוח ניהול');

    await tab(page, 'זמינות').click();
    await expect(page).toHaveURL(/\/availability$/);
    await expectSelected(page, 'זמינות');

    // Search stays reachable from the profile tab, without being sent back. Earlier
    // tabs stay mounted but inert, which Playwright's role queries ignore.
    await tab(page, 'פרופיל').click();
    await page.getByRole('link', { name: 'חיפוש בעלי מקצוע', exact: true }).and(page.locator(':not([inert] *)')).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText(/נמצאו \d+ בעלי מקצוע/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'הצטרפות כבעל מקצוע' })).toHaveCount(0);
    await expect(page).toHaveURL(/\/$/);
    await expect(tabBar(page).locator('[aria-selected="true"]')).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('signed out, the profile tab is the sign-in form', async ({ page }) => {
  await page.goto('');
  await expectTabs(page, ['חיפוש', 'מועדפים', 'השיעורים שלי', 'פרופיל']);
  await tab(page, 'מועדפים').click();
  await expect(page).toHaveURL(/\/favorites$/);
  await expect(page.getByText('כדי לראות את המועדפים שלך יש להתחבר.')).toBeVisible();
  await tab(page, 'פרופיל').click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByLabel('נייד')).toBeVisible();
  await expect(page.getByText('נשלח קוד התחברות ב-SMS לנייד. אין צורך בסיסמה.')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'שליחת קוד התחברות' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'התנתקות' })).toHaveCount(0);

  // The join entry asks to sign in and then returns to the join form.
  await page.getByRole('link', { name: 'מלמדים או מאמנים? הצטרפות כבעלי מקצוע' }).click();
  await expect(page).toHaveURL(/\/become-tutor$/);
  await page.getByRole('button', { name: 'להתחברות' }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fbecome-tutor$/);
});
