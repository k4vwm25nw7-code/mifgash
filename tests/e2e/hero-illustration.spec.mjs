// Home hero: the handshake sits between equal insets on phone widths, stays
// clear of the search pill, and fades out of the collapsed bar.
import { expect, test } from '@playwright/test';

const WIDTHS = [375, 393, 430];

function overlaps(a, b) {
  return a.x < b.x + b.width - 1 && a.x + a.width > b.x + 1 && a.y < b.y + b.height - 1 && a.y + a.height > b.y + 1;
}

for (const width of WIDTHS) {
  test.describe(`hero illustration at ${width}`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('margins match the title and the art stays off the search pill', async ({ page }) => {
      await page.goto('');
      await page.evaluate(() => document.fonts.ready);
      const heading = page.getByRole('heading', { name: 'קל לקבוע', exact: true });
      const art = page.getByTestId('hero-illustration');
      const pill = page.getByRole('button', { name: /^חיפוש מורים:/ });
      await expect(heading).toBeVisible();
      await expect(art).toBeVisible();
      await expect(pill).toBeVisible();

      await expect(async () => {
        const title = await heading.boundingBox();
        const image = await art.boundingBox();
        const search = await pill.boundingBox();
        expect(title).toBeTruthy();
        expect(image).toBeTruthy();
        expect(search).toBeTruthy();

        const right = width - (title.x + title.width);
        const left = image.x;
        const gap = title.x - (image.x + image.width);
        expect(left).toBeGreaterThan(8);
        expect(right).toBeGreaterThan(8);
        expect(Math.abs(left - right)).toBeLessThan(4);
        expect(Math.abs(gap - right)).toBeLessThan(4);
        expect(image.x + image.width).toBeLessThan(title.x);
        expect(image.y).toBeGreaterThanOrEqual(60);
        expect(image.x + image.width).toBeLessThanOrEqual(width);
        expect(Math.abs(title.y + title.height / 2 - (image.y + image.height / 2))).toBeLessThan(3);
        expect(search.y).toBeGreaterThanOrEqual(image.y + image.height + 8);
        expect(overlaps(image, search)).toBe(false);
      }).toPass();

      // Wait until the list has loaded. A results render resets the scroller,
      // which would undo a collapse that happened during the skeleton.
      await expect(page.getByText(/^נמצאו \d+ מורים$/)).toBeVisible();
      await art.evaluate((node) => {
        let n = node.parentElement;
        while (n) {
          if (getComputedStyle(n).overflowY === 'auto' && n.scrollHeight > n.clientHeight + 40) {
            n.scrollTop = 400;
            return;
          }
          n = n.parentElement;
        }
        throw new Error('no scroller');
      });
      const compact = page.getByRole('button', { name: 'חיפוש וסינון', exact: true });
      await expect(compact).toBeVisible();
      const opacity = await art.evaluate((node) => {
        let n = node;
        let value = 1;
        while (n) {
          const next = Number.parseFloat(getComputedStyle(n).opacity);
          if (!Number.isNaN(next)) value *= next;
          n = n.parentElement;
        }
        return value;
      });
      expect(opacity).toBeLessThan(0.05);
    });
  });
}
