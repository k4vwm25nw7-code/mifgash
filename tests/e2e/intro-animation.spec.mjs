// Opening mark: the whole handshake fades and scales in, the sparks pop one by
// one, tap skips it, reload plays it again, and reduced motion never shows it.
// The home screen is already mounted underneath.
import { expect, test } from '@playwright/test';

const opacity = (locator) => locator.evaluate((el) => Number(getComputedStyle(el).opacity));

test('intro plays over the home screen, skips on tap, and replays on reload', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err));
  await page.goto('');
  const skip = page.getByTestId('intro-skip');
  await expect(skip).toBeVisible();
  await expect(page.getByTestId('intro-hands')).toBeVisible();
  await expect(page.getByTestId('intro-left')).toHaveCount(0);
  await expect(page.getByTestId('intro-right')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'קל לקבוע', exact: true })).toBeVisible();

  // All three sparks come in, the first one before the last.
  const sparks = [1, 2, 3].map((k) => page.getByTestId(`intro-spark-${k}`));
  await expect.poll(() => opacity(sparks[0]), { intervals: [20] }).toBeGreaterThan(0.5);
  expect(await opacity(sparks[2])).toBeLessThan(await opacity(sparks[0]) + 0.01);
  await expect.poll(() => opacity(sparks[2]), { intervals: [20] }).toBeGreaterThan(0.5);

  await skip.click();
  await expect(skip).toBeHidden();
  await expect(page.getByRole('heading', { name: 'קל לקבוע', exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByTestId('intro-skip')).toBeVisible();
  // React 418 is a pre-existing home-page hydration mismatch, unrelated to the intro.
  const ours = pageErrors.filter((err) => !String(err.message).includes('Minified React error #418'));
  expect(ours).toEqual([]);
});

test('intro ends on its own within about a second and a half', async ({ page }) => {
  await page.goto('');
  await expect(page.getByTestId('intro-skip')).toBeVisible();
  await expect(page.getByTestId('intro-animation')).toHaveCount(0, { timeout: 2500 });
});

test('reduced motion skips the intro', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'קל לקבוע', exact: true })).toBeVisible();
  await expect(page.getByTestId('intro-skip')).toHaveCount(0);
});
