// Opening intro: the portrait handshake video plays over the home screen (already
// mounted underneath), a tap skips it, a reload plays it again, reduced motion never
// shows it, and when the video cannot play the coded logo motion plays instead.
import { expect, test } from '@playwright/test';

const PLATE = 'rgb(52, 17, 107)';

// The video's own state, read from the element.
const videoState = (video) =>
  video.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const box = el.parentElement.getBoundingClientRect();
    return {
      time: el.currentTime,
      duration: el.duration,
      paused: el.paused,
      muted: el.muted,
      controls: el.controls,
      inline: el.playsInline,
      w: el.videoWidth,
      h: el.videoHeight,
      fit: getComputedStyle(el).objectFit,
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
      plate: { w: box.width, h: box.height, bg: getComputedStyle(el.parentElement).backgroundColor },
    };
  });

// Where the picture sits inside the element with object-fit: contain.
function picture({ rect, w, h }) {
  const scale = Math.min(rect.w / w, rect.h / h);
  const pw = w * scale;
  const ph = h * scale;
  return { x: rect.x + (rect.w - pw) / 2, y: rect.y + (rect.h - ph) / 2, w: pw, h: ph };
}

test('the portrait video plays over the home screen, skips on tap, and replays on reload', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err));
  await page.goto('');
  const skip = page.getByTestId('intro-skip');
  const video = page.getByTestId('intro-video');
  await expect(skip).toBeVisible();
  await expect(video).toBeVisible();
  await expect(page.getByTestId('home-hero')).toBeVisible();
  await expect(page.getByTestId('intro-logo')).toHaveCount(0);

  await expect.poll(async () => (await videoState(video)).time, { intervals: [20] }).toBeGreaterThan(0);
  const s = await videoState(video);
  expect(s).toMatchObject({ paused: false, muted: true, controls: false, inline: true, w: 1080, h: 1920, fit: 'contain' });
  // The approved short clip: the hold after the sparks is trimmed.
  expect(s.duration).toBeGreaterThan(1.5);
  expect(s.duration).toBeLessThan(1.8);
  // Portrait, filling the phone: full width, nothing cut off, centred.
  expect(s.rect).toEqual({ x: 0, y: 0, w: 390, h: 844 });
  const p = picture(s);
  expect(p.h).toBeGreaterThan(p.w);
  expect(p.w).toBeCloseTo(390, 0);
  expect(p.y).toBeGreaterThanOrEqual(0);
  expect(p.y + p.h).toBeLessThanOrEqual(844);
  expect(s.plate.bg).toBe(PLATE);

  await skip.click();
  await expect(skip).toBeHidden();
  await expect(page.getByTestId('home-hero')).toBeVisible();

  await page.reload();
  await expect(page.getByTestId('intro-video')).toBeVisible();
  // React 418 is a pre-existing home-page hydration mismatch, unrelated to the intro.
  const ours = pageErrors.filter((err) => !String(err.message).includes('Minified React error #418'));
  expect(ours).toEqual([]);
});

test('the video plays to its end, then the intro fades into the app', async ({ page }) => {
  await page.goto('');
  const video = page.getByTestId('intro-video');
  await expect(video).toBeVisible();
  await video.evaluate((el) => {
    window.__introEnded = false;
    el.addEventListener('ended', () => (window.__introEnded = true));
  });
  await expect(page.getByTestId('intro')).toHaveCount(0, { timeout: 6000 });
  expect(await page.evaluate(() => window.__introEnded)).toBe(true);
  await expect(page.getByTestId('home-hero')).toBeVisible();
});

test('on a wide window the portrait video stays whole and centred on the purple plate', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('');
  const video = page.getByTestId('intro-video');
  await expect.poll(async () => (await videoState(video)).time, { intervals: [20] }).toBeGreaterThan(0);
  const s = await videoState(video);
  expect(s.fit).toBe('contain');
  expect(s.plate).toEqual({ w: 1280, h: 800, bg: PLATE });
  const p = picture(s);
  // Full height, same shape as the clip, centred with plate on both sides.
  expect(p.h).toBeCloseTo(800, 0);
  expect(p.w).toBeCloseTo(450, 0);
  expect(p.x).toBeCloseTo((1280 - 450) / 2, 0);
});

test('reduced motion skips the intro', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('');
  await expect(page.getByTestId('home-hero')).toBeVisible();
  await expect(page.getByTestId('intro-skip')).toHaveCount(0);
  await expect(page.getByTestId('intro-video')).toHaveCount(0);
});

test('when the video cannot load, the logo motion plays instead and the app opens', async ({ page }) => {
  await page.route('**/*.mp4', (route) => route.abort());
  await page.goto('');
  await expect(page.getByTestId('intro-hands')).toBeVisible();
  await expect(page.getByTestId('intro-video')).toHaveCount(0);
  await expect(page.getByTestId('home-hero')).toBeVisible();
  await expect(page.getByTestId('intro')).toHaveCount(0, { timeout: 8000 });
});
