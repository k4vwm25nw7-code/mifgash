// Opening-mark timing. The whole handshake fades and scales in, the three
// sparks pop one by one, a short hold, then the intro fades into the app.
// Everything stays under a second and a half.
export const introMotion = {
  markMs: 440,
  markFromScale: 0.85,
  sparkAtMs: [360, 480, 600],
  exitAtMs: 1060,
  exitMs: 380,
  skipMs: 140,
} as const;

export const introDurationMs = introMotion.exitAtMs + introMotion.exitMs;

// Where each spark sits in assets/brand/logo-source.jpg (1024 square), left to
// right. scripts/make-intro-layers.mjs checks these against the logo.
export const INTRO_LOGO_SIZE = 1024;
export const INTRO_SPARK_BOXES = [
  { x: 314, y: 182, w: 109, h: 155 },
  { x: 490, y: 117, w: 44, h: 191 },
  { x: 601, y: 182, w: 109, h: 155 },
];

// One play per cold start. Reduced motion skips it; a reload is a new start.
export function shouldPlayIntro(reduceMotion: boolean, alreadyPlayed: boolean): boolean {
  return !reduceMotion && !alreadyPlayed;
}
