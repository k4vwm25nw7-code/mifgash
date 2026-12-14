// Web-only photo pipeline: pick a file, cover-crop it to a 512x512 JPEG under
// 300 KB on a canvas, upload it through api.ts. Call from a click handler only.
import { colors } from '@/components/theme';

import { uploadAvatar } from './api';
import { AVATAR_MAX_BYTES, AVATAR_SIZE, AVATAR_TYPES, coverCrop, isAllowedImageType } from './domain';

// A failure with a Hebrew message to show as is.
export class AvatarError extends Error {}

// How long after the page gets focus back a missing change counts as cancel.
const CANCEL_GRACE_MS = 1000;

// Resolves with the chosen file, or null when the picker is cancelled. The
// input sits in the document (iOS Safari drops the events of a detached one)
// and the page getting focus back without a change also counts as cancel,
// since not every browser fires `cancel`.
function pickFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = AVATAR_TYPES.join(',');
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');
    Object.assign(input.style, {
      position: 'fixed',
      top: '0',
      left: '0',
      width: '1px',
      height: '1px',
      opacity: '0',
      pointerEvents: 'none',
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = () => {
      clearTimeout(timer);
      input.removeEventListener('change', settle);
      input.removeEventListener('cancel', settle);
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
      resolve(input.files?.[0] ?? null);
      input.value = '';
      input.remove();
    };
    // A late change still wins: the grace timer reads input.files.
    function onReturn() {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(timer);
      timer = setTimeout(settle, CANCEL_GRACE_MS);
    }
    input.addEventListener('change', settle);
    input.addEventListener('cancel', settle);
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    document.body.appendChild(input);
    input.click();
  });
}

async function toJpeg(file: File): Promise<Blob> {
  if (!isAllowedImageType(file.type)) throw new AvatarError('יש לבחור תמונה מסוג JPEG, PNG או WebP');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new AvatarError('לא הצלחנו לקרוא את התמונה');
  }
  const { sx, sy, size } = coverCrop(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new AvatarError('הדפדפן לא תומך בעיבוד תמונות');
  // JPEG has no transparency: a transparent PNG gets a white background.
  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
  ctx.drawImage(bitmap, sx, sy, size, size, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  bitmap.close();
  for (let step = 0; step <= 7; step++) {
    const quality = 0.85 - step * 0.05;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size < AVATAR_MAX_BYTES) return blob;
  }
  throw new AvatarError('התמונה גדולה מדי');
}

// A data URL needs no revoking, unlike an object URL.
function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(String(reader.result)), { once: true });
    reader.addEventListener('error', () => reject(new AvatarError('לא הצלחנו לקרוא את התמונה')), { once: true });
    reader.readAsDataURL(blob);
  });
}

// A chosen, cropped photo that is not uploaded yet: the JPEG for uploadAvatar
// and a local URI for the preview.
export type PickedAvatar = { jpeg: Blob; uri: string };

// Lets the tutor choose a photo without uploading it; null when no file was
// chosen. onChosen runs once a file was chosen, before it is processed.
export async function chooseAvatar(onChosen?: () => void): Promise<PickedAvatar | null> {
  const file = await pickFile();
  if (!file) return null;
  onChosen?.();
  const jpeg = await toJpeg(file);
  return { jpeg, uri: await toDataUrl(jpeg) };
}

// Lets the tutor choose a photo and uploads it; returns the new photo_url, or
// null when no file was chosen.
export async function chooseAndUploadAvatar(userId: string, onChosen?: () => void): Promise<string | null> {
  const picked = await chooseAvatar(onChosen);
  return picked ? uploadAvatar(userId, picked.jpeg) : null;
}
