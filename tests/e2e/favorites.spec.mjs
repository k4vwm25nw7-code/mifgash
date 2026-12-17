// Student favorites: heart on search, the מועדפים tab, rollback on failure,
// and signed-out prompts. Uses a dedicated throwaway student (deleted below).
import { expect, test } from '@playwright/test';

import { adminClient, createUser, deleteUsers, failRequests, readState, sessionFor, signedInContext } from './lib.mjs';

const tab = (page, name) => page.getByRole('tablist', { name: 'ניווט ראשי' }).getByRole('tab', { name, exact: true });
const heartOnCard = (card, label = 'שמירה במועדפים') =>
  card.locator('xpath=..').getByRole('button', { name: label, exact: true });
const roleLoaded = (page) => page.waitForResponse((r) => r.url().includes('/rest/v1/profiles'));
// A failed ids load leaves the button enabled and the next press only retries
// the GET, so a click before a successful load never POSTs.
const favoritesLoaded = (page) =>
  page.waitForResponse(
    (r) => r.url().includes('/rest/v1/favorites') && r.request().method() === 'GET' && r.ok(),
  );

test.describe.configure({ mode: 'serial' });

let admin;
let stateFile;
let student;
let tutorName;
let tutorId;

test.beforeAll(async () => {
  admin = adminClient();
  stateFile = process.env.E2E_STATE_FILE;
  student = await createUser(admin, readState(), stateFile, 'e2e410');
  student.session = await sessionFor(admin, student.email);
  const runState = readState();
  tutorId = runState.users.tutor.id;
  tutorName = runState.tutorName;
});

test.afterAll(async () => {
  await deleteUsers(admin, [student.id]);
});

test('hearts a tutor, lists them in מועדפים, unhearts to empty', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    const loaded = roleLoaded(page);
    await page.goto('');
    await loaded;
    await expect(page.getByText(/^נמצאו \d+ בעלי מקצוע$/)).toBeVisible();
    const card = page.locator(`a[href*="tutor?id=${tutorId}"]`).first();
    await card.scrollIntoViewIfNeeded();
    await heartOnCard(card).click();
    await expect(heartOnCard(card, 'הסרה ממועדפים')).toBeVisible();

    await tab(page, 'מועדפים').click();
    await expect(page).toHaveURL(/\/favorites$/);
    await expect(page.getByText(tutorName)).toBeVisible();

    // The search tab stays mounted but inert, so its heart must not match.
    await page.getByRole('button', { name: 'הסרה ממועדפים', exact: true }).and(page.locator(':not([inert] *)')).click();
    await expect(page.getByText('עוד לא שמרת בעלי מקצוע.')).toBeVisible();
    await page.getByRole('button', { name: 'ביטול', exact: true }).click();
    await expect(page.getByRole('link', { name: tutorName }).and(page.locator(':not([inert] *)'))).toBeVisible();
    await page.getByRole('button', { name: 'הסרה ממועדפים', exact: true }).and(page.locator(':not([inert] *)')).click();
    await expect(page.getByText('עוד לא שמרת בעלי מקצוע.')).toBeVisible();
    const findPro = page.getByRole('button', { name: 'חיפוש בעלי מקצוע', exact: true }).and(page.locator(':not([inert] *)'));
    await expect(findPro).toBeVisible();
    await expect(findPro).toHaveCSS('background-color', 'rgb(237, 233, 254)');
    await expect(findPro).toHaveCSS('border-radius', '12px');
    await expect(findPro).toHaveCSS('padding-left', '20px');
    await expect(findPro).toHaveCSS('padding-right', '20px');
    await expect(findPro).toHaveCSS('min-height', '48px');
    await expect(findPro.locator('div', { hasText: /^חיפוש בעלי מקצוע$/ })).toHaveCSS('color', 'rgb(109, 40, 217)');

    await tab(page, 'השיעורים שלי').click();
    await expect(page.getByText('אין שיעורים קרובים.')).toBeVisible();
    const lessons = page.getByRole('button', { name: 'חיפוש בעלי מקצוע', exact: true }).and(page.locator(':not([inert] *)'));
    await expect(lessons).toHaveCSS('background-color', 'rgb(237, 233, 254)');
    await expect(lessons.locator('div', { hasText: /^חיפוש בעלי מקצוע$/ })).toHaveCSS('color', 'rgb(109, 40, 217)');
    await page.getByRole('radio', { name: 'עברו', exact: true }).and(page.locator(':not([inert] *)')).click();
    await expect(page.getByText('אין עדיין שיעורים קודמים.')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'חיפוש בעלי מקצוע', exact: true }).and(page.locator(':not([inert] *)')),
    ).toHaveCSS('background-color', 'rgb(237, 233, 254)');
  } finally {
    await context.close();
  }
});

test('tutor profile bottom favorites button syncs with header and מועדפים', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    const ids = favoritesLoaded(page);
    const loaded = roleLoaded(page);
    await page.goto(`tutor?id=${tutorId}`);
    await loaded;
    await ids;
    await expect(page.getByRole('heading', { name: tutorName })).toBeVisible();

    const profileFav = page.getByTestId('tutor-favorite-button').getByRole('button');
    await expect(profileFav).toHaveAttribute('aria-label', 'שמירה במועדפים');
    await profileFav.scrollIntoViewIfNeeded();
    // A press while the saved ids are still loading is ignored (busy), so wait for them.
    await expect(profileFav).not.toHaveAttribute('aria-disabled', 'true');
    // The full reload below reads favorites from the server, so wait for the save to land.
    const saved = page.waitForResponse(
      (r) => r.url().includes('/rest/v1/favorites') && r.request().method() === 'POST' && r.ok(),
    );
    await profileFav.click();
    await saved;
    await expect(profileFav).toHaveAttribute('aria-pressed', 'true');
    await expect(profileFav).toHaveAttribute('aria-label', 'הסרה ממועדפים');

    await expect(page.getByRole('button', { name: 'הסרה ממועדפים', exact: true })).toHaveCount(2);
    const headerFav = page.getByRole('button', { name: 'הסרה ממועדפים', exact: true }).nth(1);
    await expect(headerFav).toHaveAttribute('aria-pressed', 'true');

    await page.goto('favorites');
    await expect(page).toHaveURL(/\/favorites$/);
    await expect(page.getByText(tutorName)).toBeVisible();

    const idsAgain = favoritesLoaded(page);
    const loadedAgain = roleLoaded(page);
    await page.goto(`tutor?id=${tutorId}`);
    await loadedAgain;
    await idsAgain;
    const remove = page.getByTestId('tutor-favorite-button').getByRole('button');
    await expect(remove).toHaveAttribute('aria-label', 'הסרה ממועדפים');
    await remove.scrollIntoViewIfNeeded();
    await expect(remove).not.toHaveAttribute('aria-disabled', 'true');
    const removed = page.waitForResponse(
      (r) => r.url().includes('/rest/v1/favorites') && r.request().method() === 'DELETE' && r.ok(),
    );
    await remove.click();
    await removed;
    await expect(remove).toHaveAttribute('aria-pressed', 'false');

    await page.goto('favorites');
    await expect(page.getByText('עוד לא שמרת בעלי מקצוע.')).toBeVisible();
  } finally {
    await context.close();
  }
});

test('signed-out tutor profile favorites button opens the profile tab', async ({ page }) => {
  await page.goto(`tutor?id=${tutorId}`);
  const profileFav = page.getByTestId('tutor-favorite-button').getByRole('button', {
    name: 'שמירה במועדפים',
    exact: true,
  });
  await profileFav.scrollIntoViewIfNeeded();
  await profileFav.click();
  await expect(page).toHaveURL(new RegExp(`/login\\?next=.*${tutorId}`));
  await expect(page.getByRole('button', { name: 'שליחת קוד התחברות' })).toBeVisible();
});

test('card tap still opens the tutor profile', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    await page.goto('');
    await roleLoaded(page);
    const card = page.locator(`a[href*="tutor?id=${tutorId}"]`).first();
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await expect(page).toHaveURL(new RegExp(`/tutor\\?id=${tutorId}`));
    await expect(page.getByRole('heading', { name: tutorName })).toBeVisible();
  } finally {
    await context.close();
  }
});

test('signed-out מועדפים tab shows the sign-in prompt', async ({ page }) => {
  await page.goto('favorites');
  await expect(page.getByText('כדי לראות את המועדפים שלך יש להתחבר.')).toBeVisible();
});

test('signed-out heart tap opens the profile tab', async ({ page }) => {
  await page.goto('');
  await expect(page.getByText(/^נמצאו \d+ בעלי מקצוע$/)).toBeVisible();
  const card = page.locator(`a[href*="tutor?id=${tutorId}"]`).first();
  await card.scrollIntoViewIfNeeded();
  await heartOnCard(card).click();
  await expect(page).toHaveURL(new RegExp(`/login\\?next=.*${tutorId}`));
  await expect(page.getByRole('button', { name: 'שליחת קוד התחברות' })).toBeVisible();
});

test('a failed favorites load shows an error and retry works', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    await page.goto('');
    await roleLoaded(page);
    await failRequests(page, 'favorites');
    await tab(page, 'מועדפים').click();
    await expect(page.getByText('לא הצלחנו לטעון את המועדפים')).toBeVisible();
    await page.unrouteAll();
    await page.getByRole('button', { name: 'נסו שוב', exact: true }).click();
    await expect(page.getByText('עוד לא שמרת בעלי מקצוע.')).toBeVisible();
  } finally {
    await context.close();
  }
});

test('a failed insert rolls back the heart', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    await page.goto('');
    await roleLoaded(page);
    const card = page.locator(`a[href*="tutor?id=${tutorId}"]`).first();
    await card.scrollIntoViewIfNeeded();
    await failRequests(page, 'favorites');
    const save = heartOnCard(card);
    await save.click();
    await expect(page.getByText('העדכון נכשל, נסו שוב')).toBeVisible();
    await expect(save).toHaveAttribute('aria-pressed', 'false');
    await page.unrouteAll();
  } finally {
    await context.close();
  }
});