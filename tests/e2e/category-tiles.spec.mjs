// Visual check of the category row in the search sheet: every tile has the same
// icon box at the same height, and the captions start on one line, whatever the
// glyph's shape or the length of the hint under it. Signed out, writes nothing.
import { expect, test } from '@playwright/test';

const CATEGORIES = ['לימודים', 'מוזיקה', 'ספורט'];

test('category tiles share one icon box and one caption line', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: /^חיפוש / }).first().click();
  const sheet = page.getByRole('dialog', { name: 'סינון' });
  await expect(sheet).toBeVisible();

  const measure = () =>
    Promise.all(
      CATEGORIES.map(async (name) => {
        const tile = sheet.getByRole('radio', { name, exact: true });
        const [icon, caption, box] = await Promise.all([
          tile.getByTestId('domain-icon').boundingBox(),
          tile.getByText(name, { exact: true }).boundingBox(),
          tile.boundingBox(),
        ]);
        return { name, icon, caption, box };
      }),
    );
  // The sheet slides in; measure once two reads in a row agree.
  let rows = await measure();
  await expect
    .poll(async () => {
      const before = JSON.stringify(rows);
      rows = await measure();
      return JSON.stringify(rows) === before;
    })
    .toBe(true);

  const [first, ...rest] = rows;
  for (const row of rest) {
    const where = `${row.name} vs ${first.name}`;
    expect(row.icon.width, `icon width ${where}`).toBeCloseTo(first.icon.width, 0);
    expect(row.icon.height, `icon height ${where}`).toBeCloseTo(first.icon.height, 0);
    expect(row.icon.y, `icon top ${where}`).toBeCloseTo(first.icon.y, 0);
    expect(row.caption.y, `caption top ${where}`).toBeCloseTo(first.caption.y, 0);
    expect(row.caption.height, `caption height ${where}`).toBeCloseTo(first.caption.height, 0);
    expect(row.box.height, `tile height ${where}`).toBeCloseTo(first.box.height, 0);
  }
  // The icon sits at the tile's start (right in RTL), on the caption's edge.
  for (const row of rows) {
    const iconEnd = row.icon.x + row.icon.width;
    const captionEnd = row.caption.x + row.caption.width;
    expect(Math.abs(iconEnd - captionEnd), `icon and caption share the start edge (${row.name})`).toBeLessThan(2);
  }
});
