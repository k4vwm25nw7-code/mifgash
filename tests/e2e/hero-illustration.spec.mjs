// Compact home header: no headline and no handshake. The search pill sits in a
// short brand band (a small gap under the bar, a short lip above the sheet)
// on phone and wide web widths, and fades into the compact bar buttons.
import { expect, test } from '@playwright/test';

const WIDTHS = [375, 430, 1280];
// homeHero.ts with space.lg (16), a 60px bar and pill, and radius.xl (24) overlap.
const BAR = 60;
const PAD = 16;
const PILL = 60;
const BELOW = 40;
const OVERLAP = 24;
const HERO = BAR + PAD + PILL + BELOW;
const COLLAPSE = PAD + PILL;

for (const width of WIDTHS) {
  test.describe(`compact home header at ${width}`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('the pill sits in a short band and collapses into the bar', async ({ page }) => {
      await page.goto('');
      await expect(page.getByRole('heading', { name: 'קל לקבוע', exact: true })).toHaveCount(0);
      await expect(page.getByTestId('hero-illustration')).toHaveCount(0);
      const pill = page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/ });
      const sort = page.getByRole('button', { name: 'מיון', exact: true });
      const hero = page.getByTestId('home-hero');
      const sheet = page.getByTestId('home-sheet');
      await expect(pill).toBeVisible();
      await expect(sort).toBeVisible();
      await expect(page.getByRole('button', { name: 'חיפוש וסינון', exact: true })).toHaveCount(0);
      await expect(page.getByText('בעל מקצוע? הצטרפו')).toHaveCount(0);
      const join = page.getByRole('link', { name: 'הצטרפות כבעל מקצוע' });
      await expect(join).toBeVisible();
      await expect(join).toHaveText('בעלי מקצוע?');

      await expect(async () => {
        const heroBox = await hero.boundingBox();
        const sheetBox = await sheet.boundingBox();
        const pillBox = await pill.boundingBox();
        const sortBox = await sort.boundingBox();
        expect(heroBox).toBeTruthy();
        expect(sheetBox).toBeTruthy();
        expect(pillBox).toBeTruthy();
        expect(sortBox).toBeTruthy();

        expect(heroBox.height).toBeGreaterThan(HERO - 2);
        expect(heroBox.height).toBeLessThan(HERO + 2);
        expect(pillBox.y - heroBox.y).toBeGreaterThan(BAR + PAD - 4);
        expect(pillBox.y - heroBox.y).toBeLessThan(BAR + PAD + 4);
        expect(pillBox.height).toBeGreaterThan(PILL - 2);
        expect(pillBox.height).toBeLessThan(PILL + 4);
        const lip = sheetBox.y - (pillBox.y + pillBox.height);
        expect(lip).toBeGreaterThan(BELOW - OVERLAP - 4);
        expect(lip).toBeLessThan(BELOW - OVERLAP + 4);
        expect(heroBox.y + heroBox.height - sheetBox.y).toBeGreaterThan(OVERLAP - 4);
        expect(heroBox.y + heroBox.height - sheetBox.y).toBeLessThan(OVERLAP + 4);
        expect(Math.abs(pillBox.y - sortBox.y)).toBeLessThan(4);
        expect(sortBox.height).toBeGreaterThan(PILL - 2);
        expect(pillBox.x).toBeGreaterThan(8);
        expect(sortBox.x + sortBox.width).toBeLessThan(width - 8);
        // Wide web keeps the controls in the centered column, not stretched edge to edge.
        if (width > 700) expect(pillBox.x).toBeGreaterThan((width - 640) / 2);

        const joinBox = await join.boundingBox();
        const brandBox = await page.getByText('Comen', { exact: true }).boundingBox();
        expect(joinBox).toBeTruthy();
        expect(brandBox).toBeTruthy();
        // Left of the wordmark, one line, vertically aligned with it.
        expect(joinBox.x + joinBox.width).toBeLessThan(brandBox.x - 8);
        expect(joinBox.height).toBeLessThan(40);
        expect(Math.abs(joinBox.y + joinBox.height / 2 - (brandBox.y + brandBox.height / 2))).toBeLessThan(8);
        const columnLeft = width > 700 ? (width - 640) / 2 : 0;
        expect(joinBox.x).toBeGreaterThan(columnLeft + 8);
        expect(joinBox.x).toBeLessThan(columnLeft + 48);
      }).toPass();

      await expect(page.getByText(/^נמצאו \d+ בעלי מקצוע$/)).toBeVisible();
      await pill.evaluate((node) => {
        let n = node.parentElement;
        while (n) {
          if (getComputedStyle(n).overflowY === 'auto' && n.scrollHeight > n.clientHeight + 40) {
            n.scrollTop = 200;
            return;
          }
          n = n.parentElement;
        }
        throw new Error('no scroller');
      });
      const compact = page.getByRole('button', { name: 'חיפוש וסינון', exact: true });
      await expect(compact).toBeVisible();
      await expect(async () => {
        const brandBox = await page.getByText('Comen', { exact: true }).boundingBox();
        const compactBox = await compact.boundingBox();
        const sortBox = await page.getByRole('button', { name: 'מיון', exact: true }).boundingBox();
        expect(Math.max(compactBox.x + compactBox.width, sortBox.x + sortBox.width)).toBeLessThan(brandBox.x - 4);
        // Flush left: the hidden join pill takes no width, so the buttons sit where the pill sat.
        const columnLeft = width > 700 ? (width - 640) / 2 : 0;
        expect(Math.min(compactBox.x, sortBox.x)).toBeLessThan(columnLeft + 24);
      }).toPass();
      // Scrolled down, the join pill is gone: hidden from the accessibility tree and fully faded.
      await expect(page.getByRole('link', { name: 'הצטרפות כבעל מקצוע' })).toHaveCount(0);
      await expect(async () => {
        const opacity = await page.getByRole('link', { name: 'הצטרפות כבעל מקצוע', includeHidden: true }).evaluate((node) => {
          let n = node;
          let o = 1;
          while (n) {
            const next = Number.parseFloat(getComputedStyle(n).opacity);
            if (!Number.isNaN(next)) o *= next;
            n = n.parentElement;
          }
          return o;
        });
        expect(opacity).toBeLessThan(0.05);
      }).toPass();
      // Collapsed, the pill is hidden from the accessibility tree. includeHidden still finds it.
      const faded = await page.getByRole('button', { name: /^חיפוש בעלי מקצוע:/, includeHidden: true }).evaluate((node) => {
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
      // 200px is past the short collapse, so the handoff has finished.
      expect(COLLAPSE).toBeLessThan(200);
    });
  });
}
