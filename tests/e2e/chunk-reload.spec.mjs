// Stale JS after deploy: a missing lazy route chunk must not leave a blank screen.
// Simulates the first fetch of a route chunk 404ing, then expects a one-time reload
// and the target screen to render. No users and no writes.
import { expect, test } from '@playwright/test';

const LOGIN_CHUNK = /\/_expo\/static\/js\/web\/login-[a-f0-9]+\.js$/;
const CHUNK_RELOAD_KEY = 'mifgash.chunk-reload';

test.describe.configure({ mode: 'serial' });

async function pageWasReloaded(page) {
  return page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    return nav ? nav.type === 'reload' : performance.navigation?.type === 1;
  });
}

function countDocumentLoads(page) {
  let loads = 0;
  const onLoad = () => {
    loads += 1;
  };
  page.on('load', onLoad);
  return {
    get: () => loads,
    stop: () => page.off('load', onLoad),
  };
}

test('missing login chunk reloads once then shows the page', async ({ page }) => {
  let blockNextLoginChunk = true;
  await page.route(LOGIN_CHUNK, (route) => {
    if (blockNextLoginChunk) {
      blockNextLoginChunk = false;
      return route.fulfill({ status: 404, body: 'not found', contentType: 'text/plain' });
    }
    return route.continue();
  });

  await page.goto('favorites', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'מועדפים', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'להתחברות', exact: true }).click();
  await expect.poll(() => pageWasReloaded(page), { timeout: 15_000 }).toBe(true);

  await expect(page).toHaveURL(/\/mifgash\/login$/);
  await expect(page.getByRole('heading', { name: 'התחברות', exact: true })).toBeVisible();
});

test('persistent missing login chunk reloads once then refresh recovers', async ({ page }) => {
  let blockLoginChunk = true;
  await page.route(LOGIN_CHUNK, (route) => {
    if (blockLoginChunk) {
      return route.fulfill({ status: 404, body: 'not found', contentType: 'text/plain' });
    }
    return route.continue();
  });

  const loads = countDocumentLoads(page);
  await page.goto('favorites', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'מועדפים', exact: true })).toBeVisible();

  const loadsBeforeLogin = loads.get();
  await page.getByRole('button', { name: 'להתחברות', exact: true }).click();

  await expect.poll(() => pageWasReloaded(page), { timeout: 15_000 }).toBe(true);
  await expect(page.getByText(/לא הצלחנו לטעון/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('chunk-load-failed')).toBeVisible();
  await expect(page.getByRole('button', { name: 'רענון', exact: true })).toBeVisible();

  expect(loads.get()).toBe(loadsBeforeLogin + 1);

  blockLoginChunk = false;
  await page.getByRole('button', { name: 'רענון', exact: true }).click();
  await expect(page).toHaveURL(/\/mifgash\/login$/);
  await expect(page.getByRole('heading', { name: 'התחברות', exact: true })).toBeVisible({
    timeout: 15_000,
  });

  loads.stop();
});

test('guard key cleared after successful load', async ({ browser }) => {
  const context = await browser.newContext();
  await context.addInitScript((key) => {
    if (sessionStorage.getItem('mifgash.landed')) return;
    sessionStorage.setItem(key, '1');
  }, CHUNK_RELOAD_KEY);
  const page = await context.newPage();

  await page.goto('favorites', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'מועדפים', exact: true })).toBeVisible();

  await page.waitForTimeout(11_000);
  const guard = await page.evaluate((key) => sessionStorage.getItem(key), CHUNK_RELOAD_KEY);
  expect(guard).toBeNull();

  await context.close();
});