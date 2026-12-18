// Renders the Google Play feature graphic (1024x500) from the existing brand:
// the handshake logo (assets/brand/logo-source.jpg, unchanged) and the COMEN
// wordmark in Rowdies, as the app header sets it, on the logo's plate colour.
// Usage: node scripts/make-feature-graphic.mjs   (needs @playwright/test and Google Chrome)
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The logo's plate colour at its edges (as in make-brand-assets.mjs), so the logo blends in.
const PLATE = '#35136A';
const path = (rel) => fileURLToPath(new URL(`../${rel}`, import.meta.url));
const dataUrl = (rel, mime) => `data:${mime};base64,${readFileSync(path(rel)).toString('base64')}`;

const html = `<!doctype html><html><head><style>
@font-face { font-family: Rowdies; font-weight: 400;
  src: url(${dataUrl('assets/fonts/Rowdies-Regular.ttf', 'font/ttf')}) format('truetype'); }
html, body { margin: 0; width: 1024px; height: 500px; overflow: hidden; background: ${PLATE}; }
.row { display: flex; align-items: center; justify-content: center; gap: 24px; height: 100%; }
img { width: 440px; height: 440px; }
.mark { font-family: Rowdies; font-size: 132px; color: #fff; letter-spacing: 2px; text-transform: uppercase; }
</style></head><body><div class="row">
<img src="${dataUrl('assets/brand/logo-source.jpg', 'image/jpeg')}" alt="">
<div class="mark">Comen</div>
</div></body></html>`;

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 500 } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path('store/screenshots/feature-graphic.png'), type: 'png' });
} finally {
  await browser.close();
}
