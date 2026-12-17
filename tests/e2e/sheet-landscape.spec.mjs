// A phone in landscape: the filter sheet must leave its content most of the
// short height, with the footer's results button fully on screen. Read only.
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 844, height: 390 } });

test('a. in landscape the filter sheet content gets most of the height and the footer stays visible', async ({
  page,
}) => {
  await page.goto('');
  await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ }).click();
  const sheet = page.getByRole('dialog', { name: 'סינון' });
  await expect(sheet).toBeVisible();
  const show = sheet.getByText(/^הצגת (\d+ בעלי מקצוע|בעל מקצוע אחד)$/);
  await expect(show).toBeVisible();

  // Polled: the sheet may still be sliding in.
  await expect
    .poll(async () => {
      const box = await sheet.boundingBox();
      return Math.round(box.y + box.height);
    }, { message: 'sheet bottom at the viewport bottom' })
    .toBeLessThanOrEqual(390);

  const scrollHeight = await sheet.evaluate((dialog) => {
    const scroller = [...dialog.querySelectorAll('div')].find((el) =>
      ['auto', 'scroll'].includes(getComputedStyle(el).overflowY),
    );
    return scroller.getBoundingClientRect().height;
  });
  // The portrait chrome leaves about 200px here; compact chrome about 250px.
  expect(scrollHeight, 'scrollable content height').toBeGreaterThanOrEqual(230);

  const button = await show.boundingBox();
  expect(button.y).toBeGreaterThanOrEqual(0);
  expect(button.y + button.height).toBeLessThanOrEqual(390);
});
