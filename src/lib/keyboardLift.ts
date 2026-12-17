// How far fixed UI should move when the keyboard covers the bottom of the window.
// Android full screens already shrink with the window (softwareKeyboardLayoutMode
// resize). A sheet is a modal, and that resize does not reach it.

export type KeyboardPlatform = 'ios' | 'android' | 'web' | 'other';
export type KeyboardSurface = 'screen' | 'sheet';

export function keyboardPlatform(os: string): KeyboardPlatform {
  if (os === 'ios' || os === 'android' || os === 'web') return os;
  return 'other';
}

export function keyboardOverlap(height: number): number {
  if (!Number.isFinite(height) || height <= 0) return 0;
  return Math.round(height);
}

export function keyboardLift(platform: KeyboardPlatform, surface: KeyboardSurface, height: number): number {
  const overlap = keyboardOverlap(height);
  if (surface === 'sheet') return overlap;
  if (platform === 'android') return 0;
  return overlap;
}
