// Typing in a sheet's search input must keep the focus (and so the iOS
// keyboard) and the sheet must sit above the keyboard. Runs as an iPhone in
// WebKit. iOS Safari shrinks only the visual viewport when the keyboard opens,
// so the keyboard is simulated by shrinking visualViewport.height and firing
// its resize event. Demo data is only read; the tutor case uses a throwaway user.
import { devices, expect, test } from '@playwright/test';

import { adminClient, createUser, deleteUsers, readState, sessionFor, signedInContext } from './lib.mjs';
import { DEVICE } from './device.ts';

const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15'];
const PHONE = { ...iphone, locale: DEVICE.locale, timezoneId: DEVICE.timezoneId, ignoreHTTPSErrors: true };
test.use({ ...PHONE, browserName: 'webkit', launchOptions: {} });

const KEYBOARD = 336;
const SEARCH = 'חיפוש יישוב';

async function simulateKeyboard(page) {
  await page.evaluate((px) => {
    const vv = window.visualViewport;
    Object.defineProperty(vv, 'height', { configurable: true, get: () => window.innerHeight - px });
    vv.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
  }, KEYBOARD);
}

const activeLabel = (page) =>
  page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName);

// Opens the keyboard on the focused input, types the word one letter at a time and, after every
// letter, checks that the same input still has focus with all the text typed so far, and that
// the sheet keeps its top and height while the result list shrinks.
async function typeKeepingFocus(page, picker, word) {
  const input = picker.getByLabel(SEARCH);
  await input.focus();
  await simulateKeyboard(page);
  const keyboardTop = await page.evaluate(() => window.visualViewport.height);
  // Wait until the opening animation has brought the sheet down onto the keyboard.
  await expect
    .poll(async () => {
      const box = await picker.boundingBox();
      return Math.round(box.y + box.height);
    }, { message: 'sheet settled above the keyboard' })
    .toBe(Math.round(keyboardTop));
  const before = await picker.boundingBox();
  let typed = '';
  for (const char of word) {
    await page.keyboard.type(char);
    typed += char;
    await expect(input).toHaveValue(typed);
    expect(await activeLabel(page), 'focus after "' + typed + '"').toBe(SEARCH);
    const box = await picker.boundingBox();
    expect(Math.round(box.y), 'sheet top after "' + typed + '"').toBe(Math.round(before.y));
    expect(Math.round(box.height), 'sheet height after "' + typed + '"').toBe(Math.round(before.height));
  }
  // The sheet still sits above the keyboard, not under it.
  await expect
    .poll(async () => {
      const box = await picker.boundingBox();
      return box.y + box.height;
    }, { message: 'sheet bottom above the keyboard' })
    .toBeLessThanOrEqual(keyboardTop + 1);
  const inputBox = await input.boundingBox();
  expect(inputBox.y).toBeGreaterThanOrEqual(0);
  expect(inputBox.y + inputBox.height).toBeLessThanOrEqual(keyboardTop);
}

test('a. the student locality search keeps focus while typing, and the filter sheet stays open', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  const filter = page.getByRole('dialog', { name: 'סינון' });
  await expect(filter).toBeVisible();
  await filter.getByRole('button', { name: 'בחירת יישוב', exact: true }).click();
  const picker = page.getByRole('dialog', { name: 'היישוב שלי' });
  await expect(picker).toBeVisible();

  // "בית שמש" narrows the long list down to one row.
  await typeKeepingFocus(page, picker, 'בית שמש');
  await expect(filter).toBeVisible();
  await expect(filter).toHaveCSS('opacity', '1');
  await expect(picker.getByRole('button', { name: 'בית שמש', exact: true })).toBeVisible();

  await picker.getByRole('button', { name: 'בית שמש', exact: true }).click();
  await expect(picker).toBeHidden();
  await expect(filter).toBeVisible();
  await expect(filter.getByRole('button', { name: 'היישוב שלי: בית שמש. החלפה', exact: true })).toBeVisible();
});

test('b. the tutor base-locality search keeps focus while typing', async ({ browser }) => {
  const state = readState();
  const admin = adminClient();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE);
  try {
    for (const [table, row] of [
      [
        'tutors',
        {
          id: user.id,
          display_name: `מורה מקלדת ${state.run}`,
          bio: 'פרופיל אוטומטי של בדיקות קצה.',
          subjects: ['מתמטיקה'],
          levels: ['בגרויות'],
          regions: [],
          online: true,
          in_person: true,
          email: 'e2e-tutor-contact@example.com',
        },
      ],
      ['tutor_private', { tutor_id: user.id, payment_url: 'https://payboxapp.com/e2e-keyboard' }],
    ]) {
      const { error } = await admin.from(table).insert(row);
      if (error) throw new Error(`${table}: ${error.message}`);
    }
    const context = await signedInContext(browser, await sessionFor(admin, user.email), PHONE);
    try {
      const page = await context.newPage();
      await page.goto('become-tutor');
      await expect(page.getByLabel('שם לתצוגה')).toHaveValue(/מורה מקלדת/);
      await page.getByRole('button', { name: 'בחירת יישוב בסיס' }).click();
      const picker = page.getByRole('dialog', { name: 'יישוב הבסיס' });
      await expect(picker).toBeVisible();
      await typeKeepingFocus(page, picker, 'בית');
    } finally {
      await context.close();
    }
  } finally {
    await deleteUsers(admin, [user.id]);
  }
});
