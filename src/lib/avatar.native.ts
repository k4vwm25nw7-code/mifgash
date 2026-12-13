// Native photo pipeline: pick from the library, cover-crop to a 512x512 JPEG
// under 300 KB, upload the bytes through api.ts.
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

import { uploadAvatar } from './api';
import { AVATAR_MAX_BYTES, AVATAR_SIZE, coverCrop } from './domain';

// A failure with a Hebrew message to show as is.
export class AvatarError extends Error {}

// A chosen, cropped photo that is not uploaded yet: the JPEG for uploadAvatar
// and a local URI for the preview.
export type PickedAvatar = { jpeg: ArrayBuffer; uri: string };

async function toJpeg(uri: string, width: number, height: number): Promise<PickedAvatar> {
  const { sx, sy, size } = coverCrop(width, height);
  let image;
  try {
    image = await ImageManipulator.manipulate(uri)
      .crop({ originX: sx, originY: sy, width: size, height: size })
      .resize({ width: AVATAR_SIZE, height: AVATAR_SIZE })
      .renderAsync();
  } catch {
    throw new AvatarError('לא הצלחנו לקרוא את התמונה');
  }
  for (let step = 0; step <= 7; step++) {
    const saved = await image.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.85 - step * 0.05,
    });
    const file = new File(saved.uri);
    // RN fetch uploads blobs empty, so the bytes go up as an ArrayBuffer.
    if ((file.size ?? Infinity) < AVATAR_MAX_BYTES) return { jpeg: await file.arrayBuffer(), uri: saved.uri };
  }
  throw new AvatarError('התמונה גדולה מדי');
}

// Lets the tutor choose a photo without uploading it; null when no photo was chosen.
export async function chooseAvatar(): Promise<PickedAvatar | null> {
  const result = await launchImageLibraryAsync({
    mediaTypes: 'images',
    allowsEditing: true,
    aspect: [1, 1],
  });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  return toJpeg(asset.uri, asset.width, asset.height);
}

// Lets the tutor choose a photo and uploads it; returns the new photo_url, or
// null when no photo was chosen.
export async function chooseAndUploadAvatar(userId: string): Promise<string | null> {
  const picked = await chooseAvatar();
  return picked ? uploadAvatar(userId, picked.jpeg) : null;
}
