// Opening handshake: the hands slide in from both sides and clasp, the sparks
// pop one by one, tap skips it, reload plays it again, and reduced motion never shows it.
// The home screen is already mounted underneath.
import { expect, test } from '@playwright/test';

const opacity = (locator) => locator.evaluate((el) => Number(getComputedStyle(el).opacity));

test('intro plays over the home screen, skips on tap, and replays on reload', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err));
  await page.goto('');
  const skip = page.getByTestId('intro-skip');
  await expect(skip).toBeVisible();
  await expect(page.getByTestId('intro-left')).toBeVisible();
  await expect(page.getByTestId('intro-right')).toBeVisible();
  await expect(page.getByTestId('home-hero')).toBeVisible();

  // The hands come from opposite sides and meet: the left one moves right, the right one left.
  const leftX = () => page.getByTestId('intro-left').evaluate((el) => el.getBoundingClientRect().x);
  const rightX = () => page.getByTestId('intro-right').evaluate((el) => el.getBoundingClientRect().x);
  // The mark spans the 390 px viewport; in the logo the right hand starts at 217 of 1024.
  const rightHome = (217 / 1024) * 390;
  // Early on the left hand is still well left of its place and the right one right of it.
  await expect.poll(leftX, { intervals: [10] }).toBeLessThan(-100);
  expect(await rightX()).toBeGreaterThan(rightHome + 50);
  // Then both reach their places in the logo.
  await expect.poll(leftX, { intervals: [20] }).toBeGreaterThan(-1);
  await expect.poll(rightX, { intervals: [20] }).toBeLessThan(rightHome + 1);

  // All three sparks come in, the first one before the last.
  const sparks = [1, 2, 3].map((k) => page.getByTestId(`intro-spark-${k}`));
  await expect.poll(() => opacity(sparks[0]), { intervals: [20] }).toBeGreaterThan(0.5);
  expect(await opacity(sparks[2])).toBeLessThan(await opacity(sparks[0]) + 0.01);
  await expect.poll(() => opacity(sparks[2]), { intervals: [20] }).toBeGreaterThan(0.5);

  await skip.click();
  await expect(skip).toBeHidden();
  await expect(page.getByTestId('home-hero')).toBeVisible();

  await page.reload();
  await expect(page.getByTestId('intro-skip')).toBeVisible();
  // React 418 is a pre-existing home-page hydration mismatch, unrelated to the intro.
  const ours = pageErrors.filter((err) => !String(err.message).includes('Minified React error #418'));
  expect(ours).toEqual([]);
});

test('intro ends on its own within about two seconds', async ({ page }) => {
  await page.goto('');
  await expect(page.getByTestId('intro-skip')).toBeVisible();
  await expect(page.getByTestId('intro-animation')).toHaveCount(0, { timeout: 3000 });
});

test('reduced motion skips the intro', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('');
  await expect(page.getByTestId('home-hero')).toBeVisible();
  await expect(page.getByTestId('intro-skip')).toHaveCount(0);
});
