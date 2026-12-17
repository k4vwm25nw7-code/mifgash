// Opening-mark timing. The whole intro, including the fade into the home
// screen, stays under a second and a half. Sparks start as the hands meet.
export const introMotion = {
  slideMs: 520,
  sparkAtMs: 500,
  exitAtMs: 860,
  exitMs: 400,
  skipMs: 140,
} as const;

export const introDurationMs = introMotion.exitAtMs + introMotion.exitMs;

// One play per cold start. Reduced motion skips it; a reload is a new start.
export function shouldPlayIntro(reduceMotion: boolean, alreadyPlayed: boolean): boolean {
  return !reduceMotion && !alreadyPlayed;
}
