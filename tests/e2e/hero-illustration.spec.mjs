// Home hero: the headline stays one line, the handshake sits between equal
// insets on phone widths (no taller than ~1.4 lines), stays clear of the
// search pill, and scales out of the collapsed bar.
import { expect, test } from '@playwright/test';

const WIDTHS = [375, 393, 430];
const ASPECT = 960 / 724;
const ART_LINE_RATIO = 1.4;
// motion.ts — the row scales toward this as the hero collapses.
const COLLAPSED_TITLE_SCALE = 0.62;

function overlaps(a, b) {
  return a.x < b.x + b.width - 1 && a.x + a.width > b.x + 1 && a.y < b.y + b.height - 1 && a.y + a.height > b.y + 1;
}

function scaleOf(transform) {
  if (!transform || transform === 'none') return 1;
  const matrix3d = transform.match(/matrix3d\(([^)]+)\)/);
  if (matrix3d) return Number(matrix3d[1].split(',')[0]);
  const match = transform.match(/matrix\(([^)]+)\)/);
  if (!match) return 1;
  return Number(match[1].split(',')[0]);
}

for (const width of WIDTHS) {
  test.describe(`hero illustration at ${width}`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('margins match the title and the art stays off the search pill', async ({ page }) => {
      await page.goto('');
      await page.evaluate(() => document.fonts.ready);
      const heading = page.getByRole('heading', { name: 'קל לקבוע', exact: true });
      const art = page.getByTestId('hero-illustration');
      const pill = page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ });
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

        const type = await heading.evaluate((el) => {
          const cs = getComputedStyle(el);
          return {
            fontSize: Number.parseFloat(cs.fontSize),
            lineHeight: Number.parseFloat(cs.lineHeight),
            overflow: el.scrollWidth - el.getBoundingClientRect().width,
          };
        });
        expect(type.fontSize).toBeGreaterThanOrEqual(52);
        expect(type.fontSize).toBeLessThanOrEqual(60);
        // One line, fully inside the viewport: a wrap would roughly double the line.
        expect(title.height).toBeLessThan(type.lineHeight * 1.5);
        expect(title.height).toBeGreaterThan(type.lineHeight * 0.8);
        expect(type.overflow).toBeLessThan(1);
        expect(title.x).toBeGreaterThanOrEqual(0);
        expect(title.x + title.width).toBeLessThanOrEqual(width + 1);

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
        expect(image.height).toBeLessThanOrEqual(title.height * ART_LINE_RATIO + 1);
        expect(image.height).toBeGreaterThan(title.height * 0.8);
        expect(Math.abs(image.width / image.height - ASPECT)).toBeLessThan(0.05);
        expect(search.y).toBeGreaterThanOrEqual(image.y + image.height + 8);
        expect(overlaps(image, search)).toBe(false);

        const resting = await heading.evaluate((node) => getComputedStyle(node.parentElement).transform);
        expect(scaleOf(resting)).toBeGreaterThan(0.98);
      }).toPass();

      // Wait until the list has loaded. A results render resets the scroller,
      // which would undo a collapse that happened during the skeleton.
      await expect(page.getByText(/^נמצאו \d+ בעלי מקצוע$/)).toBeVisible();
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
      const faded = await heading.evaluate((node) => {
        const row = node.parentElement;
        let n = node;
        let opacity = 1;
        while (n) {
          const next = Number.parseFloat(getComputedStyle(n).opacity);
          if (!Number.isNaN(next)) opacity *= next;
          n = n.parentElement;
        }
        return { opacity, transform: getComputedStyle(row).transform };
      });
      expect(faded.opacity).toBeLessThan(0.05);
      const scale = scaleOf(faded.transform);
      expect(scale).toBeGreaterThan(COLLAPSED_TITLE_SCALE - 0.04);
      expect(scale).toBeLessThan(COLLAPSED_TITLE_SCALE + 0.04);
    });
  });
}
