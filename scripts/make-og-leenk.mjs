// Renders public/og-comen.png (1200x630), the default link preview image: the intact
// logo from assets/brand/logo-source.jpg (only scaled, never recoloured or cropped)
// beside the Comen name and tagline on the brand's deep purple.
// Usage: node scripts/make-og-leenk.mjs   (needs the dev dependency @playwright/test and Google Chrome)
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = (rel) => fileURLToPath(new URL(`../${rel}`, import.meta.url));
const b64 = (rel) => readFileSync(path(rel)).toString('base64');

const html = `<!doctype html>
<html dir="rtl" lang="he"><head><meta charset="utf-8"><style>
@font-face { font-family: Heebo; font-weight: 700;
  src: url(data:font/ttf;base64,${b64('node_modules/@expo-google-fonts/heebo/700Bold/Heebo_700Bold.ttf')}); }
@font-face { font-family: Heebo; font-weight: 500;
  src: url(data:font/ttf;base64,${b64('node_modules/@expo-google-fonts/heebo/500Medium/Heebo_500Medium.ttf')}); }
html, body { margin: 0; width: 1200px; height: 630px; background: #34116B; }
body { display: flex; align-items: center; justify-content: center; gap: 72px; font-family: Heebo; color: #fff; }
img { width: 400px; height: 400px; display: block; }
.name { font-size: 168px; font-weight: 700; line-height: 1; letter-spacing: -2px; direction: ltr; }
.tag { margin-top: 28px; font-size: 46px; font-weight: 500; line-height: 1.2; }
</style></head><body>
<img src="data:image/jpeg;base64,${b64('assets/brand/logo-source.jpg')}" alt="">
<div><div class="name">Comen</div><div class="tag">מוצאים מורה פרטי. בקליק.</div></div>
</body></html>`;

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path('public/og-comen.png'), type: 'png' });
  console.log('public/og-comen.png written');
} finally {
  await browser.close();
}
