// The approved throwaway tutor's photo button on the web: no spinner while the
// system picker is open, cancel (with or without a cancel event) returns it to
// idle, a large photo is cropped and uploaded quickly, and a failed or hung
// upload ends in an error the tutor can retry.
import { expect, test } from '@playwright/test';

import { adminClient, readState, signedInContext } from './lib.mjs';

const UPLOAD_FAILED = 'עדכון התמונה נכשל. נסו שוב.';

// A width x height JPEG of random noise drawn in the page (noise keeps it large).
async function noiseJpeg(page, width, height) {
  const base64 = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      const pixels = ctx.createImageData(w, h);
      for (let i = 0; i < pixels.data.length; i++) pixels.data[i] = (i & 3) === 3 ? 255 : (Math.random() * 256) | 0;
      ctx.putImageData(pixels, 0, 0);
      return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
    },
    [width, height],
  );
  return Buffer.from(base64, 'base64');
}

// "בחירת תמונה" without a photo, "החלפת תמונה" with one.
const PHOTO_BUTTON = /^(בחירת|החלפת) תמונה$/;

async function openEditor(browser) {
  const { tutor } = readState().users;
  const context = await signedInContext(browser, tutor.session);
  const page = await context.newPage();
  await page.goto('become-tutor');
  const button = page.getByRole('button', { name: PHOTO_BUTTON });
  await expect(button).toBeVisible();
  return { context, page, button, tutor, photo: page.locator(`img[src*="/avatars/${tutor.id}/avatar.jpg?v="]`).first() };
}

// Opens the picker; resolves with the pending file chooser.
async function openPicker(page, button) {
  const chooser = page.waitForEvent('filechooser');
  await button.click();
  return chooser;
}

test.describe.configure({ mode: 'serial' });

test('the button is no spinner while the picker is open, and cancel returns it to idle', async ({ browser }) => {
  const { context, page, button } = await openEditor(browser);
  try {
    await openPicker(page, button);
    await expect(button.getByRole('progressbar')).toHaveCount(0);
    await expect(button).toHaveText(PHOTO_BUTTON);

    await page.locator('input[type=file]').dispatchEvent('cancel');
    await expect(button).toBeEnabled();
    await expect(button).toHaveText(PHOTO_BUTTON);
    await expect(page.locator('input[type=file]')).toHaveCount(0);

    // No cancel event at all: the page getting focus back settles the pick.
    await openPicker(page, button);
    await expect(button.getByRole('progressbar')).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(button).toBeEnabled({ timeout: 5_000 });
    await expect(button.getByRole('progressbar')).toHaveCount(0);
    await expect(page.locator('input[type=file]')).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('a large photo right after focus returns is uploaded, small, and the same file works twice', async ({ browser }) => {
  const { context, page, button, tutor, photo } = await openEditor(browser);
  try {
    const big = await noiseJpeg(page, 4000, 3000);
    expect(big.length).toBeGreaterThan(1_000_000);

    // Focus returning just before change must not count as a cancel.
    const chooser = await openPicker(page, button);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await chooser.setFiles({ name: 'big.jpg', mimeType: 'image/jpeg', buffer: big });
    await expect(photo).toBeVisible({ timeout: 10_000 });
    await expect(button.getByRole('progressbar')).toHaveCount(0);
    const first = await photo.getAttribute('src');

    const { data, error } = await adminClient().storage.from('avatars').list(tutor.id);
    if (error) throw new Error(error.message);
    const stored = data.find((f) => f.name === 'avatar.jpg');
    expect(stored.metadata.size).toBeLessThan(300 * 1024);

    await (await openPicker(page, button)).setFiles({ name: 'big.jpg', mimeType: 'image/jpeg', buffer: big });
    await expect(photo).not.toHaveAttribute('src', first, { timeout: 10_000 });
    await expect(photo).toBeVisible();
  } finally {
    await context.close();
  }
});

test('a failed upload shows an error and the tutor can retry', async ({ browser }) => {
  const { context, page, button, tutor, photo } = await openEditor(browser);
  try {
    const jpeg = await noiseJpeg(page, 800, 600);
    const object = `**/storage/v1/object/avatars/${tutor.id}/avatar.jpg`;
    await page.route(object, (route) => route.abort());
    await (await openPicker(page, button)).setFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: jpeg });
    await expect(page.getByText(UPLOAD_FAILED)).toBeVisible();
    await expect(button).toBeEnabled();
    await expect(button.getByRole('progressbar')).toHaveCount(0);

    await page.unroute(object);
    const before = await photo.getAttribute('src');
    await (await openPicker(page, button)).setFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: jpeg });
    await expect(photo).not.toHaveAttribute('src', before ?? '', { timeout: 10_000 });
    await expect(page.getByText(UPLOAD_FAILED)).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('a hung upload times out into the error instead of an endless spinner', async ({ browser }) => {
  test.setTimeout(90_000);
  const { context, page, button, tutor } = await openEditor(browser);
  try {
    // The request never gets an answer.
    await page.route(`**/storage/v1/object/avatars/${tutor.id}/avatar.jpg`, () => {});
    const jpeg = await noiseJpeg(page, 800, 600);
    await (await openPicker(page, button)).setFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: jpeg });
    await expect(button.getByRole('progressbar')).toHaveCount(1);
    await expect(page.getByText(UPLOAD_FAILED)).toBeVisible({ timeout: 45_000 });
    await expect(button).toBeEnabled();
  } finally {
    await context.close();
  }
});
