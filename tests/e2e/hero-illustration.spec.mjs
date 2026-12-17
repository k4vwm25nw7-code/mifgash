// Home wordmark: the owner mark, centered, scaling with the viewport, on the
// original hero color, as a rounded card with a shadow. It fades out as the
// search pill collapses into the bar.
import { expect, test } from '@playwright/test';

const WIDTHS = [375, 430, 1280];
// homeHero.ts: owner JPG 1500×844, width clamp(220px, 78vw, 360px).
const ASPECT = 1500 / 844;
const MIN_W = 220;
const MAX_W = 360;
const RATIO = 0.78;
const BAR = 60;
const PAD = 16;
const GAP = 12;
const PILL = 60;
const BELOW = 40;
const OVERLAP = 24;
const LABEL = 'Leenk – FIND. SYNC. IMPROVE';

function expectedWidth(viewport) {
  return Math.min(MAX_W, Math.max(MIN_W, viewport * RATIO));
}

for (const width of WIDTHS) {
  test.describe(`home wordmark at ${width}`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('the mark is centered on the plate and collapses with the pill', async ({ page }) => {
      await page.goto('');
      await expect(page.getByRole('heading', { name: 'קל לקבוע', exact: true })).toHaveCount(0);
      await expect(page.getByTestId('hero-illustration')).toHaveCount(0);
      const mark = page.getByTestId('home-wordmark');
      await expect(page.getByRole('img', { name: LABEL })).toHaveCount(1);
      const pill = page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ });
      const sort = page.getByRole('button', { name: 'מיון', exact: true });
      const hero = page.getByTestId('home-hero');
      const stage = page.getByTestId('home-hero-stage');
      const sheet = page.getByTestId('home-sheet');
      await expect(mark).toBeVisible();
      await expect(pill).toBeVisible();
      await expect(sort).toBeVisible();
      await expect(page.getByRole('button', { name: 'חיפוש וסינון', exact: true })).toHaveCount(0);

      await expect(async () => {
        const heroBox = await hero.boundingBox();
        const sheetBox = await sheet.boundingBox();
        const markBox = await mark.boundingBox();
        const pillBox = await pill.boundingBox();
        const sortBox = await sort.boundingBox();
        expect(heroBox).toBeTruthy();
        expect(sheetBox).toBeTruthy();
        expect(markBox).toBeTruthy();
        expect(pillBox).toBeTruthy();
        expect(sortBox).toBeTruthy();

        const plate = await stage.evaluate((node) => {
          const style = getComputedStyle(node);
          return { color: style.backgroundColor, image: style.backgroundImage };
        });
        expect(plate.color).toBe('rgb(30, 26, 107)');
        const card = await mark.evaluate((node) => {
          const style = getComputedStyle(node);
          return { radius: style.borderTopLeftRadius, shadow: style.boxShadow };
        });
        expect(card.radius).toBe('16px');
        expect(card.shadow).not.toBe('none');

        const natural = await mark.locator('img').evaluate((node) => ({
          w: node.naturalWidth,
          h: node.naturalHeight,
        }));
        expect(natural).toEqual({ w: 1500, h: 844 });

        const want = expectedWidth(width);
        expect(markBox.width).toBeGreaterThan(want - 3);
        expect(markBox.width).toBeLessThan(want + 3);
        expect(markBox.height).toBeGreaterThan(markBox.width / ASPECT - 3);
        expect(markBox.height).toBeLessThan(markBox.width / ASPECT + 3);
        expect(Math.abs(markBox.x + markBox.width / 2 - (heroBox.x + heroBox.width / 2))).toBeLessThan(2);
        expect(markBox.x).toBeGreaterThan(8);
        expect(markBox.x + markBox.width).toBeLessThan(width - 8);

        expect(markBox.y - heroBox.y).toBeGreaterThan(BAR + PAD - 4);
        expect(markBox.y - heroBox.y).toBeLessThan(BAR + PAD + 4);
        expect(pillBox.y - (markBox.y + markBox.height)).toBeGreaterThan(GAP - 4);
        expect(pillBox.y - (markBox.y + markBox.height)).toBeLessThan(GAP + 4);
        expect(pillBox.height).toBeGreaterThan(PILL - 2);
        expect(pillBox.height).toBeLessThan(PILL + 4);
        const lip = sheetBox.y - (pillBox.y + pillBox.height);
        expect(lip).toBeGreaterThan(BELOW - OVERLAP - 4);
        expect(lip).toBeLessThan(BELOW - OVERLAP + 4);
        expect(heroBox.y + heroBox.height - sheetBox.y).toBeGreaterThan(OVERLAP - 4);
        expect(heroBox.y + heroBox.height - sheetBox.y).toBeLessThan(OVERLAP + 4);
        expect(Math.abs(pillBox.y - sortBox.y)).toBeLessThan(4);
        if (width > 700) expect(pillBox.x).toBeGreaterThan((width - 640) / 2);
      }).toPass();

      await expect(page.getByText(/^נמצאו \d+ בעלי מקצוע$/)).toBeVisible();
      await pill.evaluate((node) => {
        let n = node.parentElement;
        while (n) {
          if (getComputedStyle(n).overflowY === 'auto' && n.scrollHeight > n.clientHeight + 40) {
            n.scrollTop = 420;
            return;
          }
          n = n.parentElement;
        }
        throw new Error('no scroller');
      });
      const compact = page.getByRole('button', { name: 'חיפוש וסינון', exact: true });
      await expect(compact).toBeVisible();
      const faded = await page.getByTestId('home-wordmark').evaluate((node) => {
        let n = node;
        let opacity = 1;
        while (n) {
          const next = Number.parseFloat(getComputedStyle(n).opacity);
          if (!Number.isNaN(next)) opacity *= next;
          n = n.parentElement;
        }
        return opacity;
      });
      expect(faded).toBeLessThan(0.05);
    });
  });
}
