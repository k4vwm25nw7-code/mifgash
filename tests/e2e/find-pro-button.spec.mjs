// The shared search CTA: same label and the light-purple secondary button
// on every empty state that links to search. No throwaway users.
import { expect, test } from '@playwright/test';

async function findProChrome(page) {
  const button = page.getByRole('button', { name: 'חיפוש בעלי מקצוע', exact: true });
  await expect(button).toBeVisible();
  return button.evaluate((el) => {
    const box = getComputedStyle(el);
    const label = [...el.querySelectorAll('div')].find((node) => node.textContent === 'חיפוש בעלי מקצוע');
    const text = getComputedStyle(label ?? el);
    return {
      backgroundColor: box.backgroundColor,
      color: text.color,
      borderRadius: box.borderRadius,
      paddingLeft: box.paddingLeft,
      paddingRight: box.paddingRight,
      minHeight: box.minHeight,
    };
  });
}

test('join and not-found search buttons match the light-purple style and open search', async ({ page }) => {
  await page.goto('join');
  await expect(page.getByText('הקישור לא תקין.')).toBeVisible();
  const join = await findProChrome(page);
  // Button secondary: primaryTint #EDE9FE, primary label #6D28D9, radius.md, padding space.xl-4, minHeight 48.
  expect(join).toEqual({
    backgroundColor: 'rgb(237, 233, 254)',
    color: 'rgb(109, 40, 217)',
    borderRadius: '12px',
    paddingLeft: '20px',
    paddingRight: '20px',
    minHeight: '48px',
  });

  await page.goto('no-such-page');
  await expect(page.getByRole('heading', { name: 'הדף לא נמצא', exact: true })).toBeVisible();
  expect(await findProChrome(page)).toEqual(join);

  await page.getByRole('button', { name: 'חיפוש בעלי מקצוע', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ })).toBeVisible();
});
