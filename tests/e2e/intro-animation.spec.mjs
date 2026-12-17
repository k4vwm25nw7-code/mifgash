// Opening mark: plays on a cold load, tap skips it, reload plays it again,
// and reduced motion never shows it. The home screen is already mounted underneath.
import { expect, test } from '@playwright/test';

test('intro plays over the home screen, skips on tap, and replays on reload', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err));
  await page.goto('');
  const skip = page.getByTestId('intro-skip');
  await expect(skip).toBeVisible();
  await expect(page.getByTestId('intro-left')).toBeVisible();
  await expect(page.getByTestId('intro-right')).toBeVisible();
  await expect(page.getByTestId('intro-sparks')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'קל לקבוע', exact: true })).toBeVisible();

  // Pre-layout the hand sits at -640. Once JS measures the screen it slides in
  // from the left (still negative, but closer than that placeholder).
  await expect
    .poll(async () =>
      page.getByTestId('intro-left').evaluate((el) => {
        const transform = getComputedStyle(el).transform;
        const matrix3d = /matrix3d\(([^)]+)\)/.exec(transform);
        if (matrix3d) return Number(matrix3d[1].split(',')[12]);
        const matrix = /matrix\(([^)]+)\)/.exec(transform);
        return matrix ? Number(matrix[1].split(',')[4]) : null;
      }),
    )
    .toBeGreaterThan(-400);

  await skip.click();
  await expect(skip).toBeHidden();
  await expect(page.getByRole('heading', { name: 'קל לקבוע', exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByTestId('intro-skip')).toBeVisible();
  // React 418 is a pre-existing home-page hydration mismatch, unrelated to the intro.
  const ours = pageErrors.filter((err) => !String(err.message).includes('Minified React error #418'));
  expect(ours).toEqual([]);
});

test('reduced motion skips the intro', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'קל לקבוע', exact: true })).toBeVisible();
  await expect(page.getByTestId('intro-skip')).toHaveCount(0);
});
